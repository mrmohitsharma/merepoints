'use client';

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Download, ShieldCheck, Smartphone, Sparkles, X } from 'lucide-react';
import { COMPANY } from '@/lib/company';
import { track, safeApkDownload } from '@/lib/track';

export function AppDownloadPopup({ autoOpen = true }: { autoOpen?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isDismissed, setIsDismissed] = useState(true); // default true to avoid SSR flash

  useEffect(() => {
    // Listen for custom trigger to open popup from any button
    const handleOpen = () => setIsOpen(true);
    window.addEventListener('open-app-download', handleOpen);

    // Auto-open once per session after short delay (1.2s)
    const closed = sessionStorage.getItem('mp_app_popup_closed');
    if (!closed && autoOpen) {
      setIsDismissed(false);
      const timer = setTimeout(() => {
        setIsOpen(true);
      }, 1200);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('open-app-download', handleOpen);
      };
    } else {
      setIsDismissed(true);
    }
    return () => window.removeEventListener('open-app-download', handleOpen);
  }, [autoOpen]);

  const handleClose = () => {
    setIsOpen(false);
    setIsDismissed(true);
    sessionStorage.setItem('mp_app_popup_closed', '1');
  };

  const apkUrl = COMPANY.apkUrl || '/merepoints.apk';
  const qrDownloadUrl = 'https://merepoints.com/merepoints.apk';

  return (
    <>
      {/* Floating launcher badge when popup is closed */}
      {isDismissed && !isOpen && (
        <aside
          aria-label="Download App shortcut"
          className="fixed bottom-5 right-5 z-40"
        >
          <button
            onClick={() => setIsOpen(true)}
            className="group flex items-center gap-2.5 rounded-full bg-forest px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xl shadow-forest/35 ring-2 ring-haldi transition hover:scale-105 hover:bg-forest-dark active:scale-95"
            aria-label="Download Mere Points App"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-haldi text-forest-dark transition group-hover:rotate-12">
              <Smartphone size={14} />
            </span>
            <span>Get Android App</span>
            <span className="rounded bg-haldi px-1.5 py-0.5 text-[10px] font-black text-forest-dark">
              APK
            </span>
          </button>
        </aside>
      )}

      {/* Modal Backdrop & Dialog */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-popup-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-soil/60 p-4 backdrop-blur-sm transition-opacity duration-200 animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <div className="relative w-full max-w-lg md:max-w-xl overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-forest/15 transition-all">
            {/* Header banner */}
            <div className="flex items-center justify-between bg-forest px-6 py-4 text-white">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/icon-512.png"
                  alt="Mere Points App"
                  width={44}
                  height={44}
                  className="h-11 w-11 rounded-xl bg-white p-1 shadow-md ring-2 ring-haldi/60"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 id="app-popup-title" className="text-lg font-black leading-tight text-white">
                      Mere Points App
                    </h2>
                    <span className="rounded bg-haldi px-1.5 py-0.2 text-[10px] font-extrabold text-forest-dark">
                      v1.0 Release
                    </span>
                  </div>
                  <p className="text-xs text-white/75 flex items-center gap-1">
                    <span className="text-haldi">★ 4.9</span> · 100% Secure &amp; Verified APK
                  </p>
                </div>
              </div>
              <button
                onClick={handleClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white"
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            {/* Content body */}
            <div className="p-6">
              <div className="grid gap-6 md:grid-cols-[1fr_150px] items-center">
                <div>
                  <h3 className="text-xl font-black text-soil">
                    Apne phone pe app install karein
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-soil/75">
                    Building-material dukaanon aur Site Experts ke liye: har bill pe points, turant UPI payout aur vishesh offers.
                  </p>

                  <ul className="mt-3.5 space-y-2 text-xs font-semibold text-soil/80">
                    <li className="flex items-center gap-2">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-forest-50 text-forest">
                        <Check size={11} />
                      </span>
                      Direct APK download (Play Store approval in progress)
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-forest-50 text-forest">
                        <ShieldCheck size={11} />
                      </span>
                      Safe, secure &amp; verified package (37 MB)
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-forest-50 text-forest">
                        <Sparkles size={11} className="text-gold" />
                      </span>
                      Carpenter, painter, contractor sabhi ke liye hamesha free
                    </li>
                  </ul>

                  {/* Primary Download Button */}
                  <a
                    href={apkUrl}
                    download
                    onClick={(e) => {
                      if (safeApkDownload(e)) {
                        setTimeout(handleClose, 1200);
                      }
                    }}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-forest px-5 py-3.5 text-base font-bold text-white shadow-lg shadow-forest/25 transition hover:bg-forest-dark hover:-translate-y-0.5 active:translate-y-0"
                  >
                    <Download size={18} className="text-haldi" />
                    Download Android APK (37 MB)
                  </a>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <a
                      href="https://play.google.com/store/apps/details?id=com.merepoints.app"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        track('app_download_click');
                        setTimeout(handleClose, 1000);
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-forest/20 bg-forest-50 py-2 text-xs font-bold text-forest transition hover:bg-forest hover:text-white"
                    >
                      <Smartphone size={13} /> Google Play
                    </a>
                    <a
                      href="https://apps.apple.com/app/id6838430067"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        track('app_download_click');
                        setTimeout(handleClose, 1000);
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-forest/20 bg-forest-50 py-2 text-xs font-bold text-forest transition hover:bg-forest hover:text-white"
                    >
                      <Smartphone size={13} /> App Store
                    </a>
                  </div>
                  <p className="mt-1.5 text-center text-[11px] text-muted">
                    Tap &quot;Download anyway&quot; if Chrome prompts · Android 8.0+
                  </p>
                </div>

                {/* QR Code Column (Visible on Desktop) */}
                <div className="hidden md:flex flex-col items-center justify-center rounded-2xl bg-cream/70 p-3 ring-1 ring-forest/10 text-center">
                  <div className="rounded-xl bg-white p-2 shadow-sm ring-1 ring-forest/10">
                    <QRCodeSVG
                      value={qrDownloadUrl}
                      size={120}
                      level="M"
                      includeMargin={false}
                    />
                  </div>
                  <p className="mt-2 text-[11px] font-bold leading-tight text-soil">
                    Scan with phone camera to download
                  </p>
                </div>
              </div>

              {/* Bottom secondary info */}
              <div className="mt-6 border-t border-forest/10 pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>iPhone app: Coming soon on App Store</span>
                <button
                  onClick={handleClose}
                  className="font-semibold text-forest underline hover:text-forest-dark"
                >
                  Continue browsing website
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
