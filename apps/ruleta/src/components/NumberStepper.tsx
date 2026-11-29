"use client";

import { siteConfig } from "@openruleta/config";

import { ICON_BUTTON } from "@/components/buttons";
import { FOCUS_RING } from "@/components/focusRing";
import { fill } from "@/lib/fill";
import { canStep, stepValue } from "@/lib/stepper";

const m = siteConfig.ruleta.messages;

type Props = {
  id?: string;
  /** Raw text of the input: whatever the operator typed. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  min: number;
  max: number;
  /** Names the − / + buttons ("Fewer winners", …). */
  label: string;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
};

/**
 * Whole-number input with − / + buttons and no native spinner arrows (it is a
 * text input with a numeric keyboard). The buttons stop at `min` / `max`;
 * typing stays free and is validated by the caller.
 */
export function NumberStepper({
  id,
  value,
  onChange,
  onBlur,
  min,
  max,
  label,
  invalid = false,
  describedBy,
  disabled = false,
}: Props) {
  const step = (delta: number) => onChange(stepValue(value, delta, min, max));
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => step(-1)}
        disabled={disabled || !canStep(value, -1, min, max)}
        aria-label={fill(m.stepperDecrease, { label })}
        aria-controls={id}
        className={ICON_BUTTON}
      >
        <span aria-hidden>−</span>
      </button>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={`h-9 w-14 rounded-lg border border-white/15 bg-white/5 px-2 text-center text-sm tabular-nums text-white outline-none transition focus:border-primary aria-[invalid=true]:border-error disabled:opacity-40 ${FOCUS_RING}`}
      />
      <button
        type="button"
        onClick={() => step(1)}
        disabled={disabled || !canStep(value, 1, min, max)}
        aria-label={fill(m.stepperIncrease, { label })}
        aria-controls={id}
        className={ICON_BUTTON}
      >
        <span aria-hidden>+</span>
      </button>
    </div>
  );
}
