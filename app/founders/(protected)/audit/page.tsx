import type { Metadata } from 'next';
import { PageHeader } from '@/components/founders/shell';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { requireFounder } from '@/lib/founders/guard';

export const metadata: Metadata = { title: 'Audit Log' };

export default async function AuditPage() {
  await requireFounder();
  const supabase = (await createServerSupabaseClient()) as any;
  const [{ data: events }, { data: founders }] = await Promise.all([
    supabase.from('audit_events').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.rpc('founder_directory'),
  ]);
  const nameOf = (id: string | null) =>
    id ? (founders ?? []).find((f: any) => f.user_id === id)?.founder_name ?? 'Non-founder account' : 'System';

  return (
    <>
      <PageHeader title="Audit Log" description="The latest 200 security and business events. These records cannot be edited." />
      {events?.length ? (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#171815]">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-stone-500">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Who</th>
                <th className="px-4 py-3 font-medium">Event</th>
                <th className="px-4 py-3 font-medium">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {events.map((e: any) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 text-stone-400">
                    {new Date(e.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}
                  </td>
                  <td className="px-4 py-2.5">{nameOf(e.actor_id)}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{e.event_type}{e.record_type ? ` · ${e.record_type}` : ''}</td>
                  <td className="max-w-xs truncate px-4 py-2.5 text-xs text-stone-400">
                    {Object.keys(e.detail ?? {}).length ? JSON.stringify(e.detail) : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center text-sm text-stone-400">No events yet.</div>
      )}
    </>
  );
}
