'use client';

import { useEffect, useRef, useState } from 'react';
import { Star } from 'lucide-react';

/**
 * Google content on shop pages. Google's terms don't allow storing Places data, so nothing from Google is
 * in our HTML: the rating is fetched live in the visitor's browser (with Google attribution) and the map is
 * Google's own embed. Both need NEXT_PUBLIC_GOOGLE_MAPS_KEY (a browser key restricted to merepoints.com,
 * with Maps JavaScript API, Places API (New) and Maps Embed API enabled). Without a key they don't show.
 */
const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? '';

declare global { interface Window { google?: any; __mpMaps?: Promise<any> } }

function loadMaps(): Promise<any> {
  if (window.__mpMaps) return window.__mpMaps;
  window.__mpMaps = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(KEY)}&loading=async&libraries=places&v=weekly&callback=__mpMapsReady`;
    s.async = true;
    (window as any).__mpMapsReady = () => resolve(window.google);
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return window.__mpMaps;
}

/** "4.3 ★ (120) on Google": loaded only when the badge scrolls into view. */
export function GoogleRating({ placeId, label }: { placeId: string; label: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [r, setR] = useState<{ rating?: number; count?: number; url?: string } | null>(null);
  useEffect(() => {
    if (!KEY || !ref.current) return;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      try {
        const g = await loadMaps();
        const { Place } = await g.maps.importLibrary('places');
        const p = new Place({ id: placeId });
        await p.fetchFields({ fields: ['rating', 'userRatingCount', 'googleMapsURI'] });
        if (p.rating) setR({ rating: p.rating, count: p.userRatingCount, url: p.googleMapsURI });
      } catch { /* no badge */ }
    });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [placeId]);
  if (!KEY) return null;
  return (
    <a ref={ref} href={r?.url ?? `https://www.google.com/maps/search/?api=1&query=Google&query_place_id=${placeId}`} target="_blank" rel="noopener"
      className={`inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 ring-1 ring-forest/10 ${r ? '' : 'invisible'}`}>
      <Star size={15} className="text-haldi" fill="currentColor" />
      <b>{r?.rating?.toFixed(1)}</b>
      {r?.count != null && <span className="text-muted">({r.count.toLocaleString('en-IN')})</span>}
      <span className="text-muted">{label}</span>
      <span className="font-[Roboto,sans-serif] text-[13px] text-[#5f6368]" translate="no">Google</span>
    </a>
  );
}

/** Google's map embed for the shop (free Maps Embed API). Loads lazily. */
export function GoogleMap({ placeId, lat, lng, query, title }: { placeId: string | null; lat: number | null; lng: number | null; query: string; title: string }) {
  if (!KEY) return null;
  const q = placeId ? `place_id:${placeId}` : lat != null && lng != null ? `${lat},${lng}` : query;
  return (
    <iframe title={`Map: ${title}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen
      className="h-64 w-full rounded-2xl border-0 ring-1 ring-forest/10"
      src={`https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(KEY)}&q=${encodeURIComponent(q)}`} />
  );
}
