---
paths:
  - "src/server/payments/**/*"
  - "src/app/api/webhooks/**/*"
  - "src/app/**/checkout/**/*"
---

# Payments rules

- Money is an integer in minor units (`_cents`, `bigint`) plus a currency code. Never floats.
- Never trust prices, totals or entitlements sent by the browser. The server recomputes them from the database at checkout.
- Every money movement writes balanced rows to the append-only ledger in `src/server/payments`. Nothing else moves money.
- Charges use separate charges and transfers (D-003): one platform charge per cart; each seller's share is a separate transfer linked to the charge (`source_transaction`), created after the refund window.
- The platform is liable for tax and calculates it with Stripe Tax. No `on_behalf_of`.
- Seller accounts use Stripe's Accounts v2 API with Account Links (D-001).
- Stripe webhooks: verify the signature, store the event id, skip duplicates, and fetch the latest object instead of trusting event order.
- Every `POST` that creates a charge, transfer or refund sends an idempotency key to Stripe.
- Pin the Stripe API version in code; upgrades are their own task (P11-11).
- Subscription and renewal logic is tested with Stripe test clocks.
- Money tests always include failure cases: declined cards, partial refunds, refunds after transfer, disputes.
