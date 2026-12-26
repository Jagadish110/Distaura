// Trusted provisioning for the founders' portal. Uses the service-role key from
// .env.local, so run it only on a founder's own machine. The browser cannot do any
// of this: founder_allowlist has no client access.
//
//   node scripts/founders.mjs list
//   node scripts/founders.mjs add <email> "<Founder name>"
//   node scripts/founders.mjs suspend <email>
//   node scripts/founders.mjs activate <email>
//   node scripts/founders.mjs reset-mfa <email>
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';

const env = Object.fromEntries(
  fs
    .readFileSync('.env.local', 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
);
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findUser(email) {
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const user = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (user) return user;
    if (data.users.length < 200) return null;
  }
}

async function requireUser(email) {
  const user = await findUser(email);
  if (!user) throw new Error(`No account found for ${email}`);
  return user;
}

async function audit(eventType, actorId) {
  await sb.from('audit_events').insert({ actor_id: actorId, event_type: eventType, detail: { via: 'scripts/founders.mjs' } });
}

const [command, email, name] = process.argv.slice(2);

switch (command) {
  case 'list': {
    const { data, error } = await sb.from('founder_allowlist').select('*').order('created_at');
    if (error) throw error;
    for (const f of data) {
      const { data: u } = await sb.auth.admin.getUserById(f.user_id);
      const providers = u.user?.identities?.map((i) => i.provider).join(', ');
      const factors = u.user?.factors?.filter((x) => x.status === 'verified').length ?? 0;
      console.log(`${f.founder_name} <${u.user?.email}> status=${f.status} sign-in=[${providers}] mfa-factors=${factors} id=${f.user_id}`);
    }
    if (!data.length) console.log('No founders on the allowlist yet.');
    break;
  }
  case 'add': {
    if (!email || !name) throw new Error('Usage: add <email> "<Founder name>"');
    let user = await findUser(email);
    if (user) {
      console.log(`Using the existing account for ${email}.`);
    } else {
      // The random password is never shown. The founder sets their own through
      // "Forgot password", which also proves they control the email address.
      const { data, error } = await sb.auth.admin.createUser({
        email,
        password: randomBytes(32).toString('base64url'),
        email_confirm: false,
        user_metadata: { full_name: name },
      });
      if (error) throw error;
      user = data.user;
      console.log(`Created an account for ${email}.`);
    }
    const { error } = await sb.from('founder_allowlist').insert({ user_id: user.id, founder_name: name });
    if (error) throw error;
    await audit('founder.added', user.id);
    console.log(`${name} is on the allowlist. Next: Forgot password at the portal, then set up MFA.`);
    break;
  }
  case 'suspend':
  case 'activate': {
    const user = await requireUser(email);
    const status = command === 'suspend' ? 'suspended' : 'active';
    const { data, error } = await sb
      .from('founder_allowlist')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .select('user_id');
    if (error) throw error;
    if (!data.length) throw new Error(`${email} is not a founder.`);
    await audit(`founder.${status}`, user.id);
    console.log(`${email} is now ${status}.`);
    break;
  }
  case 'reset-mfa': {
    // For a lost authenticator. The founder must still pass the allowlist and enrol again.
    const user = await requireUser(email);
    const { data: founder } = await sb.from('founder_allowlist').select('user_id').eq('user_id', user.id).maybeSingle();
    if (!founder) throw new Error(`${email} is not a founder.`);
    const { data, error } = await sb.auth.admin.mfa.listFactors({ userId: user.id });
    if (error) throw error;
    for (const factor of data.factors) {
      const { error: deleteError } = await sb.auth.admin.mfa.deleteFactor({ id: factor.id, userId: user.id });
      if (deleteError) throw deleteError;
    }
    await audit('mfa.reset_by_admin', user.id);
    console.log(`Removed ${data.factors.length} factor(s). ${email} must enrol again at next sign-in.`);
    break;
  }
  default:
    console.log('Commands: list | add <email> "<name>" | suspend <email> | activate <email> | reset-mfa <email>');
}
