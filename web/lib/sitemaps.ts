/** Segmented XML sitemaps. Only pages that Google may index are listed. Rebuilt on every website publish. */
import { type Lang, type Library, SITE, lib, thin, urls } from './seo-data';

export const SEGMENTS = ['cities', 'categories', 'rates', 'brands', 'shops', 'services', 'pros'] as const;
export type Segment = (typeof SEGMENTS)[number];
type Entry = { path: string; updated?: string };

const newest = (list: { updatedAt: string }[]) => (list.length ? new Date(Math.max(...list.map((l) => Date.parse(l.updatedAt)))).toISOString() : undefined);
const both = (f: (lang: Lang) => string, updated?: string): Entry[] => [{ path: f('en'), updated }, { path: f('hi'), updated }];

function entries(L: Library, s: Segment): Entry[] {
  if (s === 'cities') return [
    { path: '/' }, { path: '/get-started/' }, { path: '/about/' }, { path: '/methodology/' }, { path: '/contact/' }, { path: '/brands/' }, { path: '/list-free/' }, { path: '/cities/' },
    { path: '/privacy/' }, { path: '/terms/' }, { path: '/refunds/' }, { path: '/delete-account/' },
    ...(L.d.listings.length ? [{ path: urls.explore('hi'), updated: newest(L.d.listings) }] : []),
    ...L.states().filter((s) => L.stateIndexable(s)).map((s) => ({ path: urls.state(s.slug), updated: newest(s.cities.flatMap((c) => L.inCity(c.slug))) })),
    ...L.cityPages().filter((c) => L.cityIndexable(c.slug)).flatMap((c) => both((l) => urls.city(l, c.slug), newest(L.inCity(c.slug)))),
  ];
  if (s === 'categories') return [
    ...L.cityCatPages().filter((x) => !thin(L.inCityCat(x.city, x.code))).flatMap((x) => both((l) => urls.cityCat(l, x.city, x.cat), newest(L.inCityCat(x.city, x.code)))),
    ...L.cityPages().filter((c) => !thin(L.wholesale(c.slug))).map((c) => ({ path: urls.wholesale(c.slug), updated: newest(L.wholesale(c.slug)) })),
    ...L.wholesaleCatPages().filter((x) => !thin(L.wholesale(x.city, x.code))).map((x) => ({ path: urls.wholesaleCat(x.city, x.cat), updated: newest(L.wholesale(x.city, x.code)) })),
    ...L.stateWholesalePages().filter((x) => !thin(L.inState(x.state, x.code))).map((x) => ({ path: urls.stateWholesale(x.state, x.cat), updated: newest(L.inState(x.state, x.code)) })),
  ];
  if (s === 'rates') return L.ratePages().filter((x) => L.rateIndexable(x.city, x.key)).map((x) => ({ path: urls.rate(x.city, x.seg), updated: L.ratesFor(x.city, x.key)[0].date }));
  if (s === 'brands') return L.brandPages().filter((x) => !thin(L.withBrand(x.city, x.brand))).flatMap((x) => both((l) => urls.brand(l, x.city, x.brand), newest(L.withBrand(x.city, x.brand))));
  if (s === 'services') return L.tradePages().filter((x) => L.tradeIndexable(x.city, x.trade)).map((x) => ({ path: urls.trade(x.city, x.trade), updated: newest(L.prosIn(x.city, x.trade)) }));
  if (s === 'pros') return L.pros.filter((p) => L.proIndexable(p)).map((p) => ({ path: L.proPath(p), updated: new Date(p.updatedAt).toISOString() }));
  return L.d.listings.flatMap((x) => both((l) => L.shopPath(l, x), new Date(x.updatedAt).toISOString()));
}

const xml = (body: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}\n`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });

export async function segmentSitemap(s: Segment) {
  const rows = entries(await lib(), s).map((e) => `  <url><loc>${SITE}${e.path}</loc>${e.updated ? `<lastmod>${e.updated}</lastmod>` : ''}</url>`);
  return xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>`);
}
export async function sitemapIndex() {
  const L = await lib();
  const rows = SEGMENTS.filter((s) => entries(L, s).length).map((s) => `  <sitemap><loc>${SITE}/sitemap-${s}.xml</loc></sitemap>`);
  return xml(`<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</sitemapindex>`);
}
