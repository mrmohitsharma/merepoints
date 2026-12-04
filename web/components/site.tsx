'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Download, MessageCircle } from 'lucide-react';
import { COMPANY } from '@/lib/company';
import { AppDownloadPopup } from '@/components/app-popup';
import { track, safeApkDownload } from '@/lib/track';
import { useNavData } from '@/components/footer-data';
import { CORE_CATEGORIES, MATERIALS, TOP_BRANDS } from '@/lib/seo-nav';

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
      <ul className="invisible absolute left-0 top-full z-50 w-64 rounded-xl bg-white p-2 shadow-lg ring-1 ring-forest/10 group-focus-within:visible group-hover:visible">
        {items.map((x) => <li key={x.href}><Link href={x.href} className="block rounded-lg px-3 py-2 hover:bg-forest-50 hover:text-forest">{x.label}</Link></li>)}
      </ul>
    </div>
  );
}

export function SiteHeader({ city, popup = true }: { city?: string; popup?: boolean }) {
  const nav = useNavData();
  const c = city ?? nav.cities[0]?.slug;
  const cityLabel = nav.cities.find((x) => x.slug === c)?.name;
  return (
    <>
      <AppDownloadPopup autoOpen={popup} />
      <header className="sticky top-0 z-40 border-b border-forest/10 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
          <Logo />
          <nav className="hidden items-center gap-4 whitespace-nowrap text-sm font-semibold text-soil/70 lg:flex xl:gap-6 xl:text-[15px]">
            {c && <Menu label="Find Shops" items={CORE_CATEGORIES.map((x) => ({ label: `${x.label} in ${cityLabel}`, href: `/${c}/${x.slug}/` }))} />}
            {c && nav.rates && <Menu label="Today's Rates" items={MATERIALS.map((m) => ({ label: m.menu, href: `/${c}/${m.seg}/` }))} />}
            {c && <Menu label="Top Brands" items={[...TOP_BRANDS.map((b) => ({ label: b.name, href: `/${c}/${b.slug}-dealers/` })), { label: 'View All Brands', href: '/brands/' }]} />}
            <Link href="/#kaise" className="hover:text-forest">Kaise kaam karta hai</Link>
            <Link href="/#site-experts" className="hover:text-forest">Site Experts</Link>
            <Link href="/#pricing" className="hover:text-forest">Pricing</Link>
          </nav>
          <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
            <Link href="/merchant/login/" className="hidden h-10 items-center rounded-lg px-3 text-[15px] font-bold text-forest hover:bg-forest-50 sm:inline-flex">Shop login</Link>
            <Link href="/get-started/" onClick={() => track('register_shop')} className="inline-flex h-10 items-center rounded-lg bg-forest px-4 text-[15px] font-bold text-white hover:bg-forest-dark">Register karein</Link>
          </div>
        </div>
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

export function SiteFooter({ city }: { city?: string }) {
  const nav = useNavData();
  const c = city ?? nav.cities[0]?.slug;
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
            <FL href="/#fayde">Dukaan ke liye</FL>
            <FL href="/#community">Community</FL>
            <FL href="/#sawaal">Sawaal</FL>
            <FL href="/merchant/login/">Shop login</FL>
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
          {nav.cities.map((x) => <FL key={x.slug} href={`/${x.slug}/`}>{x.name}</FL>)}
          {c && <FL href={`/${c}/wholesale-markets/`}>Wholesale markets</FL>}
          <FL href="/brands/">All brands</FL>
          <FL href="/explore/">Shop directory</FL>
        </Column>
        <Column title="Popular searches">
          {(nav.searches.length ? nav.searches : c ? CORE_CATEGORIES.map((x) => ({ href: `/${c}/${x.slug}/`, label: `${x.label} in ${cityLabel}` })) : []).map((x) => <FL key={x.href} href={x.href}>{x.label}</FL>)}
        </Column>
        {nav.rates && (
          <Column title="Today's rate guides">
            {c && MATERIALS.map((m) => <FL key={m.key} href={`/${c}/${m.seg}/`}>{m.menu} in {cityLabel}</FL>)}
          </Column>
        )}
        <Column title="Company & supply">
          <FL href="/about/">About us</FL>
          <FL href="/get-started/">List your shop</FL>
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
export function LegalPage({ title, intro, toc, children }: { title: string; intro?: ReactNode; toc?: string[]; children: ReactNode }) {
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
          <p className="!mt-1 text-sm text-muted">Last updated {COMPANY.updated}</p>
          {intro}
          {children}
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}

export const H = ({ n, children }: { n: number; children: ReactNode }) => <h2 id={`s${n}`}>{n}. {children}</h2>;
