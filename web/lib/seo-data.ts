/**
 * Data for the public shop pages, fetched once at build time from the API (GET /public/seo/export).
 * The website is a static export: every city / category / area / brand / shop page is written out as HTML
 * when the site is built (Super Admin → SEO → Publish runs the build).
 *
 * If the API can't be reached the build gets an empty library (CI builds without an API), except when
 * SEO_REQUIRED=1 (the deploy build): then it fails, so a deploy never wipes the published pages.
 */
import { MIN_CONTENT_WORDS, MIN_LISTED_TO_INDEX, slugOf, wordCount } from './place-rules';
import fs from 'node:fs';
import { MATERIALS, TOP_BRANDS, type MaterialKey } from './seo-nav';

export type Lang = 'en' | 'hi';

export interface SeoCity { slug: string; name: string; nameHi: string; state: string; stateHi: string; intro: string | null; introHi: string | null; nearby?: string[]; tier?: 1 | 2 }
/** A kind of tradesperson with its own page per city. */
export interface SeoTrade { slug: string; name: string; singular: string; schema: string; shopCategory: string }
/** A person's public profile. Their own number is never part of the export. */
export interface SeoPro {
  slug: string; name: string; city: string; trade: string; trades: string[]; areas: string[]; experienceYears: number | null; about: string | null; startingRate: string | null;
  tasks: { name: string; price: string | null }[]; photos: { url: string; w: number; h: number }[]; verified: boolean; pro: boolean; updatedAt: string;
}
export interface SeoEndorsement { shop: string; pro: string; by: 'shop' | 'admin'; buys: boolean }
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
  verified?: boolean; trade?: string[]; mainCategory?: string;
}
export interface PageText { intro: string | null; introHi: string | null; faq: { q: string; a: string; qHi?: string; aHi?: string }[] }
export interface SeoData {
  generatedAt: string; contactPhone: string;
  services: Record<string, { en: string; hi: string }>;
  cities: SeoCity[]; areas: SeoArea[]; categories: SeoCategory[]; brands: SeoBrand[];
  texts: Record<string, PageText>; listings: SeoListing[]; rates?: SeoRate[]; ratesEnabled?: boolean;
  trades?: SeoTrade[]; pros?: SeoPro[]; endorsements?: SeoEndorsement[];
}

const EMPTY: SeoData = { generatedAt: new Date(0).toISOString(), contactPhone: '', services: {}, cities: [], areas: [], categories: [], brands: [], texts: {}, listings: [] };

let cache: Promise<SeoData> | null = null;

/** A short network blip during a build must not publish a site with no shop pages, so try a few times. */
async function fetchExport(base: string, tries = 4): Promise<SeoData> {
  try {
    const res = await fetch(`${base}/public/seo/export`, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as SeoData;
  } catch (e) {
    if (tries <= 1) throw e;
    await new Promise((r) => setTimeout(r, 3_000));
    return fetchExport(base, tries - 1);
  }
}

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
    return await fetchExport(base);
  } catch (e) {
    if (required) throw new Error(`Could not load shop pages from ${base}: ${(e as Error).message}`);
    console.warn(`[seo] no shop data (${(e as Error).message}); building without shop pages`);
    return EMPTY;
  }
}

function getSeoData(): Promise<SeoData> {
  if (!cache) cache = load();
  return cache;
}

// ---------------------------------------------------------------- rules
/** Pages listing fewer verified shops than this are built but kept out of Google (noindex) and the sitemap. */
export const MIN_SHOPS_TO_INDEX = 3;
/** Same rule for a city's trade page: fewer verified people than this and it is neither indexed nor linked. */
const MIN_PROS_TO_INDEX = 3;
/** Rates are uploaded monthly; older than this and the rate page leaves Google until the next upload. */
const RATE_FRESH_DAYS = 45;
export const SITE = 'https://merepoints.com';
/** A state or city page goes to Google only with this much written text and this many checked shops or contractors. */
export type SeoState = { slug: string; name: string; cities: SeoCity[]; hasPage: boolean };
export const verifiedCount = (list: SeoListing[]) => list.filter((l) => l.verified).length;
export const thin = (list: SeoListing[]) => verifiedCount(list) < MIN_SHOPS_TO_INDEX;
export { MIN_CONTENT_WORDS, MIN_LISTED_TO_INDEX, slugOf, wordCount };
/** "plywood-shops" → "plywood", used in wholesale page links. */
const catWord = (catSlug: string) => catSlug.replace(/-shops$/, '');
/** Placeholder route param when there is no data yet (static export needs at least one page per route). */
export const NONE = '_';

// ---------------------------------------------------------------- URLs (always with trailing slash)
const pre = (lang: Lang) => (lang === 'hi' ? '/hi' : '');
export const urls = {
  explore: (lang: Lang) => (lang === 'hi' ? '/hi/explore/' : '/cities/'),
  // English only
  state: (state: string) => `/${state}/`,
  city: (lang: Lang, city: string) => `${pre(lang)}/${city}/`,
  cityCat: (lang: Lang, city: string, cat: string) => `${pre(lang)}/${city}/${cat}/`,
  brand: (lang: Lang, city: string, brand: string) => `${pre(lang)}/${city}/${brand}-dealers/`,
  // English only
  rate: (city: string, seg: string) => `/${city}/${seg}/`,
  wholesale: (city: string) => `/${city}/wholesale-markets/`,
  wholesaleCat: (city: string, cat: string) => `/${city}/wholesale-${catWord(cat)}-market/`,
  stateWholesale: (state: string, cat: string) => `/${state}/wholesale-${catWord(cat)}-dealers/`,
  brands: () => '/brands/',
  shop: (lang: Lang, city: string, cat: string, slug: string) => `${pre(lang)}/${city}/${cat}/${slug}/`,
  // English only
  trade: (city: string, trade: string) => `/${city}/${trade}/`,
  pro: (city: string, trade: string, slug: string) => `/${city}/${trade}/${slug}/`,
};
/** Same page in the other language. */
export const otherLang = (lang: Lang, path: string) => {
  // The two directories have different addresses: All Cities (English) and the Hindi shop directory.
  if (path === '/hi/explore/') return '/cities/';
  if (path === '/cities/') return '/hi/explore/';
  return lang === 'hi' ? path.replace(/^\/hi/, '') || '/' : `/hi${path}`;
};

/**
 * Up to four others to link from a profile. Everyone sits in one fixed circle and links to those after them,
 * so every profile, including a newly added one, is linked from others. Two come from the whole city
 * (which guarantees that), the rest from the same locality where possible.
 */
function loop<T extends { slug: string }>(pool: T[], self: T, near: (x: T) => boolean, n = 4): T[] {
  const after = (list: T[]) => {
    const others = list.filter((x) => x.slug !== self.slug).sort((a, b) => a.slug.localeCompare(b.slug));
    const i = others.findIndex((x) => x.slug > self.slug);
    return i < 0 ? others : [...others.slice(i), ...others.slice(0, i)];
  };
  const all = after(pool);
  const picked = [...new Set([...all.slice(0, 2), ...after(pool.filter(near)), ...all])].slice(0, n);
  return picked.sort((a, b) => Number(near(b)) - Number(near(a)));
}

// ---------------------------------------------------------------- lookups
export class Library {
  /** Every city set up in Super Admin, including those with nobody listed yet. */
  readonly allCities: SeoCity[];
  readonly d: SeoData;
  /** A city appears on the website only once a shop or contractor in it has been approved. */
  constructor(data: SeoData) {
    const live = new Set([...data.listings.map((l) => l.city), ...(data.pros ?? []).map((p) => p.city)]);
    this.allCities = data.cities;
    this.d = { ...data, cities: data.cities.filter((c) => live.has(c.slug)) };
  }

  // ---- state and city pages
  states(): SeoState[] {
    const map = new Map<string, SeoState>();
    for (const c of [...this.d.cities].sort((a, b) => a.state.localeCompare(b.state))) {
      const slug = slugOf(c.state);
      // A state whose link is already a city's link (for example "Delhi") has no page of its own.
      const s = map.get(slug) ?? { slug, name: c.state, cities: [], hasPage: !this.allCities.some((x) => x.slug === slug) };
      s.cities.push(c);
      map.set(slug, s);
    }
    for (const s of map.values()) s.cities.sort((a, b) => this.listedIn(b.slug) - this.listedIn(a.slug) || a.name.localeCompare(b.name));
    return [...map.values()];
  }
  stateBySlug(slug: string) { return this.states().find((s) => s.slug === slug && s.hasPage); }
  prosInCity(city: string) {
    return this.pros.filter((p) => p.city === city).sort((a, b) => Number(b.pro) - Number(a.pro) || Number(b.verified) - Number(a.verified) || a.name.localeCompare(b.name));
  }
  listedIn(city: string) { return this.d.listings.filter((l) => l.city === city).length + (this.d.pros ?? []).filter((p) => p.city === city).length; }
  verifiedIn(city: string) { return verifiedCount(this.inCity(city)) + this.pros.filter((p) => p.city === city && p.verified).length; }
  cityContent(city: string) { return [this.city(city)?.intro, this.text(city)?.intro].filter(Boolean).join('\n\n'); }
  cityIndexable(city: string) { return wordCount(this.cityContent(city)) >= MIN_CONTENT_WORDS && this.verifiedIn(city) >= MIN_LISTED_TO_INDEX; }
  stateContent(state: string) { return this.text(state)?.intro ?? ''; }
  stateIndexable(s: SeoState) { return s.hasPage && wordCount(this.stateContent(s.slug)) >= MIN_CONTENT_WORDS && s.cities.reduce((n, c) => n + this.verifiedIn(c.slug), 0) >= MIN_LISTED_TO_INDEX; }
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

  // ---- shop links: city first, then the shop's main category
  shopCatSlug(l: SeoListing) { return this.catByCode(l.mainCategory ?? l.categories[0])?.slug ?? 'shops'; }
  shopPath(lang: Lang, l: SeoListing) { return urls.shop(lang, l.city, this.shopCatSlug(l), l.slug); }

  // ---- tradespeople
  get trades() { return this.d.trades ?? []; }
  get pros() { return this.d.pros ?? []; }
  tradeBySlug(slug: string) { return this.trades.find((t) => t.slug === slug); }
  pro(city: string, trade: string, slug: string) { return this.pros.find((p) => p.city === city && p.trade === trade && p.slug === slug); }
  proPath(p: SeoPro) { return urls.pro(p.city, p.trade, p.slug); }
  /** Pro ("Promoted") first, then verified, then the rest. */
  prosIn(city: string, trade: string) {
    return this.pros.filter((p) => p.city === city && p.trades.includes(trade))
      .sort((a, b) => Number(b.pro) - Number(a.pro) || Number(b.verified) - Number(a.verified) || a.name.localeCompare(b.name));
  }
  tradeIndexable(city: string, trade: string) { return this.prosIn(city, trade).filter((p) => p.verified).length >= MIN_PROS_TO_INDEX; }
  /** Trades worth showing in menus and links for this city. */
  liveTrades(city: string) { return this.trades.filter((t) => this.tradeIndexable(city, t.slug)); }
  /** Trades whose people buy from these kinds of shop. */
  tradesForCats(codes: string[]) { const c = codes.map((x) => (x === 'sanitary' ? 'plumbing' : x)); return this.trades.filter((t) => c.includes(t.shopCategory)); }
  /** A profile goes to Google only when checked and when it says something about the work. */
  proIndexable(p: SeoPro) { return p.verified && !!(p.about || p.tasks.length || p.photos.length); }
  shopsRecommending(p: SeoPro) {
    return (this.d.endorsements ?? []).filter((e) => e.pro === p.slug).flatMap((e) => { const shop = this.listing(p.city, e.shop); return shop ? [{ shop, e }] : []; });
  }
  prosRecommendedBy(l: SeoListing) {
    return (this.d.endorsements ?? []).filter((e) => e.shop === l.slug).flatMap((e) => { const p = this.pros.find((x) => x.slug === e.pro && x.city === l.city); return p ? [{ p, e }] : []; })
      .sort((a, b) => Number(b.p.pro) - Number(a.p.pro) || Number(b.p.verified) - Number(a.p.verified)).slice(0, 4);
  }
  /** Other checked people in the same trade and city, for the links at the foot of a profile. */
  siblingPros(p: SeoPro) {
    return loop(this.prosIn(p.city, p.trade).filter((x) => this.proIndexable(x)), p, (x) => x.areas.some((a) => p.areas.includes(a)));
  }
  /** Other checked shops of the same main category in the city. */
  siblingShops(l: SeoListing) {
    const cat = this.catBySlug(this.shopCatSlug(l));
    return !cat ? [] : loop(this.inCityCat(l.city, cat.code).filter((x) => x.verified), l, (x) => !!l.area && x.area === l.area);
  }
  /** Cities to cross-link: the ones picked in Super Admin, else others in the same state. */
  nearbyCities(city: string) {
    const c = this.city(city);
    if (!c) return [];
    const picked = (c.nearby ?? []).map((s) => this.city(s)).filter((x): x is SeoCity => !!x && x.slug !== city);
    return (picked.length ? picked : this.d.cities.filter((x) => x.state === c.state && x.slug !== city)).slice(0, 5);
  }
  tradePages() { return this.d.cities.flatMap((c) => this.trades.map((t) => ({ city: c.slug, trade: t.slug }))); }

  // ---- which pages exist (built) and which go to Google
  // Every active city has its category, top-brand, rate and wholesale pages, so menu links never break; thin ones are noindex.
  cityPages() { return this.d.cities; }
  cityCatPages() {
    return this.cityPages().flatMap((c) => this.d.categories.map((cat) => ({ city: c.slug, cat: cat.slug, code: cat.code, n: this.inCityCat(c.slug, cat.code).length })));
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
