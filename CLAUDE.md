# AI Market — CLAUDE.md

A security-checked marketplace for every kind of digital product: AI agents, MCP servers, APIs, repos, apps, templates, data and services. Free and paid. Every listing is scanned before buyers can see it.

What to build next is in `docs/TASKS.md`, the ordered build list with dependencies and "done when" checks; follow its "How Claude uses this file" rules. `docs/PLAN.md` explains the why (exported from the planning doc, since Claude Code can't open claude.ai links); its checklist is an overview only.

## Standards

- Write production-quality, realistic code. No placeholders, mock data in production paths, or TODO stubs.
- Prefer the simple, logical solution. Small functions, clear names, comments that explain why.

## How to work in this repo

- Before changing code, read the relevant part of `docs/PLAN.md` and the files you will touch. UI work also follows `docs/UI.md`.
- One task from `docs/TASKS.md` per branch. For anything bigger than a small fix, state the plan in 3 to 6 bullets before coding.
- Tasks marked [YOU] need the owner. Stop and ask; never fake or stub them.
- Record decisions in `docs/DECISIONS.md`.
- Ask first before: changing the stack, adding a dependency, changing tables that hold money, permissions or scan results, changing a security rule, deleting files, or anything under Open decisions.
- Never: edit or delete an applied migration, force-push, skip or disable tests or lint to get green, commit secrets, use live keys, or weaken row-level security.
- Keep changes scoped to the task. No drive-by refactors; refactors get their own pull request.
- If product behavior is unclear, check `docs/PLAN.md`; if it isn't there, ask instead of guessing.
- Look up current docs for Next.js, Supabase, Stripe and next-intl before using an API you're not sure of. Don't rely on memory; these libraries change often. The docs for the installed Next.js version are in `node_modules/next/dist/docs/`. Stripe also offers agent skills and CLI docs (`stripe agent setup`, `stripe docs`).
- Run typecheck, lint and tests before saying a task is done, and report the real results, including failures.
- Finish with: what changed, how it was tested, anything left open, and the next checklist task.
- When a convention changes, update this file or the matching rule file in the same pull request.

## Stack (fixed)

Why each choice was made is in `docs/DECISIONS.md`. Every vendor sits behind one small interface in `src/server/` (D-016), so swapping it touches one folder. Sentry is the one exception (D-025): it also runs in the browser and in the build, so it spans `src/server/monitoring`, the browser-safe `src/lib/monitoring`, the two instrumentation files and `next.config.ts`, and lint keeps `@sentry/*` imports inside the two monitoring folders.

| Area | Choice |
| --- | --- |
| App | Next.js 16 (App Router), TypeScript `strict`, on Vercel Pro with functions in `iad1` |
| Database and auth | Supabase Pro in US East with point-in-time recovery: Postgres with row-level security, Supabase Auth through `@supabase/ssr` |
| Files | Cloudflare R2 buckets: `quarantine`, `delivery`, `media` (public), `backups`; uploads through presigned multipart URLs |
| Downloads | Cloudflare Worker on the download domain: checks our signed token, streams from the `delivery` bucket; buyers never see storage URLs |
| Payments | Stripe Connect with the Accounts v2 API; separate charges and transfers (one cart, many sellers); the market is liable for tax and uses Stripe Tax; Billing and Radar; API version pinned in code |
| Background jobs | Supabase Queues (pgmq); enqueue helpers in `src/server/jobs` |
| Scheduled jobs | Supabase Cron (pg_cron) calling signed `/api/internal/cron/*` endpoints: nightly reconciliation and backups, daily re-scans, transfer release, renewal reminders, data retention |
| Scan workers | Docker background workers on Render, code in `workers/`; never on Vercel |
| Sandbox (Phase 2) | E2B (Firecracker microVMs), called through `src/server/sandbox` |
| Search | Postgres full-text now; pgvector for hybrid search in Phase 2 |
| Rate limits | Upstash Redis over HTTP |
| Email | Resend with React Email templates in `src/emails`; marketing from a separate subdomain |
| Analytics | PostHog, consent-aware (see `docs/EVENTS.md`) |
| Monitoring | Sentry for errors and real-user Web Vitals; Better Stack for uptime, status page and on-call phone alerts |
| DNS and bot protection | Cloudflare DNS and Registrar (auto-renew and lock on), Cloudflare Turnstile |
| Styling | Tailwind CSS v4 through `@tailwindcss/turbopack`, with every design token in `src/styles/globals.css` (D-024); components in `src/components/ui`, built on React Aria (`react-aria-components`) for keyboard, focus and screen reader behavior (D-027) |
| Validation | Zod, at every boundary |
| Translations | next-intl; English first |
| Runtime | Node.js LTS, npm; commit `package-lock.json` |
| Tests | Vitest (unit, integration), Playwright (end-to-end), pgTAP (database) |

## Commands

```bash
npm run dev          # local app
npm run build        # production build
npm run start        # serve the production build
npm run typecheck    # next typegen && tsc --noEmit
npm run lint         # eslint; warnings fail
npm run format       # prettier --write
npm run format:check # prettier --check
npm test             # vitest
npm run test:e2e     # playwright, against a fresh production build on port 3100
npm run test:e2e:dev-ui   # playwright on /dev/ui under next dev (port 3300): axe, keyboard and layout checks of every UI primitive at all six widths
npx playwright test --grep @responsive        # layout check and screenshots at all six widths
npx playwright test --project=responsive-320  # one width (320, 375, 768, 1024, 1280 or 1920)
npm run lhci         # Lighthouse CI performance budgets on port 3200, CPU slowdown calibrated to the machine (D-036); run `npm run build` first
npm run db:types     # regenerate database types after a migration
npm run seed:categories  # load docs/CATEGORIES.md into the categories table
supabase start       # local database
supabase db reset    # rebuild local db from migrations + seed
supabase test db     # pgTAP database tests, including row-level security
stripe listen --forward-to localhost:3000/api/webhooks/stripe
npx wrangler dev --cwd edge/download   # run the download Worker locally
docker compose -f workers/compose.yml up   # run the scan worker locally
npx --yes --ignore-scripts --min-release-age=3 --package renovate@45.6.6 renovate-config-validator --strict   # check .github/renovate.json after editing it (D-022); the RE2 fallback warning is expected
```

## Folder layout

```
src/
  proxy.ts         Next.js 16 proxy (formerly middleware): the per-request CSP nonce, locale routing and session refresh only
  instrumentation.ts         starts server error monitoring and reports request errors through src/server/monitoring
  instrumentation-client.ts  browser error monitoring: loads Sentry only on the first uncaught error; never imports src/server
  app/
    [locale]/      every page lives under the locale segment (next-intl)
      (public)/    home, search, d/[department], l/[slug], s/[seller], security/disclosure (the vulnerability disclosure policy)
      e2e/         test-only pages (`page.e2e.ts`), such as one that fails on the server for the 500 page test; built only for the local end-to-end build, never on Vercel
      account/     sign-in, sign-up, security, privacy settings
      checkout/    cart and checkout
      library/     owned items, orders, subscriptions
      sell/        seller dashboard, listing wizard, versions, payouts, analytics
      team/        company teams, approvals, private catalog, invoices
      admin/       review queue, abuse, disputes, categories, ledger, audit log
    api/           no locale segment
      webhooks/    stripe and other inbound webhooks
      v1/          public API: license check, listings, webhooks out
      internal/    signed callbacks from scan workers; not public
      monitoring/  same-origin tunnel that forwards browser error reports to our Sentry project only (D-025)
      e2e/         test-only handlers (`route.e2e.ts`), built only for the local end-to-end build, never on Vercel
    .well-known/   RFC 8615 files such as security.txt; no locale segment
    dev/           development-only pages (`page.dev.tsx`), such as the /dev/ui token gallery; no locale segment, left out of production builds
  components/
    ui/            design system: Button, Input, Card, Badge, Table, Dialog, Toast; one kebab-case file each, icons.tsx for the hand-drawn icons
    features/      composed components per area (listing-card, risk-badge, ...); site-shell.tsx is every page's frame: skip link, cookie banner, header, footer (D-032)
  emails/          React Email templates
  server/          server-only; never import from client components. One folder per concern:
                   auth, db, payments, scan, jobs, storage, email, ratelimit, analytics, sandbox, flags, security, monitoring,
                   consent (readConsent and hasConsent: the one way to ask whether an optional cookie category is allowed), theme,
                   crypto (field encryption and blind indexes, D-033: every module starts with `import "server-only"`, and lint allows imports of it only inside src/server)
  lib/             pure shared helpers: money, dates, slugs, design-token parsing and contrast,
                   monitoring/ (browser-safe, not pure: shared Sentry settings and the scrubber, the build settings, and the SDK entry of the lazily loaded browser chunk)
  schemas/         zod schemas shared by forms and API
  i18n/            next-intl (D-031): messages/en.json (+ more languages later), locales.ts (the public list and
                   the en-XA pseudo-locale's build gate), routing.ts, request.ts, navigation.ts, direction.ts
  styles/          globals.css (Tailwind and every design token) and fonts.ts (the two self-hosted fonts)
scripts/           build and CI tooling run with node (TypeScript), such as lhci-calibrated.mts
workers/           scan workers (Docker), deployed to Render
edge/
  download/        Cloudflare Worker for the download domain
supabase/
  migrations/      one SQL file per change, forward-only
  rollbacks/       tested rollback script for each risky migration, same file name
  tests/           pgTAP tests, including row-level security
  seed/            fixtures for local development (categories load via seed:categories)
.claude/rules/     topic rules that load automatically (see "Topic rules")
.env.example       every environment variable name, no values
docs/
  TASKS.md         ordered build list: the source of truth for what to do next
  DECISIONS.md     log of decisions and the open ones
  PLAN.md          the full plan (the why)
  UI.md            page-by-page specs and the component list
  EVENTS.md        analytics events and their properties
  CATEGORIES.md    all 41 departments and 1,187 subcategories; source for the category seed
tests/             unit/ (shared helpers in unit/support/), e2e/ (shared helpers in e2e/support/), dev-ui/ (the /dev/ui component tests, playwright.dev-ui.config.ts) and fixtures/ (stress content)
```

## Environment variables

Every variable name, with notes, is in `.env.example`. Real values live in `.env.local` (git-ignored) and in Vercel, Render and Cloudflare settings. Add new names there in the same pull request.

## Open decisions

Settled choices are in `docs/DECISIONS.md`; the ones marked **Confirm** get the owner's sign-off in task P0-04. Still open: the help-desk tool (P12-04) and moving data to an EU region (revisit trigger in D-006). Ask before building anything that depends on them.

## Coding rules

- No `any`. Parse external data with zod instead of casting.
- Server Components by default; add `"use client"` only for interactivity.
- Never trust prices, totals or entitlements sent by the browser; the server recomputes them. Full money rules load from `.claude/rules/payments.md`.
- The Supabase secret key is used only inside `src/server`. Never in client bundles.
- Row-level security on every table. Listing status, scan findings, payouts and purchases change only through server code.
- Every user-facing string goes through i18n messages. No hard-coded text. The language picker, sitemap and `hreflang` links list only `PUBLIC_LOCALES`; the `en-XA` pseudo-locale never reaches production (D-031).
- Sanitize all seller-supplied text before rendering. No `dangerouslySetInnerHTML` without the sanitizer.
- Store dates in UTC; show them in the user's time zone.
- Categories come from the `categories` table, never hard-coded.
- Background jobs are idempotent and retried with backoff; after 5 failed attempts they go to a dead-letter queue and alert.
- Feature flags live in a `feature_flags` table and are read through `src/server/flags`. New risky features ship behind a flag.
- Errors shown to users are plain and safe; details go to Sentry. Server code reports caught errors with `reportError` from `src/server/monitoring` (with at most the internal user id), never by importing `@sentry/nextjs`; every report passes the scrubber in `src/lib/monitoring/scrub.ts` (D-025).

## Topic rules (load automatically)

These files in `.claude/rules/` load when you read or edit matching files. Follow them as strictly as this file.

| Rule file | Loads for | Covers |
| --- | --- | --- |
| `legal.md` | every session | Owner's legal and safety checklist; its per-step review gate applies to every task |
| `ui.md` | `src/app`, `src/components`, `src/emails`, `src/i18n`, `src/styles` | Look and feel, accessibility, performance budgets, SEO |
| `database.md` | `supabase/`, `src/server/db` | Tables, keys, money columns, encrypted columns, RLS, migrations |
| `api.md` | `src/app/api` | URLs, errors, pagination, idempotency, webhooks |
| `payments.md` | `src/server/payments`, webhooks, checkout | Money, ledger, charges and transfers, tax, Stripe |
| `workers.md` | `workers/`, `edge/`, scan, storage, internal routes | Scanner isolation, upload safety, download tokens |

## Logging and analytics

- Logs are structured JSON with `request_id`, `user_id` and route. Never log emails, tokens, keys or card data.
- Every admin action and money movement writes an audit row.
- Analytics events are named `object_action` in `snake_case`: `search_performed`, `listing_viewed`, `cart_added`, `checkout_started`, `purchase_completed`, `refund_requested`, `listing_submitted`, `scan_completed`.
- Every event and its properties are listed in `docs/EVENTS.md`. Events carry no directly identifying data; the only user link is a pseudonymous internal id, anonymized when the account is deleted.
- Emit an event only through `src/server/analytics` (D-034): `captureEvent(name, properties, { userId, locale, sessionId })` while handling a visitor's request, or `captureBackgroundEvent(name, properties, { userId, locale, eventId, occurredAt })` from a webhook, worker callback or job. Never call PostHog directly. A new event goes into `docs/EVENTS.md` and `src/server/analytics/catalog.ts` in the same pull request (a unit test keeps them equal); properties take narrow kinds (uuid, code, count and so on), never free text, a `SensitiveValue` or an email.

## Security rules (never weaken)

- A listing goes live only through a scan decision or an admin approval.
- Check authorization on the server in every page, server action and route handler. `proxy.ts` is never the only check.
- Server actions are public endpoints: validate input with zod and check permissions in each one.
- Security headers on every response (D-023): a strict Content Security Policy with a per-request nonce from `src/proxy.ts`; HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` and `X-Frame-Options` from `next.config.ts`; all built in `src/server/security/headers.ts`. `frame-ancestors 'none'` except on embeddable widgets. The header scanner (`tests/e2e/security-headers.spec.ts`) fails CI when a header is missing or weaker; loosening it is changing this rule.
- Pages render per request so each response carries its own nonce (the root layout calls `connection()`). Never make a page static (`force-static`, ISR); cache its data instead. Scripts from other origins load through a script that carries the nonce (`next/script` with `nonce`); `script-src` never gets `'unsafe-inline'` or host allowlists, and gets `'unsafe-eval'` only under `next dev`.
- Uploads go directly to the private R2 `quarantine` bucket through presigned multipart URLs with size and type limits. Files move to the `delivery` bucket only after a passing scan.
- Scheduled jobs and worker callbacks hit `/api/internal/*` only, signed with `CRON_SECRET` or `SCAN_WORKER_SECRET` and checked in constant time.
- Scan workers never hold the Supabase secret key. They pull jobs, read `quarantine` and write `delivery` with a scoped R2 token, and post results to `/api/internal/scan-results`, signed with `SCAN_WORKER_SECRET`.
- Seller files are served only through signed links on the download domain, never the main domain.
- Turnstile on sign-up, upload and checkout. Not on the home page.
- 2FA required for sellers and admins.
- Rate limits on every API route.
- Scanners run isolated; their outbound requests go through an allowlist only.
- Card data never touches our servers. Use Stripe Checkout or Elements.
- Sensitive personal fields, tax details and stored third-party tokens are encrypted in the app with `src/server/crypto` before they reach the database (D-019, P1-13, D-033). Decrypt only in server code that needs the value, inside `src/server` (lint enforces it); never log or send decrypted values to Sentry or analytics. `decryptField` returns a `SensitiveValue` that prints as `[redacted]`; call `reveal()` only where the plaintext is used, and never pass the revealed text to a log, an error, a tag or an event.
- Use test keys only. Live keys are never in the repo or in this environment.

## Definition of done

1. `npm run typecheck && npm run lint && npm run format:check && npm test` pass.
2. Logic has unit tests. Money, permission and scanner code tests include failure cases.
3. pgTAP tests (`supabase test db`) prove one user can't read or change another's private data.
4. Sign-up, listing, buying, downloading and refunds keep passing end-to-end tests.
5. New strings are in `i18n/messages/en.json`.
6. The design review checklist in `docs/UI.md` passes: no overflow or overlap from 320 to 1920 px, stress content and the pseudo-locale fit, and the keyboard reaches everything.
7. The preview deploy is checked and the pull request has a summary and screenshots at 375, 768 and 1280 px in light and dark mode, added to the pull request itself (CI's screenshot artifact, linked from the `e2e` job's summary, has them for the pages in `PAGES` in `tests/e2e/layout.spec.ts`; other screens are taken by hand).
8. The per-step review gate in `.claude/rules/legal.md` passes.
9. The pull request names the task ID it completes (for example `P3-05`), meets that task's "done when", and ticks it in `docs/TASKS.md` with the pull request number.

## Git workflow

- One branch per task: `feat/...`, `fix/...`, `chore/...`.
- Conventional commit messages.
- The main branch is `claude/nice-planck-rqtgp6` (the repo's default branch). Wherever these docs say "main", they mean this branch.
- Pull requests only, opened against the main branch. No direct pushes to it.
- Database changes ship as migrations in the same pull request as the code that needs them.
- Dependency updates come from Renovate (D-022, `.github/renovate.json`): grouped pull requests on `renovate/...` branches every weekend, security fixes for direct dependencies at once, nothing automerged. Security fixes for transitive packages come from Dependabot security updates on `dependabot/...` branches; when both bots fix the same package, merge one and close the other. Both bots' pull requests are the exception to one task per branch: they need green CI and a review, not a task ID or screenshots. Node.js majors and majors of the Stack table's framework and core libraries (the list is in `.github/renovate.json`) open only when the owner ticks them on the Dependency Dashboard issue, and each becomes its own task under P11-11; any other major that needs code changes also becomes its own task there. A `tag-moved` update (an action's version tag now points to other code) also waits for the owner: check upstream why the tag moved before approving it.
- Before validating a changed `.github/renovate.json`, move the validator in Commands to the newest Renovate release that is at least 3 days old (`npm view renovate time`), because the Mend app always runs the newest; keep `--ignore-scripts --min-release-age=3`.
