import type { Metadata } from 'next';
import { ResetPasswordForm } from '@/components/founders/auth-forms';
import { requireFounder } from '@/lib/founders/guard';

export const metadata: Metadata = { title: 'New Password' };

export default async function ResetPasswordPage() {
  // Recovery never bypasses the allowlist or MFA.
  await requireFounder('/reset-password');
  return <ResetPasswordForm />;
}
