/**
 * Every public SEO page, as functions shared by the English routes (/jaipur/…) and the Hindi ones (/hi/jaipur/…).
 * Each page type has: params (which pages to build), meta (title, description, canonical, noindex) and page.
 */
import Link from 'next/link';
import type { Metadata } from 'next';
import { ListBody, NoData, SeoShell, ShopProfile, cityCrumbs, homeCrumbs, seoMeta, type Crumb } from '@/components/seo';
import { rateMeta, ratePage, wholesaleInfo, wholesaleMeta, wholesalePage } from '@/components/seo-extra';
import { type Lang, type Library, type SeoListing, NONE, lib, listingName, pick, slugOf, thin, urls, verifiedCount } from '@/lib/seo-data';
import { MATERIALS } from '@/lib/seo-nav';
import { T, areaName, catLabel, cityName, directAnswer, join, listFaq, listIntro, shopSummary } from '@/lib/seo-content';

const none = <K extends string>(...keys: K[]) => [Object.fromEntries(keys.map((k) => [k, NONE])) as Record<K, string>];
const ownIntro = (L: Library, lang: Lang, key: string) => {
  const t = L.text(key);
  const s = t ? pick(lang, t.intro, t.introHi) : '';
  return s ? s.split(/\n{2,}/) : [];
};

/** Title and description of a page that lists shops. "Verified" is said only when shops carry the badge. */
function listHead(L: Library, lang: Lang, o: { city: string; list: SeoListing[]; what: string; place: string; h1: string; brand?: string }) {
  const v = verifiedCount(o.list), n = o.list.length;
  if (lang === 'hi') return { title: o.h1, description: directAnswer(L, lang, o) };
  const long = o.brand ? `${o.brand} Dealers in ${o.place} – Address & Contact`
    : v ? `Top ${v} ${o.what} in ${o.place} – Verified Dealers & Contacts` : `${o.what} in ${o.place} – Dealers & Contacts`;
  // Search results cut titles at about 60 characters: drop the ending before the page name.
  const title = long.length <= 60 ? long : long.split(' – ')[0];
  const what = n === 1 ? o.what.toLowerCase().replace(/shops\b/, 'shop').replace(/dealers\b/, 'dealer') : o.what.toLowerCase();
  const brands = L.brandsOf(o.list).slice(0, 2).map(({ b }) => b.name);
  const trade = [o.list.some((l) => l.trade?.includes('wholesale')) && 'wholesale', o.list.some((l) => l.trade?.includes('retail')) && 'retail'].filter(Boolean) as string[];
  const description = n
    ? `${v ? `${v} verified of ${n}` : n} ${what} in ${o.place}.${brands.length ? ` Brands: ${join(lang, brands)}.` : ''}${trade.length ? ` ${trade.join(' and ').replace(/^w/, 'W').replace(/^r/, 'R')}.` : ''} See address and hours, then call or WhatsApp.`
    : `${o.what} in ${o.place}: find dealers with address, brands and opening hours on Mere Points, or list your shop free.`;
  return { title, description };
}

// ---------------------------------------------------------------- /explore/
export async function exploreMeta(lang: Lang): Promise<Metadata> {
  const t = T[lang];
  return seoMeta({ lang, path: urls.explore(lang), title: `${t.explore} | Mere Points`,
    description: lang === 'hi' ? 'शहर और इलाके के हिसाब से प्लाइवुड, हार्डवेयर, पेंट, टाइल्स और बिल्डिंग मटेरियल की दुकानें खोजें।' : 'Find plywood, hardware, paint, tile and building material shops by city and area, with address, brands and services.' });
}
export async function explorePage(lang: Lang) {
  const L = await lib();
  const t = T[lang];
  return (
    <SeoShell lang={lang} path={urls.explore(lang)} crumbs={homeCrumbs(lang)}>
      <h1 className="mt-6 text-3xl font-black tracking-tight text-soil md:text-4xl">{t.explore}</h1>
      <p className="mt-3 max-w-3xl text-[17px] text-soil/80">{lang === 'hi' ? 'अपने शहर में बिल्डिंग मटेरियल की दुकानें खोजें: पता, नक्शा, ब्रांड और सुविधाएँ।' : 'Building material shops in your city: address, map, brands in stock and services.'}</p>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {L.cityPages().map((c) => {
          const list = L.inCity(c.slug);
          return (
            <section key={c.slug} id={L.cityPages().findIndex((x) => x.state === c.state) === L.cityPages().indexOf(c) ? slugOf(c.state) : undefined} className="rounded-2xl bg-white p-6 ring-1 ring-forest/10">
              <h2 className="text-2xl font-bold"><Link href={urls.city(lang, c.slug)} className="text-soil hover:text-forest hover:underline">{t.shopsIn(lang === 'hi' ? c.nameHi : c.name)}</Link></h2>
              <p className="mt-1 text-muted">{lang === 'hi' ? c.stateHi : c.state} · {list.length} {t.shops}</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {L.catsOf(list).map(({ c: cat, n }) => (
                  <li key={cat.code}><Link href={urls.cityCat(lang, c.slug, cat.slug)} className="inline-block rounded-full bg-cream px-3 py-1 text-[15px] ring-1 ring-forest/10 hover:bg-forest-50">{lang === 'hi' ? cat.labelHi : cat.label} <span className="text-sm text-muted">{n}</span></Link></li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </SeoShell>
  );
}

// ---------------------------------------------------------------- /jaipur/
export async function cityParams() {
  const L = await lib();
  const p = L.cityPages().map((c) => ({ city: c.slug }));
  return p.length ? p : none('city');
}
export async function cityMeta(lang: Lang, city: string): Promise<Metadata> {
  const L = await lib();
  const c = L.city(city);
  if (!c) return { robots: { index: false } };
  const name = lang === 'hi' ? c.nameHi : c.name;
  const list = L.inCity(city);
  const head = listHead(L, lang, { city, list, what: lang === 'hi' ? 'बिल्डिंग मटेरियल की दुकानें' : 'Building Material Shops', place: name, h1: T[lang].shopsIn(name) });
  return seoMeta({ lang, path: urls.city(lang, city), ...head, noindex: thin(list) });
}
export async function cityPage(lang: Lang, city: string) {
  const L = await lib();
  const c = L.city(city);
  if (!c) return <NoData />;
  const t = T[lang];
  const name = lang === 'hi' ? c.nameHi : c.name;
  const list = L.inCity(city);
  const path = urls.city(lang, city);
  const own = pick(lang, c.intro, c.introHi);
  const o = { city, list, what: lang === 'hi' ? 'बिल्डिंग मटेरियल की दुकानें' : 'building material shops', place: name };
  return (
    <SeoShell lang={lang} city={city} path={path} crumbs={cityCrumbs(L, lang, city)}>
      <ListBody L={L} lang={lang} path={path} h1={t.shopsIn(name)} list={list} answer={directAnswer(L, lang, o)}
        intro={[...(own ? own.split(/\n{2,}/) : []), ...ownIntro(L, lang, city), ...(list.length ? listIntro(L, lang, o).slice(1) : [])]}
        sections={[
          { title: t.byCategory, items: L.catsOf(list).map(({ c: cat, n }) => ({ label: lang === 'hi' ? cat.labelHi : cat.label, href: urls.cityCat(lang, city, cat.slug), n })) },
          { title: t.popularBrands, items: L.brandsOf(list).slice(0, 30).map(({ b, n }) => ({ label: b.name, href: urls.brand(lang, city, b.slug), n })) },
          ...(lang === 'en' ? [...(L.ratesOn ? [{ title: "Today's rates", items: MATERIALS.map((m) => ({ label: m.menu, href: urls.rate(city, m.seg) })) }] : []),
            { title: 'Wholesale', items: [{ label: `Wholesale markets in ${name}`, href: urls.wholesale(city) }] }] : []),
        ]}
        faq={listFaq(L, lang, o, L.text(city))} />
    </SeoShell>
  );
}

// ---------------------------------------------------------------- /jaipur/<segment>/
// plywood-shops · century-ply-dealers · cement-price-today · wholesale-markets · wholesale-plywood-market
// and /rajasthan/wholesale-plywood-dealers (English only for rates and wholesale)
async function paramsFor(lang: Lang) {
  const L = await lib();
  const p = [
    ...L.cityCatPages().map((x) => ({ city: x.city, seg: x.cat })),
    ...L.brandPages().map((x) => ({ city: x.city, seg: `${x.brand}-dealers` })),
    ...(lang === 'en' ? [
      ...L.ratePages().map((x) => ({ city: x.city, seg: x.seg })),
      ...L.cityPages().map((c) => ({ city: c.slug, seg: 'wholesale-markets' })),
      ...L.wholesaleCatPages().map((x) => ({ city: x.city, seg: urls.wholesaleCat(x.city, x.cat).split('/')[2] })),
      ...L.stateWholesalePages().map((x) => ({ city: x.state, seg: urls.stateWholesale(x.state, x.cat).split('/')[2] })),
    ] : []),
  ];
  return p.length ? p : none('city', 'seg');
}
export const segParams = () => paramsFor('en');
export const hiSegParams = () => paramsFor('hi');

function catInfo(L: Library, lang: Lang, city: string, seg: string) {
  const c = L.city(city), cat = L.catBySlug(seg);
  if (!c || !cat) return null;
  const cityN = lang === 'hi' ? c.nameHi : c.name;
  const what = lang === 'hi' ? cat.labelHi : cat.label;
  return { cat, cityN, what, list: L.inCityCat(city, cat.code), h1: T[lang].catIn(what, cityN), path: urls.cityCat(lang, city, seg), key: `${city}/${seg}` };
}
function brandInfo(L: Library, lang: Lang, city: string, seg: string) {
  const c = L.city(city), b = seg.endsWith('-dealers') ? L.brand(seg.slice(0, -'-dealers'.length)) : undefined;
  if (!c || !b) return null;
  const cityN = lang === 'hi' ? c.nameHi : c.name;
  const what = lang === 'hi' ? `${b.name} बेचने वाली दुकानें` : `${b.name} dealers`;
  return { b, cityN, what, list: L.withBrand(city, b.slug), h1: T[lang].brandDealers(b.name, cityN), path: urls.brand(lang, city, b.slug), key: `${city}/${seg}` };
}

export async function segMeta(lang: Lang, city: string, seg: string): Promise<Metadata> {
  const L = await lib();
  const cat = catInfo(L, lang, city, seg);
  if (cat) return seoMeta({ lang, path: cat.path, ...listHead(L, lang, { city, list: cat.list, what: cat.what, place: cat.cityN, h1: cat.h1 }), noindex: thin(cat.list) });
  const b = brandInfo(L, lang, city, seg);
  if (b) return seoMeta({ lang, path: b.path, ...listHead(L, lang, { city, list: b.list, what: b.what, place: b.cityN, h1: b.h1, brand: b.b.name }), noindex: thin(b.list) });
  if (lang === 'en') {
    const m = MATERIALS.find((x) => x.seg === seg);
    if (m && L.ratesOn && L.city(city)) return rateMeta(L, city, m.key);
    const w = wholesaleInfo(L, city, seg);
    if (w) return wholesaleMeta(w);
  }
  return { robots: { index: false } };
}

export async function segPage(lang: Lang, city: string, seg: string) {
  const L = await lib();
  const t = T[lang];
  const cat = catInfo(L, lang, city, seg);
  if (cat) {
    const o = { city, list: cat.list, what: cat.what, place: cat.cityN };
    const areaPages = L.areasOf(city, cat.list).filter(({ a }) => L.hasAreaCat(city, a.slug, cat.cat.code));
    return (
      <SeoShell lang={lang} city={city} path={cat.path} crumbs={[...cityCrumbs(L, lang, city), { name: cat.what, path: cat.path }]}>
        <ListBody L={L} lang={lang} path={cat.path} h1={cat.h1} list={cat.list} answer={directAnswer(L, lang, o)}
          intro={[...ownIntro(L, lang, cat.key), ...(cat.list.length ? listIntro(L, lang, o).slice(1) : [])]}
          sections={[
            { title: t.popularAreas, items: areaPages.map(({ a }) => ({ label: t.catIn(cat.what, lang === 'hi' ? a.nameHi : a.name), href: urls.areaCat(lang, city, a.slug, seg) })) },
            { title: lang === 'hi' ? `${cat.cityN} में और श्रेणियाँ` : `Related categories in ${cat.cityN}`, items: L.catsOf(L.inCity(city)).filter(({ c }) => c.slug !== seg).map(({ c, n }) => ({ label: t.catIn(lang === 'hi' ? c.labelHi : c.label, cat.cityN), href: urls.cityCat(lang, city, c.slug), n })) },
            { title: lang === 'hi' ? `${cat.cityN} के मुख्य ब्रांड` : `Top brands in ${cat.cityN}`, items: L.brandsOf(cat.list).slice(0, 30).map(({ b, n }) => ({ label: t.brandDealers(b.name, cat.cityN), href: urls.brand(lang, city, b.slug), n })) },
            ...(lang === 'en' ? [{ title: L.ratesOn ? "Today's rates and wholesale" : 'Wholesale', items: [
              ...MATERIALS.filter((m) => L.ratesOn && m.cat === cat.cat.code).map((m) => ({ label: m.menu, href: urls.rate(city, m.seg) })),
              ...(L.wholesale(city, cat.cat.code).length ? [{ label: `Wholesale ${cat.what.toLowerCase()}`, href: urls.wholesaleCat(city, seg) }] : []),
              { label: 'Wholesale markets', href: urls.wholesale(city) }] }] : []),
          ]}
          faq={listFaq(L, lang, o, L.text(cat.key))} />
      </SeoShell>
    );
  }
  const b = brandInfo(L, lang, city, seg);
  if (b) {
    const o = { city, list: b.list, what: b.what, place: b.cityN };
    const same = L.brandsOf(L.inCity(city)).filter(({ b: x }) => x.slug !== b.b.slug && x.categories.some((c) => b.b.categories.includes(c)));
    return (
      <SeoShell lang={lang} city={city} path={b.path} crumbs={[...cityCrumbs(L, lang, city), { name: b.h1, path: b.path }]}>
        <ListBody L={L} lang={lang} path={b.path} h1={b.h1} list={b.list} answer={directAnswer(L, lang, o)}
          intro={[...ownIntro(L, lang, b.key), ...(b.list.length ? listIntro(L, lang, o).slice(1) : [])]}
          sections={[
            { title: t.popularBrands, items: same.slice(0, 20).map(({ b: x, n }) => ({ label: t.brandDealers(x.name, b.cityN), href: urls.brand(lang, city, x.slug), n })) },
            { title: t.categories, items: b.b.categories.map((code) => L.catByCode(code)).filter(Boolean).map((c) => ({ label: t.catIn(lang === 'hi' ? c!.labelHi : c!.label, b.cityN), href: urls.cityCat(lang, city, c!.slug) })) },
          ]}
          faq={listFaq(L, lang, o, L.text(b.key))} />
      </SeoShell>
    );
  }
  if (lang === 'en') {
    const m = MATERIALS.find((x) => x.seg === seg);
    if (m && L.ratesOn && L.city(city)) return ratePage(L, city, m.key);
    const w = wholesaleInfo(L, city, seg);
    if (w) return wholesalePage(L, w);
  }
  return <NoData />;
}

// ---------------------------------------------------------------- /jaipur/malviya-nagar/plywood-shops/
export async function areaCatParams() {
  const L = await lib();
  const p = L.areaCatPages().map((x) => ({ city: x.city, seg: x.area, cat: x.cat }));
  return p.length ? p : none('city', 'seg', 'cat');
}
function areaCatInfo(L: Library, lang: Lang, city: string, area: string, catSlug: string) {
  const c = L.city(city), a = L.area(city, area), cat = L.catBySlug(catSlug);
  if (!c || !a || !cat) return null;
  const cityN = lang === 'hi' ? c.nameHi : c.name;
  const areaN = lang === 'hi' ? a.nameHi : a.name;
  const what = lang === 'hi' ? cat.labelHi : cat.label;
  const place = `${areaN}, ${cityN}`;
  return { c, a, cat, cityN, areaN, what, place, list: L.inAreaCat(city, area, cat.code), path: urls.areaCat(lang, city, area, catSlug), h1: T[lang].catIn(what, place), key: `${city}/${area}/${catSlug}` };
}
export async function areaCatMeta(lang: Lang, city: string, area: string, cat: string): Promise<Metadata> {
  const L = await lib();
  const s = areaCatInfo(L, lang, city, area, cat);
  if (!s) return { robots: { index: false } };
  return seoMeta({ lang, path: s.path, ...listHead(L, lang, { city, list: s.list, what: s.what, place: s.place, h1: s.h1 }), noindex: !L.hasAreaCat(city, area, s.cat.code) });
}
export async function areaCatPage(lang: Lang, city: string, area: string, catSlug: string) {
  const L = await lib();
  const s = areaCatInfo(L, lang, city, area, catSlug);
  if (!s) return <NoData />;
  const t = T[lang];
  const o = { city, list: s.list, what: s.what, place: s.place, area };
  const otherAreas = L.areasOf(city, L.inCityCat(city, s.cat.code)).filter(({ a }) => a.slug !== area && L.hasAreaCat(city, a.slug, s.cat.code));
  return (
    <SeoShell lang={lang} city={city} path={s.path} crumbs={[...cityCrumbs(L, lang, city), { name: s.what, path: urls.cityCat(lang, city, catSlug) }, { name: s.areaN, path: s.path }]}>
      <ListBody L={L} lang={lang} path={s.path} h1={s.h1} list={s.list} answer={directAnswer(L, lang, o)} intro={[...ownIntro(L, lang, s.key), ...listIntro(L, lang, o).slice(1)]}
        sections={[
          { title: t.moreIn(s.cityN), items: [{ label: t.catIn(s.what, s.cityN), href: urls.cityCat(lang, city, catSlug) }, ...otherAreas.map(({ a }) => ({ label: t.catIn(s.what, lang === 'hi' ? a.nameHi : a.name), href: urls.areaCat(lang, city, a.slug, catSlug) }))] },
        ]}
        faq={listFaq(L, lang, o, L.text(s.key))} />
    </SeoShell>
  );
}

// ---------------------------------------------------------------- /shop/jaipur/sharma-ply-malviya-nagar/
export async function shopParams() {
  const L = await lib();
  const p = L.d.listings.map((l) => ({ city: l.city, slug: l.slug }));
  return p.length ? p : none('city', 'slug');
}
export async function shopMeta(lang: Lang, city: string, slug: string): Promise<Metadata> {
  const L = await lib();
  const l = L.listing(city, slug);
  if (!l) return { robots: { index: false } };
  const area = areaName(L, lang, city, l.area);
  const cityN = cityName(L, lang, city);
  const cat = catLabel(L, lang, l.categories[0]);
  const place = [area, cityN].filter(Boolean).join(', ');
  const title = lang === 'hi' ? `${listingName(lang, l)}, ${place} | ${cat}` : `${l.name}, ${place} | ${cat.replace(/s$/, '')}`;
  const bio = pick(lang, l.bio, l.bioHi);
  return seoMeta({ lang, path: urls.shop(lang, city, slug), title, description: bio && bio.length <= 300 && !bio.includes('\n') ? bio : shopSummary(L, lang, l), image: l.photos[0] });
}
export async function shopPage(lang: Lang, city: string, slug: string) {
  const L = await lib();
  const l = L.listing(city, slug);
  if (!l) return <NoData />;
  const path = urls.shop(lang, city, slug);
  const crumbs: Crumb[] = cityCrumbs(L, lang, city);
  const cat = L.catByCode(l.categories[0]);
  if (cat) crumbs.push({ name: lang === 'hi' ? cat.labelHi : cat.label, path: urls.cityCat(lang, city, cat.slug) });
  crumbs.push({ name: listingName(lang, l), path });
  return <SeoShell lang={lang} city={city} path={path} crumbs={crumbs}><ShopProfile L={L} lang={lang} l={l} path={path} /></SeoShell>;
}

