'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { logSystemEvent, requireFounder } from '@/lib/founders/guard';

export type ActionResult = { error?: string; message?: string } | undefined;

const DENIED = 'Those details were not accepted, or this account is not authorised.';

export async function signInAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ email: z.string().trim().email(), password: z.string().min(1) })
    .safeParse({ email: form.get('email'), password: form.get('password') });
  if (!parsed.success) return { error: DENIED };

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    await logSystemEvent('signin.failed', null, { method: 'password', email: parsed.data.email });
    return { error: DENIED };
  }

  const { data: isFounder } = await (supabase as any).rpc('is_active_founder');
  if (isFounder !== true) {
    await logSystemEvent('signin.denied', data.user.id, { method: 'password' });
    await supabase.auth.signOut();
    return { error: DENIED };
  }

  await logSystemEvent('signin.success', data.user.id, { method: 'password' });
  redirect('/mfa');
}

export async function forgotPasswordAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const email = z.string().trim().email().safeParse(form.get('email'));
  if (email.success) {
    const h = await headers();
    const proto = h.get('x-forwarded-proto') ?? 'https';
    const host = h.get('x-forwarded-host') ?? h.get('host');
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
      redirectTo: `${proto}://${host}/auth/callback?next=/reset-password`,
    });
    if (error) console.error('[founders] password reset email failed:', error.message);
    await logSystemEvent('password.reset_requested', null);
  }
  // Same answer either way, so this never reveals whether an account exists.
  return { message: 'If that account can be recovered, a reset link is on its way.' };
}

export async function resetPasswordAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  // A recovery link alone is not enough: this requires an active founder at aal2.
  const user = await requireFounder('/reset-password');

  const password = String(form.get('password') ?? '');
  if (password.length < 12) return { error: 'Use at least 12 characters.' };
  if (password !== form.get('confirm')) return { error: 'The passwords do not match.' };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };

  await logSystemEvent('password.changed', user.id);
  redirect('/dashboard');
}

export async function recordMfaVerifiedAction(enrolled: boolean) {
  const user = await requireFounder();
  const supabase = await createServerSupabaseClient();
  await (supabase.from('user_security_settings') as any).upsert({
    user_id: user.id,
    mfa_enrolled: true,
    last_security_update: new Date().toISOString(),
  });
  await logSystemEvent(enrolled ? 'mfa.enrolled' : 'mfa.verified', user.id);
}

export async function signOutAction() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) await logSystemEvent('signout', user.id);
  await supabase.auth.signOut();
  redirect('/login');
}
