# OpenRuleta - Repository Context

## Purpose

A self-hostable raffle toolkit, backed by Supabase. Two small Next.js apps that share one database:

## Stack

- package.json (pnpm) - scripts: build,dev,dev:form,dev:ruleta,format,format:check,lint,mock:reset,mock:seed,poster,test,typecheck
- Node 24 (`.nvmrc`, `engines.node >=24`); pnpm from `packageManager`.

## Commands

See AGENTS.md for detected commands.

## Repo facts

- Owner: LorenGrz
- Base branch: `master`. Single branch flow on `master`. See "Workflow contract" in AGENTS.md for the full picture and what's actually enforced.

## Current state

- CI (ADR 0003): `.github/workflows/ci.yml` runs `pnpm install --frozen-lockfile`,
  typecheck, lint, test and build on every PR and push to `master`. No
  `format:check`, no branch protection.
- `pnpm dev` runs `scripts/dev.mjs`: one startup Supabase probe (`limit=0` on `participants` and `prizes`); on failure both apps start with `OPENRULETA_MOCK_DB=1` and a console warning. `dev:form`/`dev:ruleta` skip the probe; no runtime/production fallback.
- `apps/ruleta` has two app modes, chosen by `useAppMode` (`localStorage`
  `<slug>-ruleta-app-mode`) in `RuletaApp`: the raffle (`RuletaClient`) and the
  stand prize wheel (`PrizeWheelClient`, no API, no polling).
- Prize wheel: pure rules in `src/lib/prizes.ts` (`parsePrizes`,
  `pickWeightedIndex`, editor validation), prizes in `localStorage`
  (`usePrizes`), edited in `PrizesEditorModal`. Config under
  `siteConfig.ruleta.prizeWheel`.
- Participants can be bulk-imported from CSV (`/api/participants` import,
  `ImportCsvModal`, batches of 100). The form stores the full document
  (ADR 0002); it reaches the operator's browser via the local API and is only
  rendered in the CSV exports. The wheel app binds `127.0.0.1`.
- Skipped participants (`skipIds`) live in `RuletaApp` so they survive a mode switch.
- Raffle prize catalog (ADR 0004): table `prizes` + `participants.prize_id`
  (the `prize` text stays as a name snapshot), `remaining` computed from the
  winners. Core: `listPrizes`/`createPrize`/`updatePrize`/`deletePrize`/
  `assignPrizeBatch` (`prize-catalog.ts`, its Supabase branch behind the
  `PrizeDb` surface faked in `prize-catalog-db.test.ts`; SQLSTATE codes in
  `prize-errors.ts`;
  the mock store mirrors the SQL function `assign_prize_batch` and the
  `prizes` guard trigger and must be kept in step with the SQL). Ruleta: route
  handlers `api/prizes` and `api/winners/batch` (contracts in AGENTS.md),
  body rules in `lib/prizeCatalog.ts`, client calls in `lib/api.ts`,
  `usePrizeCatalog` held by `RuletaClient`, `PrizeCatalogModal` from the
  "Prizes" menu item. The mock store starts with it empty (`pnpm mock:seed`
  loads the example prizes).
- Batch draw (catalog not empty): the draw bar picks a prize and N
  (`useBatchSetup`, default min(units left, pool); a "no prize from the list"
  option keeps the one-winner flow, untouched with an empty catalog). Spin
  draws with `lib/pickWinners.ts` (pure), the mode animates every winner in
  slot order (ADR 0005: one wheel spin / reel scroll / grid sweep each, the
  first one long and the rest short via `planDrawSteps` in
  `lib/draw/drawSequence.ts`; plinko drops them all in one run and pins them
  in its ticker; the others list them in `WinnersRail`; Spin turns into
  "Skip"), then `BatchRevealModal` (one `BatchRevealCard` per slot) confirms all
  with `assignPrizeBatch`. Batch state (`Batch = { prize, slots }`, slots in
  draw order, `null` = empty place) lives in `useBatchDraw`, over the pure
  reducer and guards of `lib/batchDrawState.ts` (double-confirm guard, a failed
  confirm keeps the reveal open, `planRedraw`); the draw bar's prize and N rules
  are `resolveBatchSetup` in `lib/batchSetup.ts`: a chosen prize that runs out
  stays chosen (`soldOut`, Spin off, `soldOutHint` under the bar), and a
  confirmed batch makes its prize the explicit choice. "Redraw" on a card (its
  winner is absent) adds the absentee to `skipIds` and redraws only that place;
  "Donated" (the winner gives the prize away) redraws it the same way but
  leaves them out of `skipIds`, so they play for the next prize (both never
  come back into the same batch: the reducer's `absent`) (`lib/redrawSlot.ts`,
  pure: excludes the batch and the absentees); with nobody left the place is
  empty and "Confirm all" sends the filled ones (disabled with none).
- `WinnersModal` groups winners by catalog prize once one has a `prizeId`
  (`groupWinnersByPrize` in `lib/winnersByPrize.ts`): prizes with winners in
  `sortOrder` with `quantity - remaining`/`quantity`, then the free-text
  winners, then one `notDrawnYet` line with the prizes nobody won yet. The catalog reloads when the modal opens
  and after an undo. `winnersCsvRows` builds the 6-column winners CSV
  (with `sponsor`).
- The SQL (`assign_prize_batch`, the guard trigger) has never run against a
  real Supabase project, and the multi-prize UI has not been checked in a
  browser (see `docs/plans/HANDOFF.md`).
- Confirmations: `components/ConfirmDialog.tsx` (`ConfirmDialog` +
  `useConfirm`, `await confirm({...})`, optional type-to-confirm word, rules
  in `lib/confirmWord.ts`) replaces every `window.confirm` (delete one / all
  participants, reset, undo win, delete catalog prize, restore prize-wheel
  defaults). `useDialog` keeps a stack: only the topmost dialog handles Escape
  and Tab. `window.prompt` is still used to edit a free-text prize.
- The form API requires `consent: true` (`validateParticipant` with
  `requireConsent`, 422 with a `consent` field error); the form shows it with
  the other field errors. The CSV import does not ask for it.
- Shared wheel helpers: `lib/fill.ts` (config `{key}` placeholders and
  `plural(n, { one, other })`),
  `components/focusRing.ts` (`FOCUS_RING`), `lib/http.ts` (`isJson` for the
  JSON-only write routes). Catalog length limits and `cleanOptional` live once
  in core `prize-rules.ts`.
- One button family: `buttonClass(variant, size)` in `components/buttons.ts`
  (primary, secondary, ghost, danger, dangerSolid for a destructive confirm;
  sm, md, lg) plus `ICON_BUTTON`,
  `ICON_BUTTON_LG` and `ICON_BUTTON_DANGER` (destructive icon buttons); only the
  big "Spin" pills keep their own style. Number inputs use `NumberStepper`
  (text input, numeric keyboard, − / +, no native spinner, `size` md or lg;
  rules in `lib/stepper.ts`). Every dialog uses `components/modal.ts` (`MODAL_BACKDROP`,
  or `MODAL_OVERLAY` plus its own z-index, `MODAL_PANEL`, `MODAL_TITLE`) over the theme tokens `panel`,
  `panel-sunken` and `heading`.
- Logo picker: `LogoPicker` in the catalog form lists `public/logos/` through
  the read-only `GET /api/logos` (`lib/logos.ts` keeps plain image names, `lib/logosDir.ts` reads the folder,
  sorted); `logoUrl` stays the saved path.
- Raffle stage (`RuletaClient`): title, then the draw mode filling the free
  height (the wheel caps at 820px and shrinks with `100cqmin`), then one
  control bar across the stage (prize + count, Spin, winners, reset) with the
  messages on one line below (always laid out one line tall, `min-h-5`, so
  a message coming or going never resizes the draw mode). The bar is a container: from 51rem a
  three-column grid keeps Spin centred (the select takes its column's free
  width and truncates, prize and count never split; the chosen option shows
  only the name, its units left go on the count label, its whole name on the
  messages line as `chosenPrize`; texts from the pure `prizeOptionText`,
  `countLabelText` and `chosenPrizeText` in `lib/batchSetup.ts`) and winners / reset sit in the right column against
  Spin: md and stacked when they don't fit up to 82rem, lg in one row from
  82rem (`ROUND_ACTION_SIZE`); that column keeps its height (`min-h-20`)
  before they appear, so the bar never grows; narrower bars wrap (lg).
- Draw modes receive `DrawEntry[]` (`{ id, name }`) and `winnerIndices`
  (reveal order), call `onWinner(k)` per winner and `onSettled` once, and
  stop when `stopped` (Skip); `Wheel` takes optional
  `fills`, `fullLabels` and `maxWidthClassName`.
- Wheel labels (`lib/wheelLabel.ts`) are radial and end at the rim; one that
  would read upside down (screen angle past 180°, `rotation` included) turns
  180° (`isUpsideDown`). Raffle labels: first name up to 40 entries, initials
  up to 60, none above, one font for all (`shortLabelFontSize`); a lone entry
  is written level. Grid cards wrap names onto two lines (`fitGrid` sizes the
  font for them), or keep one truncated line (`lines: 1`) once the minimum
  font leaves no room for two; the card number sits in a left gutter (none on the winning card)
  (`gridNumberGutterEm`). "Delete all" sits last in the menu, after a divider. The
  `Marquee` never pauses on hover (only `prefers-reduced-motion` stops it).

Last validated: 2026-11-29
