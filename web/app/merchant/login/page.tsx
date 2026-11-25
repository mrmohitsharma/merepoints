'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthLayout } from '@/components/shell';
import { Button, Field, Input, Note } from '@/components/ui';
import { ApiError, merchantApi, session } from '@/lib/api';
import { track, safeApkDownload } from '@/lib/track';

type Shop = { id: number; name: string; status: string; role: string };

declare global {
  interface Window {
    google?: any;
  }
}

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
    </svg>
  );
}

function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const [step, setStep] = useState<'mobile' | 'otp' | 'pick' | 'link_mobile' | 'forgot'>('mobile');
  const [method, setMethod] = useState<'mobile' | 'email'>('mobile');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [shops, setShops] = useState<Shop[]>([]);
  const [resendIn, setResendIn] = useState(0);

  // Google Link State
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [googleUser, setGoogleUser] = useState<{ email?: string; name?: string } | null>(null);
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  // Initialize Google Identity Services
  useEffect(() => {
    if (typeof window === 'undefined' || !window.google || !googleClientId) return;
    try {
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (res: { credential?: string }) => {
          if (res.credential) handleGoogleToken(res.credential);
        },
      });
      if (googleBtnRef.current) {
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          type: 'standard',
          shape: 'rectangular',
          theme: 'outline',
          text: 'signin_with',
          size: 'large',
          width: 320,
        });
      }
    } catch (e) {
      console.warn('Google Identity initialization failed:', e);
    }
  }, [googleClientId, step, method]);

  async function handleGoogleToken(idToken: string) {
    setErr('');
    setBusy(true);
    try {
      const r = await merchantApi.post('auth/google', { idToken });
      if (r.needsMobile) {
        setLinkToken(r.linkToken);
        setGoogleUser({ email: r.email, name: r.name });
        setStep('link_mobile');
      } else {
        afterLogin(r);
      }
    } catch (e) {
      setErr((e as ApiError).message || 'Google sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  async function linkGoogleMobile(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setErr('');
    const m = mobile.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(m)) return setErr('Enter a valid 10-digit mobile number');
    if (!linkToken) return setErr('Google sign-in session expired. Please sign in again.');
    setBusy(true);
    try {
      const r = await merchantApi.post('auth/google/link', { mobile: m, linkToken });
      afterLogin(r);
    } catch (e) {
      setErr((e as ApiError).message || 'Failed to link mobile number');
    } finally {
      setBusy(false);
    }
  }

  async function sendOtp(targetMobile = mobile) {
    setErr('');
    const m = targetMobile.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(m)) return setErr('Enter a valid 10-digit mobile number');
    setBusy(true);
    try {
      const r = await merchantApi.post('auth/otp', { mobile: m });
      if (r.devCode) setCode(r.devCode); // development only
      setStep('otp');
      setResendIn(30);
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  /** Common end of every login: keep the token, then pick the shop. */
  function afterLogin(r: any) {
    track('login', { method: method === 'email' ? 'email' : 'phone_otp' });
    if (r.isNew) track('sign_up');

    const list: Shop[] = (r.roles?.shops ?? []).filter((s: Shop) => s.status !== 'rejected');
    if (!list.length) {
      setErr('This account is not linked to any shop. Register your shop in the Mere Points app first, or ask the shop owner to add you as staff.');
      return;
    }
    session.setToken('merchant', r.token);
    if (list.length === 1) return enter(list[0].id);
    setShops(list);
    setStep('pick');
  }

  async function verify() {
    setErr('');
    setBusy(true);
    try {
      const payload: { mobile: string; code: string; linkToken?: string } = {
        mobile: mobile.replace(/\D/g, '').slice(-10),
        code,
      };
      if (linkToken) payload.linkToken = linkToken;
      const r = await merchantApi.post('auth/verify', payload);
      afterLogin(r);
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  async function emailLogin() {
    setErr('');
    setBusy(true);
    try {
      afterLogin(await merchantApi.post('auth/email/login', { email: email.trim(), password }));
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  async function sendReset() {
    setErr('');
    setBusy(true);
    try {
      const r = await merchantApi.post('auth/password/forgot', { email: email.trim() });
      if (r.devCode) setCode(r.devCode); // development only
      setSent(true);
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    setErr('');
    setBusy(true);
    try {
      afterLogin(await merchantApi.post('auth/password/reset', { email: email.trim(), code, password }));
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  function enter(id: number) {
    session.setShopId(id);
    router.replace('/merchant/');
  }

  const title =
    step === 'pick'
      ? 'Choose your shop'
      : step === 'forgot'
      ? 'Reset password'
      : step === 'link_mobile'
      ? 'Link your mobile number'
      : 'Shop login';

  const sub =
    step === 'pick'
      ? 'You work at more than one shop.'
      : step === 'forgot'
      ? 'We SMS a code to the mobile number on your account.'
      : step === 'link_mobile'
      ? `Signed in as ${googleUser?.email || 'Gmail User'}. Link your phone number to access your shop.`
      : 'Owner or staff: log in with mobile OTP, email, or Gmail.';

  return (
    <AuthLayout title={title} sub={sub}>
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={() => {
          if (window.google && googleClientId && googleBtnRef.current) {
            window.google.accounts.id.initialize({
              client_id: googleClientId,
              callback: (res: { credential?: string }) => {
                if (res.credential) handleGoogleToken(res.credential);
              },
            });
            window.google.accounts.id.renderButton(googleBtnRef.current, {
              type: 'standard',
              shape: 'rectangular',
              theme: 'outline',
              text: 'signin_with',
              size: 'large',
              width: 320,
            });
          }
        }}
      />

      {params.get('expired') && step === 'mobile' && (
        <div className="mb-4">
          <Note tone="amber">Your session ended. Please log in again.</Note>
        </div>
      )}

      {step === 'mobile' && (
        <div className="mb-5 grid grid-cols-2 rounded-xl bg-page p-1 text-sm font-semibold">
          {(['mobile', 'email'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMethod(m);
                setErr('');
              }}
              className={`rounded-lg py-2 ${method === m ? 'bg-white text-brand shadow-sm' : 'text-muted'}`}
            >
              {m === 'mobile' ? 'Mobile OTP' : 'Email'}
            </button>
          ))}
        </div>
      )}

      {step === 'mobile' && method === 'email' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              emailLogin();
            }}
            className="space-y-4"
          >
            <Field label="Email">
              <Input
                type="email"
                autoFocus
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@shop.com"
              />
            </Field>
            <Field label="Password">
              <Input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            {err && <p className="text-sm text-bad">{err}</p>}
            <Button className="w-full" size="lg" busy={busy} disabled={!email || !password}>
              Log in
            </Button>
            <button
              type="button"
              className="block w-full text-center text-sm text-brand"
              onClick={() => {
                setStep('forgot');
                setSent(false);
                setPassword('');
                setCode('');
                setErr('');
              }}
            >
              Forgot password?
            </button>
            <p className="text-center text-xs text-muted">
              No email login yet? Create it in the Mere Points app (Create account with email), then use it here.
            </p>
          </form>

          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-line" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-muted">Or continue with</span>
            </div>
          </div>

          <div className="relative flex flex-col items-center justify-center">
            <button
              type="button"
              onClick={() => {
                if (!googleClientId) {
                  setErr('To enable Gmail login, please set NEXT_PUBLIC_GOOGLE_CLIENT_ID in your configuration.');
                  return;
                }
                if (typeof window !== 'undefined' && window.google) {
                  window.google.accounts.id.prompt();
                }
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-foreground hover:bg-page transition-colors shadow-sm"
            >
              <GoogleIcon />
              Login with Gmail
            </button>
            {googleClientId && (
              <div
                ref={googleBtnRef}
                id="google-btn"
                className="absolute inset-0 opacity-0 overflow-hidden cursor-pointer flex justify-center"
              />
            )}
          </div>
        </div>
      )}

      {step === 'forgot' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sent ? resetPassword() : sendReset();
          }}
          className="space-y-4"
        >
          <Field label="Email">
            <Input
              type="email"
              autoFocus
              disabled={sent}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          {sent && (
            <>
              <Field label="SMS code">
                <Input
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  className="text-center text-lg tracking-[0.5em]"
                />
              </Field>
              <Field label="New password" hint="8+ characters, a letter and a number">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
            </>
          )}
          {err && <p className="text-sm text-bad">{err}</p>}
          <Button
            className="w-full"
            size="lg"
            busy={busy}
            disabled={!email || (sent && (code.length !== 6 || !password))}
          >
            {sent ? 'Set new password' : 'Send code'}
          </Button>
          <button
            type="button"
            className="block w-full text-center text-sm text-brand"
            onClick={() => {
              setStep('mobile');
              setErr('');
            }}
          >
            Back to login
          </button>
        </form>
      )}

      {step === 'mobile' && method === 'mobile' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendOtp();
            }}
            className="space-y-4"
          >
            <Field label="Mobile number">
              <div className="flex">
                <span className="flex h-10 items-center rounded-l-lg border border-r-0 border-line bg-page px-3 text-muted">
                  +91
                </span>
                <Input
                  autoFocus
                  inputMode="numeric"
                  className="rounded-l-none"
                  value={mobile}
                  maxLength={11}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="98765 43210"
                />
              </div>
            </Field>
            {err && <p className="text-sm text-bad">{err}</p>}
            <Button className="w-full" size="lg" busy={busy}>
              Get OTP
            </Button>
          </form>

          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-line" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-muted">Or continue with</span>
            </div>
          </div>

          <div className="relative flex flex-col items-center justify-center">
            <button
              type="button"
              onClick={() => {
                if (!googleClientId) {
                  setErr('To enable Gmail login, please set NEXT_PUBLIC_GOOGLE_CLIENT_ID in your configuration.');
                  return;
                }
                if (typeof window !== 'undefined' && window.google) {
                  window.google.accounts.id.prompt();
                }
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-foreground hover:bg-page transition-colors shadow-sm"
            >
              <GoogleIcon />
              Login with Gmail
            </button>
            {googleClientId && (
              <div
                ref={googleBtnRef}
                id="google-btn"
                className="absolute inset-0 opacity-0 overflow-hidden cursor-pointer flex justify-center"
              />
            )}
          </div>
        </div>
      )}

      {step === 'link_mobile' && (
        <form
          onSubmit={linkGoogleMobile}
          className="space-y-4"
        >
          <Note tone="brand">
            Enter your mobile number to link with your Gmail account and finish setting up.
          </Note>
          <Field label="Enter your 10-digit mobile number">
            <div className="flex">
              <span className="flex h-10 items-center rounded-l-lg border border-r-0 border-line bg-page px-3 text-muted">
                +91
              </span>
              <Input
                autoFocus
                inputMode="numeric"
                className="rounded-l-none"
                value={mobile}
                maxLength={11}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="98765 43210"
              />
            </div>
          </Field>
          {err && <p className="text-sm text-bad">{err}</p>}
          <Button className="w-full" size="lg" busy={busy}>
            Continue
          </Button>
          <button
            type="button"
            className="w-full text-center text-xs text-muted hover:text-foreground"
            onClick={() => {
              setStep('mobile');
              setLinkToken(null);
              setGoogleUser(null);
            }}
          >
            Cancel and use another account
          </button>
        </form>
      )}

      {step === 'otp' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            verify();
          }}
          className="space-y-4"
        >
          <Field label={`OTP sent to +91 ${mobile}`}>
            <Input
              autoFocus
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className="text-center text-lg tracking-[0.5em]"
            />
          </Field>
          {err && <p className="text-sm text-bad">{err}</p>}
          <Button className="w-full" size="lg" busy={busy} disabled={code.length !== 6}>
            {linkToken ? 'Verify & Link Gmail Account' : 'Log in'}
          </Button>
          <div className="flex justify-between text-sm">
            <button
              type="button"
              className="text-brand"
              onClick={() => {
                setStep(linkToken ? 'link_mobile' : 'mobile');
                setCode('');
                setErr('');
              }}
            >
              Change number
            </button>
            <button
              type="button"
              className="text-brand disabled:text-muted"
              disabled={resendIn > 0}
              onClick={() => sendOtp()}
            >
              {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend OTP'}
            </button>
          </div>
        </form>
      )}

      {step === 'pick' && (
        <div className="space-y-2">
          {shops.map((s) => (
            <button
              key={s.id}
              onClick={() => enter(s.id)}
              className="flex w-full items-center justify-between rounded-lg border border-line bg-white px-4 py-3 text-left hover:border-brand"
            >
              <span>
                <span className="block font-semibold">{s.name}</span>
                <span className="text-xs text-muted">
                  {s.role === 'owner' ? 'Owner' : 'Staff'}
                  {s.status === 'pending' ? ' · waiting for approval' : ''}
                </span>
              </span>
              <span className="text-brand">→</span>
            </button>
          ))}
        </div>
      )}

      <p className="mt-8 text-center text-xs text-muted">
        Using mobile at the counter?{' '}
        <a href="/merepoints.apk" download onClick={safeApkDownload} className="font-semibold text-brand underline hover:text-brand-dark">
          Download Android APK
        </a>
      </p>
    </AuthLayout>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}
