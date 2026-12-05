import type { Metadata } from 'next';
import Script from 'next/script';
import './globals.css';
import { ToastProvider } from '@/components/ui';
import RouteTracker from '@/components/route-tracker';
import { NavDataProvider } from '@/components/footer-data';
import { lib, urls } from '@/lib/seo-data';

export const metadata: Metadata = {
  title: 'Mere Points',
  description: 'Loyalty points for building-material shops and their Site Experts',
  metadataBase: new URL('https://merepoints.com'),
  openGraph: { title: 'Mere Points', description: 'Loyalty points for building-material shops and their Site Experts', images: ['/brand/icon-512.png'] },
  manifest: '/manifest.webmanifest',
};
export const viewport = { themeColor: '#F4AA04' };

/** Most shop types or brands one menu lists. */
const MENU_LINKS = 8;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const L = await lib();
  const nav = {
    rates: L.ratesOn,
    // Only trades with enough checked people are offered in the menus.
    pros: Object.fromEntries(L.d.cities.map((c) => [c.slug, [
      ...(L.prosInCity(c.slug).length ? [{ label: `All contractors in ${c.name}`, href: `${urls.city('en', c.slug)}#contractors` }] : []),
      ...L.liveTrades(c.slug).map((t) => ({ label: `${t.name} in ${c.name}`, href: urls.trade(c.slug, t.slug) })),
    ]])),
    // Shop types and brands appear only where at least one shop has them.
    shops: Object.fromEntries(L.d.cities.map((c) => [c.slug, L.catsOf(L.inCity(c.slug)).slice(0, MENU_LINKS).map(({ c: cat }) => ({ label: `${cat.label} in ${c.name}`, href: urls.cityCat('en', c.slug, cat.slug) }))])),
    brands: Object.fromEntries(L.d.cities.map((c) => [c.slug, L.brandsOf(L.inCity(c.slug)).slice(0, MENU_LINKS).map(({ b }) => ({ label: b.name, href: urls.brand('en', c.slug, b.slug) }))])),
    wholesale: L.d.cities.filter((c) => L.wholesale(c.slug).length).map((c) => c.slug),
    // Busiest city first: the menus use it until the visitor is on a city page.
    cities: [...L.d.cities].sort((a, b) => L.listedIn(b.slug) - L.listedIn(a.slug) || a.name.localeCompare(b.name)).map((c) => ({ slug: c.slug, name: c.name })),
    states: L.states().map((s) => ({ slug: s.slug, name: s.name, href: s.hasPage ? urls.state(s.slug) : `/cities/#${s.slug}` })),
    searches: L.cityCatPages().filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 8)
      .map((x) => ({ href: urls.cityCat('en', x.city, x.cat), label: `${L.catBySlug(x.cat)!.label} in ${L.city(x.city)!.name}` })),
  };
  return (
    <html lang="en">
      <head>
        {/* Google Tag Manager Initial DataLayer & Function */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`,
          }}
        />
        {/* Google Tag Manager */}
        <Script
          id="google-tag-manager"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-W3F5TZSM');`,
          }}
        />
        {/* Meta Pixel Code */}
        <Script
          id="meta-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '1725661975825189');
fbq('track', 'PageView');`,
          }}
        />
      </head>
      <body>
        <RouteTracker />
        {/* Google Tag Manager (noscript) */}
        <noscript>
          <iframe
            src="https://www.googletagmanager.com/ns.html?id=GTM-W3F5TZSM"
            height="0"
            width="0"
            style={{ display: 'none', visibility: 'hidden' }}
          />
        </noscript>
        {/* Meta Pixel Code (noscript) */}
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            height="1"
            width="1"
            style={{ display: 'none' }}
            src="https://www.facebook.com/tr?id=1725661975825189&ev=PageView&noscript=1"
            alt=""
          />
        </noscript>
        <NavDataProvider value={nav}><ToastProvider>{children}</ToastProvider></NavDataProvider>
      </body>
    </html>
  );
}
