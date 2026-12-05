# Local discovery (SEO / AI search): how it is built

Domain: `https://merepoints.com`. The website is a static export: every page is plain HTML written at build time and rebuilt on publish.

## 1. Database

| Table | Main fields | Relationships and indexing flags |
|---|---|---|
| `seo_cities` | slug, name, name_hi, state, state_hi, intro, active, sort, **nearby[]** | `nearby` picks cross-linked cities; empty = same state |
| `seo_areas` | id, city_slug, slug, name, active | belongs to a city |
| `categories` | code, name, seo_slug, shops_label | added: **cement, steel, glass** |
| `brands` | id, slug, name, categories[] | added: cement, steel and glass brands |
| `seo_listings` (shops) | name, city_slug, area_id, address, landmark, pincode, geo, phone, categories[], brand_ids[], services[], hours, status, shop_id, **verified_at**, **trade_types[]** (retail, wholesale) | only `published` rows reach the website; `shop_id` marks a Mere Points member |
| `trades` | slug, name, singular, schema_type, shop_category | 10 tradesperson types, each paired with a shop category |
| `pros` | slug, name, city, trade, localities, tasks, photos, status, verified_at, plan, private phone, optional user | public only when `approved` |
| `shop_endorsements`, `pro_leads` | recommendations by verified shops; website enquiries (kept 12 months) | |
| **`material_rates`** | city_slug, material (cement, plywood, paint, steel), brand, spec, unit, price_min, price_max, as_of, source | unique per city, material, brand, spec, unit, date; website shows the newest date |

Migrations: `api/migrations/018_seo_discovery.sql`, `019_pro_profiles.sql`.

## 2. Routes and rendering

| Route | Indexed when (otherwise `noindex, follow`) |
|---|---|
| `/{city}/` | 3+ verified shops |
| `/{city}/{category}-shops/` | 3+ verified shops |
| `/{city}/{brand}-dealers/` | 3+ verified dealers |
| `/{city}/cement-price-today/`, `plywood-price-list/`, `paint-price-list/`, `tmt-bar-price-today/` | rates 45 days old or newer **and** 3+ verified dealers |
| `/{city}/wholesale-markets/`, `/{city}/wholesale-{category}-market/` | 3+ verified wholesale shops |
| `/{state}/wholesale-{category}-dealers/` | 3+ verified wholesale shops |
| `/{city}/{category}-shops/{shop}/` | every published shop (under its main category) |
| `/{city}/{trade}/` | 3+ verified people; below that it is also left out of menus and links |
| `/{city}/{trade}/{person}/` | person is Verified and the profile has a description, jobs or photos |
| `/cities/` | always: every city grouped by state, with `#state` jump links and a search box |
| `/{state}/` | English; built for states with a listed city; indexed with 800+ words and 3+ verified shops or contractors |
| `/{city}/` | a city appears once a shop or contractor in it is approved; indexed with 800+ words and 3+ verified; 6 cards, then Load more (all in the HTML) |
| `/list-free/` | always (`/expert/`, the sign-in, is never indexed) |
| `/brands/`, `/about/`, `/methodology/` | always |

- Category, brand, rate and shop-directory text is English; city, category, brand and shop pages also have Hindi under `/hi/`. Rates, wholesale and the new company pages are English only.
- Freshness is judged **at build time**. Publish at least monthly.
- Canonical: self-referencing, never includes query strings. Filter chips use `?area=`, `?brand=`, `?trade=`, `?service=` and only hide cards already in the HTML.
- Caching (`web/nginx.conf`): gzip; hashed assets one year; pages 5 minutes; JSON one hour.

## 3. Page blueprint

```
<header>  logo · Select City ▾ · Find Shops ▾ · Hire Contractors ▾ · Today's Rates ▾ (switch) · Top Brands ▾ · List Free
<main>
  <nav aria-label="Breadcrumb">  Home › City › Category or Trade › Profile
  <h1>
  <p>            two-sentence factual answer
  filter chips   Locality · Sells · Billing · Brands
  <ul><li><article>  shop card: name, Verified, address + landmark + PIN, hours, brands, retail/wholesale, call, WhatsApp
  (rate pages)   "Last Updated" · <table><thead><th> Brand, Grade/Spec, Unit, Price · source · dealers
  local summary · related categories · top brands · FAQ
<footer>  Popular cities · Popular searches · Today's rate guides · Company & supply
```

JSON-LD is written into the HTML at build time: `BreadcrumbList`, `ItemList` with a business record per shop (address, geo, phone, brands), `FAQPage`, and `Dataset` on rate pages.

Example (shortened):

```json
{"@context":"https://schema.org","@type":"ItemList","name":"Hardware shops in Jaipur",
 "itemListElement":[{"@type":"ListItem","position":1,"item":{"@type":"HardwareStore","name":"…",
   "address":{"@type":"PostalAddress","streetAddress":"…","addressLocality":"Jaipur","addressRegion":"Rajasthan","postalCode":"302004","addressCountry":"IN"}}}]}
```

## 4. Crawler files

- `/robots.txt`: allows everyone, names the AI crawlers, blocks `/admin/` and `/merchant/`.
- `/sitemap-index.xml` → `sitemap-cities`, `-categories`, `-rates`, `-brands`, `-shops`, `-services`, `-pros`. Only indexable pages are listed.
- `/llms.txt`, `/llms-full.txt`.
- `/api/public/v1/{city}/{category}-shops.json`.

## Pros

- Added by Super Admin (one by one or CSV) or by the person at `/expert/`; public after approval. Approved is not Verified.
- Free: 2 photos, 3 jobs without prices. Pro (granted by admin, free at launch): 6 photos, all jobs with prices, listed first as "Promoted", sees own enquiries.
- Every profile ends with two link blocks: up to 4 other verified profiles (shops or people, rotating, same locality first) and a link to the paired shop category or trade.
- A person's own number is never published: every page shows Mere Points 9664403568 and a name-and-number form.
- Before this goes live: real SMS with `OTP_DEV_ECHO` off, and `POST /auth/google/link` must require an OTP.

## Monthly routine

1. Super Admin → Shop pages (SEO) → **Material rates**: upload the CSV (`city, material, brand, spec, unit, price_min, price_max, date, source`).
2. Tick **Verified** on checked shops; set Retail / Wholesale.
3. Publish the website. On local staging: `merepoints-staging/publish.ps1`.

## Not built yet

- **Publishing on the live server.** The Publish button still calls a GitHub AWS workflow the EC2 server does not use.
- "Open Now" filter and `openingHoursSpecification` (hours are free text).
- CDN, Brotli and crawler rate limiting (server settings).
- Lighthouse mobile score has not been measured. Google Tag Manager and the Meta pixel will affect it.
- JSON-LD sits in the page body, which Google accepts.
- Some titles are longer than 60 characters for long category names.
- The mobile app has not been tested with the new categories.
- Support e-mail addresses and the SMS text still say `merepoints.in`.
