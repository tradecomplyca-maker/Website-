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

### D-021 CI on GitHub Actions with free scanning tools, split from branch protection
- Date: 2026-12-04
- Decided by: owner (the P0-06a/P0-06b split); Claude (tools and settings), pending the owner's approval of the two new dependencies, which `CLAUDE.md` requires before adding one: `@lhci/cli` 0.16.1, which adds 304 dev-only packages to the lockfile (among them the deprecated `rimraf` 3, `glob` 7 and `inflight` through `chrome-launcher` 0.13, and the FSL-1.1-Apache-2.0 `sentry` CLI through `lighthouse` and `@sentry/node`), and the gitleaks binary that CI downloads. Once approved, this reads "Claude with owner approval (tools and settings)".
- Task: P0-06a
- Decision: P0-06 is split. P0-06a adds `.github/workflows/ci.yml`, run on every pull request to and push to the main branch (and by hand), with four jobs whose names P0-06b makes required checks: `quality` (typecheck, lint, format check, unit tests), `e2e` (Playwright against a fresh local production build), `lighthouse` and `security`. A fifth job, `node-26`, runs the quality checks and the production build on Node 26 for D-020's revisit trigger; it is never a required check and can't fail the run (`continue-on-error`). P0-06a also adds `.github/CODEOWNERS`, which has no effect until P0-06b, because code owners on a private repository need GitHub Pro or Team. P0-06b adds branch protection once the owner upgrades: GitHub Pro while the repository belongs to the personal account, or GitHub Team once it moves to the P0-02 organization (Pro covers only personal accounts). Secret scanning is gitleaks 8.30.1 (the MIT-licensed CLI, downloaded from its GitHub release and checked against a SHA-256 written in the workflow) over every commit of every branch and tag, with findings redacted in the log; no config file, since the full history, `.env.example` included, scans clean with the default rules. Dependency scanning is `npm audit`: moderate or worse fails for production dependencies, high or worse for all. Lighthouse CI is `@lhci/cli` 0.16.1 (Lighthouse 13.6), an exact-pinned dev dependency run by `npm run lhci` with `lighthouserc.yml`: for each listed page (only `/` so far; `ui.md` has each new public page add its URL), the median of five runs on Lighthouse's emulated mobile phone with simulated 4G and CPU throttling must meet the `.claude/rules/ui.md` budgets (LCP 2,500 ms, TBT 200 ms, CLS 0.1, and scripts under 170 KB, so at most 169,999 bytes transferred, headers included; lhci's limits are inclusive); reports are kept as a 14-day CI artifact and never sent to Lighthouse's public storage. End-to-end tests run against the local build until Vercel is connected (P0-02); `.github/workflows/e2e-preview.yml` then runs the same suite on every successful non-production deployment that `vercel[bot]` reports through `deployment_status`, but only for a commit that is already on a branch of this repository, with no npm cache, passing the optional `VERCEL_AUTOMATION_BYPASS_SECRET` Actions secret as Vercel's `x-vercel-protection-bypass` header with traces off and no uploaded report. Vercel's Git Fork Protection stays on, and no fork's deployment is authorized while that secret exists. Hardening: every action pinned to a full commit SHA with its version in a comment (`actions/checkout` v7.0.1, `actions/setup-node` v7.2.0, `actions/upload-artifact` v7.0.2), each SHA checked against its tag with `git ls-remote`; `permissions: contents: read`; `persist-credentials: false`; `npm ci --ignore-scripts`; runners pinned to `ubuntu-24.04`; never `pull_request_target`; event data reaches scripts only through `env`; superseded pull request runs are cancelled, while every other run gets a concurrency group of its own, so no push to the main branch is cancelled while it waits; every job has a timeout.
- Options considered: one task including branch protection (branch protection and rulesets return 403 on a private repository on GitHub Free); GitHub secret scanning, push protection, `actions/dependency-review-action` and CodeQL code scanning (need paid GitHub Secret Protection or Code Security on a private repository); `gitleaks/gitleaks-action` (not MIT-licensed, and needs a license key once the repository moves to an organization in P0-02); TruffleHog; running `@lhci/cli` through unpinned `npx`; `treosh/lighthouse-ci-action` (another third-party action with access to the job); Lighthouse's temporary public storage; three Lighthouse runs (single runs of the unchanged app reached 196 ms of TBT locally and 478 ms in review, enough to tip a median of three); a 170 KiB (174,080-byte) script budget (looser than `ui.md`'s 170 KB); limits such as 199 ms (they would fail values under the budget); a concurrency group on the preview job (Vercel puts the commit SHA, not the branch, in a deployment's ref, so superseded previews can't be grouped); a GitHub Environment for the bypass secret (on a private repository, required reviewers need GitHub Enterprise, and deployment-branch rules match `GITHUB_REF`, which Vercel's deployments leave empty); moving the runtime to Node 26 now (a stack change for the owner); Vercel's newer `repository_dispatch` events instead of `deployment_status`; `npm audit signatures` (couldn't be verified where this was built, because the Sigstore host was blocked); tags such as `@v7` instead of commit SHAs.
- Why: a private repository on GitHub Free can run Actions but can't block merges, so CI ships now and merge blocking follows the plan upgrade. gitleaks and `npm audit` cover the secret and dependency scanning that `docs/PLAN.md` asks for at no cost and with no third-party action. A tag can be moved to different code, a commit SHA can't, and a checksum recorded in the workflow catches a replaced release file. A dev dependency gets the lockfile's integrity hashes and Renovate's updates (P0-07); `npx` would fetch whatever the registry serves. Lighthouse's variability guide finds the median of five runs twice as stable as a single run, and TBT on a shared runner is noisy. Testing the local production build now keeps the suite running before any Vercel account exists, and the preview job starts by itself once Vercel is connected. A `deployment_status` run gets the repository's secrets and runs the deployed commit's code, which for a fork's pull request authorized on Vercel is the fork's code; the branch check refuses that, but a fork can edit the workflow file too, so Vercel's fork protection is the control that counts. Node 26.14.0 passed install, typecheck, lint, format check, unit tests, build and the e2e suite where this was built, so D-020's check now runs in CI instead of being dropped.
- Revisit when: before P0-06a is ticked (re-run the `lighthouse` job a few times on its pull request and read TBT and `benchmarkIndex` in the reports; if the median sits near 200 ms or `benchmarkIndex` is outside Lighthouse's high-end desktop range, calibrate `throttling.cpuSlowdownMultiplier` as Lighthouse's throttling guide describes, instead of loosening a budget); the owner upgrades the GitHub plan (P0-06b: make `quality`, `e2e`, `lighthouse` and `security` required; requiring code-owner review needs a second person who can approve, because authors can't approve their own pull requests); `node-26` passes in CI (D-020's trigger is met: moving `.nvmrc`, `engines` and `@types/node` to 26 is a stack change for the owner to approve in its own pull request, which then drops this job); Vercel is connected (P0-02: confirm the first preview runs `e2e-preview`, which is skipped unless the status comes from `vercel[bot]` and its environment isn't production, and add `VERCEL_AUTOMATION_BYPASS_SECRET` if Deployment Protection is on); the repository goes public or moves to GitHub Enterprise (put the bypass secret in a GitHub Environment with required reviewers); a page starts loading other origins (Stripe, Sentry, PostHog: send the bypass header only to the deployment's origin through a shared Playwright fixture, because `extraHTTPHeaders` goes with every request); a dependency needs an install script (drop `--ignore-scripts` for it after review); gitleaks is updated (change its version and SHA-256 together); paid GitHub security features become available.
- Replaces: none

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
