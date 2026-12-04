/**
 * Data for the public shop pages, fetched once at build time from the API (GET /public/seo/export).
 * The website is a static export: every city / category / area / brand / shop page is written out as HTML
 * when the site is built (Super Admin → SEO → Publish runs the build).
 *
 * If the API can't be reached the build gets an empty library (CI builds without an API), except when
 * SEO_REQUIRED=1 (the deploy build): then it fails, so a deploy never wipes the published pages.
 */
import fs from 'node:fs';

export type Lang = 'en' | 'hi';

export interface SeoCity { slug: string; name: string; nameHi: string; state: string; stateHi: string; intro: string | null; introHi: string | null }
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
}
export interface PageText { intro: string | null; introHi: string | null; faq: { q: string; a: string; qHi?: string; aHi?: string }[] }
export interface SeoData {
  generatedAt: string; contactPhone: string;
  services: Record<string, { en: string; hi: string }>;
  cities: SeoCity[]; areas: SeoArea[]; categories: SeoCategory[]; brands: SeoBrand[];
  texts: Record<string, PageText>; listings: SeoListing[];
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
/** Pages listing fewer shops than this are built but kept out of Google (noindex) and the sitemap. */
export const MIN_SHOPS_TO_INDEX = 3;
export const SITE = 'https://merepoints.in';
/** Placeholder route param when there is no data yet (static export needs at least one page per route). */
export const NONE = '_';

// ---------------------------------------------------------------- URLs (always with trailing slash)
const pre = (lang: Lang) => (lang === 'hi' ? '/hi' : '');
export const urls = {
  explore: (lang: Lang) => `${pre(lang)}/explore/`,
  city: (lang: Lang, city: string) => `${pre(lang)}/${city}/`,
  cityCat: (lang: Lang, city: string, cat: string) => `${pre(lang)}/${city}/${cat}/`,
  area: (lang: Lang, city: string, area: string) => `${pre(lang)}/${city}/${area}/`,
  areaCat: (lang: Lang, city: string, area: string, cat: string) => `${pre(lang)}/${city}/${area}/${cat}/`,
  brand: (lang: Lang, city: string, brand: string) => `${pre(lang)}/${city}/brands/${brand}/`,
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
  cityPages() { return this.d.cities.filter((c) => this.inCity(c.slug).length > 0); }
  cityCatPages() {
    return this.cityPages().flatMap((c) => this.catsOf(this.inCity(c.slug)).map(({ c: cat, n }) => ({ city: c.slug, cat: cat.slug, code: cat.code, n })));
  }
  areaPages() {
    return this.cityPages().flatMap((c) => this.areasOf(c.slug, this.inCity(c.slug)).map(({ a, n }) => ({ city: c.slug, area: a.slug, n })));
  }
  areaCatPages() {
    return this.areaPages().flatMap(({ city, area }) => this.catsOf(this.inArea(city, area)).map(({ c, n }) => ({ city, area, cat: c.slug, code: c.code, n })));
  }
  brandPages() {
    return this.cityPages().flatMap((c) => this.brandsOf(this.inCity(c.slug)).map(({ b, n }) => ({ city: c.slug, brand: b.slug, n })));
  }
}

export async function lib() { return new Library(await getSeoData()); }

export const pick = (lang: Lang, en: string | null | undefined, hi: string | null | undefined) => (lang === 'hi' ? hi || en || '' : en || '');
export const listingName = (lang: Lang, l: SeoListing) => pick(lang, l.name, l.nameHi);
