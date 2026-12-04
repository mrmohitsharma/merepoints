import Link from 'next/link';
import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '@/components/site';

export const metadata: Metadata = { title: 'Page not found | Mere Points', robots: { index: false, follow: true } };

export default function NotFound() {
  return (
    <div className="min-h-screen bg-cream">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-5 py-20 text-center">
        <h1 className="text-3xl font-black tracking-tight text-soil md:text-4xl">Page not found</h1>
        <p className="mt-3 text-[17px] text-soil/80">This page does not exist or has moved.</p>
        <p className="mt-6 flex flex-wrap justify-center gap-4 font-bold text-forest">
          <Link href="/" className="hover:underline">Home</Link>
          <Link href="/explore/" className="hover:underline">Find shops</Link>
          <Link href="/contact/" className="hover:underline">Contact us</Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
