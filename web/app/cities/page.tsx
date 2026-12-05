import type { Metadata } from 'next';
import Link from 'next/link';
import { SeoShell, seoMeta } from '@/components/seo';
import { CitySearch } from '@/components/city-search';
import { CARDS_PER_LOAD, Stats, stateSummary } from '@/components/place-pages';
import { lib, listingName, urls } from '@/lib/seo-data';
import { sortShops } from '@/components/seo';

const PATH = '/cities/';
const TITLE = 'All Cities: Shops and Contractors | Mere Points';

export function generateMetadata(): Metadata {
  return seoMeta({ lang: 'en', path: PATH, title: TITLE, description: 'Find your city by state to see building-material shops and local contractors such as painters, carpenters and electricians on Mere Points.' });
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default async function Cities() {
  const L = await lib();
  const states = L.states();
  return (
    <SeoShell lang="en" path={PATH} crumbs={[{ name: 'Home', path: '/' }, { name: 'All cities', path: PATH }]}>
      <h1 className="mt-6 text-3xl font-black tracking-tight text-soil md:text-4xl">All cities</h1>
      <p className="mt-3 max-w-3xl text-[17px] text-soil/80">Pick your state, then your city, to see building-material shops and local contractors.</p>
      <Stats items={[[states.length, states.length === 1 ? 'State' : 'States'], [L.d.cities.length, L.d.cities.length === 1 ? 'City' : 'Cities'], [L.d.listings.length, L.d.listings.length === 1 ? 'Shop' : 'Shops'], [L.pros.length, L.pros.length === 1 ? 'Contractor' : 'Contractors']]} />
      <CitySearch />
      {/* Plain anchor links: jumping to a state needs no script and no page load. */}
      {states.length > 0 && (
        <nav aria-label="Jump to state" className="sticky top-16 z-30 -mx-5 mt-5 border-y border-forest/10 bg-cream/95 px-5 py-3 backdrop-blur">
          <ul className="flex gap-2 overflow-x-auto p-0.5">
            {states.map((s) => (
              <li key={s.slug} className="shrink-0"><a href={`#${s.slug}`} className="inline-block rounded-full bg-white px-4 py-1.5 text-[15px] font-semibold text-forest ring-1 ring-forest/20 hover:bg-forest hover:text-white">{s.name} · {s.cities.length}</a></li>
            ))}
          </ul>
        </nav>
      )}
      {states.map((s) => (
        <section key={s.slug} id={s.slug} data-state className="mt-8 scroll-mt-36 [&[hidden]]:hidden">
          <h2 className="text-2xl font-bold text-soil">{s.hasPage ? <Link href={urls.state(s.slug)} className="hover:text-forest hover:underline">{s.name} →</Link> : s.name}</h2>
          <p className="mt-2 max-w-3xl text-[16px] text-soil/80">{stateSummary(L, s)}</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {s.cities.slice(0, CARDS_PER_LOAD).map((c) => {
              const shops = sortShops(L.inCity(c.slug)), people = L.prosInCity(c.slug).length;
              return (
                <li key={c.slug} data-city={`${c.name} ${c.state}`.toLowerCase()} className="[&[hidden]]:hidden">
                  <Link href={urls.city('en', c.slug)} className="block h-full rounded-2xl bg-white p-4 ring-1 ring-forest/10 hover:ring-forest/40">
                    <span className="text-lg font-bold text-soil">{c.name}</span>
                    <span className="mt-1 block text-sm text-muted">{[shops.length && count(shops.length, 'shop', 'shops'), people && count(people, 'contractor', 'contractors')].filter(Boolean).join(' · ')}</span>
                    {shops.length > 0 && <span className="mt-1 block text-sm text-soil/80">{shops.slice(0, 3).map((l) => listingName('en', l)).join(', ')}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
          {s.cities.length > CARDS_PER_LOAD && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {s.cities.slice(CARDS_PER_LOAD).map((c) => (
                <li key={c.slug} data-city={`${c.name} ${c.state}`.toLowerCase()} className="[&[hidden]]:hidden"><Link href={urls.city('en', c.slug)} className="inline-block rounded-full bg-white px-3.5 py-1.5 text-[15px] ring-1 ring-forest/15 hover:bg-forest-50">{c.name}</Link></li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </SeoShell>
  );
}
