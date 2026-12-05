---
paths:
  - "supabase/**/*"
  - "src/server/db/**/*"
---

# Database conventions

- Tables and columns in `snake_case`; table names plural (`listings`, `listing_versions`).
- Primary keys are `uuid default gen_random_uuid()`. Never expose sequential ids; public URLs use slugs.
- Every table has `created_at timestamptz not null default now()`; tables whose rows change also have `updated_at`, set by a trigger.
- Money columns end in `_cents` (`bigint`) with a `currency char(3)` column beside them.
- Postgres enums for small fixed sets (status, risk level); lookup tables for anything admins edit (categories).
- Every foreign key has an explicit `on delete` rule and an index.
- Enable row-level security in the same migration that creates the table. Policy names: `<table>_<action>_<who>`, for example `listings_select_public`.
- Sensitive fields (D-019, D-033) are `text` columns written only by `encryptField` from `src/server/crypto`, never by SQL or triggers. The ciphertext is bound to its table, column and row id, so the row's uuid is generated in server code before the insert, and copying a value to another row or column makes it unreadable: move data by decrypting and encrypting again. A field searched by exact match gets a separate `text` column with its `blindIndex` and an index on it; store NULL, not an index, for an empty value.
- User content (listings, reviews) is soft-deleted with `deleted_at`. On account deletion, personal data is erased and purchase records are anonymized.
- The ledger table is append-only: no updates or deletes, enforced by permissions.
- Triggers only for `updated_at`, audit rows and aggregates such as ratings. Business logic lives in `src/server`.
- Migrations: one change per file, timestamped name, forward-only, never edited after being applied. Risky changes (dropping or rewriting columns, big data changes) also get a tested rollback script in `supabase/rollbacks/`. Data backfills go in their own migration.
- Big table changes use the expand-and-contract pattern: add the new column, backfill, switch the code, then drop the old one in a later release.
- Regenerate TypeScript types (`supabase gen types typescript`) after each migration and commit them.
