import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { logSystemEvent, safeNext } from '@/lib/founders/guard';

/** Founders' OAuth and password-recovery callback. A session alone grants nothing. */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const proto = request.headers.get('x-forwarded-proto') ?? 'https';
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const base = `${proto}://${host}`;
  const code = searchParams.get('code');
  const next = safeNext(searchParams.get('next'));

  const supabase = await createServerSupabaseClient();
  const { data, error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : { data: { user: null }, error: true };

  if (error || !data.user) {
    return NextResponse.redirect(`${base}/login?denied=1`);
  }

  const { data: isFounder } = await (supabase as any).rpc('is_active_founder');
  if (isFounder !== true) {
    await logSystemEvent('signin.denied', data.user.id, { method: 'callback' });
    await supabase.auth.signOut();
    return NextResponse.redirect(`${base}/login?denied=1`);
  }

  await logSystemEvent('signin.success', data.user.id, { method: 'callback' });
  return NextResponse.redirect(`${base}/mfa?next=${encodeURIComponent(next)}`);
}
