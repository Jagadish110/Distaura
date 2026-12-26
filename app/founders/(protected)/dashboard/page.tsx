import type { Metadata } from 'next';
import Link from 'next/link';
import { Building2, CalendarClock, FileText, Handshake, Users } from 'lucide-react';
import { PageHeader } from '@/components/founders/shell';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { requireFounder } from '@/lib/founders/guard';

export const metadata: Metadata = { title: 'Dashboard' };

const OPEN_STATUSES = ['new', 'contacted', 'qualified', 'proposal'];

export default async function DashboardPage() {
  await requireFounder();
  const supabase = (await createServerSupabaseClient()) as any;
  const today = new Date().toISOString().slice(0, 10);
  const count = (table: string) => supabase.from(table).select('id', { count: 'exact', head: true });

  const [openLeads, documents, records, activePartners, followUps, recent] = await Promise.all([
    count('leads').in('status', OPEN_STATUSES),
    count('business_documents'),
    count('business_records'),
    count('partnerships').eq('status', 'active'),
    supabase
      .from('leads')
      .select('id, name, company, next_follow_up')
      .in('status', OPEN_STATUSES)
      .not('next_follow_up', 'is', null)
      .lte('next_follow_up', today)
      .order('next_follow_up')
      .limit(8),
    supabase.from('leads').select('id, name, company, status, source, created_at').order('created_at', { ascending: false }).limit(6),
  ]);

  const stats = [
    { label: 'Open leads', value: openLeads.count, href: '/leads', icon: Users },
    { label: 'Documents', value: documents.count, href: '/documents', icon: FileText },
    { label: 'Business records', value: records.count, href: '/business-data', icon: Building2 },
    { label: 'Active partners', value: activePartners.count, href: '/partnerships', icon: Handshake },
  ];

  return (
    <>
      <PageHeader title="Business Control" description="Everything Distaura is working on, in one place." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ label, value, href, icon: Icon }) => (
          <Link key={label} href={href} className="rounded-2xl border border-white/10 bg-[#171815] p-5 no-underline transition-colors hover:border-[var(--lime)]/40">
            <Icon className="size-5 text-[var(--lime)]" />
            <p className="mt-3 font-display text-3xl font-bold text-stone-100">{value ?? 0}</p>
            <p className="text-sm text-stone-400">{label}</p>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/10 bg-[#171815] p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <CalendarClock className="size-4 text-[var(--lime)]" /> Follow-ups due
          </h2>
          {followUps.data?.length ? (
            <ul className="mt-3 divide-y divide-white/5">
              {followUps.data.map((lead: any) => (
                <li key={lead.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0 truncate">{lead.name}{lead.company ? ` · ${lead.company}` : ''}</span>
                  <span className="shrink-0 text-stone-400">{lead.next_follow_up}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-stone-400">Nothing due. You&apos;re up to date.</p>
          )}
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#171815] p-5">
          <h2 className="font-display text-lg font-semibold">Latest leads</h2>
          {recent.data?.length ? (
            <ul className="mt-3 divide-y divide-white/5">
              {recent.data.map((lead: any) => (
                <li key={lead.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0 truncate">{lead.name}{lead.company ? ` · ${lead.company}` : ''}</span>
                  <span className="shrink-0 capitalize text-stone-400">{lead.source} · {lead.status}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-stone-400">No leads yet. Website enquiries will appear here automatically.</p>
          )}
        </section>
      </div>
    </>
  );
}
