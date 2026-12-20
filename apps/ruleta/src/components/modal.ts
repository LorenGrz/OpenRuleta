// The wheel's modal shell, shared by every dialog. Colours come from theme
// tokens (`--color-panel`, `--color-heading` in packages/ui/src/theme.css),
// so a fork changes the palette there. Full class names so Tailwind finds them.

/** Dimmed, blurred overlay that centres the dialog, without a stacking level. */
export const MODAL_OVERLAY =
  "fixed inset-0 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm";

/** The usual backdrop: the overlay at the dialogs' stacking level. */
export const MODAL_BACKDROP = `${MODAL_OVERLAY} z-[100]`;

/** The dialog surface; add width, height and layout classes next to it. */
export const MODAL_PANEL =
  "rounded-2xl border border-white/10 bg-panel text-white shadow-2xl";

/** Small-caps dialog title. */
export const MODAL_TITLE =
  "text-sm font-semibold uppercase tracking-[0.2em] text-heading";
