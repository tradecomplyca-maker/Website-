# Build tasks

The complete, ordered build list for AI Market. `docs/PLAN.md` explains why; this file says what to build, in what order, and how to know it's done.

## How Claude uses this file

1. Take the first unchecked task whose `needs` are all checked.
2. Tasks marked **[YOU]** need the owner: accounts, money, legal text or decisions. Stop and ask. Never fake, stub or skip them.
3. One task per branch and pull request. Follow `CLAUDE.md`: standards, security rules, definition of done.
4. When merged, check the box and add the pull request number: `- [x] P1-03 ... (#42)`.
5. If a task is too big for one pull request, split it here first into lettered sub-tasks (`P1-03a`, `P1-03b`) and get them approved.
6. Record every decision in `docs/DECISIONS.md`.
7. "Launch" means every task in P0 to P12 is checked. P13 and P14 come after launch.

Format: `ID` task · **needs:** task IDs · **done when:** the check that proves it.

## P0 Foundations

- [ ] P0-01 **[YOU]** Pick the name; run a trademark search; buy the main domain and a separate download domain at Cloudflare Registrar with auto-renew and registrar lock on (D-007).
- [ ] P0-02 **[YOU]** Create accounts with 2FA, owned by a company email address with at least two admins where the service allows: GitHub organization, Vercel Pro, Supabase Pro (dev and prod projects), Stripe, Cloudflare (DNS, R2, Workers, Turnstile), Render, Upstash, Resend, PostHog, Sentry, Better Stack, a password manager.
- [ ] P0-03 **[YOU]** Register the company (LLC or C-corp), tax ID and bank account; get insurance quotes for tech errors and omissions, media liability, general liability and cyber; book a tax adviser and a lawyer.
- [ ] P0-04 **[YOU]** Confirm or change every decision marked **Confirm** in `docs/DECISIONS.md` (D-003 with the tax adviser) · **done when:** each is marked confirmed or replaced by a new entry.
- [x] P0-05 Create the repo: Next.js 16 App Router, TypeScript strict, ESLint, Prettier, Vitest, Playwright, the npm scripts in `CLAUDE.md` · **done when:** every script passes on the empty app. (#4)
- [ ] P0-06 CI on GitHub Actions, split in two because merge blocking on a private repository needs a paid GitHub plan (owner's choice, 2026-12-04):
  - [x] P0-06a CI workflow on every pull request and push to the main branch: typecheck, lint, format check, unit tests, end-to-end tests (against a local production build now; against the Vercel preview once P0-02 connects it), dependency and secret scanning, Lighthouse CI; `CODEOWNERS` · **needs:** P0-05 · **done when:** the workflow runs green on its own pull request, and a deliberately failing test turns it red. (#5)
  - [ ] P0-06b **[YOU]** Upgrade to GitHub Pro or a Team organization (P0-02), then Claude adds branch protection on the main branch (`claude/nice-planck-rqtgp6`) with P0-06a's checks required · **needs:** P0-06a · **done when:** a pull request with a failing test cannot merge.
- [ ] P0-07 Automated dependency updates (Renovate), grouped weekly, split in two because updates start only after the owner installs the Renovate app (proposed by Claude, approved by the owner 2026-12-04, D-022):
  - [x] P0-07a Renovate config `.github/renovate.json` (weekly groups, 3-day release age including lock file maintenance, owner approval for stack majors and moved action tags, security fixes at once), D-022 and the validator command in `CLAUDE.md` · **needs:** P0-06a · **done when:** `renovate-config-validator --strict` passes on the newest Renovate release that is at least 3 days old · PR #6.
  - [ ] P0-07b **[YOU]** Install the Mend Renovate app on this repository only, and turn on the dependency graph, Dependabot alerts and Dependabot security updates with version updates off (D-022 owner steps); then Claude checks the first run · **needs:** P0-07a · **done when:** the Dependency Dashboard issue exists and the first weekend run opens grouped pull requests that pass CI.
- [ ] P0-08 Environments: local (`supabase start`), a preview database branch per pull request, staging, production (Supabase Pro in US East, Vercel functions in `iad1`, per D-005 and D-006); `.env.example`; seed fixtures with fake users and listings for local work · **needs:** P0-02, P0-05 · **done when:** `supabase db reset` gives a working local site with sample data.
- [ ] P0-09 Sentry in the browser, the server and the workers, with source maps and release tags, split in three because the scan workers and the download Worker don't exist yet and the Sentry account comes with P0-02 (proposed by Claude, pending the owner's approval, D-025):
  - [x] P0-09a Sentry for the Next.js app (browser, Node.js server and edge runtimes) behind `src/server/monitoring`: off with no DSN, a scrubber for personal data and secrets, the same-origin `/api/monitoring` tunnel, release and environment tags, source maps uploaded only when the upload credentials are set and never served · **needs:** P0-05 · **done when:** the end-to-end test sends a browser error and a server error to a local Sentry-compatible receiver, each tagged with the release and environment and carrying no personal data; no source map is reachable from the site; and the Lighthouse budgets still pass · PR #10.
  - [ ] P0-09b Sentry in the scan workers (`workers/`) and the download Worker (`edge/download`), with the same scrubber, release and environment tags, and source maps · **needs:** P0-09a, P3-03, P5-02 · **done when:** a forced error in each reaches a local Sentry-compatible receiver with the release and environment and no personal data, tokens or file contents, and the scanner's Sentry traffic goes through its outbound allowlist (`.claude/rules/workers.md`).
  - [ ] P0-09c **[YOU]** Set `NEXT_PUBLIC_SENTRY_DSN` (production and preview), and `SENTRY_AUTH_TOKEN` (an organization token), `SENTRY_ORG` and `SENTRY_PROJECT` (builds only) in Vercel, and in the Sentry project turn on "Prevent Storing of IP Addresses", the default data scrubbers, spike protection and a rate limit on the DSN, with data retention matching the Privacy page (D-025 owner steps); then Claude checks the first preview · **needs:** P0-02, P0-09a · **done when:** the preview's build log shows the source maps uploaded and the release created with the commit, a test error from the preview appears in Sentry with that release, `preview` and scrubbed values, and the end-to-end run against the preview passes the source map check.
- [x] P0-10 Security headers and a nonce-based Content Security Policy; `/.well-known/security.txt` · **needs:** P0-05, P0-06a · **done when:** a header-scanner check in CI passes. (#7)
- [x] P0-11 Design tokens (colors, type scale, spacing, radii, breakpoints and the z-index scale from `docs/UI.md`), light and dark themes, self-hosted fonts, logical CSS properties, and the dev-only `/dev/ui` gallery · **needs:** P0-05 · PR #8.
- [x] P0-12 UI primitives from `docs/UI.md`, each declaring its layer with `data-layout` (D-026), built on React Aria (`react-aria-components`) where it adds behavior and styled only with our tokens; split in four by the owner (2026-12-04, D-027). Each sub-task is done when its components are in `/dev/ui` in both themes and pass axe (WCAG 2.1 and 2.2 A and AA), keyboard and layout-safety tests at all six widths under `npm run test:e2e:dev-ui`, the second Playwright config that runs `/dev/ui` under `next dev` with the six projects and `expectLayoutSafe()` (D-026); done in PRs #11 to #14:
  - [x] P0-12a Button, IconButton, Link, Card, Badge, Avatar, Breadcrumbs, Banner, EmptyState, Skeleton, Spinner, ProgressBar; the second Playwright config, its npm script and its step in CI's `e2e` job · **needs:** P0-11, P0-18 · **done when:** each is in `/dev/ui` with every variant and state in both themes; the dev-ui suite passes axe, layout (also with the pseudo-locale), Tab order with a visible focus ring on every control, Enter and Space pressing a button, a loading button ignoring repeat presses, and 44 px buttons on touch screens at all six widths; each check is shown to fail on a deliberately broken component. These are in-flow components, so none declares a `data-layout` layer · PR #11.
  - [x] P0-12b Input, Textarea, Select, Combobox, Checkbox, Radio, Switch, Slider, FileUpload, FormField · **needs:** P0-12a · **done when:** each is in `/dev/ui` with its empty, filled, disabled, read-only and error states in both themes and passes the dev-ui suite at all six widths; each field has a visible label, its hint and error are tied to it with `aria-describedby`, an error moves focus to the first invalid field on submit, and the keyboard operates every control (arrow keys in Radio, Select, Combobox and Slider) · PR #12.
  - [x] P0-12c Dialog, Sheet, Popover, Tooltip, DropdownMenu, Toast · **needs:** P0-12a · **done when:** each is in `/dev/ui` open and closed in both themes and passes the dev-ui suite at all six widths; Dialog and Sheet carry `data-layout="dialog"` and Toast `data-layout="toast"`; focus moves in on open, is trapped while modal, Escape closes and focus returns to the trigger; the layout check's dialog and toast rules pass with each open. · PR #13.
  - [x] P0-12d Tabs, Accordion, Table, Stepper, CodeBlock · **needs:** P0-12a · **done when:** each is in `/dev/ui` in both themes and passes the dev-ui suite at all six widths; arrow keys move between tabs, Enter and Space toggle an accordion section, a wide Table and a long CodeBlock scroll sideways inside a focusable `data-layout="scroller"` region instead of widening the page, and the Stepper names the current step to screen readers. · PR #14.
- [x] P0-18 Responsive test harness: Playwright projects at 320, 375, 768, 1024, 1280 and 1920 px; a shared check that fails on horizontal overflow and on overlap between the header, sticky bars, dialogs and page content; stress-content fixtures (60-character names, 0 and 10,000 reviews, $0 and $99,999.99); a pseudo-locale that makes strings about 35% longer; a screenshot matrix (375, 768, 1280 px, light and dark) attached to each pull request · **needs:** P0-06a, P0-11 · **done when:** a deliberately overflowing test element fails CI at 320 px. · PR #9.
- [x] P0-13 Translations: next-intl, `[locale]` routing in `proxy.ts`, `en.json`, right-to-left layout support; register the `en-XA` pseudo-locale with messages from `pseudoLocalizeMessages()` of `en.json` (`src/lib/pseudo-locale.ts`, D-026) in test and preview builds only, never in production, the sitemap, `hreflang` or the language picker, and point the pseudo-locale layout test at its pages · **needs:** P0-05. · PR #15.
- [x] P0-14 Header, footer, 404 and 500 pages, cookie banner that stores each consent choice · **needs:** P0-12a, P0-12c, P0-13 · PR #16.
- [ ] P0-14b Server-side record of each consent choice (version, categories, time, pseudonymous id), kept as proof of consent (GDPR Art. 7(1)); the cookie from P0-14 stays the source the site reads · **needs:** P0-14, P1-01 · **done when:** a pgTAP test proves one user can't read another's consent records, and a unit test proves every `saveConsent` call writes a record.
- [ ] P0-15 Email sending through Resend behind `src/server/email`, React Email templates in `src/emails`, marketing on a separate subdomain (D-012) · **needs:** P0-02.
- [ ] P0-16 **[YOU]** Add SPF, DKIM and DMARC DNS records for the email domain · **needs:** P0-15 · **done when:** a test email passes all three checks.
- [ ] P0-17 Scheduled jobs: Supabase Cron calling signed `/api/internal/cron/*` endpoints, a registry of jobs, a run log, and an alert when a job fails or doesn't run · **needs:** P0-08, P0-09a · **done when:** a test job runs on schedule locally and a forced failure raises an alert.

## P1 Data and accounts

- [ ] P1-01 Base migration: `profiles`, roles, `updated_at` trigger, append-only `audit_log`, `feature_flags`, all with row-level security · **needs:** P0-08 · **done when:** pgTAP tests (`supabase test db`) prove users can't read or change others' private rows.
- [ ] P1-02 `categories` table (parent and child rows, slugs, translations, and a `status` of `allowed`, `review` or `banned` per `.claude/rules/legal.md`; finance, health, web3 and trading start as `review`) and a seed script that reads `docs/CATEGORIES.md` · **needs:** P1-01 · **done when:** 41 departments and 1,187 subcategories load.
- [ ] P1-03 Listing tables: `listings`, `listing_versions`, listing types, manifests (JSON checked by a zod schema per type), category attributes (JSON checked by a schema per category) · **needs:** P1-02.
- [ ] P1-04 Generated database types and a typed query layer in `src/server/db` · **needs:** P1-03.
- [ ] P1-05 Sign-in with Supabase Auth through `@supabase/ssr`: email link, GitHub, Google, passkeys; HttpOnly, Secure and SameSite cookies; Turnstile on sign-up · **needs:** P1-01, P1-06.
- [ ] P1-06 **[YOU]** Create the GitHub OAuth app and the Google OAuth client; finish Google's app verification.
- [ ] P1-07 Account pages: profile, security (2FA, passkeys, sessions, sign out everywhere, login history), notification settings, privacy (export my data, delete my account) · **needs:** P1-05.
- [ ] P1-08 Account linking (GitHub and email as one person) and account recovery with rate limits and alert emails · **needs:** P1-05.
- [ ] P1-09 Roles and a permission helper (buyer, seller, company admin, reviewer, support, finance, admin), checked on the server in every action · **needs:** P1-01 · **done when:** permission tests cover every role.
- [ ] P1-10 Records of which version of the terms and seller agreement each user accepted; ask again when they change · **needs:** P1-05.
- [ ] P1-11 Age rules: sellers confirm they're 18 or older; no accounts under 13 · **needs:** P1-05.
- [ ] P1-12 Rate limiting for server actions and the API, per user and per IP, with Upstash Redis behind `src/server/ratelimit` (D-011) · **needs:** P0-04.
- [x] P1-13 Field encryption (D-019): server-only helper in `src/server/crypto` using Node's built-in AES-256-GCM (no new dependency): random 96-bit nonce per value, the table, column and row id bound as associated data so a value can't be copied to another row, a key-id prefix for rotation, keys only from `FIELD_ENCRYPTION_KEYS`; an HMAC-SHA-256 blind index (separate key) for the few encrypted fields that must be searchable; a queued re-encrypt job for key rotation. Every later task that adds a sensitive column uses it (seller legal name, address, phone, date of birth, tax IDs and DAC7 fields, stored OAuth and GitHub App tokens, outbound webhook secrets). Passwords and API keys are hashed, never encrypted · **needs:** P0-05 · **done when:** unit tests prove round trip, and that a changed nonce, ciphertext, tag, key or associated data fails; rotation re-encrypts old values; the module can't be imported from client code; decrypted values never reach logs, Sentry or analytics · PR #17.

## P2 Sellers and listings

- [ ] P2-01 Stripe Connect onboarding with the Accounts v2 API and Account Links, status synced from webhooks, handling for restricted accounts; sellers can only pick countries Stripe supports for transfers from this platform's country (D-003) · **needs:** P4-01, P4-02.
- [ ] P2-02 Seller tax details (W-9, W-8BEN, VAT number) and the fields DAC7 reporting needs, stored encrypted (P1-13) · **needs:** P2-01, P1-13.
- [ ] P2-03 Seller levels (New, Verified, Top) with limits on upload size, listing count and payout holds · **needs:** P1-09.
- [ ] P2-04 Ownership checks: GitHub repos through a GitHub App install, endpoint domains through a DNS TXT record, npm and PyPI packages through registry metadata · **needs:** P1-05 · **done when:** a listing can't claim a repo, domain or package the seller doesn't control.
- [ ] P2-05 Listing wizard (6 steps from `docs/UI.md`) with autosaved drafts, a preview, and a required seller attestation that they own or have the right to sell the content · **needs:** P1-03, P0-12a, P0-12b, P0-12d.
- [ ] P2-06 Manifest editor and validator per listing type, with the plain-language permission preview buyers will see · **needs:** P2-05.
- [ ] P2-07 Category attribute forms generated from each category's schema · **needs:** P2-05.
- [ ] P2-08 GitHub import that fills the listing (README, license, languages), with outbound requests limited to GitHub · **needs:** P2-04.
- [ ] P2-09 Media upload: resize images into fixed variants in the R2 `media` bucket, strip EXIF data, check for explicit images, embed videos · **needs:** P3-01, P7-09.
- [ ] P2-10 Pricing and licenses: free, one-time, subscription, usage; license templates; how long updates are included (for example 12 months) · **needs:** P2-05, P4-02.
- [ ] P2-11 Versions: publish a new version with a changelog, schedule a release, deprecate or archive a listing · **needs:** P3-06.
- [ ] P2-12 Seller dashboard (last 30 days, needs your action, listings table, payout summary) · **needs:** P4-06.
- [ ] P2-13 Seller storefront page and Follow button · **needs:** P2-05.
- [ ] P2-14 Seller help docs as MDX in `/help`: guidelines, manifest reference, scanning, fee calculator, delivery guides · **needs:** P2-06.
- [ ] P2-15 Vacation mode and seller account closure rules (keep delivering or refund active subscriptions) · **needs:** P4-07.

## P3 Upload and scan pipeline

- [ ] P3-01 R2 buckets `quarantine`, `delivery`, `media` and `backups` behind `src/server/storage`; presigned multipart upload URLs with size and type limits; file type checked by content, not extension (D-008) · **needs:** P1-01.
- [ ] P3-02 Scan job queue (pgmq): enqueue on submit, fair share and quotas per seller, dead-letter queue with alerts · **needs:** P1-01.
- [ ] P3-03 Scan worker (Docker) as a Render background worker (D-009): pulls jobs, health checks, scales by worker count, uses a scoped R2 token (read `quarantine`, write `delivery`), posts signed results to `/api/internal/scan-results`, holds no Supabase secret key · **needs:** P3-02, P0-04.
- [ ] P3-04 Archive safety: limits on total size, expansion ratio and file count; reject path traversal and symlinks · **needs:** P3-03 · **done when:** zip-bomb and zip-slip test files are rejected.
- [ ] P3-05 Scanner rules v1: manifest, permission risk score, hidden instructions and invisible Unicode, secrets, endpoint checks (HTTPS, private IPs, DNS re-resolution) · **needs:** P3-03 · **done when:** each rule has passing and failing unit tests.
- [ ] P3-06 Decision engine: risk score to approve, review or reject; first-listing rule; findings saved; files move from quarantine to delivery only after a pass · **needs:** P3-05.
- [ ] P3-07 Dependency scan (OSV) and SBOM generation (CycloneDX) for code listings · **needs:** P3-05.
- [ ] P3-08 Malware scan (ClamAV) with daily signature updates · **needs:** P3-03.
- [ ] P3-09 Static analysis (Semgrep), license scan, and duplicate detection by file hash and code similarity across sellers · **needs:** P3-03.
- [ ] P3-10 Scan results page for sellers: each finding with how to fix it, and resubmit · **needs:** P3-06.
- [ ] P3-11 Re-scan triggers: every new version, daily dependency checks on live listings, recent files when malware signatures update · **needs:** P3-07, P3-08, P0-17.
- [ ] P3-12 Kill switch: pull a listing, revoke downloads, alert buyers, write audit rows · **needs:** P3-06, P5-01, P8-01 · **done when:** an end-to-end test pulls a listing and every owner gets an alert within the test run.
- [ ] P3-13 Scan cost controls: reuse results by file hash; CPU, memory and time caps per scan · **needs:** P3-06.

## P4 Payments and ledger

- [ ] P4-01 **[YOU]** Stripe setup: Connect platform profile, branding, card statement name, Radar rules, tax registrations as advised.
- [ ] P4-02 Stripe client and webhook endpoint: signature check, event store table, idempotent handlers, out-of-order events handled by fetching the latest object · **needs:** P4-01, P1-01 · **done when:** replaying the same event twice changes nothing.
- [ ] P4-03 Double-entry, append-only ledger (buyer payments, seller balances, market fees, refunds, reserves) · **needs:** P1-01 · **done when:** tests prove every transaction balances to zero.
- [ ] P4-04 Cart saved per user; buyers sign in before paying (an email link is enough) so purchases land in their library; checkout with separate charges and transfers (D-003); server recomputes every price and total; idempotent order creation; tax; EU instant-delivery consent; a license acceptance checkbox that records which license version was accepted; Turnstile · **needs:** P4-02, P4-03, P5-01 · **done when:** a tampered price from the browser is rejected in a test.
- [ ] P4-05 Subscriptions: start, renew, one-click cancel, price changes that keep existing subscribers' price, renewal reminders · **needs:** P4-04, P0-17 · **done when:** renewals, failed payments and cancellations pass tests using Stripe test clocks.
- [ ] P4-06 Transfers and payouts: each seller's share transferred separately and linked to its charge, created after the refund window; weekly payouts; holds for new sellers; reserves for high-risk categories, minimum payout, failed-payout handling · **needs:** P4-03, P2-01, P0-17.
- [ ] P4-07 Refunds within 14 days when an item is broken or not as described (D-017): buyer request with a reason, seller response window, automatic access removal, recovering negative seller balances · **needs:** P4-04, P5-01.
- [ ] P4-08 Chargebacks: evidence sent automatically from delivery logs, fees assigned per the seller agreement, dispute-rate alerts · **needs:** P4-02, P5-02.
- [ ] P4-09 Nightly reconciliation of the ledger against Stripe, with an alert on any mismatch · **needs:** P4-03, P0-17.
- [ ] P4-10 Receipts and invoices as PDFs; business VAT number capture and validation, with reverse charge where it applies · **needs:** P4-04.
- [ ] P4-11 Coupons, promotion codes and single-seller bundles · **needs:** P4-04.
- [ ] P4-12 Gift purchases, and team purchases with seat assignment · **needs:** P4-04.
- [ ] P4-13 Seller statements, sales CSV export, yearly tax summaries, and DAC7 and 1099-K data exports · **needs:** P4-06.
- [ ] P4-14 Fraud rules: buyer and seller sharing a device, card or IP; purchase speed limits; first-purchase limits; Radar rules kept in sync · **needs:** P4-04.

## P5 Delivery and licensing

- [ ] P5-01 Entitlements: one table for who owns which version, license, seats and update period; the only place access is granted or revoked · **needs:** P1-03.
- [ ] P5-02 Download Worker in `edge/download` on Cloudflare (D-008): checks a short-lived token signed with `DOWNLOAD_TOKEN_SECRET`, streams the file from the R2 `delivery` bucket with range requests, enforces re-download limits, writes the download log · **needs:** P5-01, P3-01, P0-04 · **done when:** expired, tampered and reused tokens are rejected in tests, and buyers never see a storage URL.
- [ ] P5-03 License keys: signed keys with a checksum, activation records, revocation, and the public license-check endpoint · **needs:** P5-01.
- [ ] P5-04 Private repo access through the GitHub App: invite on purchase, remove on refund or when a subscription ends · **needs:** P5-01, P2-04.
- [ ] P5-05 Services: orders with milestones, deliveries, acceptance, automatic acceptance after 7 days · **needs:** P4-04.
- [ ] P5-06 Update delivery: notify owners of new versions; access follows each license's update period · **needs:** P5-01, P8-01.
- [ ] P5-07 Buyer library and order detail pages · **needs:** P5-02, P5-03, P5-08.
- [ ] P5-08 Access keys for hosted listings (APIs, agents, MCP servers): one key per buyer per listing, revoked with the entitlement; sellers verify keys through the license-check endpoint or receive issue and revoke webhooks · **needs:** P5-03.

## P6 Buyer experience

- [ ] P6-01 Home page from `docs/UI.md`, with live trust counts · **needs:** P0-14, P1-03.
- [ ] P6-02 Search: Postgres full-text, filters, sort, cursor pagination, spelling suggestions (pg_trgm), and a log of searches with no results · **needs:** P1-03 · **done when:** search answers in under 300 ms on seed data.
- [ ] P6-03 Department and subcategory pages · **needs:** P6-02.
- [ ] P6-04 Listing page with the security report, permissions, versions, reviews, questions and related listings · **needs:** P1-03, P3-06.
- [ ] P6-05 Compare page · **needs:** P6-04.
- [ ] P6-06 Reviews from verified buyers only, with edit, delete and seller replies, plus fake-review signals · **needs:** P5-01, P7-09.
- [ ] P6-07 Listing questions and answers · **needs:** P6-04, P7-09.
- [ ] P6-08 Wishlist, follows and price-drop alerts · **needs:** P6-04, P8-01.
- [ ] P6-09 Messages: threads tied to orders, link checks, blocking off-market payment requests, rate limits, report button · **needs:** P5-01, P7-09.
- [ ] P6-10 Report a listing: reason and evidence, an acknowledgment to the reporter, and an outcome notice · **needs:** P6-04, P8-01.
- [ ] P6-11 Command palette (Ctrl or Cmd+K) · **needs:** P6-02.
- [ ] P6-12 Ranking v1 from the plan, plus the public "How ranking works" page · **needs:** P6-02.
- [ ] P6-13 First-visit hints and empty states for buyers · **needs:** P6-01.

## P7 Trust, safety and admin

- [ ] P7-01 Admin area: server-checked roles, 2FA required · **needs:** P1-09.
- [ ] P7-02 Review queue: findings, manifest, diff from the previous version, seller history; approve, request changes or reject, with a required reason · **needs:** P3-06, P7-01.
- [ ] P7-03 Abuse queue: reports, DMCA notices, failed re-scans; takedowns with a written statement of reasons · **needs:** P6-10, P7-01.
- [ ] P7-04 Appeals: a different reviewer decides, one senior second look, outcome logged · **needs:** P7-03.
- [ ] P7-05 Refund disputes console · **needs:** P4-07, P7-01.
- [ ] P7-06 Users and sellers console: search users, orders and listings; warn, limit payouts, suspend, ban; "view as user" with a visible banner and an audit row · **needs:** P7-01.
- [ ] P7-07 Two-person approval for high-risk admin actions: payout-detail overrides, bans of top sellers, ledger adjustments · **needs:** P7-06.
- [ ] P7-08 Categories admin: add, rename, merge, translate · **needs:** P1-02, P7-01.
- [ ] P7-09 Content filters: explicit-image check, profanity and hate filter, keyword stuffing, duplicate listings, trademarks in titles · **needs:** P1-03.
- [ ] P7-10 DMCA page and takedown form, with a three-strike repeat-infringer policy · **needs:** P7-03, P7-11.
- [ ] P7-11 **[YOU]** Register the DMCA agent with the US Copyright Office.
- [ ] P7-12 Transparency report data export (takedowns, appeals, outcomes) · **needs:** P7-04.
- [ ] P7-13 Sanctions screening at sign-up and payout · **needs:** P1-05, P2-01.
- [ ] P7-14 Admin pages for the ledger and payouts (read-only; adjustments only through P7-07), the audit log, and feature flags · **needs:** P7-01, P4-03.

## P8 Notifications and email

- [ ] P8-01 Notification service: events to channels per the plan's notifications table, user preferences, digests · **needs:** P1-07.
- [ ] P8-02 Email templates for every transactional event, translated, with plain-text versions · **needs:** P8-01, P0-15.
- [ ] P8-03 Marketing consent and one-click unsubscribe (`List-Unsubscribe` header) · **needs:** P8-01.
- [ ] P8-04 In-app notification center · **needs:** P8-01.
- [ ] P8-05 Abandoned-cart email, sent only with marketing consent · **needs:** P8-03, P4-04.

## P9 Public API and webhooks

- [ ] P9-01 OpenAPI spec for `/api/v1`, generated docs page, TypeScript SDK · **needs:** P5-03.
- [ ] P9-02 API keys: scoped, stored as hashes, `ak_test_` and `ak_live_` prefixes, rotation, limits per key · **needs:** P1-12.
- [ ] P9-03 Listings API to create listings and publish versions from code · **needs:** P9-02, P2-11.
- [ ] P9-04 Outgoing webhooks: signed, retried with backoff, delivery log with a replay button; seller URLs checked against private networks with DNS re-resolution · **needs:** P9-02.
- [ ] P9-05 GitHub Action that publishes a new version through the Listings API · **needs:** P9-03.
- [ ] P9-06 API sandbox mode with test data · **needs:** P9-02.

## P10 Quality

- [ ] P10-01 SEO: metadata per page, canonical links, hreflang, structured data, `sitemap.xml` from the database, `robots.txt`, 301 redirects on slug changes, and `noindex` on department and subcategory pages with fewer than 3 live listings · **needs:** P6-04.
- [ ] P10-02 Link-preview images generated per listing · **needs:** P6-04.
- [ ] P10-03 Performance: image pipeline, data caching with revalidation (pages render per request for the Content Security Policy nonce, D-023) · **needs:** P6-04 · **done when:** Lighthouse budgets in `CLAUDE.md` pass on all public pages.
- [ ] P10-04 Accessibility to WCAG 2.2 AA: axe tests on key pages, a keyboard-only pass, screen-reader spot checks, accessibility statement · **needs:** P6-04.
- [ ] P10-05 Visual regression tests for every key page at 375, 768 and 1280 px in light and dark mode, plus a final sweep that every page passes the P0-18 checks · **needs:** P10-04, P0-18.
- [ ] P10-06 Load tests (k6) for search and checkout · **needs:** P4-04, P6-02.
- [x] P10-07 Analytics with PostHog behind `src/server/analytics` (D-013): events from `docs/EVENTS.md`, bot filtering, consent-aware · **needs:** P0-14 · PR #18.
- [ ] P10-08 KPI dashboard for admins · **needs:** P10-07, P4-03.
- [ ] P10-09 Real-user speed monitoring in production through Sentry (Core Web Vitals, including Interaction to Next Paint) with an alert when a budget is missed · **needs:** P0-09a, P0-09c.

## P11 Operations, security and compliance

- [ ] P11-01 Production database: point-in-time recovery, connection pooling, slow-query monitoring (`pg_stat_statements`), and a nightly encrypted `pg_dump` to the R2 `backups` bucket kept 30 days (D-015) · **needs:** P0-08.
- [ ] P11-02 Log drains from Vercel and Render, retention rules, Better Stack alerts that reach the on-call phone · **needs:** P0-09a, P0-09b.
- [ ] P11-03 Better Stack status page and uptime checks for checkout, the download Worker and the license API (D-014) · **needs:** P5-03.
- [ ] P11-04 Cost alerts and spend caps for Vercel, Supabase, Cloudflare, Render, Upstash and AI APIs · **needs:** P0-02.
- [ ] P11-05 Secrets rotation schedule and least-privilege keys · **needs:** P0-08.
- [ ] P11-06 Incident runbook and breach response plan; `support@`, `abuse@` and `security@` addresses · **needs:** P11-02.
- [x] P11-07 Vulnerability disclosure policy page linked from `security.txt` · **needs:** P0-10. (#23)
- [ ] P11-08 Data map (records of processing), public subprocessor list, retention job that deletes expired data · **needs:** P1-07, P0-17.
- [ ] P11-09 Recovery targets (at most 15 minutes of data lost, service back within 4 hours) and a quarterly restore drill · **needs:** P11-01 · **done when:** a restore into staging is documented.
- [ ] P11-10 **[YOU]** Hire an outside penetration test before launch; Claude fixes the findings · **needs:** P4-04, P5-07, P7-02.
- [ ] P11-11 Upgrade calendar: a yearly Stripe API version upgrade, Next.js and Node.js major upgrades, and Supabase and library majors, each added here as its own task when due; a quarterly check for a new gitleaks release, which CI downloads by version and SHA-256 and Renovate doesn't update (D-021, D-022) · **needs:** P0-07.

## P12 Content and launch

- [ ] P12-01 **[YOU]** Provide lawyer-reviewed text: terms, seller agreement, privacy, cookies, acceptable use, DMCA, refunds, subprocessors.
- [ ] P12-02 Publish the legal pages as versioned pages that tie into P1-10 acceptance records · **needs:** P12-01, P1-10.
- [ ] P12-03 Help center: buyer FAQ, seller docs, contact form that creates a support ticket · **needs:** P2-14.
- [ ] P12-04 **[YOU]** Choose the help-desk tool; Claude connects it with canned replies · **needs:** P8-02.
- [ ] P12-05 Seed the catalog: import open-source projects whose licenses allow it, credit their authors, and let authors claim their listings · **needs:** P2-08, P3-06.
- [ ] P12-06 Seller recruitment: invite codes and a fee-rules engine (for example 0% for the first 6 months) · **needs:** P4-03.
- [ ] P12-07 Feedback widget and public changelog · **needs:** P0-14.
- [ ] P12-10 Static pages: About, Seller pricing, Trust and security, Contact, Careers, and a blog in MDX · **needs:** P0-14.
- [ ] P12-11 **[YOU]** Real-device check of sign-up, search, listing, checkout, download and the seller wizard on an iPhone (Safari), an Android phone (Chrome), a Windows laptop (Edge or Chrome) and a Mac (Safari); optionally a one-day review by a freelance product designer. Claude fixes what you find · **needs:** P10-05, P5-07, P2-05.
- [ ] P12-08 Go-live: live Stripe keys and webhooks, verified DNS and email, error tracking, backups, status page, and a real purchase and refund · **needs:** every other P0 to P12 task · **done when:** the real purchase and refund complete and reconcile.
- [ ] P12-09 Launch week: daily KPI review and a fix list · **needs:** P12-08.

## P13 Phase 2 (after launch)

- [ ] P13-01 Sandbox runs on E2B behind `src/server/sandbox` (D-010), with network allowlists and a behavior log compared against the manifest.
- [ ] P13-02 Open Phase 2 listing types one at a time; each needs an attribute schema, a scanner profile and a delivery type.
- [ ] P13-03 Coaching bookings: seller availability, time zones, video links, reminders.
- [ ] P13-04 Memberships with gated content.
- [ ] P13-05 Usage-based billing through the metering API.
- [ ] P13-06 Hybrid search with pgvector embeddings, with embedding cost controls.
- [ ] P13-07 AI listing assistant. Treat seller text as data, never instructions; the assistant has no tool access; the seller reviews every output.
- [ ] P13-08 AI review summaries with source links, under the same protections as P13-07.
- [ ] P13-09 One-click install buttons: Claude, Cursor, VS Code, GitHub fork, Vercel deploy.
- [ ] P13-10 Signed builds (Sigstore) and the SBOM viewer.
- [ ] P13-11 Public uptime badges for hosted APIs and agents.
- [ ] P13-12 Regional pricing and offline license activation.
- [ ] P13-13 Live demos and free trials.
- [ ] P13-14 Affiliate program: attribution window, payouts, self-referral checks.
- [ ] P13-15 Seller analytics.
- [ ] P13-16 Company plan: teams, SSO (SAML), approvals, invoices, private catalog.
- [ ] P13-17 First 5 languages, translated legal pages, auto-translated listings with seller edits, local currencies.
- [ ] P13-18 Catalog API, public collections, SEO comparison pages (no thin pages).

## P14 Phase 3

- [ ] P14-01 Company policy engine and SCIM provisioning.
- [ ] P14-02 Agent shopping API and MCP server, with spend limits the person sets.
- [ ] P14-03 Multi-seller bundles with automatic revenue split.
- [ ] P14-04 Seller A/B tests.
- [ ] P14-05 Fraud scoring model and listing trust score.
- [ ] P14-06 Premium audits and an insurance fund pilot.
- [ ] P14-07 Dedicated search engine (Typesense or Meilisearch).
- [ ] P14-08 Domain and business sales through a licensed escrow partner.
- [ ] P14-09 Mobile app, following Apple and Google rules for digital goods.
- [ ] P14-10 SOC 2 report for company buyers.
- [ ] P14-11 Open Phase 3 listing types; scale scanning servers.
