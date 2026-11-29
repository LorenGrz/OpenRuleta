# Handoff - OpenRuleta

Last updated: 2026-11-29

## Current state

<!-- One or two sentences: what's built/working right now, and what isn't yet. -->

The branch `feature/multi-prize-draw` (not merged yet) adds a minimal CI workflow (ADR 0003), the raffle prize catalog with quantities (ADR 0004), the batch draw of N winners of one prize, "Absent → redraw" of a single place and the winners grouped by prize (with `sponsor` in the winners CSV). Its tests are written but have **not been run**, and nothing on it has been checked in a browser or against Supabase.

`master` has the full document, the CSV import and the **Prize wheel** mode (PRs #2, #3, #4), plus `pnpm dev` falling back to the mock store when Supabase is unreachable at startup. Typecheck, lint and tests pass there, and it was exercised in a browser against the mock store; the Supabase paths have not been run against a real project (including the `PGRST103`/416 handling of a page past the end of `listParticipants` and the connected branch of `scripts/dev.mjs`).

## Active plan

<!-- Link the plan this work is following, if any. -->

The multi-prize spec and its tickets in `.scratch/somos-steam/` (local, ignored by git, not in the repo). Lasting decisions are in ADR 0003 and ADR 0004.

## Pending work

<!-- Concrete next steps, in the order they should happen. Delete items as
     they're done instead of checking them off, so this list only ever
     shows what's left. -->

1. Run `pnpm typecheck && pnpm lint && pnpm test && pnpm build` on `feature/multi-prize-draw` (or read the CI run of its PR) and fix what fails.
2. Try the multi-prize flow in a browser against the mock store: `pnpm mock:seed`, then `pnpm dev:ruleta` (catalog editor, prize and N in the draw bar, reveal cards, "Absent → redraw", "Confirm all", winners grouped by prize, winners CSV). Also check that with an empty catalog (`pnpm mock:reset`) the single-winner flow is unchanged.
3. Run `supabase/schema.sql` on a real Supabase project and test `assign_prize_batch` there, including two concurrent confirms of the same prize (only one may succeed when the units only cover one). The Supabase host in `apps/ruleta/.env.local` does not resolve in DNS: check that project or create a new one. Any deployment built from this branch needs that SQL first (the form writes `document`, the wheel reads `prize_id`).
4. Known risk: two "Absent → redraw" clicks on different cards within the same render both compute their replacement from the old batch and can put the same participant in two places. The confirm then sends a repeated id: `/api/winners/batch` rejects it with 400 `invalid_body` (`assign_prize_batch` would raise `invalid_participant_ids`), and the reveal shows the generic confirm error. Not fixed yet.
5. Try the participants `GET` against Supabase, including a table with more than 1000 rows.
6. Import a 100-row CSV against it, then import it again: expect 0 inserted and 100 duplicates.
7. Check 16 long prize names at 1280x720; they were only viewed at a larger wheel size.
8. Known: the first spin after switching app mode may miss its tick sounds, because `useSoundEngine` rebuilds its audio graph asynchronously on mount. Fix idea: hoist the engine to `RuletaApp`; not done to leave the sound engine untouched.
9. Intermittent Turbopack 500 in dev: `next/font/google queries have exactly one entry`. Seen on both apps, cause unknown. Workaround: stop the server, delete that app's `.next`, restart.
10. Review the form's privacy notice for the full document, and whether hidden prize weights need legal terms in the event's jurisdiction.

## How to resume

1. Read `AGENTS.md`, then `.agents/CONTEXT.md`.
2. Check `docs/decisions/` for any ADR relevant to the area you're about to touch.
3. Pick up "Pending work" from the top.
