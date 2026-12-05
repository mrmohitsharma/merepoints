'use client';

/** Shows one group of cards at a time. Every group is already in the page's HTML; the button only reveals the next one. */
import { useState, type ReactNode } from 'react';

export function LoadMore({ groups, total, size, label = 'Load more' }: { groups: ReactNode[]; total: number; size: number; label?: string }) {
  const [open, setOpen] = useState(1);
  const left = total - open * size;
  return (
    <>
      <div className="mt-5 space-y-4">{groups.map((g, i) => <div key={i} hidden={i >= open}>{g}</div>)}</div>
      {left > 0 && <p className="mt-5 text-center"><button type="button" onClick={() => setOpen(open + 1)} className="h-11 rounded-lg bg-white px-6 font-bold text-forest ring-1 ring-forest/30 hover:bg-forest-50">{label} ({left} more)</button></p>}
    </>
  );
}
