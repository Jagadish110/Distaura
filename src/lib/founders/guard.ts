import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { createAdminSupabaseClient, createServerSupabaseClient } from '@/lib/supabase/server';

export type FounderState =
  | { stage: 'anonymous' }
  | { stage: 'denied'; user: User }
  | { stage: 'enrol'; user: User }
  | { stage: 'challenge'; user: User }
  | { stage: 'ok'; user: User };

/**
 * The access decision from the architecture guide: verified session → active
 * allowlist entry → MFA enrolled → aal2. Cached per request. The database applies
 * the same rule again through RLS, so this is never the only check.
 */
export const getFounderState = cache(async (): Promise<FounderState> => {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { stage: 'anonymous' };

  const { data: isFounder, error } = await (supabase as any).rpc('is_active_founder');
  if (error || isFounder !== true) return { stage: 'denied', user };

  const { data: factors } = await supabase.auth.mfa.listFactors();
  if (!factors?.totp.some((f) => f.status === 'verified')) return { stage: 'enrol', user };

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== 'aal2') return { stage: 'challenge', user };

  return { stage: 'ok', user };
});

/** Call first in every protected page and server action. Layouts alone are not enough. */
export async function requireFounder(next?: string): Promise<User> {
  const state = await getFounderState();
  if (state.stage === 'ok') return state.user;
  if (state.stage === 'anonymous') redirect('/login');
  if (state.stage === 'denied') redirect('/auth/denied');
  redirect(next ? `/mfa?next=${encodeURIComponent(next)}` : '/mfa');
}

/** Only same-site paths, so a crafted link cannot redirect a founder elsewhere. */
export function safeNext(next: string | null | undefined, fallback = '/dashboard') {
  return next && /^\/(?![/\\])/.test(next) ? next : fallback;
}

/**
 * Writes an audit event for moments with no founder session yet, such as a failed
 * sign-in. Never pass passwords, tokens or MFA codes in `detail`.
 */
export async function logSystemEvent(
  eventType: string,
  actorId: string | null,
  detail: Record<string, unknown> = {},
) {
  const { error } = await (createAdminSupabaseClient().from('audit_events') as any).insert({
    actor_id: actorId,
    event_type: eventType,
    detail,
  });
  if (error) console.error('[founders] audit write failed:', error.message);
}
