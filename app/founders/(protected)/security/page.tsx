import type { Metadata } from 'next';
import { PageHeader } from '@/components/founders/shell';
import { SecurityPanel } from '@/components/founders/security-panel';
import { requireFounder } from '@/lib/founders/guard';

export const metadata: Metadata = { title: 'Security' };

export default async function SecurityPage() {
  const user = await requireFounder();

  return (
    <>
      <PageHeader title="Security" description="Your sign-in methods and sessions." />
      <SecurityPanel email={user.email ?? ''} />
    </>
  );
}
