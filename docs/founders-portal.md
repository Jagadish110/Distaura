# Founders' Portal runbook

Private Business Control at `admin.distaura.com`, for Amogh and Jagadish only.

## How access works

A request gets through only if all of these pass:

1. A valid Supabase session.
2. The user's UUID is on `founder_allowlist` with status `active`.
3. A verified authenticator (TOTP) factor, and an `aal2` session.

Pages and server actions check this through `requireFounder()`. RLS applies the same rule again in the database and in the `founder-documents` bucket through `public.founder_access()`.

`app/founders` is served only on the founders' host. Any other host gets a 404.

## Setup

1. Apply `supabase/migrations/00007_founders_portal.sql`.
2. In Supabase, under Authentication > URL Configuration, add these redirect URLs:
   - `https://admin.distaura.com/auth/callback`
   - `http://admin.localhost:3000/auth/callback` (local testing)
3. In Supabase, under Authentication > Sign In / Providers, turn on **Manual Linking**. TOTP MFA must also be enabled.
4. Add custom SMTP in Supabase (Resend works). The built-in sender may not deliver password emails to the founders.
5. Add `admin.distaura.com` to the Vercel project and create the DNS record Vercel shows.
6. Add each founder, from a machine with `.env.local`:

   ```bash
   node scripts/founders.mjs add founder@example.com "Founder Name"
   ```

7. Each founder then opens the portal, uses **Forgot password**, sets a password and enrols an authenticator app.
8. To add Google, the founder signs in and uses **Security > Link Google**. Confirm that `node scripts/founders.mjs list` shows both `email` and `google` on that one account.

A Google account that already has its own separate Distaura account cannot be linked. Choose that existing account as the founder's canonical account, or remove it first.

## Day-to-day operations

```bash
node scripts/founders.mjs list
node scripts/founders.mjs suspend founder@example.com
node scripts/founders.mjs activate founder@example.com
node scripts/founders.mjs reset-mfa founder@example.com
```

**Lost authenticator:** the other founder confirms the request over a call or in person, then runs `reset-mfa`. The founder enrols again at next sign-in. The allowlist still applies, and the reset is written to the audit log. Enrolling the same QR code on a second trusted device at setup makes this rarer.

**Suspected compromise:** run `suspend` first, since it takes effect immediately even on live sessions. Then rotate the password and use **Security > Sign out everywhere**.

## Tests

```bash
node scripts/test-founders-rls.mjs
```

This runs the real migration in an in-memory Postgres and checks access for founders, anonymous visitors, customers, third identities, sessions without MFA and suspended founders. It touches no real database.

## Acceptance checks to do by hand

These need real founder accounts and production settings:

- [ ] Each founder signs in with email and password, then completes MFA.
- [ ] Each founder's Google sign-in reaches the same account (`list` shows one UUID).
- [ ] An unlinked Google account is denied.
- [ ] A customer account is denied.
- [ ] A suspended founder is signed out on the next request.
- [ ] A password reset requires MFA before the new password can be set.
- [ ] A document uploads, downloads and deletes. An expired link stops working after 60 seconds.
- [ ] The audit log shows sign-ins and record changes, with no secrets.
