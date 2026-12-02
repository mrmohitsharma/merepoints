import type { MetadataRoute } from 'next';
import { MIN_SHOPS_TO_INDEX, SITE, lib, urls, type Lang } from '@/lib/seo-data';

export const dynamic = 'force-static';

/** Every indexable page, in English and Hindi. Pages with fewer than 3 shops are left out (they are noindex). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const L = await lib();
  const last = (list: { updatedAt: string }[]) => (list.length ? new Date(Math.max(...list.map((l) => Date.parse(l.updatedAt)))) : new Date());
  const out: MetadataRoute.Sitemap = [
    { url: `${SITE}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE}/get-started/`, changeFrequency: 'monthly', priority: 0.6 },
  ];
  const both = (f: (lang: Lang) => string, lastModified: Date, priority: number) => {
    for (const lang of ['en', 'hi'] as Lang[]) {
      out.push({ url: `${SITE}${f(lang)}`, lastModified, priority, changeFrequency: 'weekly',
        alternates: { languages: { 'en-IN': `${SITE}${f('en')}`, 'hi-IN': `${SITE}${f('hi')}` } } });
    }
  };
  if (L.d.listings.length) both((l) => urls.explore(l), last(L.d.listings), 0.8);
  for (const c of L.cityPages()) { const list = L.inCity(c.slug); if (list.length >= MIN_SHOPS_TO_INDEX) both((l) => urls.city(l, c.slug), last(list), 0.9); }
  for (const x of L.cityCatPages()) if (x.n >= MIN_SHOPS_TO_INDEX) both((l) => urls.cityCat(l, x.city, x.cat), last(L.inCityCat(x.city, x.code)), 0.9);
  for (const x of L.areaPages()) if (x.n >= MIN_SHOPS_TO_INDEX) both((l) => urls.area(l, x.city, x.area), last(L.inArea(x.city, x.area)), 0.7);
  for (const x of L.areaCatPages()) if (x.n >= MIN_SHOPS_TO_INDEX) both((l) => urls.areaCat(l, x.city, x.area, x.cat), last(L.inAreaCat(x.city, x.area, x.code)), 0.8);
  for (const x of L.brandPages()) if (x.n >= MIN_SHOPS_TO_INDEX) both((l) => urls.brand(l, x.city, x.brand), last(L.withBrand(x.city, x.brand)), 0.7);
  for (const s of L.d.listings) both((l) => urls.shop(l, s.city, s.slug), new Date(s.updatedAt), 0.6);
  return out;
}
