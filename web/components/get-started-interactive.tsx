'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Download, CheckCircle2, Store, Sparkles, MessageCircle, Smartphone } from 'lucide-react';
import { COMPANY } from '@/lib/company';
import { track, safeApkDownload } from '@/lib/track';

export function GetStartedInteractive() {
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim() || !mobile.trim()) return;
    setBusy(true);

    // Track shop registration and sign up events
    track('register_shop');
    track('sign_up');

    setTimeout(() => {
      setBusy(false);
      setSubmitted(true);
    }, 400);
  };

  const whatsappUrl = `https://wa.me/${COMPANY.phone?.replace(/\D/g, '') || '919664403568'}?text=${encodeURIComponent(`Hello Mere Points, I want to register my shop: ${shopName || 'Mere Points'}.`)}`;

  return (
    <div className="mt-10 space-y-8">
      {/* Quick Registration Form */}
      <div className="rounded-3xl bg-white p-7 shadow-sm ring-1 ring-forest/15">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-50 text-forest">
            <Store size={22} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-soil">Dukaan ki jankari bhejein (Quick Registration)</h2>
            <p className="text-xs text-muted">Humari team aapse turant contact karke aapka account chalu karegi</p>
          </div>
        </div>

        {submitted ? (
          <div className="mt-6 flex items-start gap-3 rounded-2xl bg-forest-50 p-6 ring-1 ring-forest/20">
            <CheckCircle2 className="mt-0.5 shrink-0 text-forest" size={26} />
            <div>
              <p className="text-lg font-bold text-forest">Badhaai ho! Aapki request submit ho gayi hai</p>
              <p className="mt-1 text-sm text-soil/80">
                <b>{shopName}</b> ke liye details humein mil gayi hain. Humari team aapse <b>{mobile}</b> pe call karke counter setup aur free QR kit bhejegi.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a
                  href={COMPANY.apkUrl || '/merepoints.apk'}
                  download
                  onClick={safeApkDownload}
                  className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2 text-sm font-bold text-white shadow hover:bg-forest-dark"
                >
                  <Download size={16} /> Download Counter App (APK)
                </a>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => track('whatsapp_click')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2 text-sm font-bold text-white shadow hover:brightness-105"
                >
                  <MessageCircle size={16} /> Chat on WhatsApp
                </a>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted">
                  Dukaan ka Naam (Shop Name) *
                </label>
                <input
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g. Sharma Hardware & Ply"
                  className="mt-1.5 w-full rounded-xl border border-line bg-cream/30 px-3.5 py-2.5 text-sm text-soil placeholder:text-muted focus:border-forest focus:bg-white focus:outline-none focus:ring-1 focus:ring-forest"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted">
                  Aapka Naam (Owner Name)
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="e.g. Mohit Sharma"
                  className="mt-1.5 w-full rounded-xl border border-line bg-cream/30 px-3.5 py-2.5 text-sm text-soil placeholder:text-muted focus:border-forest focus:bg-white focus:outline-none focus:ring-1 focus:ring-forest"
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted">
                  10-Digit Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  pattern="[0-9]{10}"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="mt-1.5 w-full rounded-xl border border-line bg-cream/30 px-3.5 py-2.5 text-sm text-soil placeholder:text-muted focus:border-forest focus:bg-white focus:outline-none focus:ring-1 focus:ring-forest"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted">
                  Shahar / City *
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Gurugram / Delhi / Patna"
                  className="mt-1.5 w-full rounded-xl border border-line bg-cream/30 px-3.5 py-2.5 text-sm text-soil placeholder:text-muted focus:border-forest focus:bg-white focus:outline-none focus:ring-1 focus:ring-forest"
                />
              </div>
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-xl bg-forest px-7 py-3.5 text-base font-bold text-white shadow-lg shadow-forest/25 transition hover:bg-forest-dark active:scale-[0.99] disabled:opacity-50"
              >
                <Sparkles size={18} className="text-haldi" />
                <span>{busy ? 'Saving…' : 'Register Shop (Free)'}</span>
              </button>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('whatsapp_click')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:underline"
              >
                <MessageCircle size={16} /> Need help? Ask on WhatsApp
              </a>
            </div>
          </form>
        )}
      </div>

      {/* App Download Links */}
      <div className="rounded-3xl bg-forest-dark p-7 text-white">
        <h3 className="text-xl font-bold">Counter pe app install karein</h3>
        <p className="mt-1 text-sm text-white/70">
          Android APK turant install karein aur counter phone se pehla bill banayein.
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          {COMPANY.apkUrl && (
            <a
              href={COMPANY.apkUrl}
              download
              onClick={(e) => {
                if (safeApkDownload(e)) {
                  track('register_shop');
                }
              }}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-forest px-6 font-bold text-white shadow-md transition hover:bg-forest-dark"
            >
              <Download size={18} className="text-haldi" /> Download Android APK (37 MB)
            </a>
          )}
          <a
            href="https://play.google.com/store/apps/details?id=com.merepoints.app"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              track('app_download_click');
              track('register_shop');
            }}
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-white/10 px-5 font-semibold text-white hover:bg-white/20"
          >
            <Smartphone size={18} /> Google Play Store
          </a>
          <a
            href="https://apps.apple.com/app/id6838430067"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              track('app_download_click');
              track('register_shop');
            }}
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-white/10 px-5 font-semibold text-white hover:bg-white/20"
          >
            <Smartphone size={18} /> Apple App Store
          </a>
          <Link
            href="/merchant/login/"
            className="inline-flex h-12 items-center rounded-xl bg-haldi px-5 font-black text-forest-dark hover:bg-haldi/90"
          >
            Already registered? Shop Login
          </Link>
        </div>
      </div>
    </div>
  );
}
