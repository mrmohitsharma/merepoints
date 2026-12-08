/**
 * Every public SEO page, as functions shared by the English routes (/jaipur/…) and the Hindi ones (/hi/jaipur/…).
 * Each page type has: params (which pages to build), meta (title, description, canonical, noindex) and page.
 */
import Link from 'next/link';
import type { Metadata } from 'next';
import { ListBody, NoData, SeoShell, ShopProfile, cityCrumbs, homeCrumbs, seoMeta, type Crumb } from '@/components/seo';
import { hireSection, proMeta, proPage, tradeMeta, tradePage } from '@/components/pros';
import { CityHub, StatePage, stateMeta } from '@/components/place-pages';
import { rateMeta, ratePage, wholesaleInfo, wholesaleMeta, wholesalePage } from '@/components/seo-extra';
import { type Lang, type Library, type SeoListing, NONE, lib, listingName, pick, slugOf, thin, urls, verifiedCount } from '@/lib/seo-data';
import { MATERIALS } from '@/lib/seo-nav';
import { T, areaName, catLabel, cityDescription, cityName, cityTitle, directAnswer, join, listFaq, listIntro, shopSummary } from '@/lib/seo-content';

const none = <K extends string>(...keys: K[]) => [Object.fromEntries(keys.map((k) => [k, NONE])) as Record<K, string>];
const ownIntro = (L: Library, lang: Lang, key: string) => {
  const t = L.text(key);
  const s = t ? pick(lang, t.intro, t.introHi) : '';
  return s ? s.split(/\n{2,}/) : [];
};

/** "Tile & marble shops" → "Tile & Marble Shops" for titles. */
const cap = (s: string) => s.replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\bAnd\b/g, 'and');

/** Title and description of a page that lists shops. "Verified" is said only when shops carry the badge. */
function listHead(L: Library, lang: Lang, o: { city: string; list: SeoListing[]; what: string; place: string; h1: string; brand?: string }) {
  const v = verifiedCount(o.list), n = o.list.length;
  if (lang === 'hi') return { title: o.h1, description: directAnswer(L, lang, o) };
  const long = o.brand ? `${o.brand} Dealers in ${o.place} – Address & Contact`
    : n ? `${cap(o.what)} in ${o.place} – ${n} ${n === 1 ? 'Shop' : 'Shops'}, Address & WhatsApp` : `${cap(o.what)} in ${o.place} – Dealers & Contacts`;
  // Search results cut titles at about 60 characters: drop the ending before the page name.
  const title = long.length <= 60 ? long : long.split(' – ')[0];
  const what = n === 1 ? o.what.toLowerCase().replace(/shops\b/, 'shop').replace(/dealers\b/, 'dealer') : o.what.toLowerCase();
  const brands = L.brandsOf(o.list).slice(0, 2).map(({ b }) => b.name);
  const trade = [o.list.some((l) => l.trade?.includes('wholesale')) && 'wholesale', o.list.some((l) => l.trade?.includes('retail')) && 'retail'].filter(Boolean) as string[];
  const description = n
    ? `${v ? `${v} verified of ${n}` : n} ${what} in ${o.place}.${brands.length ? ` Brands: ${join(lang, brands)}.` : ''}${trade.length ? ` ${trade.join(' and ').replace(/^w/, 'W').replace(/^r/, 'R')}.` : ''} See address and hours, then WhatsApp the shop.`
    : `${o.what} in ${o.place}: find dealers with address, brands and opening hours on Mere Points, or list your shop free.`;
  return { title, description };
}

/** Title and description of an English city page that has contractors, with or without shops. */
function hubHead(name: string, shops: number, people: number) {
  const long = shops ? `Building Material Shops and Contractors in ${name}` : `Contractors in ${name}`;
  const who = `${people} ${people === 1 ? 'contractor' : 'contractors'}`;
  return {
    title: long.length <= 60 ? long : `Shops and Contractors in ${name}`,
    description: shops
      ? `${shops} building material ${shops === 1 ? 'shop' : 'shops'} and ${who} in ${name}. See addresses, brands and work done, then get in touch.`
      : `${who} in ${name} on Mere Points. See their work and localities, then reach them through Mere Points.`,
  };
}

// ---------------------------------------------------------------- /hi/explore/ (English visitors use /cities/)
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
  if (!c) {
    const s = lang === 'en' ? L.stateBySlug(city) : undefined;
    return s ? stateMeta(L, s) : { robots: { index: false } };
  }
  const name = lang === 'hi' ? c.nameHi : c.name;
  const list = L.inCity(city);
  // Titles lead with the shop types people search for (Hardware, Paint, Furniture); a city with only contractors keeps its own.
  const head = { title: cityTitle(lang, name, list.length), description: cityDescription(L, lang, city, name, list.length) };
  const people = lang === 'en' ? L.prosInCity(city).length : 0;
  return seoMeta({ lang, path: urls.city(lang, city), ...head, ...(people && !list.length ? hubHead(name, list.length, people) : {}), noindex: !L.cityIndexable(city) });
}
export async function cityPage(lang: Lang, city: string) {
  const L = await lib();
  const s = lang === 'en' && !L.city(city) ? L.stateBySlug(city) : undefined;
  return s ? <StatePage L={L} s={s} /> : <CityHub L={L} lang={lang} city={city} />;
}
/** The English route also serves state pages: /rajasthan/. */
export async function placeParams() {
  const L = await lib();
  const p = [...L.cityPages().map((c) => ({ city: c.slug })), ...L.states().filter((s) => s.hasPage).map((s) => ({ city: s.slug }))];
  return p.length ? p : none('city');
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
      ...L.tradePages().map((x) => ({ city: x.city, seg: x.trade })),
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
    const tr = L.tradeBySlug(seg);
    if (tr && L.city(city)) return tradeMeta(L, city, tr);
  }
  return { robots: { index: false } };
}

export async function segPage(lang: Lang, city: string, seg: string) {
  const L = await lib();
  const t = T[lang];
  const cat = catInfo(L, lang, city, seg);
  if (cat) {
    const o = { city, list: cat.list, what: cat.what, place: cat.cityN, narrow: true };
    return (
      <SeoShell lang={lang} city={city} path={cat.path} crumbs={[...cityCrumbs(L, lang, city), { name: cat.what, path: cat.path }]}>
        <ListBody L={L} lang={lang} path={cat.path} h1={cat.h1} list={cat.list} answer={directAnswer(L, lang, o)}
          intro={[...ownIntro(L, lang, cat.key), ...(cat.list.length ? listIntro(L, lang, o).slice(1) : [])]}
          sections={[
            { title: lang === 'hi' ? `${cat.cityN} में और श्रेणियाँ` : `Related categories in ${cat.cityN}`, items: L.catsOf(L.inCity(city)).filter(({ c }) => c.slug !== seg).map(({ c, n }) => ({ label: t.catIn(lang === 'hi' ? c.labelHi : c.label, cat.cityN), href: urls.cityCat(lang, city, c.slug), n })) },
            { title: lang === 'hi' ? `${cat.cityN} के मुख्य ब्रांड` : `Top brands in ${cat.cityN}`, items: L.brandsOf(cat.list).slice(0, 30).map(({ b, n }) => ({ label: t.brandDealers(b.name, cat.cityN), href: urls.brand(lang, city, b.slug), n })) },
            ...(lang === 'en' ? [{ title: L.ratesOn ? "Today's rates and wholesale" : 'Wholesale', items: [
              ...MATERIALS.filter((m) => L.ratesOn && m.cat === cat.cat.code).map((m) => ({ label: m.menu, href: urls.rate(city, m.seg) })),
              ...(L.wholesale(city, cat.cat.code).length ? [{ label: `Wholesale ${cat.what.toLowerCase()}`, href: urls.wholesaleCat(city, seg) }] : []),
              { label: 'Wholesale markets', href: urls.wholesale(city) }] }, hireSection(L, city, L.tradesForCats([cat.cat.code]))] : []),
          ]}
          faq={listFaq(L, lang, o, L.text(cat.key))} />
      </SeoShell>
    );
  }
  const b = brandInfo(L, lang, city, seg);
  if (b) {
    const o = { city, list: b.list, what: b.what, place: b.cityN, narrow: true };
    const same = L.brandsOf(L.inCity(city)).filter(({ b: x }) => x.slug !== b.b.slug && x.categories.some((c) => b.b.categories.includes(c)));
    return (
      <SeoShell lang={lang} city={city} path={b.path} crumbs={[...cityCrumbs(L, lang, city), { name: b.h1, path: b.path }]}>
        <ListBody L={L} lang={lang} path={b.path} h1={b.h1} list={b.list} answer={directAnswer(L, lang, o)}
          intro={[...ownIntro(L, lang, b.key), ...(b.list.length ? listIntro(L, lang, o).slice(1) : [])]}
          sections={[
            { title: t.popularBrands, items: same.slice(0, 20).map(({ b: x, n }) => ({ label: t.brandDealers(x.name, b.cityN), href: urls.brand(lang, city, x.slug), n })) },
            { title: t.categories, items: b.b.categories.map((code) => L.catByCode(code)).filter(Boolean).map((c) => ({ label: t.catIn(lang === 'hi' ? c!.labelHi : c!.label, b.cityN), href: urls.cityCat(lang, city, c!.slug) })) },
            ...(lang === 'en' ? [hireSection(L, city, L.tradesForCats(b.b.categories))] : []),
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
    const tr = L.tradeBySlug(seg);
    if (tr && L.city(city)) return tradePage(L, city, tr);
  }
  return <NoData />;
}

// ---------------------------------------------------------------- /jaipur/plywood-shops/sharma-ply/ and /jaipur/painters/ramesh/
async function leafFor(lang: Lang) {
  const L = await lib();
  const p = [
    ...L.d.listings.map((l) => ({ city: l.city, seg: L.shopCatSlug(l), slug: l.slug })),
    ...(lang === 'en' ? L.pros.map((x) => ({ city: x.city, seg: x.trade, slug: x.slug })) : []),
  ];
  return p.length ? p : none('city', 'seg', 'slug');
}
export const leafParams = () => leafFor('en');
export const hiLeafParams = () => leafFor('hi');
const shopAt = (L: Library, city: string, seg: string, slug: string) => {
  const l = L.listing(city, slug);
  return l && L.shopCatSlug(l) === seg ? l : undefined;
};
export async function leafMeta(lang: Lang, city: string, seg: string, slug: string): Promise<Metadata> {
  const L = await lib();
  const l = shopAt(L, city, seg, slug);
  if (!l) {
    const p = lang === 'en' ? L.pro(city, seg, slug) : undefined;
    return p ? proMeta(L, p) : { robots: { index: false } };
  }
  const area = areaName(L, lang, city, l.area);
  const cityN = cityName(L, lang, city);
  const cat = catLabel(L, lang, l.mainCategory ?? l.categories[0]);
  const place = [area, cityN].filter(Boolean).join(', ');
  const title = lang === 'hi' ? `${listingName(lang, l)}, ${place} | ${cat}` : `${l.name}, ${place} | ${cat.replace(/s$/, '')}`;
  const bio = pick(lang, l.bio, l.bioHi);
  return seoMeta({ lang, path: L.shopPath(lang, l), title, description: bio && bio.length <= 300 && !bio.includes('\n') ? bio : shopSummary(L, lang, l), image: l.photos[0] });
}
export async function leafPage(lang: Lang, city: string, seg: string, slug: string) {
  const L = await lib();
  const l = shopAt(L, city, seg, slug);
  if (!l) {
    const p = lang === 'en' ? L.pro(city, seg, slug) : undefined;
    return p ? proPage(L, p) : <NoData />;
  }
  const path = L.shopPath(lang, l);
  const crumbs: Crumb[] = cityCrumbs(L, lang, city);
  const cat = L.catBySlug(seg);
  if (cat) crumbs.push({ name: lang === 'hi' ? cat.labelHi : cat.label, path: urls.cityCat(lang, city, cat.slug) });
  crumbs.push({ name: listingName(lang, l), path });
  return <SeoShell lang={lang} city={city} path={path} crumbs={crumbs}><ShopProfile L={L} lang={lang} l={l} path={path} /></SeoShell>;
}
