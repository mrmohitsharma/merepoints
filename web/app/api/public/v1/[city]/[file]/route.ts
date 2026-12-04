/** Read-only JSON of one city category, written out at build time: /api/public/v1/jaipur/paint-shops.json */
import { NONE, SITE, lib, urls } from '@/lib/seo-data';

export const dynamic = 'force-static';
export const dynamicParams = false;

export async function generateStaticParams() {
  const L = await lib();
  const p = L.cityCatPages().map((x) => ({ city: x.city, file: `${x.cat}.json` }));
  return p.length ? p : [{ city: NONE, file: NONE }];
}

export async function GET(_: Request, { params }: { params: Promise<{ city: string; file: string }> }) {
  const { city, file } = await params;
  const L = await lib();
  const cat = L.catBySlug(file.replace(/\.json$/, ''));
  const c = L.city(city);
  if (!cat || !c) return Response.json({ shops: [] });
  const shops = L.inCityCat(city, cat.code).map((l) => ({
    name: l.name, url: `${SITE}${urls.shop('en', l.city, l.slug)}`, verified: !!l.verified, address: l.address, landmark: l.landmark,
    area: L.d.areas.find((a) => a.city === city && a.slug === l.area)?.name ?? null, pincode: l.pincode, lat: l.lat, lng: l.lng,
    phone: l.phone ? `+${l.phone}` : null, brands: l.brands.map((b) => L.brand(b)?.name ?? b), sells: l.trade ?? [], hours: l.hours, updatedAt: l.updatedAt,
  }));
  return Response.json({ city: c.name, state: c.state, category: cat.label, page: `${SITE}${urls.cityCat('en', city, cat.slug)}`, generatedAt: L.d.generatedAt, count: shops.length, shops });
}
