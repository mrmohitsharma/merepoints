'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { COMPANY } from '@/lib/company';

function Inner() {
  const slug = useSearchParams().get('claim');
  if (!slug || !/^[a-z0-9-]{3,90}$/.test(slug)) return null;
  const msg = encodeURIComponent(`I want to claim my shop page on Mere Points: https://merepoints.com (page code: ${slug})`);
  return (
    <div className="mt-6 rounded-2xl bg-haldi/20 p-5 ring-1 ring-haldi/50">
      <p className="font-bold text-soil">Claiming your shop page</p>
      <p className="mt-1 text-soil/80">Register your shop in the app with the steps below. Share your page code <b>{slug}</b> with our team and we link your page to your shop when we approve it.</p>
      {COMPANY.phone && <a className="mt-3 inline-flex h-10 items-center rounded-lg bg-forest px-4 font-bold text-white" href={`https://wa.me/${COMPANY.phone.replace(/\D/g, '')}?text=${msg}`} target="_blank" rel="noopener">WhatsApp us your page code</a>}
    </div>
  );
}

/** Shown on /get-started/?claim=<page> when a shop owner comes from "Claim this shop". */
export function ClaimNote() {
  return <Suspense><Inner /></Suspense>;
}
