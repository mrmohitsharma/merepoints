import Link from 'next/link';
import { SeoShell, homeCrumbs, seoMeta } from '@/components/seo';
import { lib, urls } from '@/lib/seo-data';

export const generateMetadata = () => seoMeta({ lang: 'en', englishOnly: true, path: urls.brands(), title: 'All Building Material Brands & Dealers by City',
  description: 'Browse plywood, paint, cement, hardware, plumbing, sanitary and glass brands, and find dealers for each brand in your city on Mere Points.' });

export default async function Brands() {
  const L = await lib();
  const pages = L.brandPages();
  return (
    <SeoShell lang="en" englishOnly path={urls.brands()} crumbs={[...homeCrumbs('en').slice(0, 1), { name: 'All brands', path: urls.brands() }]}>
      <h1 className="mt-6 text-3xl font-black tracking-tight text-soil md:text-4xl">All brands</h1>
      <p className="mt-3 max-w-3xl text-[17px] text-soil/80">Find dealers by brand and city. Brands are listed here once a shop stocks them, along with the most searched ones.</p>
      {L.cityPages().map((c) => (
        <section key={c.slug} className="mt-8">
          <h2 className="text-xl font-bold text-soil">Brands in {c.name}</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {pages.filter((p) => p.city === c.slug).map((p) => (
              <li key={p.brand}><Link href={urls.brand('en', c.slug, p.brand)} className="inline-block rounded-full bg-white px-3.5 py-1.5 text-[15px] font-medium ring-1 ring-forest/15 hover:bg-forest-50">{L.brand(p.brand)!.name}{p.n > 0 && <span className="ml-1.5 text-sm text-muted">{p.n}</span>}</Link></li>
            ))}
          </ul>
        </section>
      ))}
    </SeoShell>
  );
}
