import type { Metadata } from 'next';
import { PageLd } from '@/components/page-ld';
import { pageMeta } from '@/lib/page-meta';
import Link from 'next/link';
import { H, LegalPage } from '@/components/site';
import { COMPANY } from '@/lib/company';

export const metadata: Metadata = pageMeta('/about/', 'About Mere Points',
  'What Mere Points is: a loyalty app and local shop directory for building-material shops and the Site Experts who buy from them.');

export default function About() {
  return (
    <>
    <PageLd path="/about/" name="About" type="AboutPage" />
    <LegalPage title="About Mere Points">
      <H n={1}>What we do</H>
      <p>Mere Points is a loyalty app for local building-material shops and their Site Experts: carpenters, painters, contractors and others who buy for their customers&apos; homes. Points earned at a shop are redeemed at that shop.</p>
      <H n={2}>Shop directory</H>
      <p>We also publish a directory of hardware, paint, plywood, cement, steel, plumbing, sanitary and glass shops by city, with address, brands and opening hours. See <Link href="/methodology/">how we collect the data</Link>.</p>
      <H n={3}>Who runs it</H>
      <p>{COMPANY.brand} is a brand of {COMPANY.legalName}, {COMPANY.address}. Write to <a href={`mailto:${COMPANY.supportEmail}`}>{COMPANY.supportEmail}</a>.</p>
    </LegalPage>
    </>
  );
}
