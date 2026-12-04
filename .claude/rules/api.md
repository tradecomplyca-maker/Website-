---
paths:
  - "src/app/api/**/*"
---

# API conventions

- Public REST API under `/api/v1`, with plural nouns: `/api/v1/listings`, `/api/v1/licenses/verify`.
- JSON with `snake_case` fields, matching the database and Stripe.
- Auth with scoped API keys prefixed `ak_test_` or `ak_live_`. Store only a hash of each key.
- Errors use one shape with the right HTTP status:
  `{ "error": { "code": "listing_not_found", "message": "No listing with that id.", "request_id": "req_..." } }`
- Cursor pagination: `?limit=20&starting_after=<id>` returns `{ "data": [...], "has_more": true }`.
- `POST` requests that create money movements or side effects accept an `Idempotency-Key` header.
- Timestamps in ISO 8601, UTC.
- Rate-limit headers on every response.
- Breaking changes go to `/v2`. Old versions get 12 months' notice and a `Deprecation` header.
- Outgoing webhooks are signed with HMAC-SHA256 over a timestamp and the body, and retried with backoff for up to 3 days. Event names use `object.action`, for example `sale.completed`.
- Internal forms use server actions. The public API is only for outside callers.
