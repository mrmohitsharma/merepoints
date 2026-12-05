'use client';

/** Type to narrow the All Cities list. Every link is already in the HTML; this only hides what does not match. */
import { useState } from 'react';

export function CitySearch() {
  const [q, set] = useState('');
  const [found, setFound] = useState<number | null>(null);
  function search(value: string) {
    set(value);
    const term = value.trim().toLowerCase();
    let n = 0;
    document.querySelectorAll<HTMLElement>('[data-state]').forEach((section) => {
      let here = 0;
      section.querySelectorAll<HTMLElement>('[data-city]').forEach((li) => {
        li.hidden = !!term && !li.dataset.city!.includes(term);
        if (!li.hidden) here++;
      });
      section.hidden = here === 0;
      n += here;
    });
    setFound(term ? n : null);
  }
  return (
    <div className="mt-5 max-w-md">
      <input type="search" aria-label="Search your city" placeholder="Search your city or state" value={q} onChange={(e) => search(e.target.value)}
        className="w-full rounded-lg border border-forest/25 bg-white px-4 py-2.5 text-[16px] text-soil outline-none focus:border-forest" />
      {found != null && <p role="status" className="mt-1 text-sm text-muted">{found === 0 ? 'No city found. Try another spelling.' : `${found} ${found === 1 ? 'city' : 'cities'} found`}</p>}
    </div>
  );
}
