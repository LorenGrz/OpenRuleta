# OpenRuleta

A self-hostable raffle toolkit, backed by Supabase. Two small Next.js apps that
share one database:

- **`apps/form`** — a public, single-screen sign-up form. Share it by QR code;
  people enter their details from their phone and they're in the draw. Deploy it
  anywhere (Vercel, Netlify, a VPS).
- **`apps/ruleta`** — a winner-picker wheel for whoever runs the draw. Spin it,
  assign a prize, mark winners (they stay out of later spins), export a CSV.
  Run it on your laptop, or host it behind a password.

> Built for and used live at **Data Saturday LATAM Argentina 2026**: ~300
> attendees signed up from their phones during the event while the wheel drew
> winners on stage, all against a single free-tier Supabase project.
>
> This repo is the generic, de-branded version. The default event name, copy,
> colours, sponsor/collaborator lists and logos are placeholders — make them
> yours in one file (see [Make it yours](#make-it-yours)).

## Screenshots

|          Sign-up form          |              "You're in" ticket              |
| :----------------------------: | :------------------------------------------: |
| ![Sign-up form](docs/form.png) | ![Confirmation ticket](docs/form-ticket.png) |

|          Winner wheel           |      Winner + prize (pre-filled)       |
| :-----------------------------: | :------------------------------------: |
| ![Winner wheel](docs/wheel.png) | ![Winner modal](docs/winner-modal.png) |

The prize field is pre-filled with the current wheel title, so whoever runs the
draw doesn't retype what's being raffled.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · pnpm
workspaces · Supabase (`@supabase/supabase-js`). No other runtime services.

```
apps/
  form/      public sign-up form            (anon key, deploy it)
  ruleta/    winner-picker wheel            (service_role key, local or gated)
packages/
  config/    @openruleta/config  — ALL branding, copy and event data
  core/      @openruleta/core    — types, validation, Supabase client, DB ops
  ui/        @openruleta/ui      — shared React bits + Tailwind theme tokens
supabase/
  schema.sql one authoritative schema for both apps
```

## Try it with no database

Want to click around first? A fresh clone runs against a local, file-backed
**mock store** — no Supabase, no `.env` files:

```bash
pnpm install
pnpm dev:ruleta   # → http://localhost:3100 — pre-seeded with ~14 people, spin away
pnpm dev:form     # → http://localhost:3000 — sign someone up; they appear in the wheel
```

Both apps read the same JSON file (under your OS temp dir), so the whole flow —
sign-up → wheel → winner → CSV export → reset — works offline. `pnpm mock:reset`
wipes it back to the seed data (with an empty prize catalog); `pnpm mock:seed`
writes 100 participants plus the example prizes of
`siteConfig.ruleta.prizeCatalog.exampleSeed`.

The mock activates automatically whenever `NEXT_PUBLIC_SUPABASE_URL` is unset.
Force it either way with `OPENRULETA_MOCK_DB=1` (always mock) or `=0` (always
require Supabase). It's a dev aid only — for a real event, set up Supabase below.

**Do not import or enter real participant data (CSV import, form) while Supabase
is not configured:** the mock store writes it, full documents included, to a
plain JSON file in your OS temp directory.

## Setup

You need Node 24+ (pinned in `.nvmrc`), [pnpm](https://pnpm.io) 9+, and a Supabase project.

### 1. Install

```bash
git clone https://github.com/LorenGrz/OpenRuleta
cd OpenRuleta
pnpm install          # once, at the repo root — it's a pnpm workspace
```

### 2. Create the database

Create a Supabase project (the free tier is plenty), then apply the schema:
open **SQL Editor**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql),
and run it. It creates `public.participants`, the wheel's prize catalog
`public.prizes`, the row-level security policies the two apps rely on and the
`assign_prize_batch` function the wheel confirms prize draws with.

### 3. Environment variables

Next.js loads `.env.local` from **each app's own directory**. Copy the examples
and fill them from **Supabase → Project Settings → API**:

```bash
cp apps/form/.env.example   apps/form/.env.local
cp apps/ruleta/.env.example apps/ruleta/.env.local
```

| Var                         | form | ruleta | Value                                      |
| --------------------------- | :--: | :----: | ------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`  |  ✅  |   ✅   | Project URL                                |
| `SUPABASE_ANON_KEY`         |  ✅  |        | `anon` / publishable key                   |
| `SUPABASE_SERVICE_ROLE_KEY` |      |   ✅   | `service_role` key (server-side only)      |
| `RULETA_BASIC_AUTH`         |      |  opt.  | `user:password` — set only when hosting it |

### 4. Run

```bash
pnpm dev          # → form on http://localhost:3000 + wheel on http://localhost:3100
# or one at a time: pnpm dev:form / pnpm dev:ruleta
```

`pnpm dev` checks Supabase once at startup (a read-only `limit=0` request using
the credentials in `apps/ruleta/.env.local`). If the project is unreachable or
lacks the current schema, it prints a warning and starts both apps on the mock
store so they share the same data. A `OPENRULETA_MOCK_DB` you set yourself is
respected and skips the check. `pnpm dev:form` and `pnpm dev:ruleta` do **not**
run this check. The fallback is local-only: there is none at runtime or in
production, where a Supabase failure surfaces as an error.

Open the form, sign up a few test people, then open the wheel and spin.

## Deploying the form for a real event

**Run `supabase/schema.sql` first, before deploying** (it is idempotent). It adds
the `document` column; without it the form's insert and the wheel's participant
list both fail. It also moves the anon `INSERT` grant from `doc_last3` to
`document`, so the previous form deployment stops accepting sign-ups between the
SQL and the deploy: do not migrate while sign-ups are open. Rolling back needs
the grant restored (`grant insert (name, email, doc_last3) ...`).

`apps/form` is the deployable half. On **Vercel**:

1. Import the repo. Set **Root Directory** to `apps/form`.
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_ANON_KEY` as environment
   variables.
3. Deploy. `apps/form/vercel.json` registers a daily cron hit to `/api/ping` so
   the free-tier Supabase project doesn't get paused for inactivity.
4. Generate the projector poster: `pnpm poster <deployed-url>`. It renders a
   landscape 1920x1080 poster (logo, headline, sponsors, big QR) straight into
   `apps/ruleta/public/poster.png`; set `assets.poster: "/poster.png"` in config.
   The wheel's "Show QR" button projects it full-screen. Poster text, colours
   and font live in `siteConfig.poster`.

The anon key can only `INSERT` into `participants` (enforced by RLS in
`schema.sql`), so it is safe to ship in a public deployment.

During the event, run `apps/ruleta` locally against the **same** Supabase
project — it picks up new sign-ups automatically (it polls every few seconds).

Besides the public form, the operator can load participants from a CSV
("Import CSV" in the wheel menu): download the template, fill `name`, `email`
and `document` (comma, semicolon or tab separated; UTF-8 or Excel's
windows-1252), review the preview and import. Rows with an email that already
exists are skipped, and winners are never touched. A participants export can be
re-imported. Files with more than 10,000 valid rows are rejected (split them). If the
connection drops mid-import, retry: rows already imported are skipped and shown as
"already existed".

The form stores the participant's full ID number. After the event, export the
CSVs and **delete the participants** ("Delete all participants" in the wheel menu or
`delete from public.participants`), then pause the projects.

## Running the wheel: local or hosted

`apps/ruleta` uses the **service_role key**, which bypasses Row Level Security,
so its API can read, update and delete every participant. By default it is
**not authenticated**. You choose:

- **Local (default).** `pnpm dev:ruleta`, or build and `pnpm --filter
@openruleta/ruleta start`. Leave `RULETA_BASIC_AUTH` unset. Nothing is
  exposed — simplest for a draw run from a laptop.
- **Hosted.** Set `RULETA_BASIC_AUTH="user:password"` in the deployment
  environment (plus the two Supabase vars). `apps/ruleta/src/proxy.ts` then
  challenges **every** request — pages and API — with HTTP Basic Auth, so the
  service_role-backed routes are never open on the public URL. Use a strong
  password; add your host's rate limiting or an IP allow-list on top if you can.
  `pnpm dev:ruleta` and `start` listen on `127.0.0.1` only (nobody on the same
  Wi-Fi can reach them); hosting needs `next start -H 0.0.0.0` (plus the port
  your host expects), always together with `RULETA_BASIC_AUTH`.

Do not host the wheel without `RULETA_BASIC_AUTH` set.

### Prize wheel mode

Next to the raffle, the wheel app has a **Prize wheel** mode (toggle in the
header) for a stand: it spins over a list of prizes (2 to 16), picks one by
weight and shows it with confetti. There is no stock, no history and no
database, so it works without Supabase. "Edit prizes" opens an editor (names up
to 40 characters, integer weights 0-100; weight 0 keeps a prize on the wheel but
it never comes up). The list lives in the browser's `localStorage`; the defaults
and every text are in `siteConfig.ruleta.prizeWheel`.

## Prize catalog and batch draw

For events that raffle prizes in quantities (six mugs, ten sticker kits, three
books), the raffle has a **prize catalog** and draws several winners of one
prize in a single spin. It is not the stand [Prize wheel mode](#prize-wheel-mode):
the catalog lives in the database and its winners are participants.

1. **Load the prizes.** "Prizes" in the wheel's header menu opens the catalog:
   add a prize with a name, an optional sponsor, a quantity and an optional
   logo, picked with one click from the images in `apps/ruleta/public/logos/`
   (drop the sponsors' logos there first).
   Each row shows the units left. Prizes are stored in Supabase
   (`public.prizes`), so one that arrives at the last minute needs no code
   change or restart. A prize with winners cannot be deleted, and its quantity
   cannot go below the units already given out.
2. **Pick a prize and N.** With at least one prize loaded, the draw bar shows a
   prize selector and a "Winners" number. By default it picks the first prize
   with units left and N = all its units left (never more than the people
   still in the pool); lower N to draw in rounds. A prize with nothing left
   can't be picked. "Other prize" keeps the classic single-winner draw with a
   typed prize.
3. **Spin.** The active draw mode (wheel, slot, grid or plinko) animates once,
   landing on the first winner, and then a reveal shows one card per winner:
   name, masked document, prize, sponsor and logo.
4. **Redraw an absent winner.** If a winner is not there, **Redraw** on their
   card draws someone else for that place only. The redraw never picks someone
   already in this draw, a past winner or anyone marked absent. When nobody is
   left, the place stays empty and the rest can still be confirmed.
5. **Confirm all.** One click gives the prize to everyone on the cards, all or
   nothing. If the confirm fails (not enough units left, or someone already
   won meanwhile, e.g. from another tab), the reveal stays open with the reason
   and nothing is assigned. "Cancel draw" discards the draw: nobody wins, no
   unit is given out.
6. **Winners by prize.** "View winners" groups the winners by catalog prize,
   in catalog order, with a "given out / total" counter (prizes nobody won yet
   included), followed by the winners with a typed prize. The winners CSV has
   the columns `name`, `email`, `document`, `prize`, `sponsor`, `won_at`
   (`sponsor` is empty for a typed prize), so each sponsor's deliveries can be
   coordinated from it.

**With an empty catalog everything works as before**: no selector, one winner
per spin, prize typed in the winner modal, plain winners list.

To try it without a database, run `pnpm mock:seed` (see
[Try it with no database](#try-it-with-no-database)). On an existing Supabase project,
run `supabase/schema.sql` before deploying this version (see
[How the data works](#how-the-data-works)). Texts live in
`siteConfig.ruleta.prizeCatalog`, `siteConfig.ruleta.batchDraw` and
`siteConfig.ruleta.winnersByPrize`.

## Make it yours

Everything user-facing lives in **one file**:
[`packages/config/src/index.ts`](packages/config/src/index.ts). Event name, all
copy (English by default — translate it there), the ID/document field rules, the
sponsor and collaborator lists, wheel timing, confetti colours, CSV columns.

Two things sit outside it on purpose:

- **Colours** — `packages/ui/src/theme.css` (Tailwind v4 `@theme` variables).
- **Font** — the `next/font/google` import in each app's `src/app/layout.tsx`
  (a compile-time API), plus `--font-sans` in `theme.css`.

Replace the placeholder art in `apps/*/public/` (`logo.svg`, `icon.svg`,
`logos/*.svg`). The QR poster is generated, not hand-made: `pnpm poster <url>`
writes `apps/ruleta/public/poster.png`, which supersedes the
`poster.svg` placeholder (see [AGENTS.md](AGENTS.md#qr-poster)).

## How the data works

Two tables: `public.participants` and the wheel's prize catalog,
`public.prizes`. The form inserts `name` / `email` /
`document` (the full ID, personal data — see
[ADR 0002](docs/decisions/0002-store-full-document.md); the old `doc_last3`
column is legacy and no longer written); a unique index on `lower(email)` rejects duplicates with a `409`.
The wheel sets `won_at` and `prize` on winners so they stay excluded across
spins, and `notified_at` when the winner email is sent (real over SMTP if `SMTP_USER`/`SMTP_PASS` are set, else simulated); "reset draw"
clears all three. Existing databases: re-run `supabase/schema.sql` (idempotent) before deploying this version:
it adds `notified_at`, `document` and the prize catalog (`prizes`,
`participants.prize_id`, `assign_prize_batch`), and see the migration note in "Deploying the form". The wheel resolves a spin against a frozen copy
of the list, and pauses polling while it spins or a modal is open, so a
background refresh can't shift the result mid-animation. The prize wheel mode
stores nothing in the database (its prizes live in the browser's `localStorage`).

A winner of a catalog prize (see
[Prize catalog and batch draw](#prize-catalog-and-batch-draw)) also gets
`prize_id`; `prize` keeps the prize name as a snapshot, so renaming a prize
does not rewrite past winners. Units left are never stored: they are `quantity`
minus the winners with that `prize_id`. A draw of one prize is confirmed by a
single call to the SQL function `assign_prize_batch`, which locks the prize row
and assigns everyone or no one, so a double click or a second tab can never
give out more units than exist. Undoing a winner or resetting the draw clears
`prize_id` too, giving the unit back. See
[ADR 0004](docs/decisions/0004-prize-catalog-batch-draw.md).

## Commands

```bash
pnpm dev  ·  pnpm dev:form  ·  pnpm dev:ruleta  ·  pnpm mock:reset  ·  pnpm mock:seed
pnpm poster <form-url>
pnpm build      ·  pnpm lint  ·  pnpm typecheck  ·  pnpm test
pnpm format
```

`build` / `lint` / `typecheck` / `test` run across every workspace.

## License

MIT — see [`LICENSE`](LICENSE).
