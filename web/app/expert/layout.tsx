import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SiteFooter, SiteHeader } from '@/components/site';

export const metadata: Metadata = { title: 'Your contractor profile | Mere Points', robots: { index: false, follow: false } };

export default function ExpertLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-cream">
      <SiteHeader popup={false} />
      <main className="mx-auto min-h-[60vh] max-w-3xl px-5 py-10">{children}</main>
      <SiteFooter />
    </div>
  );
}
