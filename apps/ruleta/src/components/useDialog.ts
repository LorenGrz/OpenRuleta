"use client";

import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Open dialogs, oldest first. Only the last one (e.g. a confirm dialog opened
// from another dialog) handles Escape and Tab.
const openDialogs: symbol[] = [];

/**
 * Keyboard behaviour of a modal dialog: moves focus to `initialFocus` (or the
 * dialog) on open and back to the trigger on close, closes on Escape and traps
 * Tab inside `dialogRef`. With dialogs stacked, only the topmost one reacts.
 */
export function useDialog(
  dialogRef: RefObject<HTMLElement | null>,
  initialFocus: RefObject<HTMLElement | null>,
  onClose: () => void,
): void {
  const tokenRef = useRef<symbol | null>(null);
  useEffect(() => {
    const token = Symbol("dialog");
    tokenRef.current = token;
    openDialogs.push(token);
    return () => {
      const i = openDialogs.lastIndexOf(token);
      if (i !== -1) openDialogs.splice(i, 1);
    };
  }, []);

  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    (initialFocus.current ?? dialogRef.current)?.focus();
    return () => previous?.focus();
  }, [dialogRef, initialFocus]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== tokenRef.current) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const items = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [dialogRef, onClose]);
}
