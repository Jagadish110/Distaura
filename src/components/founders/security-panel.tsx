'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { UserIdentity } from '@supabase/supabase-js';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { recordIdentityEvent, signOutEverywhere } from '@/lib/founders/actions';

const cardClass = 'rounded-2xl border border-white/10 bg-[#171815] p-5';
const buttonClass = 'rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-stone-200 no-underline hover:bg-white/10 disabled:opacity-50';

export function SecurityPanel({ email }: { email: string }) {
  const [identities, setIdentities] = useState<UserIdentity[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    createClient().auth.getUserIdentities().then(({ data }) => setIdentities(data?.identities ?? []));
  }, []);

  const google = identities?.find((i) => i.provider === 'google');

  async function linkGoogle() {
    setBusy(true);
    await recordIdentityEvent('identity.link_started');
    const { error } = await createClient().auth.linkIdentity({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=/security`,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) {
      toast.error('Could not start Google linking. Manual linking may be turned off in Supabase.');
      setBusy(false);
    }
  }

  async function unlinkGoogle() {
    if (!google) return;
    if (!window.confirm('Unlink Google? You will only be able to sign in with your email and password.')) return;
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.unlinkIdentity(google);
    if (error) {
      toast.error('Could not unlink Google. Please try again.');
    } else {
      await recordIdentityEvent('identity.unlinked');
      const { data } = await supabase.auth.getUserIdentities();
      setIdentities(data?.identities ?? []);
      toast.success('Google unlinked.');
    }
    setBusy(false);
  }

  async function everywhere() {
    if (!window.confirm('Sign out of every device, including this one?')) return;
    setBusy(true);
    await signOutEverywhere();
    window.location.assign('/login');
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={cardClass}>
        <h2 className="font-display text-lg font-semibold">Email and password</h2>
        <p className="mt-1 break-all text-sm text-stone-400">{email}</p>
        <Link href="/reset-password" className={`${buttonClass} mt-4 inline-block`}>Change password</Link>
      </section>

      <section className={cardClass}>
        <h2 className="font-display text-lg font-semibold">Google Sign-In</h2>
        <p className="mt-1 break-all text-sm text-stone-400">
          {identities === null
            ? 'Checking…'
            : google
              ? `Linked to ${google.identity_data?.email ?? 'your Google account'}`
              : 'Not linked. Link it to sign in with Google as this same account.'}
        </p>
        {identities !== null && (
          <button onClick={google ? unlinkGoogle : linkGoogle} disabled={busy} className={`${buttonClass} mt-4`}>
            {google ? 'Unlink Google' : 'Link Google'}
          </button>
        )}
      </section>

      <section className={cardClass}>
        <h2 className="font-display text-lg font-semibold">Two-factor authentication</h2>
        <p className="mt-1 text-sm text-stone-400">
          Your authenticator app is required at every sign-in. To replace a lost device, follow the recovery steps agreed between the founders.
        </p>
      </section>

      <section className={cardClass}>
        <h2 className="font-display text-lg font-semibold">Sessions</h2>
        <p className="mt-1 text-sm text-stone-400">Sign out of this account on every device.</p>
        <button onClick={everywhere} disabled={busy} className={`${buttonClass} mt-4`}>Sign out everywhere</button>
      </section>
    </div>
  );
}
