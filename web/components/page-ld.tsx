import { COMPANY as C } from '@/lib/company';
import { ORIGIN } from '@/lib/page-meta';

function Ld({ data }: { data: unknown }) {
  // eslint-disable-next-line react/no-danger
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

const organization = {
  '@type': 'Organization', '@id': `${ORIGIN}/#organization`, name: C.brand, legalName: C.legalName, url: `${ORIGIN}/`,
  logo: `${ORIGIN}/brand/icon-512.png`, email: C.supportEmail, telephone: C.phone ?? undefined,
  address: { '@type': 'PostalAddress', addressLocality: 'Gurgaon', addressRegion: 'Haryana', addressCountry: 'IN' },
};

/** Home page: who runs the site, the site itself and the app. */
export function HomeLd() {
  const stores = [C.playStoreUrl, C.appStoreUrl].filter(Boolean);
  return <Ld data={{ '@context': 'https://schema.org', '@graph': [
    organization,
    { '@type': 'WebSite', '@id': `${ORIGIN}/#website`, name: C.brand, url: `${ORIGIN}/`, inLanguage: 'en-IN', publisher: { '@id': organization['@id'] } },
    { '@type': 'MobileApplication', name: C.brand, applicationCategory: 'BusinessApplication', operatingSystem: 'Android, iOS', installUrl: stores, publisher: { '@id': organization['@id'] } },
  ] }} />;
}

/** Other fixed pages: the page and its breadcrumb. */
export function PageLd({ path, name, type = 'WebPage' }: { path: string; name: string; type?: 'WebPage' | 'AboutPage' | 'ContactPage' }) {
  return <Ld data={{ '@context': 'https://schema.org', '@graph': [
    organization,
    { '@type': type, name, url: `${ORIGIN}${path}`, publisher: { '@id': organization['@id'] } },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name, item: `${ORIGIN}${path}` },
    ] },
  ] }} />;
}
