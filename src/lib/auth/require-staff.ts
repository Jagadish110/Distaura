import { NextResponse } from 'next/server';
import { createAdminSupabaseClient, createServerSupabaseClient } from '@/lib/supabase/server';

/**
 * Guard for /api/admin/* route handlers, which use the service-role client and
 * therefore bypass RLS. Returns a response to send back when access is denied.
 */
export async function requireStaff(): Promise<NextResponse | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { data: roles } = await (createAdminSupabaseClient().from('user_roles') as any)
    .select('role')
    .eq('user_id', user.id);

  const isStaff = (roles ?? []).some((r: { role: string }) => r.role === 'admin' || r.role === 'team');
  return isStaff ? null : NextResponse.json({ error: 'Not authorised.' }, { status: 403 });
}
