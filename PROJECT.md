# Distaura: project handoff

Read this first when starting work on the repo. It is the memory of the project: what it is, how it is built, what has been decided, and what is left. **Keep it updated** (see "Keeping this file current").

## What this is

Distaura is a B2B distribution business for India. It connects software and service suppliers with Indian businesses. The website lets visitors browse supplier services with indicative prices, then contact the team on WhatsApp or send an enquiry. A written quotation follows; there is no online checkout.

- **Live site:** https://www.distaura.com (`distaura.com` redirects to `www`)
- **Repo:** https://github.com/Jagadish110/Distaura (default branch `main`)
- **Founders:** Jagadish (developer) and Amogh. Both are co-founders; Jagadish does the technical work.
- **First supplier partner:** Acreo Tech. Its service sheet ("Schedule A", October 2026) is the source for the 18 catalogue entries.

## Stack

Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, Supabase (Postgres, Auth, Storage), hosted on Vercel. Fonts: Sora and Manrope. Brand: dark graphite background with acid-green (`--lime`) accents.

**Next.js 16 differs from older versions.** `AGENTS.md` tells you to read `node_modules/next/dist/docs/` before writing Next code. For example, the middleware convention is being renamed to `proxy`. Do not trust memory of older Next APIs.

## Folder map

```
app/
  (site)/       Public website: home, products, pricing, about, contact, partner,
                find-a-solution (quote form), terms, privacy, refund-policy
  (auth)/       Customer sign-in, sign-up, forgot password, verify email
  (portal)/     Customer portal (needs login)
  (admin)/      Staff admin panel at /admin (needs login, role admin or team)
  admin/sign-in Admin login page
  api/          admin/* (staff only) and enquiries (public form endpoint)
  robots.ts, sitemap.ts
src/
  components/   site/, auth/, admin/, customer/ (+ founders/ on the founders-portal branch)
  lib/          site.ts (contact details, URLs), analytics.ts, offerings.ts,
                auth/, supabase/ (clients and generated types), schemas/
  middleware.ts Route protection for /portal, /admin, sign-in pages
scripts/        seed-acreo-catalogue.mjs (catalogue data), others are legacy
supabase/migrations/   00001 to 00006 define the schema
public/         Logo files, share image, Search Console verification file
```

Two older build systems are gone (Vite, TanStack). Ignore any reference to them in old commits.

## Data and services

- **Supabase project:** "Distaura", ref `anzmpqcvslitcnwgaqma` (region ap-southeast-2). The migrations in `supabase/migrations` describe the schema. Migration `00007` exists only on the `founders-portal` branch and has **not** been applied.
- **Vercel:** project `distaura-b1ix` in team `team_67GuGUPiyTUEBcgSCfPa55QS`. Domains: `distaura.com` (redirects), `www.distaura.com`. Three other Vercel projects point at the same repo (`distaura`, `distaura-`, `distaura-fihv`); they are leftovers and can be deleted.
- **Catalogue:** products live in the `products` table, shown through the `public_products` view. The 18 Acreo Tech services were inserted by `node scripts/seed-acreo-catalogue.mjs` (re-running updates by slug). Supplier row id `be7cb8a5-674d-4acd-b099-03912504a839`.
- **Enquiries:** `POST /api/enquiries` saves to the `enquiries` table and, if `RESEND_API_KEY` is set, emails the partner address. Budget range is appended to the message text.
- **Roles:** the `user_roles` table (`customer`, `admin`, `team`). `/api/admin/*` handlers call `requireStaff()` in `src/lib/auth/require-staff.ts`. They use the service-role key, which bypasses RLS, so that check must stay.

## Environment variables

Real values live in `.env.local` (gitignored) and in the Vercel project settings. `.env.example` lists the names.

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only, never `NEXT_PUBLIC_` |
| `RESEND_API_KEY` | Enquiry emails. Optional overrides: `ENQUIRY_NOTIFY_TO`, `ENQUIRY_FROM_EMAIL` |
| `NEXT_PUBLIC_APP_URL` | Should be `https://www.distaura.com`. Code ignores any value containing `localhost` |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_META_PIXEL_ID` | Optional overrides; production defaults are in `src/lib/analytics.ts` |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, `NEXT_PUBLIC_META_DOMAIN_VERIFICATION` | Optional verification tags |

Never commit keys. Never print them in chat.

## Marketing and tracking (live)

- **Google Analytics 4:** `G-BV766VDZ3E`. **Meta Pixel (dataset):** `1687486786351842`. Both load only on public (`(site)`) pages via `src/components/site/analytics.tsx`.
- **Events:** `generate_lead` (GA4) and `Lead` (Meta) when an enquiry form succeeds; `whatsapp_click`, `phone_click`, `email_click` (GA4) and `Contact` (Meta) on those links. Nothing personal is sent.
- **Search Console:** verified by the HTML file in `public/`. Do not delete it. Sitemap: `/sitemap.xml`.
- To change contact details, edit `src/lib/site.ts` once. WhatsApp number is there too, and `whatsappLink()` builds the chat links.

## Decisions that must hold

These came from the founders' review. Do not reverse them without asking.

1. **Be honest on the site.** No "Pvt Ltd" or any incorporation claim. Registration status is unconfirmed, so no registration numbers, GSTIN or invented addresses. No buyer counts, "guaranteed" payouts or SLAs, "zero risk" or compliance claims unless the founders can prove them.
2. **Prices are indicative.** Acreo Tech's sheet says prices are indicative and need Acreo's written approval, and the sheet is marked Confidential. Products carry an "Indicative price: ..." line in `features` and have no fixed-price plans. Do not add exact prices without approval.
3. **Catalogue buttons:** the green button is **Contact Distaura** (WhatsApp, with the service name prefilled). **View Details** is secondary. The general **Request a Quote** form is still linked from the page header and footer.
4. **Do not list a product or claim availability unless the supplier confirmed it.**
5. **Dark, acid-green design stays.** Reuse existing classes (`card`, `wrap`, `--lime`).

## How to work in this repo

- Windows machine. Files may have CRLF line endings; keep them. Use UTF-8 when scripting edits (the rupee sign breaks otherwise).
- **Use a production build to test:** `npm run build` then `npm run start`. The dev server (`npm run dev`) can take many minutes on a cold start. If a build fails with odd errors, delete `.next` and rebuild.
- Checks: `npx tsc --noEmit` and `npx eslint app src`.
- Pushes to `main` deploy to production on Vercel. Commit messages end with the Co-Authored-By line used in the existing history.
- Do not spend the founders' accounts or send emails or messages without asking. Test enquiries create real rows and fire real analytics events; label them TEST.

## Status

**Done and live:** branding and logo, catalogue with 18 Acreo services, pricing and quote pages, enquiry forms, WhatsApp buttons, rewritten legal pages, GA4, Meta Pixel, Search Console verification, admin API security fix.

**Built, not live:** the founders-only Business Control portal (a private CRM at `admin.distaura.com`) is on branch `founders-portal`. It needs migration `00007_founders_portal.sql` applied, the setup in `docs/founders-portal.md` (on that branch), and the two founder emails. Do not merge it before then.

## Open items and known issues

- Enquiry emails use Resend's test sender by default, which may not deliver to the partner inbox. Verify `distaura.com` in Resend and set `ENQUIRY_FROM_EMAIL`.
- Vercel's `NEXT_PUBLIC_APP_URL` may still be `localhost`; change it to `https://www.distaura.com`.
- `/admin` does not require two-factor authentication. The `/api/admin/customers` call returned an error before the auth fix; recheck it.
- Some admin and portal screens contain sample data (audit log, invoice preview). The invoice preview still carries unsupported wording ("Authorized Indian Software Distributor", "Place of Supply: Karnataka").
- Tracking can persist onto sign-in and portal pages after navigating from a public page. Planned fix: disable it on private paths.
- Meta domain verification token not yet added. A cookie consent banner has not been built.
- Needs the founders' answer: Acreo Tech's OK to publish its prices (sheet is Confidential); legal status of the business; legal review of terms, privacy and refund pages; the homepage city list ("Cities we sell into") may overstate reach.
- Leftover Vite and TanStack packages remain in `package.json` and can be removed.

## Keeping this file current

When you finish a task, update **Status** and **Open items** in the same commit. Record any new decision in "Decisions that must hold". If you learn something that cost time to find out, add it under "How to work in this repo". Keep secrets out.
