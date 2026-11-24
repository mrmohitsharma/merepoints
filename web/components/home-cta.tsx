'use client';

import Link from 'next/link';
import { Download, MessageCircle, Smartphone } from 'lucide-react';
import { COMPANY } from '@/lib/company';
import { track } from '@/lib/track';

export function HomeHeroActions() {
  const whatsappUrl = `https://wa.me/${COMPANY.phone?.replace(/\D/g, '') || '919446603568'}?text=${encodeURIComponent('Hello Mere Points, I want to know more about registering my shop.')}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/get-started/"
          onClick={() => track('register_shop')}
          className="inline-flex h-13 items-center rounded-xl bg-forest px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-forest/25 transition hover:-translate-y-0.5 hover:bg-forest-dark"
        >
          Apni dukaan register karein
        </Link>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('whatsapp_click')}
          className="inline-flex h-13 items-center gap-2 rounded-xl bg-[#25D366] px-5 py-3.5 text-base font-bold text-white shadow-md transition hover:-translate-y-0.5 hover:brightness-105"
        >
          <MessageCircle size={18} />
          WhatsApp
        </a>
        <a
          href="#kaise"
          className="inline-flex h-13 items-center rounded-xl bg-white px-5 py-3.5 text-base font-bold text-forest ring-1 ring-forest/20 transition hover:ring-forest/50"
        >
          Kaise kaam karta hai
        </a>
      </div>

      {/* App download store badges */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <span className="text-xs font-bold uppercase tracking-wider text-muted">
          Download App:
        </span>
        <a
          href="https://play.google.com/store/apps/details?id=com.merepoints.app"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('app_download_click')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-forest/20 bg-white px-3 py-1.5 text-xs font-bold text-soil shadow-sm transition hover:bg-forest-50 hover:text-forest"
        >
          <Smartphone size={14} className="text-forest" />
          Google Play Store
        </a>
        <a
          href="https://apps.apple.com/app/id6838430067"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('app_download_click')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-forest/20 bg-white px-3 py-1.5 text-xs font-bold text-soil shadow-sm transition hover:bg-forest-50 hover:text-forest"
        >
          <Smartphone size={14} className="text-forest" />
          Apple App Store
        </a>
        {COMPANY.apkUrl && (
          <a
            href={COMPANY.apkUrl}
            download
            onClick={() => track('app_download_click')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-forest/20 bg-white px-3 py-1.5 text-xs font-bold text-soil shadow-sm transition hover:bg-forest-50 hover:text-forest"
          >
            <Download size={14} className="text-forest" />
            Direct APK (37 MB)
          </a>
        )}
      </div>
    </div>
  );
}

export function HomeBottomActions() {
  const whatsappUrl = `https://wa.me/${COMPANY.phone?.replace(/\D/g, '') || '919446603568'}?text=${encodeURIComponent('Hello Mere Points, I have a question about shop registration.')}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/get-started/"
          onClick={() => track('register_shop')}
          className="inline-flex items-center rounded-xl bg-haldi px-6 py-3.5 text-base font-black text-forest-dark shadow-lg shadow-black/20 transition hover:-translate-y-0.5 hover:bg-haldi/90"
        >
          Apni dukaan register karein
        </Link>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('whatsapp_click')}
          className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-5 py-3.5 text-base font-bold text-white shadow transition hover:brightness-105"
        >
          <MessageCircle size={18} />
          WhatsApp Help
        </a>
        <Link
          href="/contact/"
          className="inline-flex items-center rounded-xl px-6 py-3.5 text-base font-bold text-white ring-1 ring-white/30 hover:bg-white/10"
        >
          Humse baat karein
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1 text-white/80">
        <span className="text-xs font-bold uppercase tracking-wider text-haldi">
          App Download:
        </span>
        <a
          href="https://play.google.com/store/apps/details?id=com.merepoints.app"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('app_download_click')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
        >
          <Smartphone size={14} className="text-haldi" /> Google Play
        </a>
        <a
          href="https://apps.apple.com/app/id6838430067"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('app_download_click')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
        >
          <Smartphone size={14} className="text-haldi" /> App Store (iOS)
        </a>
        {COMPANY.apkUrl && (
          <a
            href={COMPANY.apkUrl}
            download
            onClick={() => track('app_download_click')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            <Download size={14} className="text-haldi" /> Android APK
          </a>
        )}
      </div>
    </div>
  );
}
