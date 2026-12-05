'use client';

/** Website forms that reach Mere Points: contact a person, or ask to take a profile down. */
import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { getApiUrl } from '@/lib/api';
import { track } from '@/lib/track';

const field = 'w-full rounded-lg border border-forest/20 bg-white px-3 py-2.5 text-[15px] text-soil outline-none focus:border-forest';

export async function sendLead(body: { kind: 'lead' | 'contact' | 'removal'; proSlug?: string; name: string; phone: string; message?: string; website?: string }) {
  let res: Response;
  try {
    res = await fetch(`${getApiUrl()}/public/leads`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('Cannot reach Mere Points. Check your internet and try again.');
  }
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new Error(res.status === 429 ? 'Too many requests. Please try again later.' : j.message ?? 'Could not send. Please try again.');
  }
}

export function LeadForm({ kind, proSlug, submit, done, note, askMessage = 'What work do you need? (optional)' }: {
  kind: 'lead' | 'removal'; proSlug: string; submit: string; done: string; note: string; askMessage?: string;
}) {
  const [v, set] = useState({ name: '', phone: '', message: '', website: '' });
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState('');
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (v.name.trim().length < 2) return setError('Enter your name.');
    if (v.phone.replace(/\D/g, '').length < 10) return setError('Enter your 10-digit mobile number.');
    setError('');
    setState('busy');
    try {
      await sendLead({ kind, proSlug, name: v.name, phone: v.phone, message: v.message || undefined, website: v.website || undefined });
      if (kind === 'lead') track('pro_lead_submit');
      setState('sent');
    } catch (err) {
      setError((err as Error).message);
      setState('idle');
    }
  }
  if (state === 'sent') return <p role="status" className="mt-3 flex gap-2 rounded-lg bg-forest-50 p-3 text-[15px] font-medium text-forest"><CheckCircle2 className="mt-0.5 shrink-0" size={18} />{done}</p>;
  return (
    <form onSubmit={send} className="mt-3 space-y-2.5" noValidate>
      <input aria-label="Your name" placeholder="Your name" autoComplete="name" maxLength={80} className={field} value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} />
      <input aria-label="Your mobile number" placeholder="Your mobile number" autoComplete="tel" inputMode="tel" maxLength={16} className={field} value={v.phone} onChange={(e) => set({ ...v, phone: e.target.value })} />
      <textarea aria-label={askMessage} placeholder={askMessage} rows={2} maxLength={1000} className={field} value={v.message} onChange={(e) => set({ ...v, message: e.target.value })} />
      {/* Hidden from people; only robots fill it. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0" value={v.website} onChange={(e) => set({ ...v, website: e.target.value })} />
      {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}
      <button type="submit" disabled={state === 'busy'} className="h-11 w-full rounded-lg bg-forest font-bold text-white hover:bg-forest-dark disabled:opacity-60">{state === 'busy' ? 'Sending…' : submit}</button>
      <p className="text-xs text-muted">{note} <a href="/privacy/" className="underline">Privacy policy</a>.</p>
    </form>
  );
}
