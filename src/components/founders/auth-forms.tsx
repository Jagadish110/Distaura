'use client';

import { useActionState, useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  forgotPasswordAction,
  recordMfaVerifiedAction,
  resetPasswordAction,
  signInAction,
} from '@/lib/founders/auth-actions';

export const inputClass =
  'mt-1.5 w-full rounded-xl border border-white/10 bg-[#0f100e] px-3.5 py-2.5 text-sm text-stone-100 placeholder:text-stone-600 focus:border-[var(--lime)] focus:outline-none focus:ring-1 focus:ring-[var(--lime)]';
export const labelClass = 'block text-xs font-medium text-stone-300';
export const primaryClass =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--lime)] py-3 text-sm font-bold text-stone-950 transition-all hover:bg-[var(--lime-hi)] disabled:opacity-50';

function Notice({ error, message }: { error?: string; message?: string }) {
  if (error) {
    return (
      <p role="alert" className="rounded-xl border border-red-500/30 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-300">
        {error}
      </p>
    );
  }
  if (message) {
    return (
      <p role="status" className="rounded-xl border border-[var(--lime)]/30 bg-[var(--lime)]/10 px-3.5 py-2.5 text-xs text-[var(--lime-hi)]">
        {message}
      </p>
    );
  }
  return null;
}

function PasswordInput({ id, name, autoComplete }: { id: string; name: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} name={name} type={show ? 'text' : 'password'} required autoComplete={autoComplete} className={`${inputClass} pr-11`} />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-3 top-[calc(50%+3px)] -translate-y-1/2 text-stone-400 hover:text-stone-200"
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function LoginForm({ denied }: { denied: boolean }) {
  const [state, action, pending] = useActionState(signInAction, undefined);
  const [googleError, setGoogleError] = useState<string>();

  async function google() {
    const { error } = await createClient().auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) setGoogleError('Google sign-in is unavailable right now.');
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold">Founders&apos; Private Portal</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">Business Control</p>
      </div>

      <Notice
        error={
          state?.error ??
          googleError ??
          (denied ? 'Those details were not accepted, or this account is not authorised.' : undefined)
        }
      />

      <form action={action} className="space-y-4">
        <div>
          <label htmlFor="email" className={labelClass}>Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" className={inputClass} />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="password" className={labelClass}>Password</label>
            <Link href="/forgot-password" className="text-xs text-[var(--lime-hi)] no-underline hover:underline">
              Forgot password?
            </Link>
          </div>
          <PasswordInput id="password" name="password" autoComplete="current-password" />
        </div>
        <button type="submit" disabled={pending} className={primaryClass}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          Sign In
        </button>
      </form>

      <div className="flex items-center gap-3 text-xs text-stone-500">
        <span className="h-px flex-1 bg-white/10" /> or <span className="h-px flex-1 bg-white/10" />
      </div>

      <button
        type="button"
        onClick={google}
        className="w-full rounded-xl border border-white/15 bg-white/5 py-3 text-sm font-semibold text-stone-200 transition-colors hover:bg-white/10"
      >
        Continue with Google
      </button>
    </div>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, undefined);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold">Reset your password</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">Enter your email and we will send a reset link.</p>
      </div>
      <Notice message={state?.message} />
      <form action={action} className="space-y-4">
        <div>
          <label htmlFor="email" className={labelClass}>Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" className={inputClass} />
        </div>
        <button type="submit" disabled={pending} className={primaryClass}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          Send reset link
        </button>
      </form>
      <Link href="/login" className="block text-center text-xs text-stone-400 no-underline hover:text-stone-200">
        Back to sign in
      </Link>
    </div>
  );
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(resetPasswordAction, undefined);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold">Choose a new password</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">Use at least 12 characters.</p>
      </div>
      <Notice error={state?.error} />
      <form action={action} className="space-y-4">
        <div>
          <label htmlFor="password" className={labelClass}>New password</label>
          <PasswordInput id="password" name="password" autoComplete="new-password" />
        </div>
        <div>
          <label htmlFor="confirm" className={labelClass}>Confirm new password</label>
          <PasswordInput id="confirm" name="confirm" autoComplete="new-password" />
        </div>
        <button type="submit" disabled={pending} className={primaryClass}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          Save password
        </button>
      </form>
    </div>
  );
}

/** First-time authenticator setup, or the code challenge after primary sign-in. */
export function MfaForm({ mode, next }: { mode: 'enrol' | 'challenge'; next: string }) {
  const [factorId, setFactorId] = useState<string>();
  const [qr, setQr] = useState<string>();
  const [secret, setSecret] = useState<string>();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    (async () => {
      const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
      if (listError) return setError('Could not load your authenticator. Please reload.');

      if (mode === 'challenge') {
        const verified = factors.totp.find((f) => f.status === 'verified');
        return verified ? setFactorId(verified.id) : setError('No authenticator is set up.');
      }

      // An abandoned setup leaves an unverified factor behind; clear it and restart.
      for (const f of factors.all.filter((x) => x.status !== 'verified')) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error: enrolError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Authenticator app',
      });
      if (enrolError) return setError('Could not start authenticator setup. Please reload.');
      setFactorId(data.id);
      setQr(data.totp.qr_code);
      setSecret(data.totp.secret);
    })();
  }, [mode]);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId) return;
    setBusy(true);
    setError(undefined);
    const { error: verifyError } = await createClient().auth.mfa.challengeAndVerify({ factorId, code });
    if (verifyError) {
      setError('That code was not accepted. Check your authenticator and try again.');
      setCode('');
      setBusy(false);
      return;
    }
    await recordMfaVerifiedAction(mode === 'enrol');
    window.location.assign(next);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold">
          {mode === 'enrol' ? 'Set up your authenticator' : 'Enter your code'}
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {mode === 'enrol'
            ? 'Two-factor authentication is required. Scan this with an authenticator app, then enter the 6-digit code.'
            : 'Enter the 6-digit code from your authenticator app.'}
        </p>
      </div>

      {mode === 'enrol' && qr && (
        <div className="space-y-3">
          <img src={qr} alt="Authenticator setup QR code" className="mx-auto size-44 rounded-xl bg-white p-2" />
          <details className="text-xs text-stone-400">
            <summary className="cursor-pointer text-center">Can&apos;t scan it? Enter this key instead</summary>
            <code className="mt-2 block break-all rounded-lg bg-black/40 p-2 text-center text-stone-200">{secret}</code>
          </details>
        </div>
      )}

      <Notice error={error} />

      <form onSubmit={verify} className="space-y-4">
        <div>
          <label htmlFor="code" className={labelClass}>6-digit code</label>
          <input
            id="code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            required
            className={`${inputClass} text-center font-mono text-lg tracking-[0.4em]`}
          />
        </div>
        <button type="submit" disabled={busy || !factorId || code.length !== 6} className={primaryClass}>
          {busy && <Loader2 className="size-4 animate-spin" />}
          Verify
        </button>
      </form>
    </div>
  );
}
