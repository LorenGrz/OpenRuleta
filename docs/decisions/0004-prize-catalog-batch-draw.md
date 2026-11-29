# 0004. Prize catalog in the database, confirmed by batch with an atomic function

## Status

Accepted

## Date

2026-11-29

## Context

Events raffle several prizes that come in quantities (six mugs, five swag kits, three scholarships). The wheel draws one winner at a time and the prize is typed by hand, so drawing 17 units is slow on stage and nothing tracks how many units of each prize are left. The operator needs to load prizes from the wheel at the last minute, see what is left, and later draw N winners of one prize and confirm them together. A double click or a second tab must never give out more units than exist, and an instance with no prizes must keep working exactly as before.

## Decision

The catalog is a database table, `public.prizes` (`id`, `name`, `sponsor`, `quantity > 0`, `logo_url`, `sort_order`, `created_at`), edited from the wheel's "Prizes" modal through `/api/prizes`. `participants` gets `prize_id uuid references prizes(id) on delete set null`; the existing `prize` text stays as a snapshot of the prize name, so the winner email and the CSV keep working and a rename does not rewrite past winners. Units left are never stored: `remaining = quantity - count(participants where prize_id = id)`.

A batch is confirmed by one SQL function, `assign_prize_batch(p_prize_id, p_participant_ids)`. In one transaction it locks the prize row (`for update`), checks that the ids are valid, the prize and every participant exist, nobody already won and `remaining >= cardinality(ids)`, and only then sets `won_at`, `prize_id` and `prize` on all of them. Each failure raises its own SQLSTATE (`ORP01`-`ORP04`, plus the standard `22023` `invalid_parameter_value` for an empty or repeated id list), which `@openruleta/core` maps to typed errors and the route to 404 / 409 (400 for `22023`, which the route's body check normally rejects first). A row trigger on `prizes` (`ORP05`, `ORP06`) refuses to delete a prize with winners or lower its quantity below the units given out; it runs under the same row lock, so neither can race a batch. RLS is on with no policies and no grants for `anon`: only the service-role wheel app touches the catalog, and only it may execute the function. The mock store implements the same rules, in the same order, all or nothing, and starts with an empty catalog (`pnpm mock:seed` loads fictitious example prizes from `packages/config`).

## Alternatives considered

- **Catalog in `packages/config`** — no schema change, but every prize added on the day needs a code edit and a restart, and the config cannot know how many units were already given out; ruled out by the "load prizes at the last minute" need.
- **Catalog in `localStorage`** (like the stand prize wheel) — instant to build, but the stock would live in one browser: a second tab or machine, or a cleared cache, loses or forks the count, and winners in the database could not be tied to a prize.
- **Count in the client and confirm winner by winner without a lock** — reuses `POST /api/winners`, but two confirms of the same prize (double click, two tabs) both see the same `remaining` and both succeed, giving out more units than exist, and a failure halfway leaves a partial batch.
- **Store `remaining` as a column** — cheaper to read, but it duplicates what the winners already say and drifts whenever a winner is undone or reset outside the batch path.

## Consequences

- Existing databases must run `supabase/schema.sql` before deploying this version: `listParticipants` now reads `prize_id`, and `pnpm dev` falls back to the mock store while the column is missing.
- With an empty catalog nothing changes: the single-winner flow with a free-text prize stays as it was. Undoing a winner or resetting the draw also clears `prize_id`, giving the units back.
- Winners keep the prize name as text; editing a winner's prize text by hand (`PATCH /api/winners`) does not move them to another catalog prize.
- The SQL function and trigger are only exercised against a real Supabase project (integration); the unit tests cover the mock store, which must be kept in step with the SQL whenever a rule changes.
- Revisit if prizes need per-unit identity (serial numbers, vouchers) or if several operators must edit the catalog at once (no optimistic locking on edits today).
