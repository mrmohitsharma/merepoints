/** State and city pages: /rajasthan/ and /jaipur/. Every card and all the text are in the HTML; buttons only reveal. */
import Link from 'next/link';
import type { Metadata } from 'next';
import { Chips, Faq, JoinBox, JsonLd, NoData, SeoShell, ShopCard, cityCrumbs, homeCrumbs, seoMeta, shopSchema, sortShops } from '@/components/seo';
import { ProCard, hireSection, proSchema } from '@/components/pros';
import { LoadMore } from '@/components/load-more';
import { ReadMore } from '@/components/read-more';
import { type Lang, type Library, type SeoState, SITE, listingName, urls, verifiedCount } from '@/lib/seo-data';
import { T, cityAnswer, cityH1, join, keyword, keywordFaq, keywordIn, keywordLine, keywordShops, listFaq, listIntro, topCats } from '@/lib/seo-content';
import { MATERIALS } from '@/lib/seo-nav';

export const CARDS_PER_LOAD = 6;
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const chunk = <X,>(list: X[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/** Totals at the top. Anything that is zero is left out. */
export function Stats({ items }: { items: [number, string][] }) {
  const shown = items.filter(([n]) => n > 0);
  if (!shown.length) return null;
  return (
    <ul className="mt-5 flex flex-wrap gap-3">
      {shown.map(([n, label]) => <li key={label} className="min-w-28 rounded-2xl bg-white px-4 py-3 text-center ring-1 ring-forest/10"><span className="block text-2xl font-black text-forest">{n}</span><span className="text-sm text-muted">{label}</span></li>)}
    </ul>
  );
}

function Cards({ title, id, groups, total, label }: { title: string; id: string; groups: React.ReactNode[]; total: number; label?: string }) {
  if (!total) return null;
  return (
    <section id={id} className="mt-10 scroll-mt-24">
      <h2 className="text-2xl font-bold text-soil">{title}</h2>
      <LoadMore groups={groups} total={total} size={CARDS_PER_LOAD} label={label} />
    </section>
  );
}
const grid = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3';

// ---------------------------------------------------------------- /jaipur/
export function CityHub({ L, lang, city }: { L: Library; lang: Lang; city: string }) {
  const c = L.city(city);
  if (!c) return <NoData />;
  const t = T[lang], en = lang === 'en';
  const name = en ? c.name : c.nameHi;
  const path = urls.city(lang, city);
  const shops = sortShops(L.inCity(city));
  const people = en ? L.prosInCity(city) : [];
  const brands = L.brandsOf(shops);
  const o = { city, list: shops, what: en ? 'shops' : 'दुकानें', place: name };
  const h1 = cityH1(lang, name);
  // The Hindi page shows only Hindi text, so the English article is never repeated on a second address.
  const text = en ? L.cityContent(city) : [c.introHi, L.text(city)?.introHi].filter(Boolean).join('\n\n');
  const state = L.states().find((s) => s.cities.some((x) => x.slug === city));
  const nearby = L.nearbyCities(city);
  // The five shop types people search for get a tile, then their own section; every other shop follows once.
  const top = topCats(L, city).map((x) => ({ ...x, list: sortShops(x.list) }));
  const shown = new Set(top.flatMap((x) => x.list.slice(0, CARDS_PER_LOAD).map((l) => l.slug)));
  const rest = shops.filter((l) => !shown.has(l.slug));
  const others = L.catsOf(shops).filter(({ c: cat }) => !top.some((x) => x.code === cat.code));
  return (
    <SeoShell lang={lang} city={city} path={path} crumbs={cityCrumbs(L, lang, city)}>
      {shops.length + people.length > 0 && <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'ItemList', name: h1, url: `${SITE}${path}`, numberOfItems: shops.length + people.length,
        itemListElement: [...shops.map((l) => shopSchema(L, l)), ...people.map((p) => proSchema(L, p))].slice(0, 100).map((item, i) => ({ '@type': 'ListItem', position: i + 1, item })),
      }} />}
      <h1 className="mt-6 text-3xl font-black tracking-tight text-soil md:text-4xl">{h1}</h1>
      <p className="mt-3 max-w-3xl text-[17px] leading-relaxed text-soil/80">{cityAnswer(L, lang, city, name, shops)}</p>
      <nav aria-label={en ? 'Shop types' : 'दुकानों के प्रकार'} className="mt-6">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {top.map(({ code, cat, list }) => (
            <li key={code}>
              <Link href={list.length ? urls.cityCat(lang, city, cat!.slug) : '/list-free/'}
                className="flex h-full flex-col rounded-2xl bg-white p-4 ring-1 ring-forest/15 transition hover:bg-forest-50 hover:ring-forest/40">
                <span className="text-[17px] font-bold leading-snug text-soil">{keywordShops(lang, code)}</span>
                <span className="mt-2 text-2xl font-black text-forest">{list.length}</span>
                <span className="mt-auto pt-2 text-sm font-semibold text-forest">{list.length ? (en ? 'See all →' : 'सभी देखें →') : (en ? 'List your shop free →' : 'अपनी दुकान जोड़ें →')}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Stats items={en
        ? [[shops.length, shops.length === 1 ? 'Shop' : 'Shops'], [verifiedCount(shops), 'Verified shops'], [people.length, people.length === 1 ? 'Contractor' : 'Contractors'], [people.filter((p) => p.verified).length, 'Verified contractors'], [brands.length, brands.length === 1 ? 'Brand' : 'Brands']]
        : [[shops.length, 'दुकानें'], [verifiedCount(shops), 'सत्यापित दुकानें'], [brands.length, 'ब्रांड']]} />
      {top.filter((x) => x.list.length).map(({ code, cat, list }) => (
        <section key={code} id={cat!.slug} className="mt-10 scroll-mt-24">
          <h2 className="text-2xl font-bold text-soil">{keywordIn(lang, code, name)}</h2>
          <p className="mt-1 max-w-3xl text-[16px] text-soil/75">{keywordLine(L, lang, city, name, code, list)}</p>
          <ul className={`mt-4 ${grid}`}>{list.slice(0, CARDS_PER_LOAD).map((l) => <ShopCard key={l.slug} L={L} lang={lang} l={l} />)}</ul>
          <p className="mt-4"><Link href={urls.cityCat(lang, city, cat!.slug)} className="font-semibold text-forest hover:underline">
            {en ? `See all ${list.length} ${keyword(lang, code).toLowerCase()} shops in ${name} →` : `${name} की सभी ${list.length} ${keyword(lang, code)} की दुकानें देखें →`}
          </Link></p>
        </section>
      ))}
      <Cards id="shops" title={en ? `More shops in ${name}` : `${name} की और दुकानें`} total={rest.length} label={en ? 'Load more' : 'और देखें'}
        groups={chunk(rest, CARDS_PER_LOAD).map((g) => <ul key={g[0].slug} className={grid}>{g.map((l) => <ShopCard key={l.slug} L={L} lang={lang} l={l} />)}</ul>)} />
      <Cards id="contractors" title={`Contractors in ${name}`} total={people.length}
        groups={chunk(people, CARDS_PER_LOAD).map((g) => <ul key={g[0].slug} className={grid}>{g.map((p) => <ProCard key={p.slug} L={L} p={p} />)}</ul>)} />
      <Chips title={en ? 'More shop types' : 'और तरह की दुकानें'} items={others.map(({ c: cat, n }) => ({ label: t.catIn(en ? cat.label : cat.labelHi, name), href: urls.cityCat(lang, city, cat.slug), n }))} />
      <ReadMore title={en ? `About shops and contractors in ${name}` : `${name} के बारे में`} text={text} />
      {shops.length > 0 && <div className="mt-8 max-w-3xl space-y-3 text-[16px] leading-relaxed text-soil/80">{listIntro(L, lang, o).slice(1).map((p) => <p key={p}>{p}</p>)}</div>}
      <Chips title={t.popularBrands} items={brands.slice(0, 30).map(({ b, n }) => ({ label: b.name, href: urls.brand(lang, city, b.slug), n }))} />
      {en && <>
        {L.ratesOn && <Chips title="Today's rates" items={MATERIALS.map((m) => ({ label: m.menu, href: urls.rate(city, m.seg) }))} />}
        <Chips {...hireSection(L, city, L.trades)} />
        <Chips title="Wholesale" items={L.wholesale(city).length ? [{ label: `Wholesale markets in ${name}`, href: urls.wholesale(city) }] : []} />
        <Chips title={state?.hasPage ? `More cities in ${state.name}` : 'Other cities'} items={[
          ...nearby.map((x) => ({ label: x.name, href: urls.city('en', x.slug) })),
          ...(state?.hasPage ? [{ label: `All of ${state.name}`, href: urls.state(state.slug) }] : []),
          { label: 'All cities', href: '/cities/' },
        ]} />
      </>}
      <Faq lang={lang} items={[...keywordFaq(L, lang, city, name), ...listFaq(L, lang, o, L.text(city))]} />
      <JoinBox lang={lang} />
    </SeoShell>
  );
}

// ---------------------------------------------------------------- /rajasthan/
/** Every listed state as a button, the current one filled in. */
function StateBar({ L, current }: { L: Library; current: string }) {
  return (
    <nav aria-label="States" className="mt-5">
      <ul className="flex gap-2 overflow-x-auto p-0.5">
        {L.states().map((s) => (
          <li key={s.slug} className="shrink-0">
            <Link href={s.hasPage ? urls.state(s.slug) : `/cities/#${s.slug}`} aria-current={s.slug === current ? 'page' : undefined}
              className={`inline-block rounded-full px-4 py-1.5 text-[15px] font-semibold ring-1 ${s.slug === current ? 'bg-forest text-white ring-forest' : 'bg-white text-forest ring-forest/20 hover:bg-forest-50'}`}>{s.name} · {s.cities.length}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** All listed states with their cities, so one state page leads to every other. */
function AllStates({ L, current }: { L: Library; current: string }) {
  const others = L.states().filter((s) => s.slug !== current);
  if (!others.length) return null;
  return (
    <section className="mt-10">
      <h2 className="text-2xl font-bold text-soil">Other states and their cities</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {others.map((s) => (
          <div key={s.slug} className="rounded-2xl bg-white p-5 ring-1 ring-forest/10">
            <h3 className="text-lg font-bold text-soil"><Link href={s.hasPage ? urls.state(s.slug) : `/cities/#${s.slug}`} className="hover:text-forest hover:underline">{s.name}</Link></h3>
            <ul className="mt-3 flex flex-wrap gap-2">
              {s.cities.map((c) => <li key={c.slug}><Link href={urls.city('en', c.slug)} className="inline-block rounded-full bg-cream px-3 py-1 text-[15px] ring-1 ring-forest/10 hover:bg-forest-50">{c.name}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
function totals(L: Library, s: SeoState) {
  const shops = s.cities.flatMap((c) => L.inCity(c.slug));
  const people = s.cities.flatMap((c) => L.prosInCity(c.slug));
  return { shops, people, verifiedShops: verifiedCount(shops), verifiedPeople: people.filter((p) => p.verified).length };
}

/** One sentence or two made only from real counts and names. */
export function stateSummary(L: Library, s: SeoState) {
  const { shops, people, verifiedShops, verifiedPeople } = totals(L, s);
  const listed = [
    shops.length && `${count(shops.length, 'building material shop', 'building material shops')}${verifiedShops ? ` (${verifiedShops} verified)` : ''}`,
    people.length && `${count(people.length, 'contractor', 'contractors')}${verifiedPeople ? ` (${verifiedPeople} verified)` : ''}`,
  ].filter(Boolean) as string[];
  return `Mere Points lists ${join('en', listed)} in ${s.name}, across ${join('en', s.cities.slice(0, 6).map((c) => c.name))}${s.cities.length > 6 ? ' and more cities' : ''}.`;
}

export function stateMeta(L: Library, s: SeoState): Metadata {
  return seoMeta({ lang: 'en', englishOnly: true, path: urls.state(s.slug), title: `Shops and Contractors in ${s.name} | Mere Points`, description: stateSummary(L, s), noindex: !L.stateIndexable(s) });
}

function CityCard({ L, city }: { L: Library; city: string }) {
  const c = L.city(city)!;
  const shops = sortShops(L.inCity(city)), people = L.prosInCity(city);
  const names = (items: { name: string; href: string }[]) => items.map((x, i) => <span key={x.href}>{i > 0 && ', '}<Link href={x.href} className="underline decoration-forest/30 hover:text-forest">{x.name}</Link></span>);
  return (
    <li className="flex flex-col rounded-2xl border-2 border-forest/25 bg-white p-5 hover:border-forest">
      <h3 className="text-xl font-bold text-soil"><Link href={urls.city('en', city)} className="hover:text-forest hover:underline">{c.name}</Link></h3>
      <p className="mt-1 text-sm font-semibold text-muted">{[shops.length && count(shops.length, 'shop', 'shops'), people.length && count(people.length, 'contractor', 'contractors')].filter(Boolean).join(' · ')}</p>
      {shops.length > 0 && <p className="mt-2 text-[15px] text-soil/80"><b>Shops:</b> {names(shops.slice(0, 3).map((l) => ({ name: listingName('en', l), href: L.shopPath('en', l) })))}</p>}
      {people.length > 0 && <p className="mt-2 text-[15px] text-soil/80"><b>Contractors:</b> {names(people.slice(0, 3).map((p) => ({ name: p.name, href: L.proPath(p) })))}</p>}
      <p className="mt-auto pt-4"><Link href={urls.city('en', city)} className="text-sm font-bold text-forest hover:underline">View all in {c.name} →</Link></p>
    </li>
  );
}

export function StatePage({ L, s }: { L: Library; s: SeoState }) {
  const path = urls.state(s.slug);
  const { shops, people, verifiedShops, verifiedPeople } = totals(L, s);
  const byCategory = L.catsOf(shops).map(({ c }) => ({ c, cities: s.cities.map((city) => ({ city, n: L.inCityCat(city.slug, c.code).length })).filter((x) => x.n > 0) }));
  const byTrade = L.trades.map((t) => ({ t, cities: s.cities.map((city) => ({ city, n: L.prosIn(city.slug, t.slug).length })).filter((x) => x.n > 0) })).filter((x) => x.cities.length);
  const cityNames = join('en', s.cities.map((c) => c.name));
  const faq = [
    { q: `Which cities in ${s.name} are on Mere Points?`, a: `${cityNames}. A city appears here once a shop or contractor in it has been checked and approved.` },
    ...(shops.length ? [{ q: `How many building material shops are listed in ${s.name}?`, a: `${count(shops.length, 'shop is', 'shops are')} listed${verifiedShops ? `, and ${verifiedShops} of them ${verifiedShops === 1 ? 'is' : 'are'} verified` : ''}.` }] : []),
    ...(byTrade.length ? [{ q: `Which contractors can I find in ${s.name}?`, a: `${join('en', byTrade.map((x) => x.t.name))}. You reach them through Mere Points.` }] : []),
    { q: `My city in ${s.name} is not here. What can I do?`, a: 'List your shop, or register as a contractor and type the name of your city. Our team checks it and adds the city.' },
  ];
  return (
    <SeoShell lang="en" englishOnly path={path} menuCity={s.cities[0]?.slug} crumbs={[...homeCrumbs('en').slice(0, 1), { name: s.name, path }]}>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'ItemList', name: `Cities in ${s.name}`, url: `${SITE}${path}`, numberOfItems: s.cities.length, itemListElement: s.cities.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, url: `${SITE}${urls.city('en', c.slug)}` })) }} />
      <h1 className="mt-6 text-3xl font-black tracking-tight text-soil md:text-4xl">Building Material Shops and Contractors in {s.name}</h1>
      <p className="mt-3 max-w-3xl text-[17px] leading-relaxed text-soil/80">{stateSummary(L, s)}</p>
      <StateBar L={L} current={s.slug} />
      <Stats items={[[s.cities.length, s.cities.length === 1 ? 'City' : 'Cities'], [shops.length, shops.length === 1 ? 'Shop' : 'Shops'], [verifiedShops, 'Verified shops'], [people.length, people.length === 1 ? 'Contractor' : 'Contractors'], [verifiedPeople, 'Verified contractors']]} />
      <Cards id="cities" title={`Cities in ${s.name}`} total={s.cities.length}
        groups={chunk(s.cities, CARDS_PER_LOAD).map((g) => <ul key={g[0].slug} className={grid}>{g.map((c) => <CityCard key={c.slug} L={L} city={c.slug} />)}</ul>)} />
      <ReadMore title={`About shops and contractors in ${s.name}`} text={L.stateContent(s.slug)} />
      <AllStates L={L} current={s.slug} />
      {byCategory.map(({ c, cities }) => <Chips key={c.code} title={`${c.label} in ${s.name}`} items={cities.map(({ city, n }) => ({ label: `${c.label} in ${city.name}`, href: urls.cityCat('en', city.slug, c.slug), n }))} />)}
      {byTrade.map(({ t, cities }) => <Chips key={t.slug} title={`${t.name} in ${s.name}`} items={cities.map(({ city, n }) => ({ label: `${t.name} in ${city.name}`, href: urls.trade(city.slug, t.slug), n }))} />)}
      <Chips title="More" items={[{ label: 'All cities', href: '/cities/' }, { label: 'List your shop or register as a contractor', href: '/list-free/' }]} />
      <Faq lang="en" items={faq} />
      <JoinBox lang="en" />
    </SeoShell>
  );
}
