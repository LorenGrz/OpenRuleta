# 0005. Draw modes animate every winner of a batch

## Status

Accepted

## Date

2026-12-22

## Context

The batch draw (ADR 0004) picks N winners at once, but every draw mode only
animated towards the first one; the other N - 1 appeared all at once in the
reveal modal. At a live event the audience saw one winner on screen and then
several names on the confirmation screen.

## Decision

The draw mode contract (`components/draw/types.ts`) takes `winnerIndices`
(distinct pool indices, in the batch's slot order) instead of one
`winnerIndex`, reports each winner with `onWinner(k)` and still calls
`onSettled` once, after the last one. Each mode sequences the steps itself:
the wheel spins, the slot scrolls and the grid sweeps once per winner (the
grid over the cards still unwon); plinko drops every winner into the centre
bin in one run, at spread moments, and pins them at the top of its ticker.
The first step keeps the mode's own duration; the follow-ups last 1.5 s and
shrink (down to 0.4 s) so they fit about 20 s together (`planDrawSteps` in
`lib/draw/drawSequence.ts`). While a multi-winner draw animates, Spin becomes
"Skip", which sets `stopped` (the mode's run is cleaned up) and opens the
reveal at once. The wheel, slot and grid list the winners in a rail beside
the stage (`WinnersRail`), laid out from the Spin click so the mode is
resized once, before it animates. With one winner nothing changes.

## Alternatives considered

- **The client runs N separate draws (one `runId` per winner)** — keeps the
  modes single-winner, but plinko's one-run drop and the grid's "won cards stay
  lit" need state across runs anyway, and every run boundary would repeat the
  settle guards (I2, I3) and the mode's reset between winners.
- **One animation that marks all N at once** — fastest, but it is what the
  audience could not follow.

## Consequences

- A new draw mode must handle a list of winners and call `onWinner` per
  winner; registry `listsWinners` tells the stage whether it shows its own
  list (plinko) or gets the rail.
- A big batch with the minimum step (0.4 s) runs past the 20 s budget above
  50 winners; "Skip" covers that.
- The single-winner path (empty catalog, "Other prize", the stand prize wheel)
  is the N = 1 case of the same code.
