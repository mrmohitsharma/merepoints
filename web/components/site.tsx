'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Download, Menu as MenuIcon, MessageCircle, X } from 'lucide-react';
import { COMPANY } from '@/lib/company';
import { AppDownloadPopup } from '@/components/app-popup';
import { safeApkDownload, track } from '@/lib/track';
import { useNavData } from '@/components/footer-data';
import { MATERIALS } from '@/lib/seo-nav';

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="flex items-center" aria-label={`${COMPANY.brand} home`}>
      {/* Logo files: public/brand/logo.png (light backgrounds), logo-light.png (dark backgrounds) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={light ? '/brand/logo-light.png' : '/brand/logo.png'} alt={COMPANY.brand} width={180} height={44} className="h-11 w-auto md:h-12" />
    </Link>
  );
}

function Menu({ label, items }: { label: string; items: { label: string; href: string }[] }) {
  return (
    <div className="group relative">
      <button type="button" aria-haspopup="true" className="inline-flex h-16 items-center gap-1 font-semibold hover:text-forest">{label} <span aria-hidden className="text-xs">▾</span></button>
      <ul className="invisible absolute left-0 top-full z-50 w-max min-w-64 max-w-96 whitespace-normal rounded-xl bg-white p-2 shadow-lg ring-1 ring-forest/10 group-focus-within:visible group-hover:visible">
        {items.map((x) => <li key={x.href}><Link href={x.href} className="block rounded-lg px-3 py-2 hover:bg-forest-50 hover:text-forest">{x.label}</Link></li>)}
      </ul>
    </div>
  );
}

/** How many cities the menu and footer name; every city is still on its state page and on All Cities. */
const TOP_CITIES = 8;

type CityGroup = { title?: string; items: { label: string; href: string }[] };

function CityList({ groups, onPick }: { groups: CityGroup[]; onPick?: () => void }) {
  return (
    <>
      {groups.map((g, i) => (
        <li key={i}>
          {g.title && <p className="px-3 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-gold">{g.title}</p>}
          <ul>{g.items.map((x) => <li key={x.href}><Link href={x.href} onClick={onPick} className="block rounded-lg px-3 py-1.5 hover:bg-forest-50 hover:text-forest">{x.label}</Link></li>)}</ul>
        </li>
      ))}
    </>
  );
}

export function SiteHeader({ city, menuCity, popup = true }: { city?: string; menuCity?: string; popup?: boolean }) {
  const nav = useNavData();
  const [open, setOpen] = useState(false);
  const c = city ?? menuCity ?? nav.cities[0]?.slug;
  const cityLabel = nav.cities.find((x) => x.slug === c)?.name;
  const cityGroups: CityGroup[] = !nav.cities.length ? [] : [
    { items: [{ label: 'All states and cities', href: '/cities/' }] },
    { title: 'States', items: nav.states.slice(0, 12).map((s) => ({ label: s.name, href: s.href })) },
    { title: 'Top cities', items: nav.cities.slice(0, TOP_CITIES).map((x) => ({ label: x.name, href: `/${x.slug}/` })) },
  ];
  const hire = (c && nav.pros[c]?.length) ? nav.pros[c] : [{ label: 'List yourself as a Contractor', href: '/list-free/' }];
  const menus = !c ? [] : [
    { label: 'Find Shops', items: [{ label: `All shops and contractors in ${cityLabel}`, href: `/${c}/` }, ...(nav.shops[c] ?? [])] },
    { label: 'Hire Contractors', items: hire },
    ...(nav.rates ? [{ label: "Today's Rates", items: MATERIALS.map((m) => ({ label: m.menu, href: `/${c}/${m.seg}/` })) }] : []),
    { label: 'Top Brands', items: [...(nav.brands[c] ?? []), { label: 'View All Brands', href: '/brands/' }] },
  ];
  const pick = city && cityLabel ? cityLabel : 'Cities';
  return (
    <>
      <AppDownloadPopup autoOpen={popup} />
      <header className="sticky top-0 z-40 border-b border-forest/10 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-5">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-5 whitespace-nowrap text-[15px] font-semibold text-soil/70 lg:flex xl:gap-7">
            {cityGroups.length > 0 && (
              <div className="group relative">
                <button type="button" aria-haspopup="true" className="inline-flex h-16 items-center gap-1 font-semibold hover:text-forest">{pick} <span aria-hidden className="text-xs">▾</span></button>
                <ul className="invisible absolute left-0 top-full z-50 max-h-[75vh] w-64 whitespace-normal overflow-y-auto rounded-xl bg-white p-2 shadow-lg ring-1 ring-forest/10 group-focus-within:visible group-hover:visible"><CityList groups={cityGroups} /></ul>
              </div>
            )}
            {menus.map((m) => <Menu key={m.label} label={m.label} items={m.items} />)}
          </nav>
          <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
            {cityGroups.length > 0 && (
              <details className="relative text-sm font-semibold text-soil lg:hidden">
                <summary className="flex h-10 cursor-pointer list-none items-center gap-1 rounded-lg px-2">{pick} <span aria-hidden className="text-xs">▾</span></summary>
                <ul className="absolute right-0 top-full z-50 max-h-[70vh] w-52 whitespace-normal overflow-y-auto rounded-xl bg-white p-2 shadow-lg ring-1 ring-forest/10">
                  <CityList groups={cityGroups} />
                </ul>
              </details>
            )}
            <Link href="/list-free/" className="hidden h-10 items-center rounded-lg bg-forest px-4 text-[15px] font-bold text-white hover:bg-forest-dark sm:inline-flex">List Free</Link>
            <button type="button" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-forest ring-1 ring-forest/20 lg:hidden">{open ? <X size={20} /> : <MenuIcon size={20} />}</button>
          </div>
        </div>
        {open && (
          <nav aria-label="Menu" className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-forest/10 bg-cream px-4 py-3 lg:hidden">
            {menus.map((m) => (
              <details key={m.label} className="border-b border-forest/10">
                <summary className="cursor-pointer list-none py-3 font-semibold text-soil">{m.label} <span aria-hidden className="text-xs">▾</span></summary>
                <ul className="pb-2">{m.items.map((x) => <li key={x.href}><Link href={x.href} onClick={() => setOpen(false)} className="block py-2 pl-3 text-soil/80">{x.label}</Link></li>)}</ul>
              </details>
            ))}
            <Link href="/list-free/" onClick={() => setOpen(false)} className="mt-3 flex h-11 items-center justify-center rounded-lg bg-forest font-bold text-white">List Free</Link>
          </nav>
        )}
      </header>
    </>
  );
}

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-haldi">{title}</p>
      <ul className="space-y-2 text-[15px]">{children}</ul>
    </div>
  );
}
const FL = ({ href, children }: { href: string; children: ReactNode }) => <li><Link href={href} className="hover:text-white">{children}</Link></li>;

export function SiteFooter({ city, menuCity }: { city?: string; menuCity?: string }) {
  const nav = useNavData();
  const c = city ?? menuCity ?? nav.cities[0]?.slug;
  const cityLabel = nav.cities.find((x) => x.slug === c)?.name;
  const year = new Date().getFullYear();
  return (
    <footer className="bg-forest-dark text-white/75">
      <div className={`mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 ${nav.rates ? 'lg:grid-cols-[1.3fr_1fr_1.3fr_1fr_1fr]' : 'lg:grid-cols-[1.3fr_1fr_1.3fr_1fr]'}`}>
        <div>
          <Logo light />
          <p className="mt-4 max-w-sm text-[15px] leading-relaxed">Local building-material dukaanon aur unke Site Experts ke liye loyalty app: carpenter, painter, contractor aur sab. Jis dukaan pe points mile, wahin inaam.</p>
          <p className="mt-3 text-sm font-semibold text-haldi">Made in India, for Bharat ki dukaanein.</p>
          <ul className="mt-5 space-y-2 text-[15px]">
            <FL href="/#kaise">Kaise kaam karta hai</FL>
            <FL href="/#site-experts">Site Experts</FL>
            <FL href="/#pricing">Pricing</FL>
            <FL href="/#fayde">Dukaan ke liye</FL>
            <FL href="/#community">Community</FL>
            <FL href="/#sawaal">Sawaal</FL>
            <FL href="/merchant/login/">Shop login</FL>
            <FL href="/expert/">Contractor sign-in</FL>
            <li>
              <a
                href="https://play.google.com/store/apps/details?id=com.merepoints.app"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('app_download_click')}
                className="hover:text-white"
              >
                Google Play Store
              </a>
            </li>
            <li>
              <a
                href="https://apps.apple.com/app/id6838430067"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('app_download_click')}
                className="hover:text-white"
              >
                Apple App Store
              </a>
            </li>
            {COMPANY.apkUrl && (
              <li>
                <a
                  href={COMPANY.apkUrl}
                  download
                  onClick={safeApkDownload}
                  className="inline-flex items-center gap-1.5 font-semibold text-haldi hover:text-white"
                >
                  <Download size={14} /> Download Android APK
                </a>
              </li>
            )}
          </ul>
        </div>
        <Column title="Popular cities">
          {nav.cities.slice(0, TOP_CITIES).map((x) => <FL key={x.slug} href={`/${x.slug}/`}>{x.name}</FL>)}
          <FL href="/cities/">All states and cities</FL>
          {nav.states.length > 0 && <li className="pt-2 text-sm font-semibold uppercase tracking-wide text-haldi">States</li>}
          {nav.states.slice(0, 12).map((s) => <FL key={s.slug} href={s.href}>{s.name}</FL>)}
          {c && nav.wholesale.includes(c) && <FL href={`/${c}/wholesale-markets/`}>Wholesale markets</FL>}
          <FL href="/brands/">All brands</FL>
        </Column>
        <Column title="Popular searches">
          {(nav.searches.length ? nav.searches : (c && nav.shops[c]) || []).map((x) => <FL key={x.href} href={x.href}>{x.label}</FL>)}
        </Column>
        {nav.rates && (
          <Column title="Today's rate guides">
            {c && MATERIALS.map((m) => <FL key={m.key} href={`/${c}/${m.seg}/`}>{m.menu} in {cityLabel}</FL>)}
          </Column>
        )}
        <Column title="Company & supply">
          <FL href="/about/">About us</FL>
          <FL href="/get-started/">List your shop</FL>
          <FL href="/list-free/">List yourself as a Contractor</FL>
          <FL href="/methodology/">Data methodology</FL>
          <FL href="/contact/">Contact us</FL>
          <FL href="/privacy/">Privacy policy</FL>
          <FL href="/terms/">Terms of service</FL>
          <FL href="/refunds/">Refund &amp; cancellation</FL>
          <FL href="/delete-account/">Delete your data</FL>
          <li><a href="/sitemap-index.xml" className="hover:text-white">Sitemap</a></li>
          <li><a href="/llms.txt" className="hover:text-white">llms.txt</a></li>
            <li>
              <a
                href={`https://wa.me/${COMPANY.phone?.replace(/\D/g, '') || '919664403568'}?text=${encodeURIComponent('Hello Mere Points, I have an inquiry about my shop.')}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('whatsapp_click')}
                className="inline-flex items-center gap-1 font-semibold text-haldi hover:text-white"
              >
                <MessageCircle size={14} /> WhatsApp Support
              </a>
            </li>
        </Column>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-5 py-5 text-sm text-white/55">
          <span>© {year} {COMPANY.legalName}. {COMPANY.brand} is a brand of {COMPANY.legalName}.</span>
          <span>{COMPANY.address}{COMPANY.phone ? <> · <a href={`tel:${COMPANY.phone}`} onClick={() => track('call_click')} className="hover:text-white">{COMPANY.phone.replace('+91', '+91 ')}</a></> : null} · <a href={`https://wa.me/${COMPANY.phone?.replace(/\D/g, '') || '919664403568'}`} target="_blank" rel="noopener noreferrer" onClick={() => track('whatsapp_click')} className="hover:text-white">WhatsApp</a> · <a href={`mailto:${COMPANY.supportEmail}`} className="hover:text-white">{COMPANY.supportEmail}</a></span>
        </div>
      </div>
    </footer>
  );
}

/** Shared layout for Terms, Privacy, Refunds, Delete account, Contact. */
export function LegalPage({ title, intro, toc, updated, children }: { title: string; intro?: ReactNode; toc?: string[]; updated?: string; children: ReactNode }) {
  return (
    <div className="bg-cream">
      <SiteHeader />
      <main className="mx-auto grid max-w-6xl gap-10 px-5 py-12 lg:grid-cols-[220px_1fr]">
        {toc && (
          <aside className="hidden lg:block">
            <nav className="sticky top-24 space-y-1.5 text-sm">
              <p className="mb-2 font-semibold text-ink">On this page</p>
              {toc.map((t, i) => <a key={t} href={`#s${i + 1}`} className="block text-muted hover:text-forest">{i + 1}. {t}</a>)}
            </nav>
          </aside>
        )}
        <article className={`legal max-w-3xl rounded-3xl bg-white p-6 ring-1 ring-forest/10 md:p-10 ${toc ? '' : 'lg:col-span-2 lg:mx-auto lg:w-full'}`}>
          <h1>{title}</h1>
          <p className="!mt-1 text-sm text-muted">Last updated {updated ?? COMPANY.updated}</p>
          {intro}
          {children}
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}

export const H = ({ n, children }: { n: number; children: ReactNode }) => <h2 id={`s${n}`}>{n}. {children}</h2>;
