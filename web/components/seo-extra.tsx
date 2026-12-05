/** English-only pages: monthly material rates and wholesale markets. */
import Link from 'next/link';
import type { Metadata } from 'next';
import { ShieldCheck } from 'lucide-react';
import { Chips, Faq, JoinBox, JsonLd, SeoShell, ShopList, cityCrumbs, homeCrumbs, seoMeta, type Crumb } from '@/components/seo';
import { type Library, type SeoCategory, type SeoListing, SITE, slugOf, thin, urls, verifiedCount } from '@/lib/seo-data';
import { MATERIALS, type MaterialKey } from '@/lib/seo-nav';
import { join } from '@/lib/seo-content';

const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const month = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const rs = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const H1 = 'mt-6 text-3xl font-black tracking-tight text-soil md:text-4xl';
const ANSWER = 'mt-3 max-w-3xl text-[17px] leading-relaxed text-soil/80';

// ---------------------------------------------------------------- /jaipur/cement-price-today/
function rateInfo(L: Library, city: string, key: MaterialKey) {
  const c = L.city(city)!;
  const m = MATERIALS.find((x) => x.key === key)!;
  const rates = L.ratesFor(city, key);
  const dealers = L.dealersFor(city, key);
  const date = rates[0]?.date;
  return { c, m, rates, dealers, date, path: urls.rate(city, m.seg), h1: `${m.name} price today in ${c.name}` };
}

export function rateMeta(L: Library, city: string, key: MaterialKey): Metadata {
  const s = rateInfo(L, city, key);
  const v = verifiedCount(s.dealers);
  return seoMeta({
    lang: 'en', englishOnly: true, path: s.path, noindex: !L.rateIndexable(city, key),
    title: s.date ? `${s.m.name} Price Today in ${s.c.name} (${month(s.date)}) & Top Dealers` : `${s.m.name} Price in ${s.c.name} & Dealers`,
    description: s.date
      ? `Indicative ${s.m.name.toLowerCase()} prices in ${s.c.name}, updated ${day(s.date)}: brand, grade and price range.${v ? ` ${v} verified dealers.` : ''} Call a dealer for a quote.`
      : `${s.m.name} dealers in ${s.c.name}. Price list will appear here once this month's rates are added. Call a dealer for today's quote.`,
  });
}

export function ratePage(L: Library, city: string, key: MaterialKey) {
  const s = rateInfo(L, city, key);
  const v = verifiedCount(s.dealers);
  const cat = L.catByCode(s.m.cat);
  const brands = [...new Set(s.rates.map((r) => r.brand))];
  const sources = [...new Set(s.rates.map((r) => r.source).filter(Boolean))] as string[];
  const answer = s.date
    ? `Indicative ${s.m.name.toLowerCase()} prices in ${s.c.name} as of ${day(s.date)} are listed below for ${join('en', brands.slice(0, 4))}. Actual prices vary by dealer, quantity, tax and delivery, so confirm before you buy.`
    : `${s.m.name} prices for ${s.c.name} have not been published on Mere Points yet. Contact a dealer below for today's rate.`;
  const faq = [
    ...(s.date ? [{ q: `When were these ${s.m.name.toLowerCase()} prices updated?`, a: `On ${day(s.date)}. Mere Points updates indicative rates about once a month.` }] : []),
    { q: 'Are these the final selling prices?', a: 'No. They are indicative ranges. The dealer sets the final price based on quantity, tax, transport and stock.' },
    { q: `Where can I buy ${s.m.name.toLowerCase()} in ${s.c.name}?`, a: s.dealers.length ? `${s.dealers.length} dealers are listed on this page, ${v} of them verified.` : 'No dealers are listed for this material yet.' },
  ];
  return (
    <SeoShell lang="en" englishOnly city={city} path={s.path} crumbs={[...cityCrumbs(L, 'en', city), { name: s.m.menu, path: s.path }]}>
      <h1 className={H1}>{s.h1}</h1>
      <p className={ANSWER}>{answer}</p>
      {s.date && (
        <section className="mt-6">
          <p className="text-sm font-bold text-forest">Last Updated: <time dateTime={s.date}>{day(s.date)}</time></p>
          <div className="mt-2 overflow-x-auto rounded-2xl bg-white ring-1 ring-forest/10">
            <table className="w-full min-w-[520px] text-left text-[15px]">
              <caption className="sr-only">{`Indicative ${s.m.name} prices in ${s.c.name}, ${day(s.date)}`}</caption>
              <thead className="bg-forest text-white"><tr>{['Brand', 'Grade / Spec', 'Unit', 'Indicative price (INR)'].map((h) => <th key={h} scope="col" className="px-4 py-3 font-bold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-forest/10">
                {s.rates.map((r) => (
                  <tr key={r.brand + r.spec + r.unit}><th scope="row" className="px-4 py-3 font-semibold text-soil">{r.brand}</th><td className="px-4 py-3">{r.spec}</td><td className="px-4 py-3">{r.unit}</td>
                    <td className="px-4 py-3 font-bold">{r.min === r.max ? rs(r.min) : `${rs(r.min)} – ${rs(r.max)}`}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {sources.length > 0 && <p className="mt-2 text-sm text-muted">Source: {sources.join('; ')}. <Link href="/methodology/" className="underline">How we collect data</Link></p>}
          <JsonLd data={{
            '@context': 'https://schema.org', '@type': 'Dataset', name: `${s.m.name} prices in ${s.c.name}, ${month(s.date)}`, description: answer,
            url: `${SITE}${s.path}`, dateModified: s.date, isAccessibleForFree: true, spatialCoverage: `${s.c.name}, ${s.c.state}, India`,
            creator: { '@type': 'Organization', name: 'Mere Points', url: SITE }, variableMeasured: s.rates.map((r) => ({ '@type': 'PropertyValue', name: `${r.brand} ${r.spec}`, minValue: r.min, maxValue: r.max, unitText: `INR ${r.unit}` })),
          }} />
        </section>
      )}
      <h2 className="mt-10 flex items-center gap-2 text-2xl font-bold text-soil">{v > 0 && <ShieldCheck size={22} className="text-forest" />}{v > 0 ? 'Top verified' : 'Listed'} {s.m.name.toLowerCase()} dealers in {s.c.name}</h2>
      <ShopList L={L} lang="en" list={s.dealers} name={`${s.m.name} dealers in ${s.c.name}`} path={s.path} filters={false} />
      <Chips title="Other rate guides" items={MATERIALS.filter((m) => m.key !== key).map((m) => ({ label: `${m.menu} in ${s.c.name}`, href: urls.rate(city, m.seg) }))} />
      {cat && <Chips title="Related pages" items={[{ label: `${cat.label} in ${s.c.name}`, href: urls.cityCat('en', city, cat.slug) }, { label: `Wholesale markets in ${s.c.name}`, href: urls.wholesale(city) }]} />}
      <Faq lang="en" items={faq} />
      <JoinBox lang="en" />
    </SeoShell>
  );
}

// ---------------------------------------------------------------- wholesale
interface Wholesale { kind: 'hub' | 'cat' | 'state'; city?: string; place: string; cat?: SeoCategory; list: SeoListing[]; path: string; h1: string; crumbsFor: (L: Library) => Crumb[] }

export function wholesaleInfo(L: Library, first: string, seg: string): Wholesale | null {
  const c = L.city(first);
  if (c) {
    if (seg === 'wholesale-markets') {
      const path = urls.wholesale(first), h1 = `Wholesale markets in ${c.name}`;
      return { kind: 'hub', city: first, place: c.name, list: L.wholesale(first), path, h1, crumbsFor: (x) => [...cityCrumbs(x, 'en', first), { name: 'Wholesale markets', path }] };
    }
    const cat = L.d.categories.find((x) => urls.wholesaleCat(first, x.slug) === `/${first}/${seg}/`);
    if (!cat) return null;
    const path = urls.wholesaleCat(first, cat.slug), h1 = `Wholesale ${cat.name.toLowerCase()} market in ${c.name}`;
    return { kind: 'cat', city: first, place: c.name, cat, list: L.wholesale(first, cat.code), path, h1,
      crumbsFor: (x) => [...cityCrumbs(x, 'en', first), { name: 'Wholesale markets', path: urls.wholesale(first) }, { name: cat.name, path }] };
  }
  const state = L.d.cities.find((x) => slugOf(x.state) === first)?.state;
  const cat = L.d.categories.find((x) => urls.stateWholesale(first, x.slug) === `/${first}/${seg}/`);
  if (!state || !cat) return null;
  const path = urls.stateWholesale(first, cat.slug), h1 = `Wholesale ${cat.name.toLowerCase()} dealers in ${state}`;
  return { kind: 'state', place: state, cat, list: L.inState(first, cat.code), path, h1,
    crumbsFor: () => [...homeCrumbs('en').slice(0, 1), { name: state, path: L.stateBySlug(first)?.hasPage ? urls.state(first) : `/cities/#${first}` }, { name: h1, path }] };
}

const wholesaleAnswer = (w: Wholesale) => {
  const what = w.cat ? `${w.cat.name.toLowerCase()} ` : 'building material ';
  const n = w.list.length;
  return n
    ? `Mere Points lists ${n} wholesale ${what}${n === 1 ? 'dealer' : 'dealers'} in ${w.place}${verifiedCount(w.list) ? `, ${verifiedCount(w.list)} of them verified` : ''}. Call or WhatsApp a dealer below for bulk rates and delivery.`
    : `No wholesale ${what}dealers are listed in ${w.place} on Mere Points yet. Wholesalers can list their shop free.`;
};

export function wholesaleMeta(w: Wholesale): Metadata {
  return seoMeta({ lang: 'en', englishOnly: true, path: w.path, title: `${w.h1} – Dealers & Contacts`, description: wholesaleAnswer(w), noindex: thin(w.list) });
}

export function wholesalePage(L: Library, w: Wholesale) {
  const cats = w.city ? L.d.categories.filter((c) => L.wholesale(w.city!, c.code).length > 0) : [];
  const gst = w.list.filter((l) => l.services.includes('gst_bill')).length;
  const delivery = w.list.filter((l) => l.services.includes('home_delivery')).length;
  const faq = w.list.length ? [
    { q: `How do I get wholesale rates in ${w.place}?`, a: 'Call or WhatsApp the dealer with the brand, grade and quantity you need. Rates depend on quantity and transport.' },
    ...(gst ? [{ q: 'Do these wholesalers give a GST invoice?', a: `${gst} of the listed dealers say they give a GST bill. Confirm before ordering.` }] : []),
    ...(delivery ? [{ q: 'Is delivery available?', a: `${delivery} of the listed dealers deliver to home or site.` }] : []),
  ] : [];
  const states = w.city ? L.stateWholesalePages().filter((x) => x.state === slugOf(L.city(w.city!)!.state)) : [];
  return (
    <SeoShell lang="en" englishOnly city={w.city} path={w.path} crumbs={w.crumbsFor(L)}>
      <h1 className={H1}>{w.h1}</h1>
      <p className={ANSWER}>{wholesaleAnswer(w)}</p>
      <ShopList L={L} lang="en" list={w.list} name={w.h1} path={w.path} filters={w.kind !== 'state'} />
      {w.city && <Chips title={`Wholesale by category in ${w.place}`} items={cats.filter((c) => c.code !== w.cat?.code).map((c) => ({ label: `Wholesale ${c.name.toLowerCase()}`, href: urls.wholesaleCat(w.city!, c.slug), n: L.wholesale(w.city!, c.code).length }))} />}
      {states.length > 0 && <Chips title={`Across ${L.city(w.city!)!.state}`} items={states.map((x) => ({ label: `Wholesale ${L.catByCode(x.code)!.name.toLowerCase()} dealers`, href: urls.stateWholesale(x.state, x.cat) }))} />}
      <Faq lang="en" items={faq} />
      <JoinBox lang="en" />
    </SeoShell>
  );
}
