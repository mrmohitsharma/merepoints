'use client';

import { useEffect, useState } from 'react';

export interface FilterGroup { key: 'area' | 'trade' | 'service' | 'brand'; title: string; items: { v: string; label: string }[] }

/**
 * Quick filter chips. Every shop card is already in the HTML; a chip only hides the ones that don't match.
 * The choice is kept in the query string (?area=…); the page's canonical link never includes it.
 */
export function ListFilters({ groups, listId }: { groups: FilterGroup[]; listId: string }) {
  const [on, setOn] = useState<Record<string, string>>({});
  const [shown, setShown] = useState<number | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setOn(Object.fromEntries(groups.flatMap((g) => (g.items.some((x) => x.v === q.get(g.key)) ? [[g.key, q.get(g.key)!]] : []))));
  }, [groups]);

  useEffect(() => {
    let n = 0;
    document.querySelectorAll<HTMLElement>(`#${listId} > li`).forEach((li) => {
      const ok = Object.entries(on).every(([k, v]) => (li.getAttribute(`data-${k}`) ?? '').split(' ').includes(v));
      li.hidden = !ok;
      if (ok) n++;
    });
    setShown(Object.keys(on).length ? n : null);
  }, [on, listId]);

  function pick(key: string, v: string) {
    const next = { ...on };
    if (next[key] === v) delete next[key]; else next[key] = v;
    setOn(next);
    const q = new URLSearchParams(next).toString();
    window.history.replaceState(null, '', q ? `?${q}` : window.location.pathname);
  }

  if (!groups.length) return null;
  return (
    <div className="mt-5 space-y-2" aria-label="Filter shops">
      {groups.map((g) => (
        <div key={g.key} className="flex gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 py-1 text-sm font-semibold text-muted">{g.title}</span>
          {g.items.map((x) => (
            <button key={x.v} type="button" aria-pressed={on[g.key] === x.v} onClick={() => pick(g.key, x.v)}
              className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium ring-1 ${on[g.key] === x.v ? 'bg-forest text-white ring-forest' : 'bg-white text-soil ring-forest/15 hover:bg-forest-50'}`}>{x.label}</button>
          ))}
        </div>
      ))}
      {shown != null && <p className="text-sm text-muted" role="status">{shown} matching</p>}
    </div>
  );
}
