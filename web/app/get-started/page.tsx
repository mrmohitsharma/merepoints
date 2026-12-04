import type { Metadata } from 'next';
import { PageLd } from '@/components/page-ld';
import { pageMeta } from '@/lib/page-meta';
import { MapPin, ShieldCheck, Smartphone, Store } from 'lucide-react';
import { SiteFooter, SiteHeader } from '@/components/site';
import { COMPANY } from '@/lib/company';
import { GetStartedInteractive } from '@/components/get-started-interactive';
import { ClaimNote } from '@/components/claim-note';

export const metadata: Metadata = pageMeta('/get-started/', 'Register your shop | Mere Points',
  'Register your building-material shop on Mere Points: give points on every bill and bring carpenters, painters and contractors back. 30 days free.');

export default function GetStarted() {
  const steps = [
    [Smartphone, 'Install the Mere Points app', 'On the phone you keep at the counter. Log in with your mobile number (OTP) and choose “I own a shop”.'],
    [MapPin, 'Register from inside your shop', 'Shop name, categories, address and your points %. We take the location from your phone, so do this at the shop.'],
    [ShieldCheck, 'We approve it, usually within a day', 'Our team checks the shop details and location. You get an SMS when you are live.'],
    [Store, 'Add your first bill', `Your shop starts on the free Basic package the day it is approved. Use the app at the counter, or the web dashboard on your PC.`],
  ] as const;
  return (
    <>
    <PageLd path="/get-started/" name="Register your shop" />
    <div className="bg-cream jaali">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-5 py-14">
        <h1 className="text-4xl font-black tracking-tight text-soil">Apni dukaan register karein</h1>
        <p className="mt-3 text-lg text-muted">Lagbhag 10 minute. Basic package hamesha free hai, card ki zaroorat nahi.</p>

        <ClaimNote />
        {/* Interactive Quick Registration Form & Tracking Buttons */}
        <GetStartedInteractive />

        <h2 className="mt-14 text-2xl font-bold text-soil">Registration ke 4 aasaan steps</h2>
        <ol className="mt-6 space-y-4">
          {steps.map(([Icon, t, s], i) => (
            <li key={t} className="flex gap-5 rounded-2xl bg-white p-6 ring-1 ring-forest/10">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-forest text-haldi"><Icon size={24} /></span>
              <div><p className="text-sm font-bold text-gold">Step {i + 1}</p><p className="text-lg font-bold">{t}</p><p className="mt-1 leading-relaxed text-muted">{s}</p></div>
            </li>
          ))}
        </ol>

        <p className="mt-12 text-muted">Want us to help you set up, or have several shops? Write to <a className="font-semibold text-forest" href={`mailto:${COMPANY.supportEmail}?subject=Mere Points shop setup`}>{COMPANY.supportEmail}</a>.</p>
      </main>
      <SiteFooter />
    </div>
    </>
  );
}
