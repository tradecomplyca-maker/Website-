# Analytics events

Every analytics event the site sends. Add an event here in the same pull request that adds it to the code. Names use `object_action` in `snake_case`.

## Rules

- No directly identifying data in events: no emails, names, IP addresses, payment details or free-text messages. The only link to a person is `user_id`, a pseudonymous internal id, which is still personal data under GDPR: it is covered by the privacy policy and anonymized when the account is deleted.
- Search text is stored truncated to 100 characters, after links, anything with an `@` (emails, handles) and runs of 7 or more digits (phone, card and account numbers) are replaced with placeholders (D-034).
- Money, scan and payout events are sent from the server, which is the source of truth. View and click events come from the browser.
- Until a visitor accepts analytics cookies, send only events with no device or session identifiers. Ask with `hasConsent("analytics")` from `src/server/consent`, which reads the consent cookie and counts a Global Privacy Control signal as a refusal (D-032).
- Events are kept for 25 months, then deleted.

## Properties on every event

| Property | Type | Notes |
| --- | --- | --- |
| `event_id` | uuid | unique per event, for de-duplication; sent as PostHog's event `uuid` |
| `occurred_at` | ISO 8601 UTC | sent as PostHog's event `timestamp` |
| `user_id` | uuid or null | internal id, null when signed out |
| `session_id` | string or null | null before analytics consent |
| `locale` | string | for example `en`, `es` |
| `device_type` | `desktop`, `tablet`, `phone` or null | null for server events no visitor request caused, such as a Stripe webhook or a scan result |
| `app_version` | string | git commit short hash |

## Buyer events

| Event | Sent from | Properties |
| --- | --- | --- |
| `search_performed` | server | `query`, `result_count`, `filters`, `sort` |
| `search_no_results` | server | `query`, `filters` |
| `listing_viewed` | browser | `listing_id`, `listing_type`, `department_id`, `source` (search, home, recommendation, external), `position` |
| `listings_compared` | browser | `listing_ids` |
| `cart_added` | browser | `listing_id`, `price_cents`, `currency`, `license` |
| `checkout_started` | server | `cart_value_cents`, `currency`, `item_count` |
| `purchase_completed` | server | `order_id`, `value_cents`, `currency`, `item_count`, `payment_method_type`, `is_first_purchase` |
| `download_started` | server | `listing_id`, `version` |
| `license_activated` | server | `listing_id`, `version` |
| `install_clicked` (P2) | browser | `listing_id`, `target` (claude, cursor, vscode, github, vercel) |
| `refund_requested` | server | `order_id`, `reason_code` |
| `refund_completed` | server | `order_id`, `amount_cents`, `currency` |
| `review_submitted` | server | `listing_id`, `rating` |
| `question_asked` | server | `listing_id` |

## Account events

| Event | Sent from | Properties |
| --- | --- | --- |
| `sign_up_completed` | server | `method` (github, google, email, passkey), `intent` (buy, sell) |
| `sign_in_completed` | server | `method` |
| `two_factor_enabled` | server | `factor` (passkey, totp) |

## Seller events

| Event | Sent from | Properties |
| --- | --- | --- |
| `seller_onboarding_started` | server | |
| `seller_onboarding_completed` | server | `duration_seconds` |
| `listing_submitted` | server | `listing_id`, `listing_type`, `department_id`, `version` |
| `scan_completed` | server | `listing_id`, `version`, `risk`, `decision`, `finding_count`, `duration_ms` |
| `listing_published` | server | `listing_id`, `version`, `approved_by` (scan, admin) |
| `payout_sent` | server | `amount_cents`, `currency` |

## Trust and safety events

| Event | Sent from | Properties |
| --- | --- | --- |
| `listing_rejected` | server | `listing_id`, `version`, `rule_code` |
| `listing_pulled` | server | `listing_id`, `reason_code`, `buyers_alerted` |
| `report_submitted` | server | `listing_id`, `reason_code` |
| `dispute_opened` | server | `order_id`, `reason_code` |
| `appeal_decided` | server | `listing_id`, `outcome` |

## Experiment events (P3)

| Event | Sent from | Properties |
| --- | --- | --- |
| `experiment_viewed` | browser | `experiment_id`, `variant` |
