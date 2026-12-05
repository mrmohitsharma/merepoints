'use client';

/** A Site Expert signs in with their mobile (the same OTP sign-in as everywhere) and looks after their public profile. */
import { useCallback, useEffect, useState } from 'react';
import { Button, Card, Field, Input, Note, useToast } from '@/components/ui';
import { ProFormFields, blankPro, fromRow, toBody, type ProValues } from '@/components/pro-form';
import { QuickSignup, type Quick } from '@/components/quick-signup';
import { ApiError, expertApi, session } from '@/lib/api';

export default function Expert() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  useEffect(() => { setSignedIn(!!session.token('expert')); setSigningIn(window.location.search.includes('expired')); }, []);
  if (signedIn === null) return null;
  if (!signedIn) return signingIn ? <SignIn onDone={() => setSignedIn(true)} onBack={() => setSigningIn(false)} /> : <Register onSignIn={() => setSigningIn(true)} />;
  return <Profile onSignOut={() => { session.clear('expert'); setSignedIn(false); }} />;
}

function Register({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-3xl font-black tracking-tight text-soil">Register as a contractor</h1>
      <p className="mt-2 text-lg text-muted">Fill 4 things. We will call you and do the rest.</p>
      <div className="mt-5"><QuickSignup /></div>
      <p className="mt-5 text-center text-base text-muted">Already listed? <button type="button" className="font-bold text-forest underline" onClick={onSignIn}>Sign in</button></p>
    </div>
  );
}

function SignIn({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const m = mobile.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(m)) return setErr('Enter a valid 10-digit mobile number');
    if (sent && !/^\d{6}$/.test(code)) return setErr('Enter the 6-digit code');
    setErr('');
    setBusy(true);
    try {
      if (!sent) {
        const r = await expertApi.post('auth/otp', { mobile: m });
        if (r.devCode) setCode(r.devCode); // development only
        setSent(true);
      } else {
        const r = await expertApi.post('auth/verify', { mobile: m, code });
        session.setToken('expert', r.token);
        onDone();
      }
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-3xl font-black tracking-tight text-soil">Your contractor profile</h1>
      <p className="mt-2 text-muted">Sign in with your mobile number; if you use the Mere Points app, use the same one.</p>
      <Card className="mt-6">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Mobile number"><Input inputMode="tel" autoComplete="tel" value={mobile} disabled={sent} onChange={(e) => setMobile(e.target.value)} /></Field>
          {sent && <Field label="6-digit code"><Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></Field>}
          {err && <Note tone="bad">{err}</Note>}
          <Button type="submit" busy={busy} className="w-full">{sent ? 'Sign in' : 'Send code'}</Button>
          {sent && <button type="button" className="text-sm font-semibold text-forest underline" onClick={() => { setSent(false); setCode(''); setErr(''); }}>Change number</button>}
        </form>
      </Card>
      <p className="mt-4 text-center"><button type="button" className="font-bold text-forest underline" onClick={onBack}>New here? Register</button></p>
      <p className="mt-4 text-sm text-muted">Your own number is never shown on the website. By signing in you accept our <a href="/terms/" className="underline">Terms</a> and <a href="/privacy/" className="underline">Privacy policy</a>.</p>
    </div>
  );
}

const STATUS: Record<string, { tone: 'ok' | 'amber' | 'bad' | 'brand'; text: string }> = {
  draft: { tone: 'amber', text: 'Not sent for approval yet.' },
  pending: { tone: 'amber', text: 'Waiting for the Mere Points team to approve. It is not on the website yet.' },
  approved: { tone: 'ok', text: 'Approved. It appears on the website from the next website update.' },
  rejected: { tone: 'bad', text: 'Not approved. Correct it and save to send it again.' },
  removed: { tone: 'bad', text: 'Removed from the website. Save to ask for it to be listed again.' },
};

function Profile({ onSignOut }: { onSignOut: () => void }) {
  const toast = useToast();
  const [options, setOptions] = useState<any>(null);
  const [data, setData] = useState<any>(null);
  const [v, setV] = useState<ProValues>(blankPro);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const show = useCallback((d: any) => { setData(d); setV(d.profile ? fromRow(d.profile) : blankPro); }, []);
  const load = useCallback(async () => {
    setErr('');
    try {
      const [o, d] = await Promise.all([expertApi.get('me/pro/options'), expertApi.get('me/pro')]);
      setOptions(o);
      show(d);
    } catch (e) {
      setErr((e as ApiError).message);
    }
  }, [show]);
  useEffect(() => { load(); }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (v.name.trim().length < 2 || !v.citySlug || !v.trade) return toast.error(new Error('Enter your name, city and main trade.'));
    setBusy(true);
    try {
      show(await expertApi.put('me/pro', toBody(v)));
      toast.ok('Saved. The team will check it.');
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }
  async function register(q: Quick) {
    const d = await expertApi.put('me/pro', toBody({ ...blankPro, name: q.name, citySlug: q.citySlug, trade: q.trade }));
    show(d);
  }
  async function remove() {
    if (!window.confirm('Remove your profile from the website?')) return;
    try {
      show(await expertApi.del('me/pro'));
      toast.ok('Removed. It leaves the website at the next update.');
    } catch (e) {
      toast.error(e);
    }
  }

  const p = data?.profile;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black tracking-tight text-soil">Your contractor profile</h1>
        <Button variant="secondary" size="sm" onClick={onSignOut}>Sign out</Button>
      </div>
      {err && <Note tone="bad">{err} <button className="font-bold underline" onClick={load}>Try again</button></Note>}
      {!options || !data ? (!err && <p className="text-muted">Loading…</p>) : (
        <>
          {p ? (
            <>
              <Note tone={STATUS[p.status].tone}>{STATUS[p.status].text}{p.status === 'rejected' && p.reject_reason ? ` Reason: ${p.reject_reason}` : ''}</Note>
              {p.pending_edit && <Note tone="amber">Your latest changes are waiting for approval. Your current page stays as it is until then.</Note>}
              {p.status === 'approved' && p.reject_reason && !p.pending_edit && <Note tone="bad">Your last change was not approved: {p.reject_reason}</Note>}
              <p className="text-sm text-muted">Plan: <b>{p.pro_active ? 'Pro' : 'Free'}</b> · {p.verified_at ? 'Verified' : 'Not verified yet'}{p.pro_active ? '' : '. Pro is free at launch: call Mere Points on 9664403568 to ask for it.'}</p>
            </>
          ) : (
            <>
              <QuickSignup save={register} />
              <p className="text-sm text-muted">If our team already listed you, call 9664403568 so we can connect that profile to your number.</p>
            </>
          )}

          {p?.pro_active && (
            <Card title={`Customer requests (${data.leadCount})`}>
              {data.leads.length === 0 ? <p className="text-muted">No requests yet.</p> : (
                <ul className="divide-y divide-line">
                  {data.leads.map((l: any) => (
                    <li key={l.id} className="py-3">
                      <p className="font-semibold">{l.name} · <a href={`tel:+${l.phone}`} className="text-forest underline">+{l.phone}</a></p>
                      {l.message && <p className="text-sm">{l.message}</p>}
                      <p className="text-xs text-muted">{new Date(l.created_at).toLocaleString('en-IN')}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {p && <details className="rounded-2xl bg-white p-4 ring-1 ring-line">
            <summary className="cursor-pointer text-lg font-bold text-soil">Change my details</summary>
            <form onSubmit={save} className="mt-4 space-y-4">
              <ProFormFields v={v} set={(x) => setV((old) => ({ ...old, ...x }))} options={options} portal="expert" />
              <div className="flex flex-wrap justify-between gap-3">
                <Button type="submit" busy={busy}>{p?.status === 'approved' ? 'Send changes for approval' : 'Send for approval'}</Button>
                {p && p.status !== 'removed' && <Button type="button" variant="secondary" onClick={remove}>Remove my profile</Button>}
              </div>
            </form>
          </details>}
        </>
      )}
    </div>
  );
}
