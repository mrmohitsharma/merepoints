/**
 * Data for the public shop pages, fetched once at build time from the API (GET /public/seo/export).
 * The website is a static export: every city / category / area / brand / shop page is written out as HTML
 * when the site is built (Super Admin → SEO → Publish runs the build).
 *
 * If the API can't be reached the build gets an empty library (CI builds without an API), except when
 * SEO_REQUIRED=1 (the deploy build): then it fails, so a deploy never wipes the published pages.
 */
import fs from 'node:fs';
import { MATERIALS, TOP_BRANDS, type MaterialKey } from './seo-nav';

export type Lang = 'en' | 'hi';

export interface SeoCity { slug: string; name: string; nameHi: string; state: string; stateHi: string; intro: string | null; introHi: string | null; tier?: 1 | 2 }
export interface SeoRate { city: string; material: MaterialKey; brand: string; spec: string; unit: string; min: number; max: number; date: string; source: string | null }
export interface SeoArea { id: number; city: string; slug: string; name: string; nameHi: string }
export interface SeoCategory { code: string; slug: string; name: string; nameHi: string; label: string; labelHi: string }
export interface SeoBrand { id: number; slug: string; name: string; categories: string[] }
export interface SeoReview { who: string; rating: number; body: string; date: string }
export interface SeoListing {
  slug: string; name: string; nameHi: string | null; city: string; area: string | null;
  address: string; landmark: string | null; pincode: string | null; lat: number | null; lng: number | null; phone: string | null;
  categories: string[]; brands: string[]; services: string[]; hours: string | null; bio: string | null; bioHi: string | null;
  photos: string[]; googlePlaceId: string | null; googleMapsUrl: string | null; sinceYear: number | null;
  member: { rewardPercentMin: number | null; rewardPercentMax: number | null; customers: number } | null;
  rating: { value: number; count: number } | null; reviews: SeoReview[]; updatedAt: string;
  verified?: boolean; trade?: string[];
}
export interface PageText { intro: string | null; introHi: string | null; faq: { q: string; a: string; qHi?: string; aHi?: string }[] }
export interface SeoData {
  generatedAt: string; contactPhone: string;
  services: Record<string, { en: string; hi: string }>;
  cities: SeoCity[]; areas: SeoArea[]; categories: SeoCategory[]; brands: SeoBrand[];
  texts: Record<string, PageText>; listings: SeoListing[]; rates?: SeoRate[]; ratesEnabled?: boolean;
}

const EMPTY: SeoData = { generatedAt: new Date(0).toISOString(), contactPhone: '', services: {}, cities: [], areas: [], categories: [], brands: [], texts: {}, listings: [] };

let cache: Promise<SeoData> | null = null;

async function load(): Promise<SeoData> {
  const file = process.env.SEO_DATA_FILE;
  if (file) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const base = (process.env.SEO_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/$/, '');
  const required = process.env.SEO_REQUIRED === '1';
  if (!base) {
    if (required) throw new Error('SEO_REQUIRED=1 but no NEXT_PUBLIC_API_URL / SEO_API_URL to fetch shop pages from');
    return EMPTY;
  }
  try {
    const res = await fetch(`${base}/public/seo/export`, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as SeoData;
  } catch (e) {
    if (required) throw new Error(`Could not load shop pages from ${base}: ${(e as Error).message}`);
    console.warn(`[seo] no shop data (${(e as Error).message}); building without shop pages`);
    return EMPTY;
  }
}

export function getSeoData(): Promise<SeoData> {
  if (!cache) cache = load();
  return cache;
}

// ---------------------------------------------------------------- rules
/** Pages listing fewer verified shops than this are built but kept out of Google (noindex) and the sitemap. */
export const MIN_SHOPS_TO_INDEX = 3;
/** Tier-1 metros only: an area page needs this many verified shops. */
export const MIN_SHOPS_FOR_AREA = 8;
/** Rates are uploaded monthly; older than this and the rate page leaves Google until the next upload. */
export const RATE_FRESH_DAYS = 45;
export const SITE = 'https://merepoints.com';
export const verifiedCount = (list: SeoListing[]) => list.filter((l) => l.verified).length;
export const thin = (list: SeoListing[]) => verifiedCount(list) < MIN_SHOPS_TO_INDEX;
export const slugOf = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** "plywood-shops" → "plywood", used in wholesale page links. */
export const catWord = (catSlug: string) => catSlug.replace(/-shops$/, '');
/** Placeholder route param when there is no data yet (static export needs at least one page per route). */
export const NONE = '_';

// ---------------------------------------------------------------- URLs (always with trailing slash)
const pre = (lang: Lang) => (lang === 'hi' ? '/hi' : '');
export const urls = {
  explore: (lang: Lang) => `${pre(lang)}/explore/`,
  city: (lang: Lang, city: string) => `${pre(lang)}/${city}/`,
  cityCat: (lang: Lang, city: string, cat: string) => `${pre(lang)}/${city}/${cat}/`,
  areaCat: (lang: Lang, city: string, area: string, cat: string) => `${pre(lang)}/${city}/${area}/${cat}/`,
  brand: (lang: Lang, city: string, brand: string) => `${pre(lang)}/${city}/${brand}-dealers/`,
  // English only
  rate: (city: string, seg: string) => `/${city}/${seg}/`,
  wholesale: (city: string) => `/${city}/wholesale-markets/`,
  wholesaleCat: (city: string, cat: string) => `/${city}/wholesale-${catWord(cat)}-market/`,
  stateWholesale: (state: string, cat: string) => `/${state}/wholesale-${catWord(cat)}-dealers/`,
  brands: () => '/brands/',
  shop: (lang: Lang, city: string, slug: string) => `${pre(lang)}/shop/${city}/${slug}/`,
};
/** Same page in the other language. */
export const otherLang = (lang: Lang, path: string) => (lang === 'hi' ? path.replace(/^\/hi/, '') || '/' : `/hi${path}`);

// ---------------------------------------------------------------- lookups
export class Library {
  constructor(public d: SeoData) {}
  city(slug: string) { return this.d.cities.find((c) => c.slug === slug); }
  area(city: string, slug: string) { return this.d.areas.find((a) => a.city === city && a.slug === slug); }
  catBySlug(slug: string) { return this.d.categories.find((c) => c.slug === slug); }
  catByCode(code: string) { return this.d.categories.find((c) => c.code === code); }
  brand(slug: string) { return this.d.brands.find((b) => b.slug === slug); }
  listing(city: string, slug: string) { return this.d.listings.find((l) => l.city === city && l.slug === slug); }
  inCity(city: string) { return this.d.listings.filter((l) => l.city === city); }
  inCityCat(city: string, code: string) { return this.inCity(city).filter((l) => l.categories.includes(code)); }
  inArea(city: string, area: string) { return this.inCity(city).filter((l) => l.area === area); }
  inAreaCat(city: string, area: string, code: string) { return this.inArea(city, area).filter((l) => l.categories.includes(code)); }
  wholesale(city: string, code?: string) { return this.inCity(city).filter((l) => l.trade?.includes('wholesale') && (!code || l.categories.includes(code))); }
  inState(state: string, code: string) {
    const cities = new Set(this.d.cities.filter((c) => slugOf(c.state) === state).map((c) => c.slug));
    return this.d.listings.filter((l) => cities.has(l.city) && l.categories.includes(code) && l.trade?.includes('wholesale'));
  }
  ratesFor(city: string, material: MaterialKey) { return (this.d.rates ?? []).filter((r) => r.city === city && r.material === material); }
  ratesFresh(city: string, material: MaterialKey) {
    const r = this.ratesFor(city, material);
    return r.length > 0 && Date.now() - Date.parse(r[0].date) <= RATE_FRESH_DAYS * 86400e3;
  }
  dealersFor(city: string, material: MaterialKey) { return this.inCityCat(city, MATERIALS.find((m) => m.key === material)!.cat); }
  rateIndexable(city: string, material: MaterialKey) { return this.ratesFresh(city, material) && !thin(this.dealersFor(city, material)); }
  /** Does the tier-1 area page for this category exist? */
  hasAreaCat(city: string, area: string, code: string) { return this.city(city)?.tier === 1 && verifiedCount(this.inAreaCat(city, area, code)) >= MIN_SHOPS_FOR_AREA; }
  withBrand(city: string, brand: string) { return this.inCity(city).filter((l) => l.brands.includes(brand)); }
  text(key: string): PageText | undefined { return this.d.texts[key]; }

  /** Categories with at least one shop in this list, most shops first. */
  catsOf(list: SeoListing[]) {
    return this.d.categories.map((c) => ({ c, n: list.filter((l) => l.categories.includes(c.code)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  }
  areasOf(city: string, list: SeoListing[]) {
    return this.d.areas.filter((a) => a.city === city).map((a) => ({ a, n: list.filter((l) => l.area === a.slug).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  }
  brandsOf(list: SeoListing[]) {
    return this.d.brands.map((b) => ({ b, n: list.filter((l) => l.brands.includes(b.slug)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  }
  servicesOf(list: SeoListing[]) {
    return Object.keys(this.d.services).map((k) => ({ k, n: list.filter((l) => l.services.includes(k)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  }
  /** Shops near this one (same area first, then same category in the city), for links at the bottom of a shop page. */
  related(l: SeoListing, n = 6) {
    const same = this.inCity(l.city).filter((x) => x.slug !== l.slug);
    const score = (x: SeoListing) => (x.area && x.area === l.area ? 2 : 0) + (x.categories.some((c) => l.categories.includes(c)) ? 1 : 0);
    return same.map((x) => ({ x, s: score(x) })).filter((y) => y.s > 0).sort((a, b) => b.s - a.s || a.x.name.localeCompare(b.x.name)).slice(0, n).map((y) => y.x);
  }

  // ---- which pages exist (built) and which go to Google
  // Every active city has its category, top-brand, rate and wholesale pages, so menu links never break; thin ones are noindex.
  cityPages() { return this.d.cities; }
  cityCatPages() {
    return this.cityPages().flatMap((c) => this.d.categories.map((cat) => ({ city: c.slug, cat: cat.slug, code: cat.code, n: this.inCityCat(c.slug, cat.code).length })));
  }
  areaCatPages() {
    return this.cityPages().filter((c) => c.tier === 1).flatMap((c) => this.areasOf(c.slug, this.inCity(c.slug)).flatMap(({ a }) =>
      this.catsOf(this.inArea(c.slug, a.slug)).filter(({ c: cat }) => this.hasAreaCat(c.slug, a.slug, cat.code))
        .map(({ c: cat, n }) => ({ city: c.slug, area: a.slug, cat: cat.slug, code: cat.code, n }))));
  }
  brandPages() {
    return this.cityPages().flatMap((c) => {
      const stocked = new Set(this.brandsOf(this.inCity(c.slug)).map(({ b }) => b.slug));
      return this.d.brands.filter((b) => stocked.has(b.slug) || TOP_BRANDS.some((t) => t.slug === b.slug))
        .map((b) => ({ city: c.slug, brand: b.slug, n: this.withBrand(c.slug, b.slug).length }));
    });
  }
  /** Super Admin switch (Settings): while off there are no rate pages, menus or links. */
  get ratesOn() { return this.d.ratesEnabled === true; }
  ratePages() { return !this.ratesOn ? [] : this.cityPages().flatMap((c) => MATERIALS.map((m) => ({ city: c.slug, seg: m.seg, key: m.key }))); }
  wholesaleCatPages() {
    return this.cityPages().flatMap((c) => this.d.categories.filter((cat) => this.wholesale(c.slug, cat.code).length > 0).map((cat) => ({ city: c.slug, cat: cat.slug, code: cat.code })));
  }
  stateWholesalePages() {
    return [...new Set(this.d.cities.map((c) => slugOf(c.state)))].flatMap((state) =>
      this.d.categories.filter((cat) => this.inState(state, cat.code).length > 0).map((cat) => ({ state, cat: cat.slug, code: cat.code })));
  }
}

export async function lib() { return new Library(await getSeoData()); }

export const pick = (lang: Lang, en: string | null | undefined, hi: string | null | undefined) => (lang === 'hi' ? hi || en || '' : en || '');
export const listingName = (lang: Lang, l: SeoListing) => pick(lang, l.name, l.nameHi);
