import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/founders/auth-forms';
import { getFounderState } from '@/lib/founders/guard';

export const metadata: Metadata = { title: 'Sign In' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const state = await getFounderState();
  if (state.stage === 'ok') redirect('/dashboard');
  if (state.stage === 'enrol' || state.stage === 'challenge') redirect('/mfa');
  if (state.stage === 'denied') redirect('/auth/denied');

  const { denied } = await searchParams;
  return <LoginForm denied={denied === '1'} />;
}
