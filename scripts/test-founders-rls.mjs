// Runs the real founders' portal migration in an in-memory Postgres (PGlite) and
// checks the access rules from the architecture guide. Touches no real database.
// Usage: node scripts/test-founders-rls.mjs
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

const db = new PGlite();

// Minimal stand-ins for what Supabase provides.
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

  create schema auth;
  create schema storage;
  grant usage on schema auth, storage to anon, authenticated, service_role;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant select on auth.users to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;

  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant all on storage.objects, storage.buckets to anon, authenticated, service_role;

  create table public.enquiries (
    id uuid primary key default gen_random_uuid(), enquiry_type text not null, name text not null,
    company_name text, email text not null, phone text, message text not null,
    created_at timestamptz not null default now()
  );
  insert into public.enquiries (enquiry_type, name, email, message) values ('business', 'Existing Enquiry', 'a@example.test', 'hello');
`);

await db.exec(fs.readFileSync('supabase/migrations/00007_founders_portal.sql', 'utf8'));

const FOUNDER_A = '00000000-0000-0000-0000-00000000000a';
const FOUNDER_B = '00000000-0000-0000-0000-00000000000b';
const CUSTOMER = '00000000-0000-0000-0000-00000000000c';
const THIRD = '00000000-0000-0000-0000-00000000000d';
await db.exec(`
  insert into auth.users values ('${FOUNDER_A}'), ('${FOUNDER_B}'), ('${CUSTOMER}'), ('${THIRD}');
  insert into public.founder_allowlist (user_id, founder_name) values ('${FOUNDER_A}', 'Founder A'), ('${FOUNDER_B}', 'Founder B');
`);

const TABLES = ['leads', 'partnerships', 'business_records', 'business_documents', 'audit_events', 'user_security_settings'];
let failed = 0;

function report(ok, name, note = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note ? `  (${note})` : ''}`);
}

/** Runs fn as a browser role and always rolls back. */
async function as(identity, fn) {
  await db.exec('begin');
  try {
    if (identity.role === 'anon') {
      await db.exec(`set local request.jwt.claims = '{}'; set local role anon;`);
    } else {
      const claims = JSON.stringify({ sub: identity.sub, aal: identity.aal });
      await db.exec(`set local request.jwt.claims = '${claims}'; set local role authenticated;`);
    }
    return await fn();
  } finally {
    await db.exec('rollback');
  }
}

// A failed statement aborts a transaction, so each attempt gets its own savepoint.
async function attempt(sql) {
  const nested = db.isInTransaction?.() ?? true;
  if (nested) await db.exec('savepoint attempt').catch(() => {});
  try {
    const result = await db.query(sql);
    if (nested) await db.exec('release savepoint attempt').catch(() => {});
    return { rows: result.rows };
  } catch {
    if (nested) await db.exec('rollback to savepoint attempt').catch(() => {});
    return { denied: true };
  }
}

async function rejected(sql) {
  return (await attempt(sql)).denied === true;
}

async function rowsOrDenied(sql) {
  return (await attempt(sql)).rows?.length ?? 0;
}

const anon = { role: 'anon' };
const founderMfa = { sub: FOUNDER_A, aal: 'aal2' };
const founderNoMfa = { sub: FOUNDER_A, aal: 'aal1' };
const stranger = { sub: THIRD, aal: 'aal2' };
const customer = { sub: CUSTOMER, aal: 'aal1' };

// ── Website enquiries reach the CRM ──────────────────────────
const backfilled = await db.query(`select source from public.leads where name = 'Existing Enquiry'`);
report(backfilled.rows[0]?.source === 'website', 'existing enquiries are backfilled into leads');
await db.query(`insert into public.enquiries (enquiry_type, name, email, message) values ('supplier', 'New Enquiry', 'b@example.test', 'hi')`);
const fresh = await db.query(`select lead_type from public.leads where name = 'New Enquiry'`);
report(fresh.rows[0]?.lead_type === 'supplier', 'a new enquiry creates a lead automatically');
await db.query(`insert into public.partnerships (name) values ('Seed Partner')`);
await db.query(`insert into storage.objects (bucket_id, name) values ('founder-documents', 'seed/file.pdf')`);

// ── Founder with MFA has full access ─────────────────────────
await as(founderMfa, async () => {
  report((await db.query('select * from public.leads')).rows.length === 2, 'founder with MFA reads leads');
  const inserted = await db.query(`insert into public.partnerships (name) values ('Acme') returning id`);
  report(inserted.rows.length === 1, 'founder with MFA creates a partnership');
  const updated = await db.query(`update public.leads set status = 'contacted' returning id`);
  report(updated.rows.length === 2, 'founder with MFA updates leads');
  const docs = await db.query(`insert into public.business_documents (title, storage_path, file_name) values ('T', 'x/y.pdf', 'y.pdf') returning id`);
  report(docs.rows.length === 1, 'founder with MFA adds document metadata');
  const object = await db.query(`insert into storage.objects (bucket_id, name) values ('founder-documents', 'u/f.pdf') returning id`);
  report(object.rows.length === 1, 'founder with MFA uploads to the private bucket');
  report((await db.query(`select * from storage.objects where bucket_id = 'founder-documents'`)).rows.length === 2, 'founder with MFA reads the private bucket');
  report((await db.query(`select * from public.founder_directory()`)).rows.length === 2, 'founder with MFA can list both founders for assignment');
  const audit = await db.query(`select event_type from public.audit_events where event_type like 'record.%'`);
  report(audit.rows.length > 0, 'business changes are audited automatically');
  const detail = await db.query(`select detail from public.audit_events where event_type = 'record.update' limit 1`);
  report(JSON.stringify(detail.rows[0]?.detail) === '{"fields":["status"]}', 'audit stores changed field names, not contents');
  report(await rejected(`select * from public.founder_allowlist`), 'even a founder cannot read the allowlist directly');
  report(await rejected(`insert into public.founder_allowlist (user_id, founder_name) values ('${THIRD}', 'X')`), 'even a founder cannot add to the allowlist');
  report(await rejected(`update public.audit_events set event_type = 'x'`) || (await db.query(`update public.audit_events set event_type = 'x' returning id`)).rows.length === 0, 'audit events cannot be edited');
  report((await rowsOrDenied(`delete from public.audit_events returning id`)) === 0, 'audit events cannot be deleted');
});

// ── Everyone else sees nothing ───────────────────────────────
const deniedIdentities = [
  ['anonymous visitor', anon],
  ['founder without MFA', founderNoMfa],
  ['third identity with MFA', stranger],
  ['customer account', customer],
];

for (const [label, identity] of deniedIdentities) {
  await as(identity, async () => {
    for (const table of TABLES) {
      report((await rowsOrDenied(`select * from public.${table}`)) === 0, `${label} cannot read ${table}`);
    }
    report(await rejected(`insert into public.leads (name) values ('Intruder')`), `${label} cannot create leads`);
    report((await rowsOrDenied(`update public.leads set notes = 'x' returning id`)) === 0, `${label} cannot update leads`);
    report((await rowsOrDenied(`delete from public.partnerships returning id`)) === 0, `${label} cannot delete partnerships`);
    report((await rowsOrDenied(`select * from storage.objects where bucket_id = 'founder-documents'`)) === 0, `${label} cannot read private files`);
    report(await rejected(`insert into storage.objects (bucket_id, name) values ('founder-documents', 'evil.pdf')`), `${label} cannot upload private files`);
    report(await rejected(`insert into public.founder_allowlist (user_id, founder_name) values ('${THIRD}', 'X')`), `${label} cannot join the allowlist`);
    report((await rowsOrDenied(`select * from public.founder_directory()`)) === 0, `${label} cannot list founders`);
  });
}

await as(stranger, async () => {
  const { rows } = await db.query('select public.is_active_founder() as ok');
  report(rows[0].ok === false, 'is_active_founder is false for a third identity');
});
await as(anon, async () => {
  report(await rejected('select public.is_active_founder()'), 'anonymous visitors cannot call the founder check');
});

// ── Suspension applies to live sessions ──────────────────────
await db.query(`update public.founder_allowlist set status = 'suspended' where user_id = '${FOUNDER_B}'`);
await as({ sub: FOUNDER_B, aal: 'aal2' }, async () => {
  report((await db.query('select * from public.leads')).rows.length === 0, 'suspended founder loses data access despite a valid MFA session');
  report((await db.query('select public.is_active_founder() as ok')).rows[0].ok === false, 'suspended founder fails the founder check');
  report(await rejected(`insert into public.leads (name) values ('Nope')`), 'suspended founder cannot write');
});
await db.query(`update public.founder_allowlist set status = 'active' where user_id = '${FOUNDER_B}'`);

// ── Exactly two founders ─────────────────────────────────────
report(await rejected(`insert into public.founder_allowlist (user_id, founder_name) values ('${THIRD}', 'Third')`), 'a third founder is rejected even with admin access');
report(await rejected(`delete from public.audit_events`), 'audit events are append-only even with admin access');

// ── Every private table has RLS ──────────────────────────────
const noRls = await db.query(`
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
    and c.relname = any($1)`, [[...TABLES, 'founder_allowlist']]);
report(noRls.rows.length === 0, 'RLS is enabled on every private table');
const bucket = await db.query(`select public from storage.buckets where id = 'founder-documents'`);
report(bucket.rows[0]?.public === false, 'the document bucket is private');

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
