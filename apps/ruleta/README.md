# @openruleta/ruleta

Winner-picker wheel. Reads the participants that `@openruleta/form` collected
from the **same Supabase project** and draws winners.

> ⚠️ **Built to run locally.** It uses `SUPABASE_SERVICE_ROLE_KEY`, which
> bypasses Row Level Security, and its route handlers (including
> `DELETE /api/participants { all: true }`) are otherwise unauthenticated —
> fine on your own machine, unsafe on an open URL. If you must host it, set
> `RULETA_BASIC_AUTH` so `src/proxy.ts` gates every request; never deploy it
> without that. See the repo root `README.md` → **Running the wheel: local or
> hosted**.

## What it does

- SVG wheel with one segment per active participant.
- **Editable title** above the wheel (click to edit, saved in `localStorage`).
- Side panel: search, live count, manual refresh (also auto-refreshes every 5s),
  delete one / delete all.
- **Spin** → winner modal with confetti → enter an optional **prize** and
  **Confirm winner** (removes them from the pool), or **Skip and spin again**.
- **Persistent winners**: confirming sets `won_at` in Supabase, so a winner
  stays out across reloads and machines. **Reset draw** clears every `won_at`
  and `prize`.
- **View winners** modal: full list (grouped by catalog prize once one has
  winners), CSV export (with `prize` and `sponsor` columns), edit prize, undo.
- **Prizes** (header menu): a catalog of prizes with quantities, stored in the
  database (`public.prizes`). Add, edit (name, sponsor, quantity, and a logo
  picked from `public/logos/`) and delete, with the units left per prize. A prize with winners cannot be
  deleted, nor its quantity lowered below the units given out. With no prizes
  the draw works as before.
- **Batch draw** (catalog not empty): pick a prize and N in the draw bar, spin
  once, then a card per winner with **Redraw** (for an absent winner) and one atomic
  **Confirm all**. Operator flow: the repo root `README.md` → **Prize catalog
  and batch draw**; decision:
  [ADR 0004](../../docs/decisions/0004-prize-catalog-batch-draw.md).
- **Notify by email (simulated)**: after confirming, or per winner in the
  winners list. Shows a preview (To / From / Subject / Body) and stamps
  `notified_at` ("Notified" badge). Nothing is actually sent — `MockEmailSender`
  in `@openruleta/core` stands in for a real provider. Copy lives in
  `siteConfig.ruleta.email`.

- **Sound**: every draw mode plays through Tone.js
  (`src/lib/sound/toneEngine.ts`), loaded lazily on the first Spin click so no
  `AudioContext` exists before that; it falls back to the plain WebAudio
  engine (`webAudioEngine.ts`) if `tone` fails to load. Swap the implementation
  by editing `useSoundEngine.ts` — modes only talk to the `SoundEngine`
  interface in `types.ts`, so either engine (or a new one) drops in unchanged.

## Endpoints

| Method   | Route                                                | Purpose                                                                     |
| -------- | ---------------------------------------------------- | --------------------------------------------------------------------------- |
| `GET`    | `/api/participants`                                  | List from Supabase (with `wonAt`)                                           |
| `DELETE` | `/api/participants { id }`                           | Delete that participant                                                     |
| `DELETE` | `/api/participants { all: true }`                    | Delete every participant                                                    |
| `POST`   | `/api/winners { id, prize? }`                        | Mark winner (`won_at = now()`)                                              |
| `PATCH`  | `/api/winners { id, prize }`                         | Set / edit the prize                                                        |
| `DELETE` | `/api/winners { id }`                                | Undo a winner                                                               |
| `POST`   | `/api/winners/reset`                                 | Clear every `won_at` and `prize`                                            |
| `POST`   | `/api/winners/notify { id }`                         | Simulated winner email + `notified_at` (contract in the route file)         |
| `GET`    | `/api/prizes`                                        | Prize catalog with `remaining` per prize                                    |
| `POST`   | `/api/prizes { name, sponsor?, quantity, logoUrl? }` | Add a prize                                                                 |
| `PATCH`  | `/api/prizes { id, ...fields }`                      | Edit a prize (409 if quantity < units given out)                            |
| `DELETE` | `/api/prizes { id }`                                 | Delete a prize (409 if it has winners)                                      |
| `GET`    | `/api/logos`                                         | Images in `public/logos/` for the logo picker (read-only)                   |
| `POST`   | `/api/winners/batch { prizeId, participantIds }`     | Confirm N winners of one prize, all or nothing (contract in the route file) |

## Env (`.env.local` in this directory)

| Var                         | Value                                      |
| --------------------------- | ------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`  | Supabase → Settings → API → Project URL    |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → `service_role` |

With no Supabase vars set, the wheel reads from a local file-backed mock store
(pre-seeded, shared with `apps/form`). See the repo root `README.md` →
**Try it with no database**.

## Run

```bash
pnpm --filter @openruleta/ruleta dev -p 3100
```

See the repo root `README.md` for full setup and the database schema.
