# Live SKU Import — scrape a logged-in PDP to pre-fill the Open Stock form

## Context

Open Stock requests today start from a blank form even when the SKU already exists live on the site. This tool lets a user type a SKU number and pull the **current production content** (name, descriptions, price→savings, stamp, unit of measure, image) into the Open Stock SKU form as a starting point for the request.

The site (melaleuca.com) requires login and sits behind Cloudflare bot management, so headless automation gets challenged. The approach: **server-side Playwright launched headed (`headless: false`) with human-interactive login**. A real visible Chromium opens; the user logs in themselves (and solves any Cloudflare challenge) once; the app then reuses that authenticated browser to navigate to the SKU's PDP and scrape it. No credentials are stored or sent to the app, and nothing circumvents bot detection — the human completes any challenge in the visible window.

**Decisions (confirmed):**
- **Runtime:** in-app server automation, Playwright **headed** (`headless: false`). Works because the server runs where a display exists (same model as the team's other apps).
- **Login:** human-interactive — the user logs in in the launched browser; the app never sees or stores credentials.
- **Scope (v1):** core fields only — product name, short + long description, member/non-member price → savings, stamp, unit of measure, hero image. US/`enUS` only (no per-locale re-navigation). Related SKUs/accessories deferred.

## Two big reuse wins (already in the codebase)

1. **Scraping contract already exists.** `src/components/openStock/PreviewPane.tsx` encodes the production PDP classes: `.o-productDetails__heading` (name), `.o-productDetails__details` (SKU/size line), `.o-productDetails__desc` (short desc), `#textLongDescription` (long desc HTML), `.a-stamp` (+ `-blueSolid`/`-grayOutlined`), `.o-productDetails__price.-desktop` → `.m-productDetailPrice__primaryPrice` (member) / `.m-productDetailPrice__secondaryPriceAndLabel` (non-member), `.m-prodMedia__image` (hero image; CDN prefix `https://mela-cdn-source-prod.s3.us-west-2.amazonaws.com/`). These are the scrape selectors.
2. **Prefill already exists.** `applyImport({ fields, recommendedProducts, accessories })` in `OpenStockSKUForm.tsx` resets the form and derives the CA/ongoing toggles. The scrape returns the **same `ImportPayload` shape** that `rowToImportPayload` produces (`src/lib/openStock/excelTemplate.ts`) and calls `applyImport` — no new prefill logic.

## Architecture

A **singleton headed browser** lives on the Node server (module-level, like the memoized nspell in `src/app/api/qa/spellcheck/route.ts`), using a **persistent context** (`launchPersistentContext` with a `user-data-dir`) so the login survives dev-server restarts. One browser, reused across imports; scrapes serialized with a simple in-process lock.

Flow:
1. **Connect** → server ensures the browser is running and navigates the visible page to the Melaleuca login URL. The human logs in + clears any challenge.
2. **Status** → app polls until an authenticated signal is detected (post-login URL / known account element / auth cookie present).
3. **Import SKU `N`** → server (reusing the authenticated context) navigates to the PDP URL for `N`, waits for `.o-productDetails__heading` to settle, scrapes the core selectors, parses to an `ImportPayload`, returns it. The form calls `applyImport` and the preview updates.

## Files to create

- `package.json` — add `playwright`; document `npx playwright install chromium` as a setup step.
- `.env` — `MELALEUCA_BASE_URL`, `MELALEUCA_LOGIN_PATH`, and a `MELALEUCA_PDP_PATH` template (e.g. `/.../{sku}`). **First implementation step: confirm the real login + PDP URL patterns by navigating once in the headed browser** (selectors are known; URLs are not).
- `src/lib/liveImport/browser.ts` — server-only browser manager (Node runtime). Singleton persistent headed context; `ensureBrowser()`, `openLogin()`, `isAuthenticated()`, `scrapeSkuRaw(sku)` (returns raw extracted strings/HTML via the PreviewPane selectors), plus a mutex so concurrent scrapes queue. Never logs credentials.
- `src/lib/liveImport/parseSku.ts` — **pure** mapper: raw scrape → `ImportPayload`. Maps name/short/long(stamp/UOM) to `fields` with `cultures: ["enUS"]`; sanitizes long-description HTML via `sanitizeRichTextHtml` (`src/lib/richText.ts`); derives `savingsAmountenUS` best-effort as non-member − member (flagged for review); captures the hero image URL. Reuses the field names from `OpenStockSKUFormData`.
- `src/lib/liveImport/selectors.ts` — the PDP selector constants (extracted/shared with the PreviewPane contract) so scrape + preview stay in sync.
- `src/app/api/liveImport/connect/route.ts` — `POST`: ensure browser + open login (Node runtime).
- `src/app/api/liveImport/status/route.ts` — `GET`: `{ authenticated: boolean }`.
- `src/app/api/liveImport/scrape/route.ts` — `POST { sku }`: 409 if not authenticated; else scrape + parse + return `ImportPayload`.
- `src/components/openStock/LiveImportPanel.tsx` — UI in the form's import toolbar: a **Connect to Melaleuca** button + status chip (Not connected / Awaiting login / Connected), a SKU input + **Import SKU** button (enabled when connected, spinner while scraping). On success calls the form's `applyImport` and toasts "Imported live SKU — review and save."

## Files to modify

- `src/components/openStock/OpenStockSKUForm.tsx` — render `LiveImportPanel` beside the existing "Start from a spreadsheet" toolbar; pass it `applyImport` (already defined) as the callback. No change to `applyImport` itself.
- (Optional) surface the scraped hero image in the live preview by feeding the captured CDN URL through the existing `PreviewPane` image path.

## Safety guardrails (must hold)

- **Headed + human login only.** The app orchestrates navigation/scraping; the human types credentials into the real Melaleuca login page in the visible window. The app never stores, logs, or transmits credentials.
- **No bot-detection circumvention** — no stealth/fingerprint spoofing, no CAPTCHA-solving. If Cloudflare challenges, the human resolves it in the open browser.
- **Server-only Playwright** — all browser code behind `export const runtime = "nodejs"` routes and `server-only` modules; never imported into client bundles.
- **Sanitize scraped HTML** before it reaches the form/preview.
- **Requires a display** where the server runs (local dev or a desktop/VM) — document this; on a headless host it won't open.

## Verification

- `npm install`, `npx playwright install chromium`; `npx tsc --noEmit`; `npm run lint`; `npm run build` (confirm Playwright stays server-side, not in the route/client bundle).
- Manual end-to-end (dev server with a display): open a new Open Stock SKU → **Connect to Melaleuca** (headed Chromium opens) → log in → status flips to Connected → **Import SKU 60113** → confirm product name / short / long / stamp / UOM / savings prefill and the preview updates → review + save.
- Pure unit check for `parseSku.ts` with a captured raw-HTML fixture (asserts the selector→field mapping and HTML sanitization) — runnable without a browser via the existing `tsx` dev dep.

## Risks / notes

- **Selector drift** — if Melaleuca changes the PDP markup, scraping breaks; centralizing selectors in `selectors.ts` (shared with the preview) keeps it one place to fix.
- **Session expiry** — the persistent context may need re-login periodically; the status check + a "Reconnect" affordance handle it.
- **Savings is derived** (non-member − member) and promo-dependent — pre-filled for review, not authoritative.
- Per-locale (CA/MX) and related-SKU/accessory scraping are deliberately out of v1; the parser is structured to add them later (the carousel/accordion selectors are already known).