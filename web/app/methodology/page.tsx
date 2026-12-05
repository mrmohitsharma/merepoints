import type { Metadata } from 'next';
import { PageLd } from '@/components/page-ld';
import { pageMeta } from '@/lib/page-meta';
import Link from 'next/link';
import { H, LegalPage } from '@/components/site';
import { COMPANY } from '@/lib/company';

export const metadata: Metadata = pageMeta('/methodology/', 'Data methodology | Mere Points',
  'Where shop listings and material rates on Mere Points come from, what the Verified badge means, and how to correct a mistake.');

export default function Methodology() {
  return (
    <>
    <PageLd path="/methodology/" name="Data methodology" />
    <LegalPage title="Data methodology">
      <H n={1}>Shop listings</H>
      <p>Listings are added by our team, imported from field sheets, or created from a shop&apos;s own Mere Points account. A listing can be wrong or out of date.</p>
      <H n={2}>The Verified badge</H>
      <p>A shop shows Verified only after our team has checked it. Listings without the badge have not been checked.</p>
      <H n={3}>Material rates</H>
      <p>Rates are indicative price ranges entered by our team about once a month, shown with the date and source. They are not offers. The dealer decides the final price.</p>
      <H n={4}>Reviews</H>
      <p>Only customers who earned points on a bill at a shop can review it.</p>
      <H n={5}>Phone numbers</H>
      <p>A shop&apos;s own number is shown when the shop is on Mere Points. For other shops, contact goes through Mere Points.</p>
      <H n={6}>Contractors and tradespeople</H>
      <p>Profiles are added by our team or by the person, and appear after our team approves them. Approved is not the same as Verified: a Verified badge means we also checked the phone number, identity and city. It is not a guarantee of the work. A profile marked Promoted is on the Pro plan and is listed higher; payment never buys Verified. A trade page for a city is offered to search engines only when it has at least three verified people.</p>
      <H n={7}>Corrections and removal</H>
      <p>To correct or remove a listing, write to <a href={`mailto:${COMPANY.supportEmail}`}>{COMPANY.supportEmail}</a>, or <Link href="/get-started/">claim your shop</Link>.</p>
    </LegalPage>
    </>
  );
}
