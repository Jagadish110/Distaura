import type { Metadata } from 'next';
import { PageHeader } from '@/components/founders/shell';
import { DocumentManager } from '@/components/founders/document-manager';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { requireFounder } from '@/lib/founders/guard';

export const metadata: Metadata = { title: 'Documents' };

export default async function DocumentsPage() {
  await requireFounder();
  const supabase = (await createServerSupabaseClient()) as any;
  const [{ data: documents }, { data: leads }, { data: partnerships }] = await Promise.all([
    supabase.from('business_documents').select('*').order('created_at', { ascending: false }),
    supabase.from('leads').select('id, name').order('name'),
    supabase.from('partnerships').select('id, name').order('name'),
  ]);

  return (
    <>
      <PageHeader title="Documents" description="Private business files. Links expire after 60 seconds and only founders can open them." />
      <DocumentManager documents={documents ?? []} leads={leads ?? []} partnerships={partnerships ?? []} />
    </>
  );
}
