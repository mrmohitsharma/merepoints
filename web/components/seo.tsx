import Link from 'next/link';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { BadgeCheck, Clock, Gift, MapPin, MessageCircle, Navigation, ShieldCheck, Star, Store, Truck } from 'lucide-react';
import { SiteFooter, SiteHeader } from '@/components/site';
import { GoogleMap, GoogleRating } from '@/components/seo-google';
import { ProsAtShop } from '@/components/pros';
import { LinkBlocks } from '@/components/link-blocks';
import { ListFilters, type FilterGroup } from '@/components/list-filters';
import { type Lang, type Library, type SeoListing, SITE, listingName, otherLang, slugOf, urls, verifiedCount } from '@/lib/seo-data';
import { T, areaName, brandName, catLabel, catName, cityName, clip, pct, serviceName, shopSummary } from '@/lib/seo-content';

// ---------------------------------------------------------------- metadata
export function seoMeta(o: { lang: Lang; path: string; title: string; description: string; noindex?: boolean; image?: string; englishOnly?: boolean }): Metadata {
  const en = o.lang === 'en' ? o.path : otherLang('hi', o.path);
  const hi = o.lang === 'hi' ? o.path : otherLang('en', o.path);
  return {
    title: o.title,
    description: clip(o.description, 155),
    alternates: { canonical: `${SITE}${o.path}`, languages: o.englishOnly ? undefined : { 'en-IN': `${SITE}${en}`, 'hi-IN': `${SITE}${hi}`, 'x-default': `${SITE}${en}` } },
    robots: o.noindex ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: { title: o.title, description: clip(o.description), url: `${SITE}${o.path}`, siteName: 'Mere Points', locale: o.lang === 'hi' ? 'hi_IN' : 'en_IN', images: o.image ? [o.image] : ['/brand/icon-512.png'] },
  };
}

export function JsonLd({ data }: { data: unknown }) {
  // eslint-disable-next-line react/no-danger
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

// ---------------------------------------------------------------- page shell
export type Crumb = { name: string; path: string };

export function SeoShell({ lang, path, crumbs, city, menuCity, englishOnly, children }: { lang: Lang; path: string; crumbs: Crumb[]; city?: string; menuCity?: string; englishOnly?: boolean; children: ReactNode }) {
  const t = T[lang];
  return (
    <div lang={lang === 'hi' ? 'hi' : 'en'} className="min-h-screen bg-cream">
      <SiteHeader city={city} menuCity={menuCity} popup={false} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${SITE}${c.path}` })),
      }} />
      <main className="mx-auto max-w-6xl px-5 pb-16 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-muted">
            {crumbs.map((c, i) => (
              <span key={c.path} className="flex items-center gap-1">
                {i > 0 && <span aria-hidden>›</span>}
                {i === crumbs.length - 1 ? <span className="font-medium text-soil">{c.name}</span> : <Link href={c.path} className="hover:text-forest hover:underline">{c.name}</Link>}
              </span>
            ))}
          </nav>
          {!englishOnly && <Link href={otherLang(lang, path)} hrefLang={lang === 'hi' ? 'en' : 'hi'} className="rounded-full bg-white px-3 py-1 font-semibold text-forest ring-1 ring-forest/15 hover:bg-forest-50">{t.langSwitch}</Link>}
        </div>
        {children}
      </main>
      <SiteFooter city={city} menuCity={menuCity} />
    </div>
  );
}

export const homeCrumbs = (lang: Lang): Crumb[] => [{ name: T[lang].home, path: lang === 'hi' ? '/hi/explore/' : '/' }, { name: T[lang].explore, path: urls.explore(lang) }];
/** Home › State › City (Hindi pages have no state page). */
export function cityCrumbs(L: Library, lang: Lang, city: string): Crumb[] {
  const c = L.city(city)!;
  const state = lang === 'en' ? L.states().find((s) => s.hasPage && s.slug === slugOf(c.state)) : undefined;
  return [
    { name: T[lang].home, path: lang === 'hi' ? '/hi/explore/' : '/' },
    ...(state ? [{ name: state.name, path: urls.state(state.slug) }] : []),
    { name: lang === 'hi' ? c.nameHi : c.name, path: urls.city(lang, city) },
  ];
}

const SCHEMA_TYPE: Record<string, string> = { lights: 'HomeGoodsStore', furniture: 'HomeGoodsStore', hardware: 'HardwareStore', paints: 'HomeGoodsStore', sanitary: 'HomeGoodsStore' };
/** schema.org record of one shop, for its own page and for the lists it appears in. */
export function shopSchema(L: Library, l: SeoListing) {
  const city = L.city(l.city);
  return {
    '@type': SCHEMA_TYPE[l.categories[0]] ?? 'LocalBusiness', '@id': `${SITE}${L.shopPath('en', l)}#shop`,
    name: l.name, url: `${SITE}${L.shopPath('en', l)}`,
    image: l.photos.length ? l.photos : undefined,
    telephone: l.verified && l.phone ? `+${l.phone}` : undefined,
    address: { '@type': 'PostalAddress', streetAddress: [l.address, l.landmark].filter(Boolean).join(', '), addressLocality: [areaName(L, 'en', l.city, l.area), city?.name].filter(Boolean).join(', '), addressRegion: city?.state, postalCode: l.pincode ?? undefined, addressCountry: 'IN' },
    geo: l.lat != null ? { '@type': 'GeoCoordinates', latitude: l.lat, longitude: l.lng } : undefined,
    brand: l.brands.length ? l.brands.map((b) => ({ '@type': 'Brand', name: brandName(L, b) })) : undefined,
  };
}

// ---------------------------------------------------------------- small pieces
export function Chips({ title, items }: { title: string; items: { label: string; href: string; n?: number }[] }) {
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold text-soil">{title}</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((x) => (
          <li key={x.href}>
            <Link href={x.href} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[15px] font-medium text-soil ring-1 ring-forest/15 hover:bg-forest-50 hover:text-forest">
              {x.label}{x.n != null && <span className="text-sm text-muted">{x.n}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Faq({ lang, items }: { lang: Lang; items: { q: string; a: string }[] }) {
  if (!items.length) return null;
  return (
    <section className="mt-10">
      <h2 className="text-xl font-bold text-soil">{T[lang].faq}</h2>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }} />
      <div className="mt-3 divide-y divide-forest/10 rounded-2xl bg-white ring-1 ring-forest/10">
        {items.map((f) => (
          <details key={f.q} className="group p-5">
            <summary className="cursor-pointer list-none font-semibold text-soil marker:hidden">{f.q}</summary>
            <p className="mt-2 leading-relaxed text-muted">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** `compact` drops the explanation, which the city page already carries. */
export function JoinBox({ lang, compact }: { lang: Lang; compact?: boolean }) {
  const t = T[lang];
  return (
    <aside className="mt-10 flex flex-col gap-3 rounded-2xl bg-forest p-6 text-white sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-4">
        <Gift className="mt-1 shrink-0 text-haldi" size={28} />
        <div><p className="text-lg font-bold">{t.joinTitle}</p>{!compact && <p className="mt-1 max-w-2xl text-white/80">{t.joinBody}</p>}</div>
      </div>
      <Link href="/#kaise" className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg bg-haldi px-5 font-bold text-soil hover:bg-gold-light">{t.joinCta}</Link>
    </aside>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-haldi" aria-label={`${value} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={15} fill={i <= Math.round(value) ? 'currentColor' : 'none'} />)}
    </span>
  );
}

// ---------------------------------------------------------------- shop card (lists)
export function VerifiedBadge({ lang }: { lang: Lang }) {
  return <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ok px-3 py-1 text-sm font-extrabold text-white shadow-sm ring-2 ring-ok/25"><ShieldCheck size={17} strokeWidth={2.5} />{lang === 'hi' ? 'सत्यापित' : 'Verified'}</span>;
}
const tradeName = (lang: Lang, t: string) => (t === 'wholesale' ? (lang === 'hi' ? 'थोक' : 'Wholesale') : lang === 'hi' ? 'खुदरा' : 'Retail');

/** Buyers reach a shop on WhatsApp only, never by call. A verified shop with its own number gets the message directly;
 *  every other shop's messages come to the Mere Points desk, with the shop's name already typed in. */
export const WA_DESK = '919664403568';
export function shopWhatsApp(L: Library, lang: Lang, l: SeoListing) {
  const own = l.verified && l.phone ? l.phone.replace(/\D/g, '') : '';
  const to = own ? (own.length === 10 ? `91${own}` : own) : WA_DESK;
  const where = [areaName(L, 'en', l.city, l.area), cityName(L, 'en', l.city)].filter(Boolean).join(', ');
  const text = lang === 'hi'
    ? `नमस्ते, मुझे ${l.name} (${where}) के बारे में जानकारी चाहिए। यह दुकान मुझे Mere Points पर मिली।`
    : `Hello, I want to enquire about ${l.name} (${where}). I found this shop on Mere Points.`;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

export function ShopCard({ L, lang, l }: { L: Library; lang: Lang; l: SeoListing }) {
  const t = T[lang];
  const area = areaName(L, lang, l.city, l.area);
  const addr = [l.address, l.landmark, area, cityName(L, lang, l.city), l.pincode].filter(Boolean).join(', ');
  const wa = shopWhatsApp(L, lang, l);
  return (
    <li data-area={l.area ?? ''} data-trade={(l.trade ?? []).join(' ')} data-service={l.services.join(' ')} data-brand={l.brands.join(' ')}
      className="flex flex-col rounded-2xl border-2 border-forest/55 bg-white p-5 transition hover:border-forest hover:shadow-md [&[hidden]]:hidden">
      <article className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold leading-snug text-soil"><Link href={L.shopPath(lang, l)} className="hover:text-forest hover:underline">{listingName(lang, l)}</Link></h3>
          {l.verified && <VerifiedBadge lang={lang} />}
        </div>
        <p className="mt-1 flex gap-1 text-sm text-muted"><MapPin size={14} className="mt-0.5 shrink-0" /><span>{addr}</span></p>
        {l.hours && <p className="mt-1 flex gap-1 text-sm text-muted"><Clock size={14} className="mt-0.5 shrink-0" /><span>{l.hours}</span></p>}
        {l.member && <p className="mt-2"><span className="inline-flex items-center gap-1 rounded-full bg-haldi/20 px-2.5 py-1 text-xs font-bold text-gold"><BadgeCheck size={14} />{t.earnShort(pct(l.member))}</span></p>}
        {l.rating && <p className="mt-2 flex items-center gap-1.5 text-sm"><Stars value={l.rating.value} /><span className="font-semibold">{l.rating.value}</span><span className="text-muted">({l.rating.count})</span></p>}
        <p className="mt-2 text-[15px] text-soil/80">{l.categories.map((c) => catName(L, lang, c)).join(' · ')}</p>
        {(lang === 'hi' ? l.bioHi || l.bio : l.bio) && <p className="mt-2 line-clamp-3 text-[15px] text-soil/80">{lang === 'hi' ? l.bioHi || l.bio : l.bio}</p>}
        {l.brands.length > 0 && <p className="mt-2 flex flex-wrap gap-1.5">{l.brands.slice(0, 5).map((b) => <span key={b} className="rounded bg-cream px-2 py-0.5 text-xs font-medium text-soil ring-1 ring-forest/10">{brandName(L, b)}</span>)}</p>}
        {(l.trade?.length || l.services.length > 0) ? <p className="mt-2 flex flex-wrap gap-1.5">
          {(l.trade ?? []).map((x) => <span key={x} className="rounded bg-haldi/20 px-2 py-0.5 text-xs font-bold text-soil">{tradeName(lang, x)}</span>)}
          {l.services.slice(0, 3).map((x) => <span key={x} className="rounded bg-forest-50 px-2 py-0.5 text-xs font-medium text-forest">{serviceName(L, lang, x)}</span>)}
        </p> : null}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
          <a href={wa} target="_blank" rel="noopener nofollow" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1f8f4e] px-3 text-sm font-bold text-white hover:bg-[#187a41]"><MessageCircle size={15} />WhatsApp</a>
          <Link href={L.shopPath(lang, l)} className="ml-auto text-sm font-bold text-forest hover:underline">{t.viewShop} →</Link>
        </div>
      </article>
    </li>
  );
}

/** Verified shops first, then Mere Points shops, then those with reviews, then by name. */
export const sortShops = (list: SeoListing[]) =>
  [...list].sort((a, b) => Number(!!b.verified) - Number(!!a.verified) || Number(!!b.member) - Number(!!a.member) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0) || a.name.localeCompare(b.name));

export function ShopList({ L, lang, list, name, path, filters = true }: { L: Library; lang: Lang; list: SeoListing[]; name: string; path: string; filters?: boolean }) {
  const sorted = sortShops(list);
  const city = sorted[0]?.city;
  const some = (f: (l: SeoListing) => boolean) => sorted.some(f);
  const groups: FilterGroup[] = !city || !filters ? [] : [
    { key: 'area' as const, title: lang === 'hi' ? 'इलाका' : 'Locality', items: L.areasOf(city, sorted).slice(0, 15).map(({ a }) => ({ v: a.slug, label: lang === 'hi' ? a.nameHi : a.name })) },
    { key: 'trade' as const, title: lang === 'hi' ? 'बिक्री' : 'Sells', items: ['wholesale', 'retail'].filter((x) => some((l) => !!l.trade?.includes(x))).map((x) => ({ v: x, label: tradeName(lang, x) })) },
    { key: 'service' as const, title: lang === 'hi' ? 'बिल' : 'Billing', items: some((l) => l.services.includes('gst_bill')) ? [{ v: 'gst_bill', label: serviceName(L, lang, 'gst_bill') }] : [] },
    { key: 'brand' as const, title: lang === 'hi' ? 'ब्रांड' : 'Brands', items: L.brandsOf(sorted).slice(0, 12).map(({ b }) => ({ v: b.slug, label: b.name })) },
  ].filter((g) => g.items.length > 0);
  if (!sorted.length) {
    return <p className="mt-6 rounded-2xl bg-white p-6 text-muted ring-1 ring-forest/10">No shops are listed here yet. <Link href="/get-started/" className="font-bold text-forest underline">List your shop</Link>.</p>;
  }
  return (
    <section aria-label={name}>
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'ItemList', name, url: `${SITE}${path}`, numberOfItems: sorted.length,
        itemListElement: sorted.slice(0, 60).map((l, i) => ({ '@type': 'ListItem', position: i + 1, item: shopSchema(L, l) })),
      }} />
      <ListFilters groups={groups} listId="shop-list" />
      <ul id="shop-list" className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{sorted.map((l) => <ShopCard key={l.slug} L={L} lang={lang} l={l} />)}</ul>
    </section>
  );
}

/** Body of every list page: heading, short answer, shops, then local detail, links to related pages and FAQ. */
export function ListBody({ L, lang, h1, answer, intro, list, sections, faq, path }: {
  L: Library; lang: Lang; h1: string; answer: string; intro: string[]; list: SeoListing[]; path: string;
  sections: { title: string; items: { label: string; href: string; n?: number }[] }[]; faq: { q: string; a: string }[];
}) {
  const v = verifiedCount(list);
  return (
    <>
      <h1 className="mt-6 text-3xl font-black tracking-tight text-soil md:text-4xl">{h1}</h1>
      <p className="mt-3 max-w-3xl text-[17px] leading-relaxed text-soil/80">{answer}</p>
      {v > 0 && <p className="mt-2 flex items-center gap-1.5 text-sm font-bold text-forest"><ShieldCheck size={16} />{lang === 'hi' ? `${v} सत्यापित दुकानें` : `${v} verified ${v === 1 ? 'shop' : 'shops'}`}</p>}
      <ShopList L={L} lang={lang} list={list} name={h1} path={path} />
      {intro.length > 0 && list.length > 0 && <div className="mt-8 max-w-3xl space-y-3 text-[17px] leading-relaxed text-soil/80">{intro.map((p) => <p key={p}>{p}</p>)}</div>}
      {sections.map((s) => <Chips key={s.title} title={s.title} items={s.items} />)}
      <Faq lang={lang} items={faq} />
      <JoinBox lang={lang} compact />
    </>
  );
}

// ---------------------------------------------------------------- shop profile
export function ShopProfile({ L, lang, l, path }: { L: Library; lang: Lang; l: SeoListing; path: string }) {
  const t = T[lang];
  const area = areaName(L, lang, l.city, l.area);
  const city = cityName(L, lang, l.city);
  const name = listingName(lang, l);
  const bio = lang === 'hi' ? l.bioHi || l.bio : l.bio;
  const addr = [l.address, l.landmark, area, city, l.pincode].filter(Boolean).join(', ');
  const dir = l.lat != null && l.lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lng}${l.googlePlaceId ? `&destination_place_id=${l.googlePlaceId}` : ''}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${l.name}, ${addr}`)}${l.googlePlaceId ? `&query_place_id=${l.googlePlaceId}` : ''}`;
  const wa = shopWhatsApp(L, lang, l);
  const peers = L.siblingShops(l);
  const mainCat = L.catBySlug(L.shopCatSlug(l));
  const trades = lang === 'en' ? L.tradesForCats(l.categories).filter((x) => L.tradeIndexable(l.city, x.slug)) : [];
  const what = mainCat ? (lang === 'hi' ? mainCat.labelHi : mainCat.label) : '';
  // Only while there is no checked shop to link to do the nearby cards fill the gap.
  const related = peers.length ? [] : L.related(l);

  return (
    <>
      <JsonLd data={{
        '@context': 'https://schema.org', ...shopSchema(L, l),
        url: `${SITE}${path}`, description: bio || shopSummary(L, 'en', l),
        hasMap: l.googleMapsUrl ?? undefined,
        foundingDate: l.sinceYear ? String(l.sinceYear) : undefined,
        // Only our own verified-buyer reviews (Google's are shown live and never marked up as ours).
        aggregateRating: l.rating ? { '@type': 'AggregateRating', ratingValue: l.rating.value, reviewCount: l.rating.count, bestRating: 5, worstRating: 1 } : undefined,
        review: l.reviews.length ? l.reviews.map((r) => ({ '@type': 'Review', author: { '@type': 'Person', name: r.who }, reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5 }, reviewBody: r.body, datePublished: r.date.slice(0, 10) })) : undefined,
      }} />

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div>
          <div className="rounded-2xl border-2 border-forest bg-white p-5">
          <p className="text-sm font-semibold uppercase tracking-wide text-gold">{l.categories.map((c) => catName(L, lang, c)).join(' · ')}</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-soil md:text-4xl">{name}</h1>
          {l.verified && <p className="mt-2"><VerifiedBadge lang={lang} /></p>}
          <p className="mt-2 flex items-center gap-1.5 text-muted"><MapPin size={16} />{[area, city].filter(Boolean).join(', ')}{l.sinceYear ? <> · {t.since(l.sinceYear)}</> : null}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            {l.rating && <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 ring-1 ring-forest/10"><Stars value={l.rating.value} /><b>{l.rating.value}</b><span className="text-muted">({l.rating.count}) · Mere Points</span></span>}
            {l.googlePlaceId && <GoogleRating placeId={l.googlePlaceId} label={t.ratingOnGoogle} />}
          </div>

          </div>

          {l.photos.length > 0 && (
            <div className="mt-6 flex snap-x gap-3 overflow-x-auto pb-2">
              {l.photos.map((p, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={p} src={p} alt={`${l.name} ${i === 0 ? '' : i + 1}`.trim()} loading={i ? 'lazy' : 'eager'} className="h-56 w-auto shrink-0 snap-start rounded-2xl object-cover ring-1 ring-forest/10" />
              ))}
            </div>
          )}

          <div className="mt-6 space-y-3 text-[17px] leading-relaxed text-soil/85">
            {(bio || shopSummary(L, lang, l)).split(/\n{2,}/).map((p) => <p key={p}>{p}</p>)}
          </div>

          {l.member && (
            <div className="mt-6 flex gap-3 rounded-2xl bg-haldi/15 p-5 ring-1 ring-haldi/40">
              <BadgeCheck className="shrink-0 text-gold" size={26} />
              <div>
                <p className="font-bold text-soil">{t.onMp}</p>
                <p className="text-soil/80">{t.earn(pct(l.member))}</p>
                {l.member.customers >= 5 && <p className="mt-1 text-sm text-muted">{t.members(l.member.customers)}</p>}
              </div>
            </div>
          )}

          {l.brands.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-bold text-soil">{t.brands}</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {l.brands.map((b) => (
                  <li key={b}><Link href={urls.brand(lang, l.city, b)} className="inline-block rounded-full bg-white px-3.5 py-1.5 text-[15px] font-medium ring-1 ring-forest/15 hover:bg-forest-50">{brandName(L, b)}</Link></li>
                ))}
              </ul>
            </section>
          )}

          {l.services.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-bold text-soil">{t.services}</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {l.services.map((s) => <li key={s} className="flex items-center gap-2 text-soil/85"><Truck size={16} className="text-forest" />{serviceName(L, lang, s)}</li>)}
              </ul>
            </section>
          )}

          <section className="mt-8">
            <h2 className="text-xl font-bold text-soil">{t.reviews}</h2>
            {l.reviews.length === 0 ? <p className="mt-2 text-muted">{t.noReviews}</p> : (
              <ul className="mt-3 space-y-3">
                {l.reviews.map((r) => (
                  <li key={r.who + r.date} className="rounded-2xl bg-white p-4 ring-1 ring-forest/10">
                    <p className="flex items-center gap-2 text-sm"><Stars value={r.rating} /><b>{r.who}</b><span className="text-muted">· {t.verified} · {r.date.slice(0, 10)}</span></p>
                    <p className="mt-1 text-soil/85">{r.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border-2 border-forest bg-white p-5">
            <p className="flex gap-2 text-soil"><MapPin className="mt-0.5 shrink-0 text-forest" size={18} /><span><b className="block text-sm text-muted">{t.address}</b>{addr}</span></p>
            {l.hours && <p className="mt-3 flex gap-2 text-soil"><Clock className="mt-0.5 shrink-0 text-forest" size={18} /><span><b className="block text-sm text-muted">{t.hours}</b>{l.hours}</span></p>}
            <div className="mt-4 grid gap-2">
              <a href={wa} target="_blank" rel="noopener nofollow" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#1f8f4e] font-bold text-white hover:bg-[#187a41]"><MessageCircle size={18} />{lang === 'hi' ? 'WhatsApp पर पूछें' : 'Ask on WhatsApp'}</a>
              <a href={dir} target="_blank" rel="noopener" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white font-bold text-forest ring-1 ring-forest/25 hover:bg-forest-50"><Navigation size={18} />{t.directions}</a>
              {l.googleMapsUrl && <a href={l.googleMapsUrl} target="_blank" rel="noopener" className="text-center text-sm font-semibold text-forest hover:underline">{t.seeOnGoogle}</a>}
            </div>
          </div>
          <GoogleMap placeId={l.googlePlaceId} lat={l.lat} lng={l.lng} query={`${l.name}, ${addr}`} title={l.name} />
          {!l.member && (
            <div className="rounded-2xl bg-white p-5 ring-1 ring-haldi/50">
              <p className="flex items-center gap-2 font-bold text-soil"><Store size={18} className="text-gold" />{t.claimTitle}</p>
              <p className="mt-1 text-sm text-muted">{t.claimBody}</p>
              <Link href={`/get-started/?claim=${l.slug}`} className="mt-3 inline-flex h-10 w-full items-center justify-center rounded-lg bg-haldi font-bold text-soil hover:bg-gold-light">{t.claimCta}</Link>
            </div>
          )}
        </aside>
      </div>

      {lang === 'en' && <ProsAtShop L={L} l={l} />}

      <LinkBlocks blocks={[
        mainCat && peers.length ? { title: lang === 'hi' ? `${city} में और सत्यापित ${what}` : `Other verified ${what.toLowerCase()} in ${city}`, items: [
          ...peers.map((x) => ({ label: listingName(lang, x), href: L.shopPath(lang, x), sub: areaName(L, lang, x.city, x.area) })),
          { label: T[lang].catIn(what, city), href: urls.cityCat(lang, l.city, mainCat.slug) },
        ] } : null,
        trades.length ? { title: 'Contractors for this work', items: trades.map((x) => ({ label: `Verified ${x.name} in ${city}`, href: urls.trade(l.city, x.slug) })) } : null,
      ]} />

      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="text-xl font-bold text-soil">{t.nearby}</h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{related.map((x) => <ShopCard key={x.slug} L={L} lang={lang} l={x} />)}</ul>
        </section>
      )}
      <Chips title={t.moreIn([area, city].filter(Boolean).join(', '))} items={[
        ...l.categories.filter((c) => L.catByCode(c)).flatMap((c) => [
          { label: T[lang].catIn(catLabel(L, lang, c), city), href: urls.cityCat(lang, l.city, L.catByCode(c)!.slug) },
        ]),
        { label: t.allShopsIn(city), href: urls.city(lang, l.city) },
      ]} />
      <JoinBox lang={lang} />
    </>
  );
}

/** Shown on a route's placeholder page when there is no shop data in the build. */
export function NoData() {
  return <div className="min-h-screen bg-cream"><SiteHeader /><main className="mx-auto max-w-3xl px-5 py-20 text-center text-muted">No shops published yet.</main><SiteFooter /></div>;
}
