# Decisions

One entry per decision, newest first. Claude adds an entry whenever a task settles something that isn't already in `CLAUDE.md` or `docs/PLAN.md`. Never delete an entry; if a decision changes, add a new one that replaces it.

Decisions marked **Confirm** were made during planning on the owner's request; the owner confirms them in task P0-04, with the tax adviser or lawyer where noted.

## Template

```
### D-000 Title
- Date: YYYY-MM-DD
- Decided by: owner, or Claude with owner approval
- Task: P0-04
- Decision: what was chosen
- Options considered: what else was possible
- Why: the reason in one or two sentences
- Revisit when: the trigger that should reopen it
- Replaces: D-000 or none
```

## Still open

- Help-desk tool (task P12-04).
- EU data region: start in the US; revisit when EU buyers pass 30% of sales or a company buyer requires EU hosting.

## Decided

### D-020 Tooling baseline and pinned versions
- Date: 2026-12-04 · Decided by: Claude · Task: P0-05
- Decision: Next.js 16.5.0 (App Router), React 19.3.1, TypeScript 6.0.3 (`strict` plus `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `allowJs` off), ESLint 10.16.0 flat config (`eslint-config-next` 16.5.0 core-web-vitals and typescript, `no-explicit-any` as an error, `eslint-config-prettier` 10.1.9 last; `npm run lint` fails on warnings), Prettier 3.10.2 (`npm run format:check` is part of the Definition of Done), Vitest 5.1.2 with Vite 8.4.1, Playwright 1.65.2 (Chromium), `@types/node` 24.19.4, `@types/react` 19.3.3, `@types/react-dom` 19.3.0. Runtime Node 24: `.nvmrc` `24` and `engines` `24.x`, so Vercel deploys the same major that runs locally and in CI. Exact versions in `package.json` (`save-exact` in `.npmrc`), `package-lock.json` committed. `npm run typecheck` runs `next typegen` first, so route types such as `PageProps` exist on a fresh checkout. `next dev` writes no `AGENTS.md` (`agentRules: false`) and shows no upgrade prompts (`experimental.agentUpgrade: false`). End-to-end tests run against a fresh production build on port 3100, or against `PLAYWRIGHT_BASE_URL` when it is set.
- Options considered: TypeScript 7.0.2 (latest), ESLint 9.39.5, Node 22, Node 26, committing the `AGENTS.md` that `next dev` generates.
- Why: TypeScript 7 is the new native compiler, and typescript-eslint 8.74 and `eslint-config-next` 16.5 only accept `typescript <6.1.0`, so 6.0 is the newest that lints. ESLint 10 is what `create-next-app` 16.5 installs, and ESLint 9 only gets maintenance fixes; three plugins inside `eslint-config-next` (react, import, jsx-a11y) still list `eslint ^9` as a peer, so npm prints "overriding peer dependency" warnings, but their rules were checked to run on ESLint 10. Node 22 reaches end of life on 2027-04-30, before launch. Node 26 is the Active LTS and Vercel's default, but it could not be installed where this scaffold was built, so every script was verified on Node 24 (Maintenance LTS until 2028-04-30) instead. Vercel deploys the newest major that fits `engines`, so an open range such as `>=22` would run production on 26 while everything is tested on another major. `@types/node` follows the runtime so code can't call APIs Node 24 lacks. `@types/react-dom` is part of `create-next-app`'s TypeScript setup; without it, `strict` rejects every import from `react-dom`. `eslint-config-prettier` turns off no rules today, because the configs before it enable no formatting rules; it stays, as the Next.js docs recommend with Prettier, so formatting rules added later can't fight Prettier. `CLAUDE.md` is the only agent instruction file, and upgrades go through Renovate and the upgrade calendar (P0-07, P11-11), not CLI prompts. A dedicated port keeps end-to-end tests from running against a dev server or another local app. Vite is pinned directly because Vitest 5 needs it as a peer. In the build environment Playwright's pinned Chromium revision was missing, so end-to-end tests there ran on Chrome for Testing 158 through `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`; CI (P0-06) installs the pinned revision with `npx playwright install chromium`.
- Revisit when: Node 26 can be verified (in CI from P0-06 at the latest), then move `.nvmrc`, `engines` and `@types/node` to 26 together, and in any case before Node 24 reaches end of life on 2028-04-30 (P11-11); typescript-eslint and `eslint-config-next` accept TypeScript 7; those plugins widen their ESLint peer range.
- Replaces: none

### D-019 Encrypt sensitive fields in the app, on top of storage encryption
- Date: 2026-12-04
- Decided by: owner
- Task: P1-13
- Decision: sensitive personal fields, tax details and stored third-party tokens are encrypted by our own code (AES-256-GCM, Node's built-in crypto) before they reach Postgres, with versioned keys held only in server environment settings. Everything else relies on the encryption Supabase, R2 and HTTPS already provide. One copy of the code and data, no separate unencrypted version.
- Options considered: rely on storage encryption only; Postgres pgcrypto or Supabase Vault (keys sit next to the data); encrypting the source code or keeping encrypted and unencrypted copies (breaks builds, doubles upkeep, the plain copy stays the weak point).
- Why: a leaked database dump or backup stays unreadable for the most sensitive fields, while normal columns stay simple to query.
- Revisit when: a company buyer or regulator requires a managed key service (KMS/HSM), or searching encrypted fields needs more than exact-match blind indexes.
- Replaces: none

### D-018 Seller funds stay in Stripe until the refund window ends
- Date: 2026-12-04 · Decided by: owner · Task: P4-04, P4-06
- Decision: confirms D-003. Each seller's share stays in the platform's Stripe balance until the refund window closes, then transfers. The platform never holds card data. The lawyer confirms this before launch.
- Options considered: paying sellers immediately with destination charges.
- Why: covers refunds and fraud, and lets one cart pay many sellers.
- Replaces: the owner's earlier checklist line "platform never holds seller funds".

### D-017 Refunds only when broken or not as described
- Date: 2026-12-04 · Decided by: owner · Task: P4-07, P12-01
- Decision: buyers can get a refund within 14 days only when an item is broken or not as described. The policy is stated clearly at checkout and on the refund policy page. Refunds required by law are always honored. Subscriptions are pro-rated.
- Options considered: any-reason refunds within 14 days; no refunds at all.
- Why: protects buyers without letting people download a file and then ask for their money back.
- Replaces: the plan's any-reason 14-day window and the owner's earlier "non-refundable" line.

### D-016 Keep vendors swappable
- Date: 2026-12-04 · Decided by: Claude · Task: P0-05
- Decision: storage, email, rate limiting, analytics and sandbox calls each go through one small interface in `src/server/` (`storage`, `email`, `ratelimit`, `analytics`, `sandbox`); standard Postgres features are preferred over vendor-only ones.
- Why: any single vendor can raise prices, change terms or suspend an account; swapping one should touch one folder.
- Revisit when: never; this is a standing rule.

### D-015 Off-platform backups
- Date: 2026-12-04 · Decided by: Claude · Task: P11-01
- Decision: besides Supabase point-in-time recovery, a nightly encrypted `pg_dump` goes to a separate R2 bucket with 30 days of copies.
- Why: protects against losing the Supabase account itself, not just bad data.

### D-014 Uptime, status page and on-call: Better Stack — **Confirm**
- Date: 2026-12-04 · Decided by: Claude · Task: P11-03
- Decision: Better Stack for uptime checks, the public status page and phone alerts.
- Options considered: separate tools for each.
- Why: one tool covers three needs for a small team.

### D-013 Product analytics: PostHog — **Confirm**
- Date: 2026-12-04 · Decided by: Claude · Task: P10-07
- Decision: PostHog for events and funnels; before analytics consent, only server-side events with no device or session identifiers (see `docs/EVENTS.md`).
- Options considered: Plausible (simpler, fewer funnel features), Google Analytics (weaker privacy fit).
- Why: the KPIs need funnels and event properties; PostHog can also be self-hosted later.

### D-012 Email: Resend with React Email — **Confirm**
- Date: 2026-12-04 · Decided by: Claude · Task: P0-15
- Decision: Resend for transactional email, templates in React Email. Transactional mail sends from the main domain; marketing mail sends from a separate subdomain (for example `news.`) so marketing complaints can't hurt receipt delivery.
- Options considered: Postmark.
- Why: React Email templates live in the repo as code; the subdomain split protects deliverability.

### D-011 Rate limiting: Upstash Redis — **Confirm**
- Date: 2026-12-04 · Decided by: Claude · Task: P1-12
- Decision: Upstash Redis over its HTTP API.
- Why: works from serverless functions without connection pools; limits are shared across all instances.

### D-010 Phase 2 sandbox: E2B — **Confirm**
- Date: 2026-12-04 · Decided by: Claude · Task: P13-01
- Decision: run untrusted agents and apps in E2B sandboxes, which use Firecracker microVMs with a per-sandbox network firewall ([E2B](https://raw.githubusercontent.com/e2b-dev/infra/main/README.md)).
- Options considered: running gVisor or Firecracker ourselves.
- Why: Firecracker needs KVM, which most container hosts don't offer; E2B can also be self-hosted on a KVM machine if costs or control require it.
- Revisit when: sandbox spend passes the cost of a dedicated KVM server.

### D-009 Scan workers: Render background workers — **Confirm**
- Date: 2026-12-04 · Decided by: Claude · Task: P3-03
- Decision: the Phase 1 scanners (rules, OSV, ClamAV, Semgrep, license checks) run as Docker background workers on Render.
- Options considered: Fly.io, AWS ECS.
- Why: managed Docker workers with no servers to patch; the sandbox (D-010) is separate, so these workers don't need KVM.

### D-008 Files and downloads: Cloudflare R2 and a Cloudflare Worker — **Confirm**
- Date: 2026-12-04 · Decided by: Claude · Task: P3-01, P5-02
- Decision: seller files live in R2 buckets (quarantine, delivery, public media, backups). Uploads use presigned multipart URLs. The download domain is a Cloudflare Worker that checks our signed token and streams from the delivery bucket. Scanners get R2 tokens scoped to read quarantine and write delivery only. Supabase Storage is not used.
- Options considered: Supabase Storage with a proxy.
- Why: R2 charges nothing for egress ([Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/)), which matters for large datasets, video and 3D files; Cloudflare already runs DNS and Turnstile.
- Replaces: the Supabase Storage plan in earlier drafts.

### D-007 DNS, domains and edge: Cloudflare — **Confirm**
- Date: 2026-12-04 · Decided by: Claude · Task: P0-01
- Decision: register domains at Cloudflare Registrar with auto-renew and registrar lock on; Cloudflare runs DNS, Turnstile, R2 and the download Worker.
- Why: one place for DNS, files and bot checks; auto-renew and lock prevent the most common way small sites lose their domain.

### D-006 Database region and plan: Supabase Pro in US East — **Confirm**
- Date: 2026-12-04 · Decided by: Claude · Task: P0-08, P11-01
- Decision: production on the Supabase Pro plan with the point-in-time recovery add-on, in US East (North Virginia); Vercel functions pinned to the matching region (`iad1`).
- Why: free projects lack the backups production needs; a function far from its database adds delay to every query.
- Revisit when: see "EU data region" above.

### D-005 App hosting: Vercel Pro — **Confirm**
- Date: 2026-12-04 · Decided by: Claude · Task: P0-02
- Decision: host the Next.js app on Vercel Pro, not Hobby.
- Why: Vercel's free Hobby plan is meant for personal, non-commercial projects, and it lacks log drains and spend management, which tasks P11-02 and P11-04 need ([Vercel plans](https://vercel.com/docs/plans/hobby)). Heavy work stays off Vercel (D-009, D-010).
- Revisit when: monthly Vercel spend passes the cost of running the app on containers.

### D-004 Not a merchant of record service
- Date: 2026-12-04 · Decided by: Claude · Task: P0-04
- Decision: don't use a merchant of record such as Paddle; use Stripe Connect with Stripe Tax.
- Why: Paddle describes its service for software companies selling their own products and doesn't document multi-seller marketplaces ([Paddle](https://developer.paddle.com/get-started/how-paddle-works)); this market pays many sellers.

### D-003 Charge type: separate charges and transfers, market collects tax — **Confirm with tax adviser**
- Date: 2026-12-04 · Decided by: Claude · Task: P0-04, P4-04
- Decision: charges are created on the platform; each seller's share is transferred separately, linked to the charge, after the refund window. The platform is liable for tax and uses Stripe Tax. No `on_behalf_of`.
- Options considered: destination charges (one seller per payment), direct charges (seller is the merchant).
- Why: one cart can hold items from several sellers, which Stripe names as the use case for separate charges and transfers ([Stripe charge types](https://docs.stripe.com/connect/charges)); direct charges aren't supported when the platform is liable for tax ([Stripe Tax for marketplaces](https://docs.stripe.com/tax/tax-for-marketplaces)), and marketplace tax laws often make the platform liable anyway.
- Limit: transfers across regions are supported only in some regions, so seller onboarding is limited to countries Stripe supports for this platform's country (task P2-01).

### D-002 Use Supabase publishable and secret keys
- Date: 2026-12-04 · Decided by: Claude · Task: P0-08
- Decision: use `sb_publishable_...` and `sb_secret_...` keys from the start.
- Options considered: the legacy `anon` and `service_role` keys.
- Why: Supabase is retiring the legacy keys in early 2027 ([Supabase](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)).

### D-001 Use Stripe's Accounts v2 API for Connect
- Date: 2026-12-04 · Decided by: Claude · Task: P2-01
- Decision: build seller onboarding on the Accounts v2 API with Account Links.
- Options considered: the Accounts v1 API with separate Customer objects.
- Why: Stripe recommends Accounts v2 for new Connect integrations; one account can act as merchant and customer, so sellers don't verify twice ([Stripe](https://docs.stripe.com/changelog/clover/2025-12-15/accounts-v2)).
