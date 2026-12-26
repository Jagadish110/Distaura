import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { MfaForm } from '@/components/founders/auth-forms';
import { getFounderState, safeNext } from '@/lib/founders/guard';

export const metadata: Metadata = { title: 'Two-Factor Authentication' };

export default async function MfaPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeNext((await searchParams).next);
  const state = await getFounderState();

  if (state.stage === 'anonymous') redirect('/login');
  if (state.stage === 'denied') redirect('/auth/denied');
  if (state.stage === 'ok') redirect(next);

  return <MfaForm mode={state.stage} next={next} />;
}
