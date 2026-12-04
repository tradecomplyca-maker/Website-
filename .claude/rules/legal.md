# Digital Content Marketplace — Legal & Safety Checklist

US-based multi-seller marketplace for legal digital goods (1000+ categories), 10% platform commission, global sales.
**Safety and legal compliance come first. Apply this checklist at EVERY build step.** Not legal advice — lawyer reviews before launch.

## Off-site prerequisites (owner)
- [ ] LLC formed
- [ ] DMCA designated agent registered (copyright.gov)
- [ ] Insurance: tech E&O + media liability
- [ ] Lawyer review: Terms, Seller Agreement, banned-category list

## Platform rules (built into code)
1. **Payments:** Stripe Connect — seller KYC, payouts, 1099-K, 10% platform fee. Platform never holds card data; each seller's share stays in Stripe until the refund window ends (D-018).
2. **Tax:** Stripe Tax — US marketplace-facilitator sales tax + international VAT/GST.
3. **Global:** OFAC sanctioned-country blocking; EU DSA / UK OSA notice-and-action + trader traceability.
4. **Categories:** every category tagged `allowed` / `review` / `banned`. Banned: weapon files (export-controlled), pirated software, hacking/malware tools, anything on Stripe's prohibited list. High-risk (adult, financial, medical) off until approved.
5. **IP:** seller ownership attestation on upload; malware scan on all files; DMCA takedown form; repeat-infringer (3-strike) policy.
6. **Users:** sellers 18+; no users under 13 (COPPA); data export/delete (CCPA/GDPR).
7. **Fraud/disputes:** license acceptance checkbox at checkout; logged download + acceptance records; Stripe Radar.
8. **Security:** HTTPS, hashed passwords, rate limiting, signed expiring download links, least-privilege access.
9. **Accessibility:** WCAG 2.1 AA (ADA).
10. **Legal pages:** Terms, Privacy, Refund (refunds within 14 days only when an item is broken or not as described, stated clearly at checkout; D-017), Cookie, Seller Agreement, License terms, Prohibited Content, DMCA.

## Build order (legal check each step)
1. Structure & accounts (roles, age gate)
2. Seller onboarding (Stripe Connect)
3. Product upload & categories
4. Checkout & secure downloads
5. Moderation & takedowns
6. Legal pages
7. Global rollout

## Per-step review gate
Before finishing any step confirm: no stored card data · no unscreened uploads · no banned-category bypass · privacy/data minimized · records logged · accessible · secure by default.
