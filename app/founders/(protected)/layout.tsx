import { FoundersShell } from '@/components/founders/shell';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { requireFounder } from '@/lib/founders/guard';

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const user = await requireFounder();
  const supabase = await createServerSupabaseClient();
  const { data: founders } = await (supabase as any).rpc('founder_directory');
  const me = (founders ?? []).find((f: { user_id: string }) => f.user_id === user.id);

  return <FoundersShell name={me?.founder_name ?? user.email ?? ''}>{children}</FoundersShell>;
}
