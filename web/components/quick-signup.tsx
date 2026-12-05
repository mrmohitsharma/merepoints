'use client';

/** The short "list yourself" form: name, number, city and work. Made for people who rarely fill forms, so big targets and plain words. */
import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { getApiUrl } from '@/lib/api';

export type Quick = { name: string; phone: string; citySlug: string; otherCity: string; trade: string; website: string };
type Options = { cities: { slug: string; name: string }[]; trades: { slug: string; singular: string; icon: string | null }[] };

const field = 'h-14 w-full rounded-xl border-2 border-forest/25 bg-white px-4 text-lg text-soil outline-none focus:border-forest';
const label = 'mb-1.5 block text-lg font-bold text-soil';
const SHORT: Record<string, string> = { 'building-contractors': 'Building Contractor', 'ac-repair': 'AC Repair' };

async function call(path: string, body?: unknown) {
  let res: Response;
  try {
    res = await fetch(`${getApiUrl()}/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  } catch {
    throw new Error('Cannot reach Mere Points. Check your internet and try again.');
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.message ?? 'Could not send. Please try again or call 9664403568.');
  return j;
}

/** `save` is given for a signed-in person (their number is already known); otherwise the form asks for it and sends it to the team. */
export function QuickSignup({ save }: { save?: (v: Quick) => Promise<void> }) {
  const [options, setOptions] = useState<Options | null>(null);
  const [v, set] = useState<Quick>({ name: '', phone: '', citySlug: '', otherCity: '', trade: '', website: '' });
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState('');
  useEffect(() => { call('public/contractor-signup').then(setOptions).catch((e) => setError(e.message)); }, []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const phone = v.phone.replace(/\D/g, '').slice(-10);
    if (!save && !/^[6-9]\d{9}$/.test(phone)) return setError('Enter your 10-digit mobile number.');
    if (v.name.trim().length < 2) return setError('Enter your name.');
    if (!v.citySlug) return setError('Choose your city.');
    if (v.citySlug === 'other' && v.otherCity.trim().length < 2) return setError('Type the name of your city.');
    if (!v.trade) return setError('Tap your work.');
    setError('');
    setState('busy');
    try {
      if (save) await save(v);
      else await call('public/contractor-signup', { ...v, phone, otherCity: v.citySlug === 'other' ? v.otherCity.trim() : undefined, website: v.website || undefined });
      setState('sent');
    } catch (err) {
      setError((err as Error).message);
      setState('idle');
    }
  }

  if (state === 'sent') return <p role="status" className="flex gap-3 rounded-2xl bg-forest-50 p-5 text-lg font-semibold text-forest"><CheckCircle2 className="mt-1 shrink-0" />Thank you. The Mere Points team will call you and complete your profile.</p>;
  return (
    <form onSubmit={send} noValidate className="space-y-5 rounded-2xl bg-white p-5 ring-2 ring-brand/30">
      {!save && <label className="block"><span className={label}>Mobile number</span><input className={field} inputMode="numeric" autoComplete="tel" maxLength={14} value={v.phone} onChange={(e) => set({ ...v, phone: e.target.value })} /></label>}
      <label className="block"><span className={label}>Your name</span><input className={field} autoComplete="name" maxLength={80} value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} /></label>
      <label className="block"><span className={label}>City</span>
        <select className={field} value={v.citySlug} onChange={(e) => set({ ...v, citySlug: e.target.value })}>
          <option value="">Choose city</option>
          {options?.cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          {!save && <option value="other">My city is not in the list</option>}
        </select>
      </label>
      {v.citySlug === 'other' && <label className="block"><span className={label}>Type your city name</span><input className={field} maxLength={60} value={v.otherCity} onChange={(e) => set({ ...v, otherCity: e.target.value })} /></label>}
      <fieldset>
        <legend className={label}>Your work</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {options?.trades.map((t) => (
            <button key={t.slug} type="button" aria-pressed={v.trade === t.slug} onClick={() => set({ ...v, trade: t.slug })}
              className={`flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border-2 p-3 text-center text-base font-bold ${v.trade === t.slug ? 'border-brand bg-brand text-white' : 'border-brand/25 bg-white text-soil hover:border-brand'}`}>
              <span aria-hidden className="text-3xl">{t.icon}</span>{SHORT[t.slug] ?? t.singular}
            </button>
          ))}
        </div>
      </fieldset>
      {/* Hidden from people; only robots fill it. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0" value={v.website} onChange={(e) => set({ ...v, website: e.target.value })} />
      {error && <p role="alert" className="text-base font-bold text-bad">{error}</p>}
      <button type="submit" disabled={state === 'busy'} className="h-14 w-full rounded-xl bg-forest text-lg font-bold text-white hover:bg-forest-dark disabled:opacity-60">{state === 'busy' ? 'Sending…' : 'Register'}</button>
      <p className="text-sm text-muted">After our team checks, your name, city and work are shown on the website. Your mobile number is never shown. By registering you accept our <a href="/terms/" className="underline">Terms</a> and <a href="/privacy/" className="underline">Privacy policy</a>.</p>
    </form>
  );
}
