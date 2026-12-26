import type { Metadata } from 'next';
import { PageHeader } from '@/components/founders/shell';
import { RecordManager } from '@/components/founders/record-manager';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { requireFounder } from '@/lib/founders/guard';

export const metadata: Metadata = { title: 'Partnerships' };

export default async function PartnershipsPage() {
  await requireFounder();
  const supabase = (await createServerSupabaseClient()) as any;
  const { data: rows } = await supabase.from('partnerships').select('*').order('name');

  return (
    <>
      <PageHeader title="Partnerships" description="Suppliers and partners, their capabilities, contacts and commercial terms." />
      <RecordManager moduleKey="partnerships" rows={rows ?? []} />
    </>
  );
}
