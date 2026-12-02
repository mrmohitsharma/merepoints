/**
 * Every public SEO page, as functions shared by the English routes (/jaipur/…) and the Hindi ones (/hi/jaipur/…).
 * Each page type has: params (which pages to build), meta (title, description, canonical, noindex) and page.
 */
import Link from 'next/link';
import type { Metadata } from 'next';
import { ListBody, NoData, SeoShell, ShopProfile, homeCrumbs, seoMeta, type Crumb } from '@/components/seo';
import { type Lang, type Library, MIN_SHOPS_TO_INDEX, NONE, lib, listingName, pick, urls } from '@/lib/seo-data';
import { T, areaName, catLabel, cityName, listFaq, listIntro, shopSummary } from '@/lib/seo-content';

const none = <K extends string>(...keys: K[]) => [Object.fromEntries(keys.map((k) => [k, NONE])) as Record<K, string>];
const ownIntro = (L: Library, lang: Lang, key: string) => {
  const t = L.text(key);
  const s = t ? pick(lang, t.intro, t.introHi) : '';
  return s ? s.split(/\n{2,}/) : [];
};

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
            <section key={c.slug} className="rounded-2xl bg-white p-6 ring-1 ring-forest/10">
              <h2 className="text-2xl font-bold"><Link href={urls.city(lang, c.slug)} className="text-soil hover:text-forest hover:underline">{t.shopsIn(lang === 'hi' ? c.nameHi : c.name)}</Link></h2>
              <p className="mt-1 text-muted">{list.length} {t.shops}</p>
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
  return seoMeta({ lang, path: urls.city(lang, city), title: `${T[lang].shopsIn(name)} | Mere Points`, description: listIntro(L, lang, { city, list, what: T[lang].shops, place: name }).join(' '), noindex: list.length < MIN_SHOPS_TO_INDEX });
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
  return (
    <SeoShell lang={lang} path={path} crumbs={[...homeCrumbs(lang), { name, path }]}>
      <ListBody L={L} lang={lang} path={path} h1={t.shopsIn(name)} list={list}
        intro={[...(own ? own.split(/\n{2,}/) : []), ...ownIntro(L, lang, city), ...listIntro(L, lang, { city, list, what: lang === 'hi' ? 'बिल्डिंग मटेरियल की दुकानों' : 'building material shops', place: name })]}
        sections={[
          { title: t.byCategory, items: L.catsOf(list).map(({ c: cat, n }) => ({ label: lang === 'hi' ? cat.labelHi : cat.label, href: urls.cityCat(lang, city, cat.slug), n })) },
          { title: t.popularAreas, items: L.areasOf(city, list).map(({ a, n }) => ({ label: lang === 'hi' ? a.nameHi : a.name, href: urls.area(lang, city, a.slug), n })) },
          { title: t.popularBrands, items: L.brandsOf(list).slice(0, 30).map(({ b, n }) => ({ label: b.name, href: urls.brand(lang, city, b.slug), n })) },
        ]}
        faq={listFaq(L, lang, { city, list, what: lang === 'hi' ? 'बिल्डिंग मटेरियल की दुकानें' : 'building material shops', place: name }, L.text(city))} />
    </SeoShell>
  );
}

// ---------------------------------------------------------------- /jaipur/plywood-shops/  and  /jaipur/malviya-nagar/
export async function segParams() {
  const L = await lib();
  const p = [
    ...L.cityCatPages().map((x) => ({ city: x.city, seg: x.cat })),
    ...L.areaPages().map((x) => ({ city: x.city, seg: x.area })),
  ];
  return p.length ? p : none('city', 'seg');
}

function segInfo(L: Library, lang: Lang, city: string, seg: string) {
  const c = L.city(city);
  if (!c) return null;
  const cityN = lang === 'hi' ? c.nameHi : c.name;
  const cat = L.catBySlug(seg);
  if (cat) {
    const list = L.inCityCat(city, cat.code);
    const what = lang === 'hi' ? cat.labelHi : cat.label;
    return { kind: 'cat' as const, list, what, place: cityN, h1: T[lang].catIn(what, cityN), path: urls.cityCat(lang, city, seg), key: `${city}/${seg}`, cat, cityN };
  }
  const area = L.area(city, seg);
  if (area) {
    const list = L.inArea(city, seg);
    const place = `${lang === 'hi' ? area.nameHi : area.name}, ${cityN}`;
    return { kind: 'area' as const, list, what: lang === 'hi' ? 'बिल्डिंग मटेरियल की दुकानों' : 'building material shops', place, h1: T[lang].shopsIn(place), path: urls.area(lang, city, seg), key: `${city}/${seg}`, area, cityN };
  }
  return null;
}

export async function segMeta(lang: Lang, city: string, seg: string): Promise<Metadata> {
  const L = await lib();
  const s = segInfo(L, lang, city, seg);
  if (!s) return { robots: { index: false } };
  return seoMeta({ lang, path: s.path, title: `${s.h1} | Mere Points`, description: listIntro(L, lang, { city, list: s.list, what: s.what, place: s.place, area: s.kind === 'area' ? seg : undefined }).join(' '), noindex: s.list.length < MIN_SHOPS_TO_INDEX });
}

export async function segPage(lang: Lang, city: string, seg: string) {
  const L = await lib();
  const s = segInfo(L, lang, city, seg);
  if (!s) return <NoData />;
  const t = T[lang];
  const crumbs: Crumb[] = [...homeCrumbs(lang), { name: s.cityN, path: urls.city(lang, city) }, { name: s.kind === 'cat' ? s.what : areaName(L, lang, city, seg), path: s.path }];
  const o = { city, list: s.list, what: s.what, place: s.place, area: s.kind === 'area' ? seg : undefined };
  const sections = s.kind === 'cat'
    ? [
        { title: t.popularAreas, items: L.areasOf(city, s.list).map(({ a, n }) => ({ label: t.catIn(s.what, lang === 'hi' ? a.nameHi : a.name), href: urls.areaCat(lang, city, a.slug, seg), n })) },
        { title: t.popularBrands, items: L.brandsOf(s.list).slice(0, 30).map(({ b, n }) => ({ label: t.brandDealers(b.name, s.cityN), href: urls.brand(lang, city, b.slug), n })) },
        { title: t.categories, items: L.catsOf(L.inCity(city)).filter(({ c }) => c.slug !== seg).map(({ c, n }) => ({ label: t.catIn(lang === 'hi' ? c.labelHi : c.label, s.cityN), href: urls.cityCat(lang, city, c.slug), n })) },
      ]
    : [
        { title: t.byCategory, items: L.catsOf(s.list).map(({ c, n }) => ({ label: lang === 'hi' ? c.labelHi : c.label, href: urls.areaCat(lang, city, seg, c.slug), n })) },
        { title: t.popularBrands, items: L.brandsOf(s.list).slice(0, 20).map(({ b, n }) => ({ label: b.name, href: urls.brand(lang, city, b.slug), n })) },
        { title: t.areas, items: L.areasOf(city, L.inCity(city)).filter(({ a }) => a.slug !== seg).slice(0, 20).map(({ a, n }) => ({ label: lang === 'hi' ? a.nameHi : a.name, href: urls.area(lang, city, a.slug), n })) },
      ];
  return (
    <SeoShell lang={lang} path={s.path} crumbs={crumbs}>
      <ListBody L={L} lang={lang} path={s.path} h1={s.h1} list={s.list} intro={[...ownIntro(L, lang, s.key), ...listIntro(L, lang, o)]}
        sections={sections} faq={listFaq(L, lang, o, L.text(s.key))} />
    </SeoShell>
  );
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
  return seoMeta({ lang, path: s.path, title: `${s.h1} | Mere Points`, description: listIntro(L, lang, { city, list: s.list, what: s.what, place: s.place, area }).join(' '), noindex: s.list.length < MIN_SHOPS_TO_INDEX });
}
export async function areaCatPage(lang: Lang, city: string, area: string, catSlug: string) {
  const L = await lib();
  const s = areaCatInfo(L, lang, city, area, catSlug);
  if (!s) return <NoData />;
  const t = T[lang];
  const o = { city, list: s.list, what: s.what, place: s.place, area };
  // Same category in other areas of the city: the main internal links for this page type.
  const otherAreas = L.areasOf(city, L.inCityCat(city, s.cat.code)).filter(({ a }) => a.slug !== area);
  return (
    <SeoShell lang={lang} path={s.path} crumbs={[...homeCrumbs(lang), { name: s.cityN, path: urls.city(lang, city) }, { name: s.areaN, path: urls.area(lang, city, area) }, { name: s.what, path: s.path }]}>
      <ListBody L={L} lang={lang} path={s.path} h1={s.h1} list={s.list} intro={[...ownIntro(L, lang, s.key), ...listIntro(L, lang, o)]}
        sections={[
          { title: t.moreIn(s.cityN), items: [{ label: t.catIn(s.what, s.cityN), href: urls.cityCat(lang, city, catSlug) }, ...otherAreas.map(({ a, n }) => ({ label: t.catIn(s.what, lang === 'hi' ? a.nameHi : a.name), href: urls.areaCat(lang, city, a.slug, catSlug), n }))] },
          { title: t.byCategory, items: L.catsOf(L.inArea(city, area)).filter(({ c }) => c.slug !== catSlug).map(({ c, n }) => ({ label: t.catIn(lang === 'hi' ? c.labelHi : c.label, s.areaN), href: urls.areaCat(lang, city, area, c.slug), n })) },
        ]}
        faq={listFaq(L, lang, o, L.text(s.key))} />
    </SeoShell>
  );
}

// ---------------------------------------------------------------- /jaipur/brands/century-ply/
export async function brandParams() {
  const L = await lib();
  const p = L.brandPages().map((x) => ({ city: x.city, brand: x.brand }));
  return p.length ? p : none('city', 'brand');
}
function brandInfo(L: Library, lang: Lang, city: string, slug: string) {
  const c = L.city(city), b = L.brand(slug);
  if (!c || !b) return null;
  const cityN = lang === 'hi' ? c.nameHi : c.name;
  return { b, cityN, list: L.withBrand(city, slug), path: urls.brand(lang, city, slug), h1: T[lang].brandDealers(b.name, cityN), key: `${city}/brands/${slug}` };
}
export async function brandMeta(lang: Lang, city: string, brand: string): Promise<Metadata> {
  const L = await lib();
  const s = brandInfo(L, lang, city, brand);
  if (!s) return { robots: { index: false } };
  const what = lang === 'hi' ? `${s.b.name} बेचने वाली दुकानों` : `shops selling ${s.b.name}`;
  return seoMeta({ lang, path: s.path, title: `${s.h1} | Mere Points`, description: listIntro(L, lang, { city, list: s.list, what, place: s.cityN }).join(' '), noindex: s.list.length < MIN_SHOPS_TO_INDEX });
}
export async function brandPage(lang: Lang, city: string, brand: string) {
  const L = await lib();
  const s = brandInfo(L, lang, city, brand);
  if (!s) return <NoData />;
  const t = T[lang];
  const what = lang === 'hi' ? `${s.b.name} बेचने वाली दुकानों` : `shops selling ${s.b.name}`;
  const o = { city, list: s.list, what, place: s.cityN };
  const sameCat = L.brandsOf(L.inCity(city)).filter(({ b }) => b.slug !== brand && b.categories.some((c) => s.b.categories.includes(c)));
  return (
    <SeoShell lang={lang} path={s.path} crumbs={[...homeCrumbs(lang), { name: s.cityN, path: urls.city(lang, city) }, { name: t.brandDealers(s.b.name, s.cityN), path: s.path }]}>
      <ListBody L={L} lang={lang} path={s.path} h1={s.h1} list={s.list} intro={[...ownIntro(L, lang, s.key), ...listIntro(L, lang, o)]}
        sections={[
          { title: t.popularAreas, items: L.areasOf(city, s.list).map(({ a, n }) => ({ label: lang === 'hi' ? a.nameHi : a.name, href: urls.area(lang, city, a.slug), n })) },
          { title: t.popularBrands, items: sameCat.slice(0, 20).map(({ b, n }) => ({ label: t.brandDealers(b.name, s.cityN), href: urls.brand(lang, city, b.slug), n })) },
          { title: t.categories, items: s.b.categories.map((code) => L.catByCode(code)).filter(Boolean).map((c) => ({ label: t.catIn(lang === 'hi' ? c!.labelHi : c!.label, s.cityN), href: urls.cityCat(lang, city, c!.slug) })) },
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
  return seoMeta({ lang, path: urls.shop(lang, city, slug), title, description: bio || shopSummary(L, lang, l), image: l.photos[0] });
}
export async function shopPage(lang: Lang, city: string, slug: string) {
  const L = await lib();
  const l = L.listing(city, slug);
  if (!l) return <NoData />;
  const path = urls.shop(lang, city, slug);
  const cityN = cityName(L, lang, city);
  const crumbs: Crumb[] = [...homeCrumbs(lang), { name: cityN, path: urls.city(lang, city) }];
  const cat = L.catByCode(l.categories[0]);
  if (cat) crumbs.push({ name: lang === 'hi' ? cat.labelHi : cat.label, path: urls.cityCat(lang, city, cat.slug) });
  crumbs.push({ name: listingName(lang, l), path });
  return <SeoShell lang={lang} path={path} crumbs={crumbs}><ShopProfile L={L} lang={lang} l={l} path={path} /></SeoShell>;
}

