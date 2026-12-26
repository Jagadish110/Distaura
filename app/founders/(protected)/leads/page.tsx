import type { Metadata } from 'next';
import { PageHeader } from '@/components/founders/shell';
import { RecordManager } from '@/components/founders/record-manager';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { requireFounder } from '@/lib/founders/guard';

export const metadata: Metadata = { title: 'Leads' };

export default async function LeadsPage() {
  await requireFounder();
  const supabase = (await createServerSupabaseClient()) as any;
  const [{ data: rows }, { data: founders }] = await Promise.all([
    supabase.from('leads').select('*').order('created_at', { ascending: false }),
    supabase.rpc('founder_directory'),
  ]);

  return (
    <>
      <PageHeader title="Leads" description="Prospects and website enquiries. New enquiries arrive here automatically." />
      <RecordManager moduleKey="leads" rows={rows ?? []} founders={founders ?? []} />
    </>
  );
}
