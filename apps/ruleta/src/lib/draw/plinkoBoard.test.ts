import assert from "node:assert/strict";
import { test } from "node:test";

import { pegXs, plinkoGeometry } from "./plinkoBoard.ts";

const ROWS = 12;
// Wide and short (the projected stage), square, tall and narrow (a phone).
const BOXES: [number, number][] = [
  [1024, 560],
  [1400, 620],
  [700, 700],
  [360, 640],
  [200, 120],
];

test("plinkoGeometry: the bins end inside the box", () => {
  for (const [w, h] of BOXES) {
    const g = plinkoGeometry(w, h, ROWS);
    assert.ok(
      g.binTop + g.binHeight <= h + 1e-9,
      `${w}x${h}: bins end at ${g.binTop + g.binHeight}`,
    );
    assert.ok(g.top > 0, `${w}x${h}: first row at ${g.top}`);
  }
});

test("plinkoGeometry: the widest peg row fits the box width", () => {
  for (const [w, h] of BOXES) {
    const g = plinkoGeometry(w, h, ROWS);
    const xs = pegXs(g, ROWS - 1);
    assert.ok(xs[0] - g.pegRadius >= 0, `${w}x${h}: left peg at ${xs[0]}`);
    assert.ok(
      xs[xs.length - 1] + g.pegRadius <= w,
      `${w}x${h}: right peg at ${xs[xs.length - 1]}`,
    );
  }
});

test("plinkoGeometry: a wide, short box uses its full height", () => {
  // Height-limited: the board's vertical extent (top margin to the bins'
  // bottom) takes up almost all of it, not a fixed share.
  const h = 560;
  const g = plinkoGeometry(1400, h, ROWS);
  assert.ok(
    g.binTop + g.binHeight >= h * 0.95,
    `bins end at ${g.binTop + g.binHeight}`,
  );
  // A larger board than the old height / (rows + 4) sizing.
  assert.ok(g.spacing > h / (ROWS + 4));
});

test("plinkoGeometry: a narrow box is limited by its width and centres the board", () => {
  const g = plinkoGeometry(360, 900, ROWS);
  assert.equal(g.spacing, 360 / (ROWS + 1 + 1.5));
  assert.equal(g.centerX, 180);
  const below = 900 - (g.binTop + g.binHeight);
  assert.ok(below > g.spacing, "spare height is split above and below");
});
