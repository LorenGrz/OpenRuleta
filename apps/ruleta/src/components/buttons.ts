// The wheel's one button family. Every class name is written out in full
// (not built from parts) so Tailwind finds it in the source.
//
// - primary: the action a dialog exists for (Save, Confirm all, Import).
// - secondary: other actions on a row or a header (Edit, Close, Export).
// - ghost: the way out or a low-stakes action (Cancel, Skip).
// - danger: destructive actions (Delete); quiet until hovered.
// - dangerSolid: the confirm button of a destructive action (a confirm
//   dialog's "Delete all"); solid, like primary, so it reads as the action.
//
// The main "Spin" call to action of each mode keeps its own pill style.

import { FOCUS_RING } from "@/components/focusRing";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "dangerSolid";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "inline-flex items-center justify-center gap-1.5 rounded-lg transition disabled:cursor-not-allowed disabled:opacity-40";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary font-semibold text-white hover:bg-primary-hover",
  secondary: "bg-white/10 font-medium text-white hover:bg-white/20",
  ghost: "font-medium text-white/70 hover:bg-white/10 hover:text-white",
  danger: "font-medium text-white/70 hover:bg-error/15 hover:text-error",
  dangerSolid: "bg-error font-semibold text-white hover:bg-error/90",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2 text-sm",
  lg: "px-6 py-3 text-base",
};

/** Classes of a wheel button; `block` stretches it to the container's width. */
export function buttonClass(
  variant: ButtonVariant,
  size: ButtonSize = "md",
  options: { block?: boolean } = {},
): string {
  return [
    BASE,
    VARIANTS[variant],
    SIZES[size],
    options.block ? "w-full" : "",
    FOCUS_RING,
  ]
    .filter(Boolean)
    .join(" ");
}

const ICON_SHAPE =
  "inline-flex flex-none items-center justify-center rounded-lg bg-white/10 font-medium leading-none text-white transition disabled:cursor-not-allowed disabled:opacity-40";

const ICON_BASE = `${ICON_SHAPE} h-9 w-9 text-lg`;
const ICON_BASE_LG = `${ICON_SHAPE} h-11 w-11 text-xl`;
const ICON_NEUTRAL = `hover:bg-white/20 ${FOCUS_RING}`;

/** Square icon button (− / + steppers, menu, close icons). */
export const ICON_BUTTON = `${ICON_BASE} ${ICON_NEUTRAL}`;

/** Larger square icon button, for the stage's draw bar (− / + of the count). */
export const ICON_BUTTON_LG = `${ICON_BASE_LG} ${ICON_NEUTRAL}`;

/** Square icon button of a destructive action (delete, remove): error tint on hover. */
export const ICON_BUTTON_DANGER = `${ICON_BASE} hover:bg-error/20 hover:text-error ${FOCUS_RING}`;
