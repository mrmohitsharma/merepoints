/** Tradespeople pages: /jaipur/painters/ and /jaipur/painters/ramesh-kumar/. English only. */
import Link from 'next/link';
import type { Metadata } from 'next';
import { MapPin, MessageCircle, Phone, Store, Wrench } from 'lucide-react';
import { Chips, Faq, JsonLd, SeoShell, VerifiedBadge, cityCrumbs, seoMeta } from '@/components/seo';
import { LeadForm } from '@/components/lead-form';
import { LinkBlocks } from '@/components/link-blocks';
import { type Library, type SeoListing, type SeoPro, type SeoTrade, MIN_SHOPS_TO_INDEX, SITE, urls, verifiedCount } from '@/lib/seo-data';
import { areaName, join } from '@/lib/seo-content';
import { COMPANY } from '@/lib/company';

// The only number ever shown for a person is Mere Points' own.
const PHONE = COMPANY.phone ?? '+919664403568';
const PHONE_TEXT = PHONE.replace(/^\+91/, '');

const tradeOf = (L: Library, p: SeoPro) => L.tradeBySlug(p.trade)!;
const cityName = (L: Library, city: string) => L.city(city)?.name ?? city;
const areasOfPro = (L: Library, p: SeoPro) => p.areas.map((a) => areaName(L, 'en', p.city, a)).filter(Boolean);
const years = (n: number | null) => (n ? `${n} ${n === 1 ? 'year' : 'years'} of experience` : '');
/** "painters" in running text; keeps AC and RO in capitals. */
const word = (t: SeoTrade, n: number) => (n === 1 ? t.singular : t.name).replace(/\b[A-Z](?=[a-z])/g, (c) => c.toLowerCase());
const a = (w: string) => `${/^([aeiou]|AC\b|RO\b)/i.test(w) ? 'an' : 'a'} ${w}`;

export function proSchema(L: Library, p: SeoPro) {
  const t = tradeOf(L, p), c = L.city(p.city), areas = areasOfPro(L, p), url = `${SITE}${L.proPath(p)}`;
  return {
    '@type': t.schema, '@id': `${url}#pro`, name: p.name, url,
    address: { '@type': 'PostalAddress', addressLocality: c?.name, addressRegion: c?.state, addressCountry: 'IN' },
    areaServed: areas.length ? areas.map((x) => `${x}, ${c?.name}`) : c?.name,
    image: p.photos.length ? p.photos.map((x) => x.url) : undefined,
    priceRange: p.startingRate ?? undefined,
    hasOfferCatalog: p.tasks.length ? { '@type': 'OfferCatalog', name: `Work by ${p.name}`, itemListElement: p.tasks.map((x) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: x.name }, description: x.price ?? undefined })) } : undefined,
  };
}

const Promoted = () => <span className="inline-flex shrink-0 items-center rounded-full bg-haldi/25 px-2.5 py-1 text-xs font-bold text-soil">Promoted</span>;

export function ProCard({ L, p, note }: { L: Library; p: SeoPro; note?: string }) {
  const areas = areasOfPro(L, p), photo = p.photos[0];
  return (
    <li className="flex flex-col rounded-2xl border-2 border-brand/55 bg-white p-5 transition hover:border-brand hover:shadow-md">
      <article className="flex h-full flex-col">
        <div className="flex gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo && <img src={photo.url} alt={`Work by ${p.name}`} width={photo.w} height={photo.h} loading="lazy" className="h-16 w-16 shrink-0 rounded-xl object-cover" />}
          <div className="min-w-0">
            <h3 className="text-lg font-bold leading-snug text-soil"><Link href={L.proPath(p)} className="hover:text-forest hover:underline">{p.name}</Link></h3>
            <p className="text-sm text-muted">{[tradeOf(L, p).singular, years(p.experienceYears)].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        {(p.pro || p.verified) && <p className="mt-2 flex flex-wrap gap-1.5">{p.pro && <Promoted />}{p.verified && <VerifiedBadge lang="en" />}</p>}
        <p className="mt-2 flex gap-1 text-sm text-muted"><MapPin size={14} className="mt-0.5 shrink-0" /><span>{[...areas.slice(0, 4), cityName(L, p.city)].join(', ')}</span></p>
        {p.about && <p className="mt-2 line-clamp-3 text-[15px] text-soil/80">{p.about}</p>}
        {p.tasks.length > 0 && <p className="mt-2 text-[15px] text-soil/80">{p.tasks.slice(0, 3).map((x) => x.name).join(' · ')}</p>}
        {p.startingRate && <p className="mt-2 text-sm font-semibold text-soil">Starts at {p.startingRate}</p>}
        {note && <p className="mt-2 text-xs font-semibold text-gold">{note}</p>}
        <p className="mt-auto pt-4"><Link href={L.proPath(p)} className="text-sm font-bold text-forest hover:underline">View profile and contact →</Link></p>
      </article>
    </li>
  );
}

/** "Hire contractors" links on shop pages: only trades with enough checked people in this city. */
export const hireSection = (L: Library, city: string, trades: SeoTrade[]) => ({
  title: `Hire contractors in ${cityName(L, city)}`,
  items: trades.filter((t) => L.tradeIndexable(city, t.slug)).map((t) => ({ label: `${t.name} in ${cityName(L, city)}`, href: urls.trade(city, t.slug) })),
});

function ListYourself({ trade }: { trade?: SeoTrade }) {
  return (
    <aside className="mt-10 flex flex-col gap-3 rounded-2xl bg-forest p-6 text-white sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-4">
        <Wrench className="mt-1 shrink-0 text-haldi" size={28} />
        <div>
          <p className="text-lg font-bold">{trade ? `Are you ${a(word(trade, 1))}?` : 'Do this kind of work?'}</p>
          <p className="mt-1 max-w-2xl text-white/80">List yourself free. Customers reach you through Mere Points, and your own number is never shown.</p>
        </div>
      </div>
      <Link href="/list-free/" className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg bg-haldi px-5 font-bold text-soil hover:bg-gold-light">List yourself as a Contractor</Link>
    </aside>
  );
}

// ---------------------------------------------------------------- trade page
function tradeHead(L: Library, city: string, t: SeoTrade) {
  const list = L.prosIn(city, t.slug), v = list.filter((p) => p.verified).length, c = cityName(L, city);
  const h1 = `${t.name} in ${c}`;
  const title = v ? `${v} Verified ${v === 1 ? t.singular : t.name} in ${c}` : h1;
  const answer = list.length
    ? `${list.length} ${word(t, list.length)} in ${c} ${list.length === 1 ? 'is' : 'are'} listed on Mere Points${v ? `, ${v} of them verified` : ''}. Compare their work and localities, then send your name and number to reach them through Mere Points.`
    : `No ${word(t, 2)} are listed in ${c} on Mere Points yet. If you do this work here, you can list yourself free.`;
  return { list, v, c, h1, title, answer };
}
export function tradeMeta(L: Library, city: string, t: SeoTrade): Metadata {
  const h = tradeHead(L, city, t);
  return seoMeta({ lang: 'en', englishOnly: true, path: urls.trade(city, t.slug), title: h.title, description: h.answer, noindex: !L.tradeIndexable(city, t.slug) });
}
export function tradePage(L: Library, city: string, t: SeoTrade) {
  const h = tradeHead(L, city, t), path = urls.trade(city, t.slug);
  const areas = [...new Set(h.list.flatMap((p) => areasOfPro(L, p)))];
  const own = L.text(`${city}/${t.slug}`);
  const shopCat = L.catByCode(t.shopCategory);
  const here = [
    ...L.liveTrades(city).filter((x) => x.slug !== t.slug).map((x) => ({ label: `${x.name} in ${h.c}`, href: urls.trade(city, x.slug) })),
    ...(shopCat && L.inCityCat(city, shopCat.code).length ? [{ label: `${shopCat.label} in ${h.c}`, href: urls.cityCat('en', city, shopCat.slug) }] : []),
  ];
  const near = L.nearbyCities(city).filter((x) => L.tradeIndexable(x.slug, t.slug)).map((x) => ({ label: `${t.name} in ${x.name}`, href: urls.trade(x.slug, t.slug) }));
  const faq = [...(own?.faq ?? []).map((f) => ({ q: f.q, a: f.a })), ...(h.list.length ? [
    { q: `How many ${word(t, 2)} are listed in ${h.c}?`, a: `${h.list.length} listed, ${h.v} verified.` },
    { q: `How do I contact ${a(word(t, 1))} in ${h.c}?`, a: `Open a profile and send your name and mobile number, or call Mere Points on ${PHONE_TEXT}.` },
    { q: 'What does "Verified" mean?', a: "Mere Points staff checked the person's phone number, identity and city. It is not a guarantee of the work, and it cannot be bought." },
    ...(areas.length ? [{ q: `Which localities of ${h.c} are covered?`, a: `${join('en', areas.slice(0, 12))}.` }] : []),
    ...(h.list.some((p) => p.pro) ? [{ q: 'What does "Promoted" mean?', a: 'The person has a Pro profile and is shown higher in this list. Verification is separate.' }] : []),
  ] : [])];
  return (
    <SeoShell lang="en" englishOnly city={city} path={path} crumbs={[...cityCrumbs(L, 'en', city), { name: t.name, path }]}>
      <h1 className="mt-6 text-3xl font-black tracking-tight text-soil md:text-4xl">{h.h1}</h1>
      <p className="mt-3 max-w-3xl text-[17px] leading-relaxed text-soil/80">{h.answer}</p>
      {own?.intro && <div className="mt-3 max-w-3xl space-y-3 text-[16px] leading-relaxed text-soil/80">{own.intro.split(/\n{2,}/).map((x) => <p key={x}>{x}</p>)}</div>}
      {h.list.length > 0 && (
        <>
          <JsonLd data={{ '@context': 'https://schema.org', '@type': 'ItemList', name: h.h1, url: `${SITE}${path}`, numberOfItems: h.list.length,
            itemListElement: h.list.slice(0, 60).map((p, i) => ({ '@type': 'ListItem', position: i + 1, item: proSchema(L, p) })) }} />
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{h.list.map((p) => <ProCard key={p.slug} L={L} p={p} />)}</ul>
        </>
      )}
      <Faq lang="en" items={faq} />
      <ListYourself trade={t} />
      {(here.length > 0 || near.length > 0) && (
        <div className="grid gap-x-8 md:grid-cols-2">
          <div><Chips title={`More in ${h.c}`} items={here} /></div>
          <div><Chips title={`${t.name} in nearby cities`} items={near} /></div>
        </div>
      )}
    </SeoShell>
  );
}

// ---------------------------------------------------------------- profile page
function proSummary(L: Library, p: SeoPro) {
  const t = tradeOf(L, p), areas = areasOfPro(L, p), c = cityName(L, p.city);
  return `${p.name} is listed on Mere Points as ${a(word(t, 1))} in ${c}${p.experienceYears ? ` with ${years(p.experienceYears)}` : ''}. ${areas.length ? `Work areas include ${join('en', areas.slice(0, 4))}.` : 'Send your name and number to get in touch through Mere Points.'}`;
}
export function proMeta(L: Library, p: SeoPro): Metadata {
  const t = tradeOf(L, p), c = cityName(L, p.city);
  const long = `${p.name} – ${p.verified ? 'Verified ' : ''}${t.singular} in ${c}`;
  const title = long.length <= 60 ? long : `${p.name} – ${t.singular}`;
  return seoMeta({ lang: 'en', englishOnly: true, path: L.proPath(p), title, description: proSummary(L, p), noindex: !L.proIndexable(p), image: p.photos[0]?.url });
}
export function proPage(L: Library, p: SeoPro) {
  const t = tradeOf(L, p), c = cityName(L, p.city), path = L.proPath(p), areas = areasOfPro(L, p);
  const also = p.trades.filter((x) => x !== p.trade).map((x) => L.tradeBySlug(x)?.name).filter(Boolean) as string[];
  const shops = L.shopsRecommending(p);
  const others = L.siblingPros(p);
  const shopCat = L.catByCode(t.shopCategory);
  const shopsHere = shopCat ? L.inCityCat(p.city, shopCat.code) : [];
  const more = [
    ...hireSection(L, p.city, L.trades.filter((x) => x.slug !== p.trade)).items,
    { label: `All shops in ${c}`, href: urls.city('en', p.city) },
  ];
  const wa = `https://wa.me/${PHONE.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello, I want to reach ${p.name} (${t.singular}, ${c}) listed on Mere Points.`)}`;
  const faq = [
    { q: `How do I contact ${p.name}?`, a: `Send your name and mobile number with the form on this page, or call Mere Points on ${PHONE_TEXT}.` },
    { q: `Where does ${p.name} work?`, a: areas.length ? `${join('en', areas)} in ${c}.` : `In ${c}.` },
    { q: `What work does ${p.name} do?`, a: p.tasks.length ? `${join('en', p.tasks.map((x) => x.name))}.` : `${join('en', [t.name, ...also])}.` },
    { q: `Is ${p.name} verified?`, a: p.verified ? 'Yes. Mere Points staff checked the phone number, identity and city. This is not a guarantee of the work.' : 'Not yet. This profile has not been checked by Mere Points.' },
    ...(p.startingRate ? [{ q: `What does ${p.name} charge?`, a: `Starting price: ${p.startingRate}. The final price depends on the job.` }] : []),
  ];
  return (
    <SeoShell lang="en" englishOnly city={p.city} path={path} crumbs={[...cityCrumbs(L, 'en', p.city), { name: t.name, path: urls.trade(p.city, p.trade) }, { name: p.name, path }]}>
      <JsonLd data={{ '@context': 'https://schema.org', ...proSchema(L, p), description: p.about ?? proSummary(L, p) }} />
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          <div className="rounded-2xl border-2 border-brand bg-white p-5">
          <p className="text-sm font-semibold uppercase tracking-wide text-brand">{[t.singular, ...also].join(' · ')}</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-soil md:text-4xl">{p.name}</h1>
          {(p.verified || p.pro) && <p className="mt-2 flex flex-wrap gap-2">{p.verified && <VerifiedBadge lang="en" />}{p.pro && <span className="inline-flex items-center rounded-full bg-haldi px-2.5 py-1 text-xs font-bold text-soil">Pro</span>}</p>}
          <p className="mt-3 text-[17px] leading-relaxed text-soil/80">{proSummary(L, p)}</p>
          {p.startingRate && <p className="mt-2 font-bold text-soil">Starts at {p.startingRate}</p>}
          </div>
          {p.about && <div className="mt-5 space-y-3 text-[17px] leading-relaxed text-soil/85">{p.about.split(/\n{2,}/).map((x) => <p key={x}>{x}</p>)}</div>}

          {p.photos.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-bold text-soil">Work photos</h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {p.photos.map((x, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={x.url} src={x.url} alt={`${t.singular} work by ${p.name} in ${c}, photo ${i + 1}`} width={x.w} height={x.h} loading="lazy" className="aspect-[4/3] h-auto w-full rounded-2xl object-cover ring-1 ring-forest/10" />
                ))}
              </div>
            </section>
          )}

          {p.tasks.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-bold text-soil">Jobs {p.name} does</h2>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {p.tasks.map((x) => <li key={x.name} className="rounded-2xl bg-white p-4 ring-1 ring-forest/10"><p className="font-semibold text-soil">{x.name}</p>{x.price && <p className="text-sm text-muted">{x.price}</p>}</li>)}
              </ul>
            </section>
          )}

          {areas.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-bold text-soil">Localities served in {c}</h2>
              <ul className="mt-3 flex flex-wrap gap-2">{areas.map((x) => <li key={x} className="rounded-full bg-white px-3.5 py-1.5 text-[15px] ring-1 ring-forest/10">{x}</li>)}</ul>
            </section>
          )}

          {shops.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-bold text-soil">Recommended by verified local shops</h2>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {shops.map(({ shop, e }) => (
                  <li key={shop.slug} className="rounded-2xl border-2 border-forest/55 bg-white p-4">
                    <Link href={L.shopPath('en', shop)} className="flex items-center gap-2 font-semibold text-soil hover:text-forest hover:underline"><Store size={16} className="shrink-0 text-forest" />{shop.name}</Link>
                    <p className="mt-1 text-sm text-muted">{[areaName(L, 'en', shop.city, shop.area), e.buys ? `${p.name} buys here` : '', e.by === 'admin' ? 'Added by Mere Points' : ''].filter(Boolean).join(' · ')}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border-2 border-brand bg-white p-5">
            <h2 className="text-lg font-bold text-soil">Contact {p.name}</h2>
            <LeadForm kind="lead" proSlug={p.slug} submit="Send request"
              done={p.pro ? `Sent. ${p.name} and Mere Points have your number.` : 'Sent. Mere Points will call you back.'}
              note={p.pro ? `Your name and number go to Mere Points and to ${p.name}.` : 'Your name and number go to Mere Points, who will connect you.'} />
            <div className="mt-4 grid gap-2 border-t border-forest/10 pt-4">
              <a href={`tel:${PHONE}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white font-bold text-forest ring-1 ring-forest/25 hover:bg-forest-50"><Phone size={18} />Mere Points {PHONE_TEXT}</a>
              <a href={wa} target="_blank" rel="noopener nofollow" className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white font-bold text-forest ring-1 ring-forest/25 hover:bg-forest-50"><MessageCircle size={18} />WhatsApp Mere Points</a>
            </div>
          </div>
          <details className="rounded-2xl bg-white p-5 ring-1 ring-forest/10">
            <summary className="cursor-pointer text-sm font-semibold text-muted">Is this you? Ask us to remove this profile</summary>
            <LeadForm kind="removal" proSlug={p.slug} submit="Ask to remove" askMessage="Anything we should know? (optional)"
              done="Received. Mere Points will call you to confirm, then remove the profile." note="We call this number to confirm it is you." />
          </details>
        </aside>
      </div>

      <Faq lang="en" items={faq.slice(0, 5)} />
      <LinkBlocks blocks={[
        others.length ? { title: `Other verified ${word(t, 2)} in ${c}`, items: [
          ...others.map((x) => ({ label: x.name, href: L.proPath(x), sub: areasOfPro(L, x).slice(0, 2).join(', ') })),
          ...(L.tradeIndexable(p.city, p.trade) ? [{ label: `All ${word(t, 2)} in ${c}`, href: urls.trade(p.city, p.trade) }] : []),
        ] } : null,
        shopCat && shopsHere.length ? { title: 'Where to buy materials', items: [
          { label: `${verifiedCount(shopsHere) >= MIN_SHOPS_TO_INDEX ? 'Top ' : ''}${shopCat.label.replace(/\bshops\b/, 'Shops')} in ${c}`, href: urls.cityCat('en', p.city, shopCat.slug) },
        ] } : null,
      ]} />
      <Chips title={`More in ${c}`} items={more} />
      <ListYourself />
    </SeoShell>
  );
}

// ---------------------------------------------------------------- on a shop's page
export function ProsAtShop({ L, l }: { L: Library; l: SeoListing }) {
  const picks = L.prosRecommendedBy(l);
  if (!picks.length) return null;
  return (
    <section className="mt-12">
      <h2 className="text-xl font-bold text-soil">Contractors recommended by {l.name}</h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {picks.map(({ p, e }) => <ProCard key={p.slug} L={L} p={p} note={[e.buys ? 'Buys here' : '', e.by === 'admin' ? 'Added by Mere Points' : ''].filter(Boolean).join(' · ') || undefined} />)}
      </ul>
    </section>
  );
}
