import type { Metadata } from 'next';
import { PageHeader } from '@/components/founders/shell';
import { RecordManager } from '@/components/founders/record-manager';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { requireFounder } from '@/lib/founders/guard';

export const metadata: Metadata = { title: 'Business Data' };

export default async function BusinessDataPage() {
  await requireFounder();
  const supabase = (await createServerSupabaseClient()) as any;
  const { data: rows } = await supabase.from('business_records').select('*').order('updated_at', { ascending: false });

  return (
    <>
      <PageHeader title="Business Data" description="Company profile, brand, operating records and internal information." />
      <RecordManager moduleKey="business_records" rows={rows ?? []} />
    </>
  );
}
