import "server-only";

import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { PDP_SELECTORS } from "./selectors";
import type { RawLiveSku } from "./parseSku";

let sessionPromise: Promise<{ browser: Browser; context: BrowserContext; page: Page }> | null = null;
let scrapeQueue: Promise<unknown> = Promise.resolve();

const LOGIN_SELECTORS = {
  username: "[data-testid='username-input']",
  password: "[data-testid='password-input']",
  submit: "[data-testid='signIn-button']",
  error: "[data-testid='invalidCredential-container']:not(.hidden)",
  loggedInIndicator: ".m-headerAccount__name, [data-testid='account-menu'], a[href*='SignOut'], a[href*='Logout']",
} as const;

const DISMISS_OVERLAY_SELECTORS = [
  "button[aria-label='Close']",
  "button[title='Close']",
  ".modal button.close",
  ".modal .close",
  ".modal-dialog button.close",
  ".modal-dialog .close",
  "[role='dialog'] button[aria-label='Close']",
  "[role='dialog'] button[title='Close']",
  "[role='dialog'] .close",
  ".modal button:has-text('×')",
  "[role='dialog'] button:has-text('×')",
  "button:has-text('No thanks')",
  "button:has-text('Not now')",
  "button:has-text('Maybe later')",
] as const;

function baseUrl() {
  return process.env.MELALEUCA_BASE_URL ?? "https://www.melaleuca.com";
}

function loginUrl() {
  const loginPath = process.env.MELALEUCA_LOGIN_PATH ?? "/account/signin";
  return new URL(loginPath, baseUrl()).toString();
}

function pdpUrl(sku: string) {
  const template = process.env.MELALEUCA_PDP_PATH ?? "/Product/{sku}?sc_lang=en-US";
  if (!template.includes("{sku}")) {
    throw new Error(
      "MELALEUCA_PDP_PATH is not configured. Add a path or URL template containing {sku}."
    );
  }

  const pathOrUrl = template.replaceAll("{sku}", encodeURIComponent(sku));
  return /^https?:\/\//i.test(pathOrUrl)
    ? pathOrUrl
    : new URL(pathOrUrl, baseUrl()).toString();
}

function livePageUrl(pathOrUrl: string) {
  return /^https?:\/\//i.test(pathOrUrl)
    ? pathOrUrl
    : new URL(pathOrUrl, baseUrl()).toString();
}

function shouldRunHeadless() {
  const configured = process.env.PLAYWRIGHT_HEADLESS;
  if (configured === undefined) return true;
  return !["0", "false", "no"].includes(configured.toLowerCase());
}

function browserLaunchArgs() {
  const args = ["--start-maximized", "--disable-save-password-bubble"];
  if (process.platform === "linux") {
    args.push("--no-sandbox", "--disable-dev-shm-usage");
  }
  return args;
}

async function activePage(context: BrowserContext) {
  const page = context.pages()[0] ?? (await context.newPage());
  page.setDefaultTimeout(45_000);
  return page;
}

async function clickFirstVisible(page: Page, selectors: readonly string[]) {
  const visibleChecks = await Promise.all(
    selectors.map(async (selector) => ({
      selector,
      isVisible: await page.locator(selector).first().isVisible({ timeout: 100 }).catch(() => false),
    }))
  );
  const visibleSelector = visibleChecks.find((check) => check.isVisible)?.selector;
  if (!visibleSelector) return false;

  await page.locator(visibleSelector).first().click({ timeout: 2_000 }).catch(() => undefined);
  return true;
}

async function dismissBlockingOverlays(page: Page) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const dismissed = await clickFirstVisible(page, DISMISS_OVERLAY_SELECTORS);
    if (!dismissed) {
      await page.keyboard.press("Escape").catch(() => undefined);
    }

    await page.waitForTimeout(250);
  }
}

export async function dismissCurrentOverlays() {
  const { page } = await ensureSession();
  await dismissBlockingOverlays(page);
}

export async function gotoLivePage(pathOrUrl: string) {
  const { page } = await ensureSession();
  await dismissBlockingOverlays(page);
  await page.goto(livePageUrl(pathOrUrl), { waitUntil: "domcontentloaded", timeout: 45_000 });
  await dismissBlockingOverlays(page);
  return page;
}

async function loginErrorMessage(page: Page) {
  return page
    .locator(LOGIN_SELECTORS.error)
    .first()
    .textContent({ timeout: 500 })
    .then((value) => value?.trim() ?? "")
    .catch(() => "");
}

async function waitForLoginCompletion(context: BrowserContext, page: Page) {
  const startedAt = Date.now();
  const timeoutMs = 20_000;

  while (Date.now() - startedAt < timeoutMs) {
    const errorMessage = await loginErrorMessage(page);
    if (errorMessage) {
      throw new Error(errorMessage || "Melaleuca sign-in failed.");
    }

    const currentUrl = page.url();
    if (!isLoginUrl(currentUrl) && !currentUrl.includes("LoadProfile")) {
      await page.waitForLoadState("domcontentloaded", { timeout: 2_000 }).catch(() => undefined);
      return;
    }

    if (await isPageAuthenticated(context, page)) {
      return;
    }

    await page.waitForTimeout(500);
  }

  throw new Error("Sign-in did not complete. Check the browser window for any required action.");
}

export async function ensureSession() {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const browser = await chromium.launch({
        headless: shouldRunHeadless(),
        args: browserLaunchArgs(),
      });
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      });
      const page = await context.newPage();
      page.setDefaultTimeout(45_000);
      return { browser, context, page };
    })().catch((error) => {
      sessionPromise = null;
      throw error;
    });
  }

  return sessionPromise;
}

export async function closeSession() {
  const session = await sessionPromise?.catch(() => null);
  sessionPromise = null;
  if (!session) return;

  await session.browser.close().catch(() => undefined);
}

export async function openLogin() {
  const { page } = await ensureSession();
  await page.goto(loginUrl(), { waitUntil: "domcontentloaded" });
  await dismissBlockingOverlays(page);
}

export async function loginWithCredentials({
  username,
  password,
}: {
  username: string;
  password: string;
}) {
  const { context, page } = await ensureSession();
  await page.goto(loginUrl(), { waitUntil: "domcontentloaded", timeout: 45_000 });
  if (!isLoginUrl(page.url()) && (await isPageAuthenticated(context, page))) {
    await dismissBlockingOverlays(page);
    return;
  }

  await page.locator(LOGIN_SELECTORS.username).first().waitFor({ state: "visible", timeout: 15_000 });
  await page.locator(LOGIN_SELECTORS.username).first().fill(username);
  await page.locator(LOGIN_SELECTORS.password).first().fill(password);
  await page.locator(LOGIN_SELECTORS.submit).first().click();

  await waitForLoginCompletion(context, page);
  await dismissBlockingOverlays(page);

  const currentUrl = page.url();
  const authenticated = await isPageAuthenticated(context, page);
  if (!authenticated && isLoginUrl(currentUrl)) {
    throw new Error("Sign-in did not complete. Check the browser window for any required action.");
  }
}

function isLoginUrl(url: string) {
  return /login|signin|sign-in|authenticate|singlesignon/i.test(url);
}

async function isPageAuthenticated(context: BrowserContext, page: Page) {
  const currentUrl = page.url();
  const cookies = await context.cookies(baseUrl()).catch(() => []);
  const hasSessionCookie = cookies.some((cookie) =>
    /(auth|session|token|login|aspnet|customer|member|identity|profile)/i.test(cookie.name)
  );
  const looksLikeLoginPage = isLoginUrl(currentUrl);
  const hasLoggedInIndicator = await page
    .locator(LOGIN_SELECTORS.loggedInIndicator)
    .first()
    .isVisible({ timeout: 1_000 })
    .catch(() => false);

  return !looksLikeLoginPage && (hasSessionCookie || hasLoggedInIndicator);
}

export async function isAuthenticated() {
  if (!sessionPromise) return false;

  const { context } = await sessionPromise;
  const page = await activePage(context);
  return isPageAuthenticated(context, page);
}

async function pageSummary(page: Page) {
  return page
    .evaluate((selectors) => {
      const has = (selector: string) => Boolean(document.querySelector(selector));
      const text = (selector: string) =>
        (document.querySelector(selector)?.textContent || "").replace(/\s+/g, " ").trim();

      return {
        title: document.title,
        url: window.location.href,
        hasProductRoot: has(selectors.productRoot),
        hasProductName: has(selectors.productName),
        productNameText: text(selectors.productName),
        hasSkuDetails: has(selectors.skuDetails),
        skuDetailsText: text(selectors.skuDetails),
      };
    }, PDP_SELECTORS)
    .catch(() => ({
      title: "",
      url: page.url(),
      hasProductRoot: false,
      hasProductName: false,
      productNameText: "",
      hasSkuDetails: false,
      skuDetailsText: "",
    }));
}

async function extractSkuFromPage(page: Page, sku: string): Promise<RawLiveSku> {
  return page.evaluate(
    ({ selectors, sku }) => {
      const text = (selector: string) =>
        (document.querySelector(selector)?.textContent || "").replace(/\s+/g, " ").trim();
      const attr = (selector: string, name: string) =>
        (document.querySelector(selector)?.getAttribute(name) || "").trim();
      const textLongDescriptionHtml = () => {
        const candidates = Array.from(document.querySelectorAll(selectors.longDescription));
        const textOnlyCandidate = candidates.find((element) => {
          const hasText = Boolean(element.textContent?.replace(/\s+/g, " ").trim());
          const hasImage = Boolean(element.querySelector("img, picture, svg, video"));
          return hasText && !hasImage;
        });

        return textOnlyCandidate?.innerHTML.trim() ?? "";
      };

      return {
        sku,
        productName: text(selectors.productName),
        skuDetails: text(selectors.skuDetails),
        shortDescription: text(selectors.shortDescription),
        longDescriptionHtml: textLongDescriptionHtml(),
        stampText: text(selectors.stamp),
        stampClasses: attr(selectors.stamp, "class"),
        heroImageUrl: attr(selectors.heroImage, "src") || attr(selectors.heroImage, "data-src"),
      };
    },
    { selectors: PDP_SELECTORS, sku }
  );
}

async function scrapeSkuRawUnlocked(sku: string): Promise<RawLiveSku> {
  const { page } = await ensureSession();
  await dismissBlockingOverlays(page);
  await page.evaluate(() => window.stop()).catch(() => undefined);
  await page.goto(pdpUrl(sku), { waitUntil: "domcontentloaded", timeout: 45_000 });
  await dismissBlockingOverlays(page);

  const loaded = await page
    .waitForFunction(
      (selectors) => {
        const productName = document.querySelector(selectors.productName)?.textContent?.trim();
        const skuDetails = document.querySelector(selectors.skuDetails)?.textContent?.trim();
        return Boolean(productName || skuDetails || document.querySelector(selectors.productRoot));
      },
      PDP_SELECTORS,
      { timeout: 25_000 }
    )
    .then(() => true)
    .catch(() => false);

  if (!loaded) {
    if (isLoginUrl(page.url())) {
      throw new Error("Melaleuca login is required before importing this SKU.");
    }

    const summary = await pageSummary(page);
    throw new Error(
      `SKU ${sku} did not expose product details. Page title: "${summary.title || "Unknown"}". URL: ${summary.url}`
    );
  }

  return extractSkuFromPage(page, sku);
}

export async function scrapeSkuRaw(sku: string) {
  const run = scrapeQueue.then(() => scrapeSkuRawUnlocked(sku));
  scrapeQueue = run.catch(() => undefined);
  return run;
}
