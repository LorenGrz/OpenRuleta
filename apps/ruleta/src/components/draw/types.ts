import type { SoundEngine } from "@/lib/sound/types";

export const DRAW_MODE_IDS = ["wheel", "slot", "grid", "plinko"] as const;

export type DrawModeId = (typeof DRAW_MODE_IDS)[number];

export function isDrawModeId(value: unknown): value is DrawModeId {
  return (
    typeof value === "string" &&
    (DRAW_MODE_IDS as readonly string[]).includes(value)
  );
}

/** What a draw mode needs of each entry: raffle participants and prizes both fit. */
export type DrawEntry = { id: string; name: string };

/**
 * Contract every draw mode implements. The winners are chosen by the client
 * before any animation; a mode only animates towards them, one after the
 * other in the given order (one at a time for the wheel, slot and grid; all
 * in one run for plinko).
 */
export type DrawModeProps = {
  /** Frozen pool while a draw runs; the live pool otherwise. */
  pool: DrawEntry[];
  /**
   * Pre-chosen winners (distinct pool indices, in reveal order), or null when
   * no draw is running or awaiting confirmation. One for a single draw.
   */
  winnerIndices: readonly number[] | null;
  /** Bumped once per Spin click; a new value with winners starts an animation. */
  runId: number;
  /** Call once per winner revealed, with its position in `winnerIndices`. */
  onWinner(k: number): void;
  /** Call exactly once per run, when the animation of the last winner has come to rest. */
  onSettled(): void;
  /**
   * The operator skipped the rest of the run: stop animating where you are
   * (the client has already settled it); never call `onSettled` for it.
   */
  stopped: boolean;
  sound: SoundEngine;
  reducedMotion: boolean;
};
