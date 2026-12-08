# CMS SKU build guide (Melaleuca CMS: Europe, North America and Mexico)

**For people and AI agents.** Tool-neutral instructions for building or updating a SKU and its Product Family in the Melaleuca CMS from a **SKU request**: an .xlsx or .docx from the requesting team, one per SKU or several per form. Covers Europe (UK, IE, NL, DE, PL, LT) and North America (US, CA, MX). The CMS is at https://ctuscms.melaleuca.net/ for both.

**If you are an AI agent:** follow this guide as your instructions. You need your own CMS login, a way to operate a browser (or a human to do the clicking while you tell them what to enter), and access to the request. Ask the requester to confirm anything ambiguous before saving, because saves change live content. Work through the steps in order, save after every market, and verify by reloading.

**How to read this guide**
- Sections 0 to 12 apply to every region. Where Europe and North America differ, a table column or a labelled "EU" / "NA" line says so.
- **`TODO: confirm`** marks something not yet confirmed by the content team. Do not treat it as a rule. Ask.
- **Observed** marks a value read from a real SKU in the live CMS on 2026-12-07 (the SKU number is given). It shows what a correct build looks like, not a rule by itself.
- Values tied to one campaign (the Black Week dates, category 390, the "Black Week" stamp) are examples. Replace them with the campaign you are building.

**Provenance:** the Europe rules come from the Black Week 2026 build guide (confirmed by the project lead). The North America and Mexico material comes from reading real SKUs and families in the live CMS (US, Canada), the other Melaleuca projects on the author's machine, and the product service API. Nothing from North America has been confirmed by the content team yet unless it is marked so.

---

## 0. Before you start

1. **Read the request completely.** Extract every value (section 2). The request is the source of truth; the CMS often already holds old values from an earlier build and they are usually wrong for the new campaign.
2. **Confirm with the requester** anything ambiguous: which SKU number is correct if the form disagrees with the file name, which markets are in scope, whether images are supplied by someone else.
3. **Confirm access and approvals.** Saving in the CMS changes live content. Make sure you are authorised and, if your tool asks for approval on saves, that you have it.
4. **Know the scope by market.**
   - EU: "UK only" = en-GB. "EU only" = IE, NL, DE, PL, LT (no UK). "All markets" = UK + IE, NL, DE, PL, LT. Austria and Italy exist in the country list but were not part of the Black Week build.
   - NA: US (en-US, with es-US as its Spanish translation), Canada (en-CA, with fr-CA), Mexico (es-MX). A request may cover any subset. Mexico often arrives in its own file, even for the same SKU number. The other languages (es-US, fr-CA) are entered through the **language dropdown** in Localized Product Information; the page opens on the market's main language (`United States | en-US`, `Canada | en-CA`).
5. **Know the SKU type** (Open Stock, Limited Time, Ongoing, Incremental, Coupon, VIP). It changes the hidden flag, off-sale dates, family naming and more (section 13).
6. **Validate the SKU is ready to build** (section 14). A SKU needs valid sales channels, price and points.

## 1. Where things live

| Area | URL / location |
|------|----------------|
| SKU page ("Product Content") | https://ctuscms.melaleuca.net/ (enter SKU in "Product Sku", press GO) |
| Product Family | https://ctuscms.melaleuca.net/productFamilies (enter Family ID, press GO). Opening /ProductFamily/<id> directly sometimes redirects; going through the list page is reliable. The list has a delete (bin) icon on every row: never click it. |
| Software System selector | Top right: **Europe** or **NorthAmerica**. A fresh browser tab may open on either; set it first. Switching it changes the country list. |
| Country selector | Header of both pages. EU: United Kingdom, Ireland, Netherlands, Germany, Poland, Lithuania (and others). NA: United States, Canada, Mexico. Each market is edited and saved separately. |

SKU page sections: **Country-Wide Product Information**, **Localized Product Information** (with a "Show Legacy" toggle), **Facets & Refiners**. Use "Expand all" at the top: sections collapse when you interact elsewhere, so re-check they are open before typing. A "Jump to field…" list at the top names every field on the page (listed in section 16).

## 2. Values to take from the request

| Request item | Goes to | Notes |
|--------------|---------|-------|
| SKU number | SKU page | |
| Category list (e.g. "Extra Savings > Black Week") | **Product Family** categories (not the SKU page) | Section 4 |
| Facets / Refiners | SKU page, Facets & Refiners | Section 6 |
| Recommended Products (comma list) | SKU page, Recommended Products | EU forms list them. Hidden SKUs (Incrementals, Coupons) have none (observed 69462, 78975) |
| Saving amount | SKU page, localized, **Pack Savings** | The **Preferred Customer** amount, in local currency (rules in section 3) |
| Unit of Measure title and value | SKU page, localized | Use the market-specific value and the CMS title conventions in section 3. |
| Product Name / Product Title | **Product Name and Product Option Name** (same value) | Keep requested trademark symbols. |
| Mini Title | **Not used** in any market (confirmed). The CMS has a Product Mini Title field; leave it blank |
| Option Name | Not used for the product option name (EU, see rules) | |
| Short description (detail description in EU forms: the second line of the cell; the first line repeats the product name) | **Description (Short)** and **Detail Description** (same text), and the Family Description | Observed 78940, 78975: both fields hold the same text |
| Long description | **Not required.** Description (Long) is only a backup copy of the HTML; customers never see it. The real long text is a Rich Text component in Sitecore (section 14) | Observed 78940, 78975, 69462: Description (Long) empty |
| Item Off-Sale Title / Message | SKU page, localized | Limited Time SKUs only (section 13) |
| Stamp | SKU page and Family, localized | Section 3 |
| Coupon code | **Tips & Tricks** (a legacy field), same value in every culture | Observed 78975: `SEIBLT` in US and Canada. See section 13 |
| Configurable / FSKU, BOM, Product quantity, Compass Admin Programming | Kit and channel details are managed outside this CMS page. For a shared-family selector, set the refiner on each SKU and configure the selector in the product family's **Family Options** | Section 6 |
| Image SKU(s) / image note | Product Media Items on the SKU page and the Family image | Section 5 |

Ignore form notes about "Download Content Page Name" and "Off-Sale dates 2 months"; the off-sale dates are set by the campaign.

## 3. Build rules

Rules marked **(EU, confirmed)** were confirmed by the project lead for the Black Week build. Rules marked **(NA, observed)** come from real SKUs and are awaiting confirmation.

- **Product Name = Product Option Name.** Enter the full localized product name from the request, including trademark symbols such as ™ and ®. If the request heading and a localized name disagree only on trademark symbols, confirm the intended spelling before saving.
- **Analytics Tracking Name:** a legacy field, unused by the site. Always the **English (US) product title**, identical in every market. Never translate it. (EU, confirmed.) (NA, observed: 78975 Canada's Analytics Tracking Name is the US title "Save $2.50…" while its Product Name is "Save $4.50…".)
- **Core Metrics Product Category ID:** no longer used. Leave it alone.
- **Pack Savings:** an exact savings amount in the **local currency** (UK 2.99 means GBP 2.99; Canada 4.5 means CAD 4.50), entered as a number. Use the **Preferred Customer** amount. Leave **Pack Savings Percent empty**. Never enter a percentage: **Pack Savings Percent is not used in any market** (confirmed). Canada's amount is normally higher than the US amount (observed 78975: US 2.5, Canada 4.5). **Pack Savings is entered per market, only where the request gives one** (confirmed): the US has its own amount, Canada its own, Mexico its own; in Europe the UK, the EU group and Poland each have their own.
- **Description (Short):** the request's detail description with the product-name line removed. Length limits are not enforced in practice.
- **Canada (confirmed):** Canada's short description may differ from the US one **if the request calls for it**; otherwise it mirrors the US text. Canadian text uses **Canadian spelling** (favourite, colour, and so on). Do not paste US spelling into en-CA.
- **Use Off-Sale Message: OFF** on every Limited Time SKU, but still fill the **Conditional Off Sale Message Start and End dates** (YYYY-MM-DD). (EU Black Week: 2026-11-23 to 2026-12-06.) (NA, observed 78940: Use Off-Sale Message off, dates 2026-11-23 to 2026-12-25.) Old values from earlier campaigns must be overwritten.
- **Item Off-Sale Title:** the request's text for that market ("Limited time offer - Sold out" and its translations in EU; observed 78940: "Sold Out").
- **Item Off-Sale Message** depends on the SKU type (confirmed):
  - **Limited Time SKUs use both the Item Off-Sale Title and the Message.** Observed on 44113 and 78940 (US and Canada): Title "Sold Out", Message "This product was a Limited Time item." Localized: es-US "Agotado" / "Este producto estaba disponible por tiempo limitado."; fr-CA "Stock épuisé" / "Ce produit était disponible pour une durée limitée."
  - **Ongoing SKUs use only the Title**, the localized "Temporarily Unavailable", and leave the Message blank (observed on SKU 117).
  - EU Black Week SKUs left the Message blank, as the Black Week form asked; the Mexico example in section 15 fills both. When the request gives the wording, follow it.
  - **Invisible characters:** the Message on 44113 (en-US and en-CA) starts with a zero-width space. When you compare or copy text, ignore invisible characters, and copy from the request, not from the CMS.
- **Recommended product order:** does not matter. Do not reorder; sort-number edits do not save reliably. If the list already matches the request, leave it alone. A related SKU must exist in that market or it cannot be added.
- **Unit of Measure value:** from the request (packs are usually 2). Existing SKUs often carry a wrong old value; overwrite it.
- **Unit of Measure Title:** enter fluid ounces as `fl oz` and millilitres as `ml` in CMS, even if the request uses `FL OZ` or `mL`. For example, SKU 60293 uses `16 fl oz` in en-US and `473 ml` in en-CA. When the unit counts products, use lowercase `product` for one and `products` for multiple. SKU 63086 uses `2 products` in both English markets.
- **Stamp: exactly one per SKU** (confirmed), **including hidden SKUs** (Coupons, Incrementals and VIP all carry one). Stamps are entered in **English** in the CMS and are shown to the customer in their language automatically (observed: COUPON shows as "Cupón" in es-US, SPECIAL OFFER as "Offre spéciale" in fr-CA, LIMITED TIME as "Por tiempo limitado" in es-US and "Durée limitée" in fr-CA on 44113). On existing SKUs and families, **remove the old stamp** (usually Limited Time) and add the new one. Usage (confirmed): Incremental = SPECIAL OFFER, Coupon = COUPON, Limited Time = LIMITED TIME, VIP = VIP. **Limited Shelf Life** and **While Supplies Last** are added only on request from the Brand team. **New products use the NEW! stamp** (confirmed). The North America stamp list has two similar entries, "New" and "NEW!": **always use NEW!, never "New"**. The **NEW! stamp is removed manually after 90 days** on the web (counted from the Web start date, per country). The stamp list is in section 16.
- **Flags** (Hidden, Standalone, Is Coupon, Marketplace, Force Product Detail Page, Pack Savings Display, Customer Savings Pack, Hide sku for unauthenticated users): leave all off unless the request says otherwise. **Hidden is only turned on for Incremental, Coupon and VIP SKUs, and for launch SKUs that are held back until launch (see "Launch SKUs" in section 13).** Observed: 78975 (coupon) has Hidden ON and **Is Coupon OFF**; 69462 (Incremental) has Hidden ON. **Is Coupon is not used in any market** (confirmed); leave it off.
- **Off-sale dates by SKU type:** Limited Time and Ongoing SKUs use them; Incremental and Coupon SKUs do not (leave blank). For a brand-new Ongoing Open Stock SKU, leave them blank at build and add them after the SKU goes live (start = that day, expiry = a date far in the future).
- **Categories live on the Product Family**, not the SKU page.
- **Translations:** a SKU can carry a translation job field named `YYYYMMDD-SKU<number>-skutranslations` with a due date (observed on 78975 and 69462: due 2026-12-10 17:00). Translations may overwrite your edits when they load; re-check after the due date (section 11). The Smartling connector submits only Product Name and Description (Short) by default (Unit of Measure Title is optional), routes US en-US to es-US and Canada en-CA to fr-CA, and does not translate Mexico — from the CMS Smartling Connector project; `TODO: confirm`.

## 4. Product Family rules

Order of work for a SKU: **Family first** (when it is new), then the SKU page. When the SKU is saved inside "SKUs in Family", it links to the family automatically. A SKU can belong to only **one** family: remove it from the old family first (and save that family) before adding it to a new one.

**Family naming:** use the **Product Name**, including its requested trademark symbols, for a new family's internal name. The special formats apply only to Incremental and Coupon SKUs: Coupon = `cp-<SKU>-<Coupon Name>`, Incremental (checkout promo) = `cop-<SKU>-<Promo Name>`, including requested trademark symbols in the name portion. The family list and page header show the internal name entered at creation. Set each localized **Family Name** to the corresponding SKU Product Name, including its trademark symbols. **VIP SKUs:** the family's internal name is the SKU's product title, and the family goes **only in the VIP category** (its Default Category and Default Category URL too). `TODO: confirm` the VIP category name and ID.

**Family page fields** (observed on family 4403, NA): Family Categories (country-wide), Default Category, Default Category URL, Brand, Family URL, SKUs in Family, Break Family into Products for Search Results, New Customer Free, Free Product Category, Free Product Ranking, Shelf Style, Redirect FamilyId, Family Options (facets), then localized: Family Name, Family Description, Product Card Shop Override Message, Family Images, Product Stamps, Included Products.

**Shelf Style:** Default Shelf is normally already selected. Confirm it, and save if you change it. The only products that do not use Default Shelf are the energy drink SKUs.

**New family**
- Family Categories per the request. Default Category and Default Category URL: the campaign category (EU Black Week: **390 | Black Week**).
- Family Name = SKU Product Name. Family Description = same text as the SKU's Description (Short).
- SKUs in Family: add the SKU number (type it and press Enter).
- Hero image row (section 5) and the campaign stamp.

**Existing family from an earlier build**
- **Leave the existing categories**, **add the campaign category** to the list, and set **Default Category and Default Category URL** to it.
- Rename the family and update the description (also any percentage in the text), swap the stamp, fix the hero alt text.
- Fields not shown in the request (Brand, Break Family into Products, Shelf Style, Redirect FamilyId): leave as they are.

*Observed NA example, family 4403 (a Limited Time gift set):* categories 86 Extra Savings, 369 Beauty, 437 Featured This Month and 439 Monthly Specials; Default Category and Default Category URL both 369 Beauty; one SKU in the family (78940); Default Shelf; a hero image; stamp LIMITED TIME. `TODO: confirm` which categories NA requests list and how a request's category list maps to these.

**After Copy Family, overwrite the localized Family Name** in every non-base market: the copy keeps the base-market name. Verify the localized Family Name in each market after saving. The page header continues to show the internal name.

**Copy Family** (button at the top of the family page) copies a family to another market. It needs a change to be saved before it persists. Alternatively edit each market's family individually; categories, names and descriptions are stored per country/culture and each market needs its own save. (NA: a family is shared by the US and Canada — the product service returns the same family for `UnitedStates` and `Canada`. **Mexico uses the same family ID** when the same SKU is built for the US, Canada and Mexico (confirmed). Categories, names and descriptions are stored per country, so Mexico's page needs its own entries and its own save; until then the product service returns nothing for `Mexico` on that family, as observed for family 4403. Category IDs are shared across countries where the category exists in both, with localized names: observed ID 86 is "Extra Savings" in the US and "Ahorros adicionales" in Mexico, but other categories exist in only one country.)

## 5. Images and media

- **SKU page, Product Media Items:** Hero Image (sort 1) and Nutritional Facts (sort 2, usually the label). "Allow Multiple Hero Images" is typically on. Alt text = the product name for that market. A SKU may also have Glamour images (observed on 78940: one Glamour and one Hero).
- **File naming:** hero `global/products/<sku>h-01-<culture>.png` (EU: `…h-01-engb.png`, one shared hero across markets; NA observed: `global/products/78975h-01-enus.png`, `…/69462h-01-enus.png`, `…/78940h-02-enus.png`). Per-market labels (EU): `global/products/260_nlNl.gif` (`enGb`, `nlNl`, `deDe`, `plPl`, `ltLt`; IE uses the `engb` files). `h-02` to `h-09` are additional hero/glamour pictures; a trailing `_code` with no `h-N` is a label (from the content-qa-tester project).
- Use the **Nutritional Facts** media type for label images.
- **Bundle labels in the US, Canada, and Mexico:** if the pack can contain different SKUs, leave Nutritional Facts media empty on the bundle SKU. The **Smart Ingredient** links at the bottom of the product detail page take customers to the individual SKUs, where they can read each label. If a multipack contains only copies of the same item, add that item's label to the multipack SKU as Nutritional Facts.
- **Bundle labels in Europe:** add the component label images to the bundle SKU as Nutritional Facts, including when the pack contains different SKUs.
- **NA images:** every US SKU going live needs an image. **Mexico** may use the es-US image or its own, SKU by SKU (confirmed; the files Design supplies decide). **Canada uses the US image** unless the packaging is Canada-specific, in which case a Canada image is supplied (observed 78975: the US page has the hero image; the Canada page has no media row). An image added for a culture and SKU defaults to the US image. When images are supplied for every culture (for example a limited-time offer with a different banner per language), add each culture's image separately.
- **Family images:** a single Hero Image row, sort 1, same hero path, alt text = the family name.
- **Alt text on an existing Family image row does not save when edited in place.** Delete the image row, click Add Image (the alt text auto-fills from the family name), re-enter the image path, save, and reload to verify.
- **Design provides the images.** The image note in the request is only a reference for what to build, not the file to use. Do not invent file names; if the request says "US image of 2x 146", confirm which files exist. Where you do upload one, use Upload New Media Item (camera icon, choose file, Open, Add).
- **Hidden SKUs (Incrementals, Coupons)** still have a hero image on the SKU and the family, even though no product page is shown (observed 78975, 69462).

## 6. Facets and refiners

- Look up facets and refiners by name in each country, then verify the IDs in that country's catalog. For **Pet Care** under **Product Store Master-Category**, use the lowest available **Pet Care** refiner ID when the name appears more than once. The US facet lists **308** and **2737**, so select **308**. The Canadian facet lists **471**.
- Names used: Brand, Category, Product Type, Collection, Health Interest, Dietary Need, Age/Gender Specific, Form, Application, Aroma, Fragrance. The CMS shows them as `<id> - Product Store Master-<name>` with a refiner count (observed 78940: Category, Brand, Product Type and one campaign facet, one refiner each).
- **Duplicate look-alike facets exist** (for example Product Type 219 vs 1761; Dietary Need 214 vs 1763). Check which one the market's existing SKUs use.
- On existing SKUs the facets are usually already correct; check them against the request rather than re-adding.
- **If the request does not say which facets and refiners to use:** for a **bundle or limited-time SKU**, open its component SKUs in the CMS and use their facets and refiners; for a **brand-new ongoing SKU**, use judgement. Every SKU should have at least **Product Type, Category, Brand**.
- **Facets and refiners usually need a manual build** (confirmed). The team sets them up in English and has them translated.
- **Hidden SKUs (Incrementals, Coupons) have no facets** (observed 69462, 78975).
- **Add Facet** dialog drops the first text typed. Click the Select Facet field twice before typing.
- Some markets lack a refiner (for example LT's Age/Gender facet has only Men and Women). Skip it and note it.

### Creating refiners for a shared facet

1. Open [Facets & Refiners Management](https://ctuscms.melaleuca.net/FacetsRefinersManagement) and select the country. On the **Facets** tab, find the existing facet and check its current refiner associations and localized descriptions. For the Bandanas, reuse **Family Logo-Size**. Its English label is **Size**.
2. On the **Refiners** tab, search for the intended internal description to check for an existing record. Choose **Create New Refiner**. Enter the unique **Internal Description** in Step 1 and the shopper-facing **Localized Descriptions** in Step 3. **Step 2 (Facets & Sort Orders)** is optional. Save with **Create Refiner** and record the assigned ID.
3. Return to the **Facets** tab and select the shared facet. Use **Add Refiners** to associate the new records, then **Save Changes**. For the Bandanas, add Small and Large after the existing apparel refiners to preserve their order. If the picker cannot find a newly created record, open the management page in a fresh browser tab and check the country again. Reopen the facet after saving and verify both associations.

For a new facet, use **Create New Facet** on the **Facets** tab. Enter the internal description in Step 1 and the shopper labels in Step 3. You can save the facet before creating its refiners, then link them using **Add Refiners**. Use a product-specific internal name and short shopper labels, as in **Family Coco & Lala Soft Chews - Variety**.

**Bandana records created and verified in CMS.** The full internal descriptions are **Family Logo Size-Bandana Small** and **Family Logo Size-Bandana Large**. The shopper labels are **Small** and **Large** in English, **Pequeña** and **Grande** in US Spanish, and **Petit** and **Grand** in Canadian French.

| Market | Family Logo-Size facet ID | Bandana Small refiner ID | Bandana Large refiner ID |
|---|---:|---:|---:|
| United States | 752 | 7072 | 7073 |
| Canada | 753 | 7070 | 7071 |

### Configuring a size selector for SKUs in one family

1. On each size SKU, open **Facets & Refiners** for the country and add the shared facet with only the refiner for that SKU's size. Choose **Add** in the dialog, then **Save Changes** on the SKU page. Expand the saved facet to verify its one refiner.
2. In **Product Families**, confirm that all size SKUs are listed in **SKUs in Family**. Keep the shared family name without the size suffix and use the size-specific product name on each SKU.
3. Reload the family page after saving the SKU facets. On the Bandana family, **Family Options** appeared after that reload. In the same country, choose **Add Facet** and select the shared facet. Leave **Is Filter** unchecked and set **Selection Control** to **Option** for both **Product Details Page** and **Shelf**.
4. Use **Add Refiner** once per size. For the Bandanas, the menu offered the two refiners assigned to the family’s SKUs. Add Small first and Large second, then expand the facet with its chevron and confirm **Small = 1** and **Large = 2**. The family's order is independent of the shared facet's order in Management. Click **Save Changes** and reopen the family to verify the saved facet, both refiners, and both display controls. When the header says **No Selectable Facets** and the configured facet appears below it, the family has used all available facets.
5. Repeat the SKU assignments and family setup for each applicable country. After the configuration is available on the storefront, select each size and verify the product detail page shows the corresponding SKU.

**Bandana example verified in CMS:** [Family **4471 — Coco & Lala™ Pet Bandana**](https://ctuscms.melaleuca.net/ProductFamily/4471) has SKU **11560** for Small and SKU **11561** for Large. The US and Canadian family options both use the country-specific refiners above, with **Option** on the product detail page and shelf. Storefront verification is pending.

**Verified reference:** US SKU **11378** (Ladies Momentum Polo: Small) has facet **752** with the apparel **Small** refiner **4008**. Family **4245** contains SKUs **11378–11382** and offers **Small, Medium, Large, XL, 2 XL** in that order. On the live page, selecting **Large** switched the item from **11378** to **11380**. [Ladies Momentum Polo product page](https://www.melaleuca.com/productstore/logo-gear/ladies-momentum-polo11378)

### Assigning one facet and refiner to a SKU list

1. In **Facets & Refiners Management**, select the country and check that the refiner is associated with the desired facet. Open **Bulk Product Assignment**, choose **Enter a Sku List**, paste the comma-separated SKUs, and click **Submit**.
2. In **Assign** mode, select the active facet and refiner for that country. Click **Proceed to Confirmation** and compare the listed SKUs and both IDs to the intended assignment. Click **Apply Facet Refiner to Skus** and check for **Bulk SKU Facet Refiner saved successfully**.
3. Repeat for the other country. Verify the saved assignment on the SKU pages or in the refiner's **Associated Products** table.

The following assignments were verified for SKUs **11559, 11560, 11561, 60291, 60292, 60293, 63086, 63908, and 64300** in both markets.

| Facet and refiner | US facet / refiner IDs | Canada facet / refiner IDs |
|---|---:|---:|
| Product Store Master-Brand → Coco & Lala | 342 / 7078 | 353 / 7079 |
| Product Store Master-Category → Pet Care | 347 / 308 | 354 / 471 |

### Configuring choices for an FSKU bundle

1. Assign the family facet and the matching refiner to each selectable single SKU. Assign the same facet with all eligible refiners to the bundle SKU. Use the pack's actual choices. For example, the Complete Pet Wellness Bundle includes both Soft Chews as fixed items and offers a choice of Bandana size.
2. On the bundle's product family page, open **FSkus Options** and expand the entry for the bundle SKU and its FSKU. The Shakeables reference has the same facet and eligible refiners here, with **Is Filter** unchecked and **Selection Control** set to **Image** for **Product Details Page** and **Shelf**. The family rows set the choice order and reference each corresponding single SKU's hero image, with localized alt and hover text.
3. Once the configuration is available on the storefront, verify each choice and any supported combination. For a mix-and-match 2-pack, check two of the same variety and one of each.

**Verified reference in the US CMS.** **63981 — Koala Pals™ Shakeables 2-Pack** uses **Family Shakeables - Flavor** (**1229**) with Rich Milk Chocolate (**5900**), Smooth Strawberry (**5903**), and Cookies & Cream (**6714**). Single SKU **60123** uses only **5900** on that facet. The bundle family lists the three choices in that order under **FSkus Options → F2294**. [Shakeables 2-Pack family](https://ctuscms.melaleuca.net/ProductFamily/3606)

**Coco & Lala SKU assignments verified in CMS.** The Soft Chews facet is **Family Coco & Lala Soft Chews - Variety**. Its shopper labels are **Variety**, **Variedad**, and **Variété**. Single SKU **60291** uses Gut Health, and **60292** uses Hip & Joint. Soft Chews 2-Pack **63908** has both refiners. Complete Pet Wellness Bundle **64300** has both Bandana size refiners from the Family Logo-Size table above. The family **FSkus Options** setup for **63908** and **64300** is pending.

| Market | Soft Chews Variety facet ID | Gut Health refiner ID | Hip & Joint refiner ID |
|---|---:|---:|---:|
| United States | 1531 | 7074 | 7075 |
| Canada | 1532 | 7076 | 7077 |

The temporary US Spanish labels for the refiners are **Salud intestinal** and **Cadera y articulaciones**. The temporary Canadian French labels are **Santé intestinale** and **Hanches et articulations**.

## 7. Building a market that has no data yet

A market with no localized data has a blank source culture and saving fails with "Invalid culture(s)". Start from the **base culture**: **United Kingdom (en-GB) for Europe**, **United States (en-US) for North America**.
1. Open the SKU on the base page, in Localized Product Information choose Destination = the market and click **COPY**.
2. The page switches to that market with the base text staged. Edit names, descriptions, off-sale title, Unit of Measure title, Pack Savings, media suffix and alt text. Keep Analytics Tracking Name in English. Save.
3. **Reload the market page** after saving, otherwise the stamp list says "no available stamps for this culture". Then add dates, recommended products, stamp, facets, and save again.
4. NA: for a SKU with no data, fill Product Name and Description (Short) with placeholder text first, save, and reload so you can save the rest. Re-add facets and refiners per country (IDs differ).

## 8. Existing SKUs (already built in an earlier campaign)

Most SKUs already exist with last campaign's data. Do not rebuild; **overwrite what differs**:
1. Off-sale toggle off, dates set to the campaign dates.
2. Product Name and Product Option Name per the request (the form may reorder words).
3. Description (Short): check any percentage ("Save 25%" vs "Save 20%").
4. Pack Savings, Unit of Measure.
5. Alt texts on media rows, stamp swap.
6. Facets: check against the request.
7. Family: categories, default category, name, description, image alt text (delete and re-add), stamp.

## 9. Per-SKU workflow (checklist)

1. Read the request; write the values into a scratch file (a table per market).
2. Set the Software System and Country. Open the SKU. Check what exists: family, recommended products, dates, localized fields, media, facets.
3. Country-Wide: flags (Hidden only for Incremental, Coupon, VIP), off-sale toggle and dates, recommended products.
4. Localized: unit title and value, names, descriptions, off-sale title, Pack Savings, Tips & Tricks (coupons), media alt text, stamp.
5. Facets check. **Save.** Look for the toast "Product content updated successfully" (and the Save button going grey).
6. Family: categories, defaults, name, description, image row, stamp. **Save.** Look for "Family Saved".
7. Repeat per market. Each market is a separate save.
8. **Verify by reloading** the SKU and the family and reading the values back.
9. Record the result in the tracker (SKU, markets, family ID, anything skipped).

## 10. Operating the CMS (browser pitfalls, for any tool)

- **Start in the right place.** Use the correct browser session, set the Software System (Europe or NorthAmerica) and pick the right **Country** before editing.
- **Element identifiers change on every page load.** Re-locate fields after each navigation or country change.
- **Sections collapse unexpectedly.** Use "Expand all", and confirm a section is expanded before typing into it.
- **Typing into fields.** Setting a value with a form-fill command works for text fields and textareas. For date fields and image alt-text inputs, select the whole field and type the value. After typing, tab away or click elsewhere so the field commits.
- **Date fields.** Page layout shifts between pages. If you click by position, confirm with a screenshot first; otherwise the second date can land in the internal-notes textarea.
- **Toggles.** Click, then check the state. A click sometimes does nothing; retry and verify.
- **Do not trust scripted value changes alone.** Setting an input's value from JavaScript can show in the field while the app's own data does not update. Real typing, or your tool's form-fill command, updates the app. (Reading values with a script is fine.)
- **Non-English characters.** Enter the exact characters from the request (é, ü, ł, ę, č, ū, ñ). Re-read the saved value and compare it with the request.
- **Dropdowns (country, stamp, categories).** Open the dropdown, locate the option, then select it. Option lists differ per market.
- **Layout shifts after any change.** Take a screenshot before clicking by position.
- **Never click the bin icons** in the Product Families list; they delete families.
- **Verify, do not assume.** After Save, reload the page and read the values back. Several edits (family image alt text, recommended sort order) looked saved but were not.

## 11. Known quirks and open questions

- Some SKUs carry a **translation job** (a name like `YYYYMMDD-SKU78975-skutranslations` and a due date). Translations may overwrite your edits when they load; re-check after the due date.
- The family page header shows the **internal name** entered at creation. Edit the localized **Family Name** in the localized fields for each market.
- Channel and kit-type **Details dates** (Web/CallCenter availability, kit type) are managed outside this CMS page. A readiness check may flag these; they are fixed in that other system.
- Legacy fields (legacy Detail Description, legacy product name, legacy Unit of Measure) are separate from the new-site fields. This guide covers the new-site fields, except **Tips & Tricks**, the legacy field used for coupon codes, and **Analytics Tracking Name**.
- Form categories such as "Supplements > All Products" are often not added when the family already carries equivalent categories; confirm with the requester.
- Open: the manual build of facets and configurable options; kit (BOM) entry; the VIP category, stamp name and off-sale details; how a request's stamp wording maps to the CMS stamp; whether a hidden SKU's family carries a stamp (the product service shows none for the coupon and Incremental families).

## 12. What to report back to the requester

- Which SKUs and markets are done and verified (reload-confirmed), with the family ID.
- Anything skipped or assumed: missing images, facets not present in a market, SKUs missing in a market, category differences from the request.
- Old values you overwrote that looked intentional.
- Open items that depend on someone else (images, translations, channel and kit-type dates).

## 13. SKU types

| Type | Hidden | Off-sale dates | Family naming | Pack Savings | Item Off-Sale Title | Stamp | Facets |
|------|--------|----------------|---------------|--------------|---------------------|-------|--------|
| Open Stock (ongoing) | Off, unless going live at a special event | Blank at build; add after go-live | Product name, including requested trademarks | Only if it is a savings bundle | Title only: localized "Temporarily Unavailable", no Message | Per the request | At least Product Type, Category, Brand |
| Limited Time | Off | Used | Product name, including requested trademarks | Per request (observed 78940: 10) | Title and Message (observed 44113, 78940: "Sold Out" / "This product was a Limited Time item.") | LIMITED TIME (observed) | Product Type, Category, Brand + campaign facet |
| Incremental (checkout promo) | **On** | Not used | `cop-<SKU>-<Promo Name>` | Blank (the amount is in the title) | Blank | SPECIAL OFFER (observed 69462) | None |
| Coupon | **On** (Is Coupon not used) | Not used | `cp-<SKU>-<Coupon Name>` | Filled in per market (observed 78975: US 2.5, CA 4.5) | Blank | COUPON (observed 78975) | None |
| VIP (EU) | **On** (no detail page) | `TODO: confirm` | The SKU's product title as the family's internal name | Per market (UK, the EU group and Poland each have their own) | `TODO: confirm` | VIP | `TODO: confirm` |

A SKU going live at a special event (launch, convention) is also Hidden until go-live.

**Incrementals and Coupons, field by field** (observed on 69462 and 78975; hidden promo SKUs):
- Hidden ON. All other flags off (including Is Coupon).
- Unit of Measure value from the request and title per section 3 (observed: `2 products` and `1 product`).
- Analytics Tracking Name = the US English title in every market. Product Name = Product Option Name = the localized title, which usually states the saving ("Save $4.50 on …"; Canada's amount differs from the US one).
- Description (Short) and Detail Description both hold the product's description text. The request's short description is "never shown", but the CMS record has one.
- Description (Long), Item Off-Sale Title and Message, Keywords, recommended products, accessories: empty.
- **Coupons only:** Pack Savings = the market's savings amount (Pack Savings Percent empty), and **Tips & Tricks = the 6-character coupon code**, the same in every culture (observed `SEIBLT` in US and Canada).
- Hero image on the SKU (US; Canada reuses it) and on the family; stamp as above; no facets.
- Family named `cp-`/`cop-` + SKU + name, with the stamp and the hero image.

**VIP SKUs (EU only; not used in North America)** (confirmed):
- Hidden, so there is no product detail page; the SKU still carries a **VIP stamp** (one stamp per SKU).
- **Short description:** requesters usually provide one. If the request has none, use the **product title** as the Description (Short) (the CMS requires it to save). No long description is needed.
- **Mini Title is not used.**
- **Family:** the internal name is the SKU's product title, and the family goes **only in the VIP category**.
- **Pack Savings** per market where the request gives one (UK, the EU group and Poland each have their own).
- `TODO: confirm` off-sale dates and Item Off-Sale Title, facets, and the exact name of the VIP stamp in the EU stamp list.

**Launch SKUs (very special circumstances).** A new product that goes live on a launch date is held back in the CMS until the day, so it cannot go live early. These extra measures apply only to launch SKUs, in North America (US and Canada) (confirmed):
- **SKU page: Hidden is ON** (like a coupon) **and the Force Product Detail Page Flag is ON.** The Force flag lets a hidden SKU still generate its detail page item in Sitecore after a push, so the page is ready when the SKU is unhidden.
- **Family page: only the "Hidden Event" category** (in the US it is category **415 | Hidden Event**; type "Hidden" in the Family Categories box to find it). It is the only category on the family and is set as both the **Default Category** and the **Default Category URL**. Do not add the permanent categories yet.
- **Stamp:** the new-product stamp, **NEW!** (not "New").
- **Before launch** (not on launch day itself), swap the holds for the permanent setup: turn Hidden off, turn the Force Product Detail Page Flag off (`TODO: confirm` that it is turned off), and replace the Hidden Event category with the permanent categories, setting the real Default Category and Default Category URL.
- Anything the request does not say (Item Off-Sale wording, facets, recommended products, media not yet supplied) is left blank until it is confirmed.

See section 6 for shared-family size selectors and the Shakeables example of **FSkus Options**. `TODO: verify` how the request's BOM and product quantity map to the FSKU choices.

## 14. Work around the SKU build (separate tasks)

- **Validation before build:** the SKU Validation dashboard shows, for a list of SKUs, whether they have valid web sales channels, price and points. Compass Admin (Tools > Product Details) shows the same per SKU. A SKU is ready to build if it has valid sales channels and is live; confirm price and product points are set. If its channels are already live, check with the category department before changing anything. (The product service's `GlobalProductInformation` call returns the same availability, price and points per country.)
- **Category sort order:** newly built SKUs are added automatically at the bottom of the category sort order. Rearranging the Sort Order Family list (Product Category Management, https://ctuscms.melaleuca.net/ProductCategories) is a **separate task** done before go-live. It applies to Open Stock SKUs, not to Coupons or Promotions.
- **After the build:** the daily push brings the family into Sitecore. Build the product detail page and its Rich Text long description in **Sitecore**. Follow section 5 for CMS label media and the Smart Ingredient links used on North American product detail pages for bundles that can contain different SKUs.

## 15. North America and Mexico (details)

- Software System: **NorthAmerica**. Countries: United States, Canada, Mexico. Cultures: en-US, es-US, en-CA, fr-CA, es-MX.
- **Mexico (es-MX)** uses only the es-MX language (confirmed): its requests usually arrive already in Spanish, so copy the text as written. Follow the same build as the other cultures: copy the localized text from the base culture, edit the fields, re-add facets and refiners with Mexico's own IDs (the team sets facets up in English and has them translated), and build its family the same way. Mexico is not translated through Smartling. Requests for Mexico usually arrive as a separate file, even for a SKU also requested for the US and Canada; the SKU then keeps **one family ID** across the US, Canada and Mexico.
- **Mexico specifics (confirmed):** the **Analytics Tracking Name** (legacy, not customer facing) is the **English** title; images may be the es-US image or Mexico's own, SKU by SKU; the Item Off-Sale Title and Message follow the type rule in section 3 (Limited Time: both; ongoing: Title only), in Spanish; Pack Savings is Mexico's own amount (MXN).
- For a new family: Copy Family to Canada and save the Canada page. Edit the family per country and per language.
- **Worked example, read-only: SKU 69295 (Mexico) and Family 4373** (from the earlier guide). A limited-time promotional pricing bundle shown in a variety of categories, not tied to a specific event.
  - SKU page: no flags on; off-sale off with dates set; 12 recommended SKUs; unit "productos" / 2; Product Name = Product Option Name = "Conjunto para la rutina digestiva"; Pack Savings 79 (percent empty); Item Off-Sale Title "Agotado" and a filled-in Item Off-Sale Message; hero image only (`69295h-01-esmx.png`); stamp Limited Time.
  - Facets: the three Product Store Master facets only (Category, Brand, Product Type), two refiners each, taken from the bundle's components.
  - Family: Default Shelf; categories "Ahorros adicionales" (86, 88), "Botiquín" (317, 367) and "Alimentos saludables y bebidas" (368, also the default category and default URL); stamp Limited Time; name and description equal the SKU's.
  - On the website: the title is the Product Name, the size line comes from the unit, the red badge is the stamp, the short description sits under the title, "Ahorrar $79.00" is Pack Savings, and the breadcrumb and address use the family's default category. Prices and points come from another system.
- **Worked example, read-only: SKU 78940 (US) and Family 4403** (observed 2026-12-07). A Limited Time gift set: Hidden off; off-sale message off with conditional dates 2026-11-23 to 2026-12-25; unit "products" / 2; Product Name = Option Name = Analytics Tracking Name = "Sei Bella Vitamin C Defense and Repair Treatment Serum Gift Set"; Description (Short) = Detail Description; Item Off-Sale Title "Sold Out" and Message "This product was a Limited Time item."; Pack Savings 10; hero and glamour images; stamp LIMITED TIME; facets Category, Brand, Product Type and one campaign facet; family categories as in section 4.

## 16. Reference: CMS field names and where to read them back

The SKU page's "Jump to field…" list, in order: **Country-wide:** Product Categories, Product Families, Recommended Products, Upsell Packs, Accessories, Pack Savings Display, Customer Savings Pack, Hidden, Force Product Detail Page Flag, Standalone, Hide sku for unauthenticated users, Is Market Place Product, Is Coupon, Use Off-Sale Message, Conditional Off Sale Message Start Date / End Date / Notes (Internal), Redirect Sku, Original Price Member / Non-Member. **Localized:** Unit of Measure Title, Unit of Measure Value, Core Metrics Product Category ID, Analytics Tracking Name, Product Name, Product Mini Title, Enhanced Product Title, Product Option Name, LSD Option Name, LSD Module Display Name, Recommended Description, Detail Description, Description (Short), Description (Long), Mobile Description, Item Off-Sale Title, Item Off-Sale Message, Keywords, Pack Savings Percent, Pack Savings Total, Tips & Tricks, Pack Savings, Pack Savings Percent, Accessory Title, Weight, Limited Time Regular Member / Non-Member Price, Product Media Items, Stamps.

**The most complete readback is the content endpoint the CMS pages themselves call:** `GET /v1/products/<sku>/content` (same host and headers, no culture parameter). One call returns every country and language: `productNames`, `optionNames`, `analyticsTrackingNames`, `shortDescriptions`, `detailDescriptions`, `longDescriptions`, `miniTitles`, `itemOffSaleTitles`, `itemOffSaleMessages`, `tipsNTricks` (the coupon code), `packSavings`, `percentSavings`, `unitOfMeasures`, `mediaItemsCulture` (the SKU's pictures with their types: `ProductHeroImage`, `ProductGlamourImage`, `ProductNutritionalFactsImage`), `selectedStamps` and `selectedFacets` per country, and, under `legacyProductInformation`, `productImportTransitions` per country (`isHidden`, `forceProductDetailPageFlag`, `isCoupon`, `isOffSale`, the conditional off-sale dates) plus `recommendedProducts`. The product call below does **not** return the SKU's own pictures, so use the content endpoint for those. Its `associatedFamilyIds` is always empty: take the family id from `GET /v1/Products/FamilyIds/<sku>?country=<UnitedStates|Canada|Mexico>`, which answers `{ "<sku>": [id] }` (or `{}` when the SKU is in no family). The Content Admin dashboard's CMS check reads this endpoint.

Each field can also be read back through the product service (`GET /v1/Products/<sku>?culture=<en-US|es-US|en-CA|fr-CA|es-MX>&activeProductsOnly=false`, `GET /v1/Products/<sku>/Images`, `GET /v1/ProductFamilies/<id>?country=<UnitedStates|Canada|Mexico>`; header `SoftwareSystem: NorthAmerica`):

| CMS field | Product service field |
|-----------|-----------------------|
| Product Name | `productTitle` |
| Product Option Name | `productOptionName` |
| Analytics Tracking Name | `analyticsTrackingName` |
| Description (Short), Detail Description | `description`, `detailDescription` |
| Description (Long) | `longDescription` |
| Hidden | `isHidden` (reliable) |
| Pack Savings, Pack Savings Percent | `packSavings`, `percentSavings` |
| Unit of Measure Title / Value | `unitOfMeasure`, `unitOfMeasureValue` |
| Item Off-Sale Title / Message | `itemOffSaleTitle`, `itemOffSaleMessage` |
| Stamps | `stamps[].name` |
| Facets & Refiners | `facets[]` (`facetName`, `refinerName`) |
| Product Media Items | `mediaInfo` (`ProductHeroImage_*`, `ProductGlamourImage_*`, `ProductLabelImage_*`; paths relative to the image host) |
| Product Families | `productFamilyIds` |
| Family Name / Description, per culture | family `cultures[].name`, `.description` |
| Family Images | family `cultures[].images[]` |
| Family Categories | family `familyCategories` |
| Family internal name | family `internalName` |
| Tips & Tricks, Mini Title, Recommended Products, the SKU's pictures, Force Product Detail Page Flag, conditional off-sale dates | **not returned by the product call**: read them from the content endpoint above (do not rely on the product call's `startDate`, `endDate` or `isOffSaleFlag`, which are not reliable) |

Dates and availability (sales channels, price, points) are read from `GET /v1/Products/GlobalProductInformation?skus=<sku>&country=<country>`, not from the product call.

**Stamps (reference).** Choose from the CMS "Add SKU stamp" dropdown. The US list on 2026-12-07 was (note the two new-product entries; use **NEW!**, not "New"): New, SPECIAL OFFER, COUPON, THIS MONTH ONLY, SAVE 20%, NEW!, LIMITED TIME, HOLIDAY, SAVINGS PACK, BEST SELLER, LIMITED TIME FOR FIRST 2 MONTHS, Last Chance, WHILE SUPPLIES LAST, Travel Size, Season of Pure, Summer Sale, While Supplies Last-Clear, Black Friday, Flash Sale, Riverbend, SOLD OUT BUT THE SUPPORT CONTINUES, HSA & FSA Eligible Products, Doorbuster, Add-On. It has no "Limited Shelf Life" entry; `TODO: confirm` that name, and the Europe list (including VIP and Black Week). The list is per market, and a market with no localized data shows "no available stamps for this culture".

**Stamp names in the product service.** The NEW! stamp is reported as "NEW" on a SKU and as "NEW! " (with a trailing space) on a family. Compare stamps ignoring case, a trailing "!" and spaces.

## 17. Building in the CMS, step by step (North America, tested on SKU 60291, 2026-12-07)

A real build of a launch SKU (single product, US and Canada). Each step names what the CMS showed. The SKU already existed in the CMS as an empty shell, with no title, no family and no stamp.

1. **Set the Software System to NorthAmerica and the Country to United States.** After switching the Software System, click the SKU field again: the first search can be ignored. Search the SKU and click **Expand all**.
2. **Country-wide (US):** turn **Hidden** and **Force Product Detail Page Flag** on (launch SKU). Leave every other flag off. Leave the off-sale fields, recommended products and accessories blank unless the request gives them.
3. **Localized (en-US):** Unit of Measure Title and Value, Analytics Tracking Name (the English title), Product Name, Product Option Name and Description (Short). Description (Long) is left blank (it is optional). Use Tab after the last field so it commits.
4. **Stamp:** click ADD SKU STAMP and choose **NEW!** (not "New"). Then **Save Changes**. The toast reads "Product content updated successfully". Reload the SKU and read the values back.
5. **Family:** on the Product Families page, **ADD NEW FAMILY**, type the family name in the dialog and click Add. The family is created at once ("Product family created successfully") and its ID is shown. On the family page: Family Categories (filter the list, choose **415 | Hidden Event**), Default Category and Default Category URL (the same category), **SKUs in Family** (type the SKU and press Enter), expand **Localized Family Options** (it opens collapsed) and fill Family Name and Family Description (both required), add the stamp, leave Shelf Style on Default Shelf. **Save Changes** ("Family Saved").
6. **Canada, SKU page.** Do not start by typing into the Canada page: saving fails with an "Invalid culture(s)" error. On the **US** page, in Localized Product Information, open the **Destination** dropdown (arrow at its right), choose **Canada | en-CA** and click **COPY**. The page switches to Canada with the US text staged. **Save**, then reload the Canada page, turn on **Hidden** and **Force Product Detail Page Flag**, add the **NEW!** stamp, and **Save** again. The Destination list also holds the other languages: UnitedStates | es US, Canada | fr CA and Mexico | es-MX.
7. **Canada, family.** Open the US family, click **COPY FAMILY** (Canada is preselected) and **Confirm**. The Save button stays disabled: change a field (for example type a space in the Family Name and delete it), then **Save**. Check that the product service now returns the family for Canada.
8. **Verify:** read each page back after a reload, and with the product service (`/v1/Products/<sku>` and `/v1/ProductFamilies/<id>`). Spanish and French copy are not entered by hand; they come from the translation job. The CMS shows the translation job name (`YYYYMMDD-SKU<number>-skutranslations`) and a due date pre-filled on every SKU; nothing is submitted until the translation panel is used.

Left blank in this test because the request did not say: facets and refiners, Item Off-Sale wording, recommended products, Description (Long), and the SKU and family images (Design's files were not uploaded).

## Appendix: worked example values (260, EU only)

| | IE | NL | DE | PL | LT |
|--|----|----|----|----|----|
| Unit title | product | producten | Produkte | produkty | productai |
| Pack Savings | 12.60 EUR | 12.60 EUR | 12.60 EUR | 49.80 PLN | 12.60 EUR |
| Label image | 260_enGb.gif | 260_nlNl.gif | 260_deDe.gif | 260_plPl.gif | 260_ltLt.gif |

Common to all: off-sale OFF, dates 2026-11-23 to 2026-12-06, UoM value 2, hero `260h-01-engb.png`, stamp Black Week, family 390 added and set as default.
