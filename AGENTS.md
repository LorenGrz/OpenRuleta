# AGENTS.md — customize & deploy OpenRuleta

Guide for an AI agent (or a person) adapting this repo to a specific event and
shipping it. The [`README.md`](README.md) has the narrative version; this file is
the checklist. Read both.

## What you're working with

pnpm workspace, Next.js 16 + React 19 + TypeScript + Tailwind v4. Two apps, one
shared database:

| Path              | Package              | Role                                                                              |
| ----------------- | -------------------- | --------------------------------------------------------------------------------- |
| `apps/form`       | `@openruleta/form`   | Public sign-up form. Anon key, **deploy this one**.                               |
| `apps/ruleta`     | `@openruleta/ruleta` | Winner wheel for the operator. Service-role key, **local** (or Basic-Auth gated). |
| `packages/config` | `@openruleta/config` | **All** branding, copy, event data. One file. No logic.                           |
| `packages/core`   | `@openruleta/core`   | Types, validation, Supabase client, DB ops, mock store.                           |
| `packages/ui`     | `@openruleta/ui`     | Shared React bits + the Tailwind theme tokens.                                    |

A fresh clone runs with **no database** against a file-backed mock store, so you
can verify visual changes before touching Supabase:

```bash
pnpm install
pnpm dev          # form on http://localhost:3000 + ruleta on http://localhost:3100
                  # (or one at a time: pnpm dev:form / pnpm dev:ruleta)
```

`pnpm dev` (`scripts/dev.mjs`) checks Supabase once at startup with the
credentials in `apps/ruleta/.env.local`; if it is unreachable or the schema is
out of date it warns in the console and starts both apps with
`OPENRULETA_MOCK_DB=1`. An already-set `OPENRULETA_MOCK_DB` is respected.
`pnpm dev:form` / `pnpm dev:ruleta` do not run this check. The fallback is
local-only: `isMockDb()` is unchanged and production never falls back.

## Customizing for an event

Everything user-facing is in **three places**, in this order of frequency:

### 1. Copy, event data, field rules — `packages/config/src/index.ts`

The single `siteConfig` object. Edit values only; `defineSiteConfig()` keeps it
type-checked. What lives here:

- `name`, `slug` (namespaces `localStorage` — change it per deployment), `lang`,
  `locale`.
- `assets.{logo,wheelLogo,poster}` — **paths** into each app's `public/` (see §3).
- `poster.*` — the generated QR poster (see [QR poster](#qr-poster)): `title`
  (`\n` = line break), `subtitle`, `hint`, `supportLabel`, `background` (any CSS
  `background` value), `ink` (dark text on white), `accent` (URL pill + QR card
  glow), optional `font` (Google Fonts family), `logoCard` and `chipBackground`
  (CSS background of the sponsor chips, default `#fff`; name-only chips write
  in `ink`, so keep it light).
- `form.meta.*` — `<title>`, description, Open Graph.
- `form.messages.*` — every string the form renders, including validation and
  server errors. Default language is English; translate in place.
- `form.docField` — the full ID document field (stored normalized: no dots,
  spaces or dashes, uppercase; shown masked, last 3 characters, on screen — the
  full value appears only in the CSV exports). Set `enabled: false` to drop it
  entirely (the DB column then stays null — no schema change needed). Otherwise
  tune `label`, `hint`, `pattern` (regex source, no slashes, matched against the
  normalized value, so it also caps the length), `displayLabel`, `maskGlyph`.
- `form.nameMinLength`.
- `ruleta.meta.*`, `ruleta.defaultTitle` (first-run wheel title).
- `ruleta.wheelSpins`, `ruleta.wheelDurationMs` (keep in sync with the CSS
  transition), `ruleta.confettiColors`, `ruleta.wheelSegmentFills` `[even, odd]`,
  `ruleta.wheelRimColor`.
- `ruleta.drawModes.*` — draw-mode selector label, mode labels (`wheel`, `slot`,
  `grid`, `plinko`), the live "under the pointer" caption, `winColor` / `winInk`
  (the winning moment in every mode) and `plinko.*` (`prizeLabel`, `outLabel`,
  `tickerHeading`, `boardAriaLabel`, `pegColor`, `ballColors`, `ballInk`).
  `wheelDurationMs` also paces the slot and grid modes, and is the first
  step of a multi-winner draw (the next ones are short, ADR 0005).
- `ruleta.prizeWheel.*` — the stand "Prize wheel" app mode (an alternative to the
  raffle; no participants, no database): `title` (heading above the wheel),
  `defaultPrizes[]` (`{ id, name, weight }`: unique ids, 2-16 prizes, at least one
  weight above 0; weight 0 = shown but never wins), `segmentFills` `[even, odd,
last]` (the third colour only paints the last segment when the count is odd)
  and `messages.*` (toggle, editor, validation and result texts). The operator
  edits the live list from "Edit prizes" (name up to 40 characters, integer
  weight 0-100); it is stored in `localStorage`, not in config. Keep the default
  prizes generic, no real brands.
- `ruleta.prizeCatalog.*` — the raffle's prize catalog (prizes with
  quantities, stored in the database, edited from the wheel's "Prizes" menu
  item; not the stand prize wheel). `exampleSeed[]`:
  `{ name, sponsor, quantity, logoUrl }` (`sponsor` / `logoUrl` nullable),
  fictitious, loaded only by `pnpm mock:seed` into the mock store; a fresh
  mock store and a real database start with an empty catalog. `messages.*`:
  menu item, modal, units left (`{remaining}` / `{quantity}`), the logo
  picker (`logoNone`, `logoEmpty`, `logoLoadFailed`), client validation
  (`{max}` / `{n}`) and the `route*` error bodies of `/api/prizes`,
  `/api/winners/batch` and `/api/logos`. The logo is picked from the images
  in `apps/ruleta/public/logos/` (listed by the read-only `GET /api/logos`;
  plain image file names only, see `apps/ruleta/src/lib/logos.ts`). Limits (80-character name and sponsor, quantity
  1-10,000, logo path of up to 300 characters starting with `/` under the
  ruleta's `public/`) live in `apps/ruleta/src/lib/prizeCatalog.ts`; the
  length limits come from `packages/core/src/prize-rules.ts` and match the
  `prizes` check constraints in `supabase/schema.sql`.
- `ruleta.batchDraw.messages.*` — the batch draw (only shown when the
  catalog has prizes). Draw bar: `prizeLabel`, `freeOption` (the
  single-winner, free-text-prize draw), `prizeOption` (`{name}` / `{left}`),
  `soldOutOption` (`{name}`), `soldOutHint` (`{name}`: under the bar while
  the chosen prize has none left; it stays chosen and Spin is off until
  another prize is picked, it never jumps to another prize by itself),
  `countLabel` (names the − / + buttons), `countLeftLabel` (`{left}`: the
  visible label of the count, with the chosen prize's units left; the
  selector shows only the chosen prize's name), `chosenPrize` (`{name}`:
  the chosen prize's whole name, under the bar while it has units left;
  a sold-out prize is named by `soldOutHint` instead).
  Animation of a multi-winner draw: `railHeading` (`{n}` / `{total}`: the
  winners rail beside the wheel, slot and grid) and `skip` (the Spin button
  while it animates: opens the reveal at once).
  Reveal: `revealHeading` (`{prize}` / `{n}`), `revealHeadingOne`
  (`{prize}`), `cardAriaLabel` (`{n}` / `{total}`), `absentRedraw`,
  `absentRedrawAriaLabel` (`{name}`), `donatedRedraw` /
  `donatedRedrawAriaLabel` (`{name}`: the winner gives the prize away; the
  place is redrawn and they stay in the draw for the next prizes), `emptySlot` (a place left empty when
  nobody is left to redraw), `confirmAll`, `confirming`, `cancel`. Confirm
  errors: `errorOutOfStock`, `errorAlreadyWon`, `errorConfirmFailed` (any
  other failure).
- `ruleta.csv.{filenamePrefix,headers}` — the winners export. `headers` holds
  its 6 columns, `[name, email, document, prize, sponsor, won_at]`: `prize`
  is the name stored with the winner, `sponsor` comes from the catalog (empty
  for a free-text prize). `participantsFilenamePrefix` /
  `participantsHeaders` are the participants export. CSV **import** (wheel
  menu → "Import CSV"): `importHeaders`,
  `importTemplateFilename`, `importTemplateRows` (fictitious example rows of the
  downloadable template) and `importAliases` (accepted header names per
  `name`/`email`/`document`, case/accent-insensitive; add the language of your
  event). Rows are validated with the `form.*` rules (`nameMinLength`,
  `docField`, error messages); an old export with 3-digit documents is rejected
  by `docField.pattern`, reported per line.
- `ruleta.winnersByPrize.*` — the "Winners" modal grouped by catalog prize:
  `groupHeading` (`{name}`, `{delivered}`, `{quantity}`; same numbers as the
  catalog), `uncatalogedHeading` (`{n}`, winners with a free-text prize) and
  `notDrawnYet` (`{names}`: one line, after the winners, listing the prizes
  nobody won yet). Prizes with winners come first, in `sortOrder`. Without
  catalog winners the modal is the plain list.
- `ruleta.email.{from,subject,body}` — the winner email. `{name}` / `{prize}`
  placeholders; blank lines in `body` = paragraphs. Simulated (nothing sent)
  unless the ruleta has `SMTP_USER` + `SMTP_PASS` (see the env table); then it
  goes out over SMTP from that account, keeping `from`'s display name.
- `ruleta.messages.*` — every string the wheel renders, incl.
  `stepperDecrease` / `stepperIncrease` (`{label}`: the − / + buttons of
  number inputs) and the confirm dialogs (`ConfirmDialog`, never
  `window.confirm`): `confirmCancel`, `confirmDelete` (`{name}`),
  `confirmDeleteAll` (`{n}`), `confirmResetWithWinnersOne` /
  `confirmResetWithWinners` (`{n}`, picked by the count), `confirmReset`,
  `confirmUndo` / `confirmUndoFree` (`{name}`; catalog prize, whose unit
  goes back to the list, / free-text prize). "Delete all participants" is enabled only once
  `deleteAllConfirmWord` ("DELETE"; case and surrounding spaces ignored) is
  typed in the input labelled `deleteAllConfirmLabel` (`{word}`). The CSV
  import's file button reads `importChooseFile` until a file is picked, and
  its main button becomes `importClose` after the import.
- `sponsors[]` / `collaborators[]` — `{ name, src?, tier? }`. `src` is a path into
  `public/` (see §3); omit `src` for a name-only card.

### 2. Colours & font — `packages/ui/src/theme.css`

Tailwind v4 `@theme` block. Change the `--color-*` variables (`--color-primary`,
`--color-primary-deep`, `--color-ink`, `--color-surface`, `--color-tint`,
`--color-input-border`, `--color-error`, `--color-logo-tile` (the sponsor /
collaborator logo cards, white by default), and the wheel's dialog colours
`--color-panel`, `--color-panel-sunken`, `--color-heading`) — they generate the
`bg-primary`, `text-ink`, `bg-panel`, … utilities used across both apps. The
wheel's modal shell (`MODAL_BACKDROP`, `MODAL_PANEL`, `MODAL_TITLE`) lives in
`apps/ruleta/src/components/modal.ts`.

Font is a compile-time API, so it can't live in config:

1. Swap the `next/font/google` import in **both** `apps/form/src/app/layout.tsx`
   and `apps/ruleta/src/app/layout.tsx` (currently `Montserrat`). Keep
   `variable: "--font-brand"`.
2. `theme.css` reads it via `--font-sans: var(--font-brand), …` — no change needed
   there unless you want a different fallback stack.

Note: `ruleta.confettiColors`, `wheelSegmentFills` and `wheelRimColor` are set in
config (§1), not here — update both so the wheel matches the palette.

### 3. Logos & artwork — files under `apps/*/public/`

Replace the placeholder SVGs. The `assets.*` and `sponsors[].src` /
`collaborators[].src` values in config are paths **relative to each app's own
`public/`**, so a shared asset must be copied into both apps.

| Config key                               | form                         | ruleta                                             |
| ---------------------------------------- | ---------------------------- | -------------------------------------------------- |
| `assets.logo`                            | `apps/form/public/logo.svg`  | `apps/ruleta/public/logo.svg`                      |
| `assets.wheelLogo`                       | —                            | `apps/ruleta/public/logos/wheel-logo.svg`          |
| `assets.poster`                          | —                            | `apps/ruleta/public/poster.png` (generated)        |
| `sponsors[].src` / `collaborators[].src` | `apps/form/public/logos/*`   | `apps/ruleta/public/logos/*` (only if shown there) |
| favicon                                  | `apps/form/src/app/icon.svg` | `apps/ruleta/src/app/icon.svg` (if present)        |

`public/` is in `.prettierignore` — don't worry about formatting SVGs.

### Recipe: adapt to "MyConf 2027"

1. `packages/config/src/index.ts`: set `name`, `slug: "myconf-2027"`, `lang`,
   `locale`; rewrite `form.messages` / `ruleta.messages` (plus
   `ruleta.prizeCatalog.messages`, `ruleta.batchDraw.messages` and
   `ruleta.winnersByPrize`) in the event language;
   replace `sponsors` / `collaborators` with the real lists (add their logo files
   in step 4); set `ruleta.defaultTitle`.
2. `packages/ui/src/theme.css`: set `--color-primary` etc. to the event palette.
3. `apps/*/src/app/layout.tsx`: swap the font import in both if needed. Update
   `ruleta.confettiColors` / `wheelSegmentFills` / `wheelRimColor` in config to
   match.
4. Drop real SVGs into `apps/form/public/` and `apps/ruleta/public/` per the table
   above. Remove unused `placeholder-*.svg`.
5. `pnpm typecheck && pnpm lint && pnpm test && pnpm build` — all must pass.
6. `pnpm dev` (mock DB when no `.env.local` exists or Supabase does not respond)
   and eyeball both apps.

### Form sign-up API

`POST /api/participants` on the form with
`{ name, email, document, consent: true }` (plus the hidden `website`
honeypot). Validated with `validateParticipant` (`packages/core`) and
`requireConsent`: anything but the boolean `true` in `consent` is a 422
`{ error, fields: { consent } }` (`form.messages.termsRequired`), next to the
other field errors. 201 `{ participant }`; 409 on a repeated email. The CSV
import below does not ask for consent.

### CSV import API

`POST /api/participants` on the ruleta with `{ rows: [{ name, email, document }] }`
(max 10,000 rows, else 400). Every row is revalidated server-side; only those
three fields reach the DB. Existing emails are skipped (never overwritten, so a
winner is never reset). Responds `{ inserted, duplicates, invalid }`. The
`import*` strings live in `ruleta.messages`. `listParticipants` pages through
Supabase's row cap, so large imports are fully drawn. POST requires
`Content-Type: application/json` (415 otherwise). Names over 200 characters,
emails over 254 and control characters are rejected as invalid rows.

Limits and caveats: a file with more than 10,000 valid rows is rejected by the
modal (split it); a network cut mid-import can leave some rows imported, and on
retry those rows count as `duplicates` (retrying is safe, nothing is overwritten).

### Prize catalog API

All on the ruleta (service role), JSON bodies, every body revalidated
server-side with the rules of `apps/ruleta/src/lib/prizeCatalog.ts` (ids
are trimmed and lowercased, so Postgres and the mock store match the same
UUID). Errors are
`{ error, code }`: `code` is machine-readable, `error` the user-facing text
from `ruleta.prizeCatalog.messages` (`route*`), except 415, which reuses
`ruleta.messages.importUnsupportedType`. Every route answers 500 `failed` on an
unexpected error, and every POST / PATCH answers 415 `unsupported_type`
without a `Content-Type: application/json` (DELETE does not check it).

- `GET /api/prizes` → `{ prizes: Prize[] }` in catalog order (`sortOrder`,
  then creation), where `Prize` is
  `{ id, name, sponsor, quantity, logoUrl, sortOrder, remaining }` and
  `remaining = quantity - count(participants where prize_id = id)`.
- `POST /api/prizes { name, sponsor?, quantity, logoUrl? }` → `{ prize }`,
  appended at the end of the catalog. `sponsor` / `logoUrl` may be omitted,
  `null` or `""` (stored as null). 400 `invalid_body`.
- `PATCH /api/prizes { id, name?, sponsor?, quantity?, logoUrl? }` →
  `{ prize }`. Absent keys stay as they are; at least one is required.
  400 `invalid_id` / `invalid_body`, 404 `not_found`, 409
  `quantity_below_delivered` (quantity below the units already given out).
- `DELETE /api/prizes { id }` → `{ ok: true }`. 400 `invalid_id`, 404
  `not_found`, 409 `has_winners`.
- `POST /api/winners/batch { prizeId, participantIds }` →
  `{ winners: Participant[] }` in `participantIds` order, with `wonAt`,
  `prizeId` and `prize` (the prize name) set. `participantIds` holds 1 to
  10,000 distinct UUIDs. All or nothing via the SQL function
  `assign_prize_batch`: it locks the prize row, then checks that the prize
  exists, every participant exists, nobody already won and enough units are
  left; the mock store applies the same rules in the same order. 400
  `invalid_body` (not an object, no ids, too many or repeated ids) /
  `invalid_id` (a non-UUID id), 404 `not_found` (prize) /
  `participant_not_found`, 409 `out_of_stock` / `already_won`.
- `GET /api/logos` → `{ logos: string[] }`: the `/logos/<name>` URLs of the
  image files in `apps/ruleta/public/logos/`, sorted, for the catalog's logo
  picker; `[]` when the folder does not exist. Read-only, no input: only
  plain image file names are listed (`apps/ruleta/src/lib/logos.ts`). 500
  `failed` when the folder cannot be read.

Winners of a catalog prize carry `prizeId`; `prize` keeps the name as a
snapshot. Undo and reset clear `prize_id` too. The client calls live in
`apps/ruleta/src/lib/api.ts` (`fetchPrizes`, `createPrize`, `updatePrize`,
`deletePrize`, `assignPrizeBatch`, `fetchLogos`, all rejecting with
`PrizeCatalogApiError`).
Decision: [ADR 0004](docs/decisions/0004-prize-catalog-batch-draw.md).

## QR poster

The wheel's "Show QR" button projects `assets.poster` **full-screen**
(`apps/ruleta/src/components/QrOverlay.tsx`: `h-full w-full object-contain`, Esc
or click closes). The poster is **landscape 1920x1080** so it fills a 16:9
projector edge to edge: left column = logo, headline, subtitle, sponsor chips
(fits ~12); right column = high-error-correction QR on a white card + the form
host in a pill.

```bash
pnpm poster https://your-form.vercel.app
```

writes straight to `apps/ruleta/public/poster.png` (rendered with headless
Chrome/Chromium/Brave; without one it leaves `apps/form/scripts/.poster.html`
to export by hand). Then set `assets.poster: "/poster.png"` and commit the PNG
in the fork. All text, colours and the font come from `siteConfig.poster` — a
fork never edits the script. The template ships `apps/ruleta/public/poster.svg`
as a placeholder (and keeps `assets.poster: "/poster.svg"`).

## Database (Supabase)

Needed for a real event; skip for local/visual work (mock store covers it).

1. Create a Supabase project (free tier is enough).
2. SQL Editor → paste [`supabase/schema.sql`](supabase/schema.sql) → run. It is
   idempotent. Creates `public.participants`, a case-insensitive unique index on
   `email` (drives the `409` on duplicates), the RLS policies both apps rely on,
   `app_ping()` for the keep-alive route, and the prize catalog: the
   `public.prizes` table (no `anon` access), `participants.prize_id`, the
   `assign_prize_batch` function (service role only) and a trigger that keeps
   prizes with winners from being deleted or shrunk below the units given out.

   **Existing project:** run the script again **before** deploying this
   version, to add the prize catalog objects above (`public.prizes`,
   `participants.prize_id`, `assign_prize_batch`, the trigger). Without them
   the wheel's participant list fails (it reads `prize_id`), `pnpm dev` falls back
   to the mock store (its startup probe reads `prize_id` and the
   `prizes` table) and `/api/prizes` /
   `/api/winners/batch` fail. Re-running it is safe: it is idempotent.

3. Env files — Next.js reads `.env.local` from **each app's own directory**:

   ```bash
   cp apps/form/.env.example   apps/form/.env.local
   cp apps/ruleta/.env.example apps/ruleta/.env.local
   ```

| Var                                     | form | ruleta | Value (Supabase → Settings → API)                  |
| --------------------------------------- | :--: | :----: | -------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`              |  ✅  |   ✅   | Project URL                                        |
| `SUPABASE_ANON_KEY`                     |  ✅  |        | `anon` / publishable key                           |
| `SUPABASE_SERVICE_ROLE_KEY`             |      |   ✅   | `service_role` key (server-side only)              |
| `RULETA_BASIC_AUTH`                     |      |  opt.  | `user:password`, only when hosting                 |
| `SMTP_USER` / `SMTP_PASS`               |      |  opt.  | Gmail address + app password: real winner email    |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_FROM` |      |  opt.  | Override the Gmail defaults (`smtp.gmail.com:465`) |

The mock store activates whenever `NEXT_PUBLIC_SUPABASE_URL` is unset. Force it
with `OPENRULETA_MOCK_DB=1` (always mock) / `=0` (always require Supabase).

## Deploy

### `apps/form` — the public half (Vercel)

1. Import the repo; set **Root Directory** to `apps/form`.
2. Env vars: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_ANON_KEY`.
3. Deploy. `apps/form/vercel.json` registers a daily cron to `/api/ping` so the
   free-tier Supabase project isn't paused for inactivity.
4. Generate the projector poster for the deployed URL: `pnpm poster <url>` (see
   [QR poster](#qr-poster)). A bare QR is also available via
   `pnpm --filter @openruleta/form qr <url>`.

The anon key is `INSERT`-only under RLS — safe to ship publicly.

### `apps/ruleta` — the operator half

Uses the **service_role key** and its API routes (incl.
`DELETE /api/participants { all: true }`) are unauthenticated by default.

- **Local (recommended).** `pnpm dev:ruleta` (or build + start via
  `pnpm --filter @openruleta/ruleta`). Leave `RULETA_BASIC_AUTH` unset. Run it on
  the operator's laptop against the same Supabase project — it polls for new
  sign-ups every few seconds.
- **Hosted.** The scripts bind `127.0.0.1`; hosting needs `next start -H 0.0.0.0`
  **together with** `RULETA_BASIC_AUTH="user:password"` (plus the two Supabase
  vars). `apps/ruleta/src/proxy.ts` then challenges every request — pages and API.
  **Never host it without that.** Add host rate-limiting / IP allow-list on top.

## New event fork — checklist

1. Clone the template into a new dir: `git clone <OpenRuleta-url> myconf-ruleta`.
2. `gh repo create <owner>/myconf-ruleta --private`, then
   `git remote set-url origin <new-repo-url>` and push.
3. Customize — §1 config (incl. `poster.*`), §2 theme, §3 assets.
4. Supabase: new project → run `supabase/schema.sql` in the SQL Editor. On an
   existing project, run it **before** deploying this version: without the
   `document` column the form and the wheel's list fail. It moves the anon
   insert grant from `doc_last3` to `document`, so the old form stops accepting
   sign-ups between the SQL and the deploy: don't migrate with sign-ups open.
   A rollback needs the `doc_last3` grant restored. The same run adds the
   prize catalog (`prizes`, `participants.prize_id`, `assign_prize_batch`, the
   guard trigger), which the wheel needs: without it `pnpm dev` falls back to
   the mock store and the prize routes fail. The script is idempotent, so
   running it again is safe.
5. Vercel: `pnpm dlx vercel link` → **Root Directory** `apps/form`, function
   region `gru1` (or the one closest to the Supabase project), env
   `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_ANON_KEY` → deploy.
6. `pnpm poster <deployed-url>` → set `assets.poster: "/poster.png"` → commit.
7. Event day: run the ruleta locally with `apps/ruleta/.env.local` holding
   `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`.
8. After the event: export winners (CSV), **delete the participants** (the table
   holds full ID numbers — personal data), then **pause** the Supabase project
   and the Vercel project.

## Guardrails

- Keep `packages/core` and `packages/ui` free of any `@openruleta/config` import —
  apps wire config into them.
- User-facing strings go in `packages/config`, never inline in components.
- No real third-party logos or event-specific data committed to this repo — it's
  the generic template. Event forks carry their own assets.
- Don't commit `apps/*/AGENTS.md` or `apps/*/CLAUDE.md` — `next dev` regenerates
  them and they're git-ignored.
- `next-env.d.ts` flips between `.next/dev/` and `.next/types/` paths depending on
  whether `dev` or `build` ran last; it's git-ignored — don't stage it.

## Verify before shipping

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

All four run across every workspace. `build` must succeed for both apps.

## Documentation map (read this instead of the code)

1. `AGENTS.md` (this file) - map, how we work, workflow contract.
2. `.agents/CONTEXT.md` - current stack/architecture snapshot and repo facts.
3. `docs/plans/HANDOFF.md` - current state and how to resume, read first if work is mid-flight.
4. `docs/decisions/` - ADRs: why a non-trivial trade-off was decided the way it was.

## Workflow contract

These rules describe this repo's CURRENT reality, detected by `project-init`'s `adopt.sh` on 2026-10-10 - not an aspiration. If a row says "nothing (convention only)", that rule is not mechanically enforced today.

| Rule                                                                                   | Documented   | Enforced by                           |
| -------------------------------------------------------------------------------------- | ------------ | ------------------------------------- |
| Single branch flow - `master` is both base and release branch                          | this section | nothing (convention only)             |
| Branch names observed: feature/ (10),fix/ (4),docs/ (2)                                | this section | nothing (convention only)             |
| PRs merged into `master` via merge commit (17 of last 30 commits are merges)           | this section | nothing (convention only)             |
| ~100% of the last 41 commit subjects on `master` are Conventional Commits              | this section | nothing (convention only)             |
| CI: typecheck, lint, test, build on every PR and push to `master`                      | this section | `.github/workflows/ci.yml`            |
| Repo allows: squash=true, merge-commit=true, rebase=true; delete-branch-on-merge=false | this section | GitHub repo settings (`gh repo view`) |

Changing any rule above: update this table and every enforcement point in the same change, and record it in `docs/decisions/`.

### Recommended (not enforced yet)

- Branch protection on `master` (required status checks, no force-push).

## Documentation rules

- Any decision with a real trade-off (architecture, a hard-to-reverse library/service choice, data model, security trade-off) gets a new ADR under the ADR directory above.
- When work pauses mid-flight, update `docs/plans/HANDOFF.md` before stopping, not after.
- A change that alters architecture, env vars, commands, or deploy updates `AGENTS.md` and `.agents/CONTEXT.md` in the same change.
- Changing any "Workflow contract" rule updates every enforcement point in the same change, per that section above.
