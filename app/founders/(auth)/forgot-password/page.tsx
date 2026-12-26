import type { Metadata } from 'next';
import { ForgotPasswordForm } from '@/components/founders/auth-forms';

export const metadata: Metadata = { title: 'Reset Password' };

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
