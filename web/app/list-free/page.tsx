import type { Metadata } from 'next';
import Link from 'next/link';
import { Store, Wrench } from 'lucide-react';
import { PageLd } from '@/components/page-ld';
import { SiteFooter, SiteHeader } from '@/components/site';
import { pageMeta } from '@/lib/page-meta';

export const metadata: Metadata = pageMeta('/list-free/', 'List your shop or yourself free | Mere Points',
  'List a building-material shop, or list yourself as a painter, carpenter, plumber, electrician or contractor, free on Mere Points.');

const CHOICES = [
  { href: '/get-started/', Icon: Store, title: 'I have a shop', body: 'Hardware, paint, plywood, cement and other building-material shops. Get a public page and reward your customers with points.', cta: 'List my shop' },
  { href: '/expert/', Icon: Wrench, title: 'I am a carpenter, painter, electrician or contractor', body: 'Plumbers, AC or RO repair and other trades too. Get a public profile; customers reach you through Mere Points.', cta: 'Register' },
];

export default function ListFree() {
  return (
    <div className="bg-cream">
      <PageLd path="/list-free/" name="List free" />
      <SiteHeader popup={false} />
      <main className="mx-auto max-w-4xl px-5 py-14">
        <h1 className="text-3xl font-black tracking-tight text-soil md:text-4xl">Are you a shop or a contractor?</h1>
        <p className="mt-3 max-w-2xl text-[17px] text-soil/80">Listing is free. Our team checks every request before it appears on the website.</p>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {CHOICES.map(({ href, Icon, title, body, cta }) => (
            <section key={href} className="flex flex-col rounded-3xl bg-white p-7 ring-1 ring-forest/10">
              <Icon className="text-forest" size={32} />
              <h2 className="mt-3 text-xl font-bold text-soil">{title}</h2>
              <p className="mt-2 text-muted">{body}</p>
              <p className="mt-auto pt-6"><Link href={href} className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-forest font-bold text-white hover:bg-forest-dark">{cta}</Link></p>
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
