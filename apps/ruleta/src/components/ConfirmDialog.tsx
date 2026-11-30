"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { siteConfig } from "@openruleta/config";

import { buttonClass } from "@/components/buttons";
import { FOCUS_RING } from "@/components/focusRing";
import { MODAL_BACKDROP, MODAL_PANEL, MODAL_TITLE } from "@/components/modal";
import { matchesConfirmWord } from "@/lib/confirmWord";

import { useDialog } from "./useDialog";

export type ConfirmOptions = {
  title: string;
  message: string;
  confirmLabel: string;
  /** Defaults to `ruleta.messages.confirmCancel`. */
  cancelLabel?: string;
  /** Destructive action: the confirm button uses the `dangerSolid` variant. */
  danger?: boolean;
  /**
   * The confirm button stays disabled until `word` is typed (letter case and
   * surrounding spaces ignored); `label` names the input.
   */
  typeToConfirm?: { word: string; label: string };
};

type Props = {
  options: ConfirmOptions;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * The wheel's confirm dialog (instead of `window.confirm`): the shared modal
 * shell, focus on Cancel (or on the input of a type-to-confirm), Escape and a
 * click outside cancel. Rendered in a portal so it sits above any dialog that
 * opened it.
 */
export function ConfirmDialog({ options, onConfirm, onCancel }: Props) {
  const titleId = useId();
  const messageId = useId();
  const inputId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const { typeToConfirm } = options;
  useDialog(dialogRef, typeToConfirm ? inputRef : cancelRef, onCancel);

  const ready = !typeToConfirm || matchesConfirmWord(typed, typeToConfirm.word);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (ready) onConfirm();
  }

  return createPortal(
    <div
      className={MODAL_BACKDROP}
      // Clicks must not reach a dialog underneath (React events bubble
      // through portals): a click outside only cancels this one.
      onClick={(e) => {
        e.stopPropagation();
        onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md p-6 text-left ${MODAL_PANEL}`}
      >
        <form onSubmit={submit} className="flex flex-col gap-4">
          <h3 id={titleId} className={MODAL_TITLE}>
            {options.title}
          </h3>
          <p id={messageId} className="text-sm text-white/80">
            {options.message}
          </p>
          {typeToConfirm && (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={inputId}
                className="text-sm font-medium text-white/60"
              >
                {typeToConfirm.label}
              </label>
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className={`h-11 rounded-lg border border-white/15 bg-panel-sunken px-3 text-base text-white outline-none transition focus:border-primary ${FOCUS_RING}`}
              />
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              ref={cancelRef}
              type="button"
              onClick={onCancel}
              className={buttonClass("ghost")}
            >
              {options.cancelLabel ?? siteConfig.ruleta.messages.confirmCancel}
            </button>
            <button
              type="submit"
              disabled={!ready}
              // Disabled (word not typed yet) it fades like any family button.
              className={buttonClass(
                options.danger ? "dangerSolid" : "primary",
              )}
            >
              {options.confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

type Request = { id: number; options: ConfirmOptions };

/**
 * `const { confirm, dialog } = useConfirm()`; render `{dialog}` once, then
 * `if (!(await confirm({...}))) return;`. Resolves false on cancel, when a
 * new request replaces one still open, and when the owner unmounts.
 */
export function useConfirm(): {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  dialog: ReactNode;
  open: boolean;
} {
  const [request, setRequest] = useState<Request | null>(null);
  const resolveRef = useRef<((ok: boolean) => void) | null>(null);

  // A caller awaiting `confirm` never hangs when its owner unmounts.
  useEffect(
    () => () => {
      resolveRef.current?.(false);
      resolveRef.current = null;
    },
    [],
  );

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        resolveRef.current?.(false);
        resolveRef.current = resolve;
        setRequest((r) => ({ id: (r?.id ?? 0) + 1, options }));
      }),
    [],
  );

  const settle = useCallback((ok: boolean) => {
    const resolve = resolveRef.current;
    resolveRef.current = null;
    setRequest(null);
    resolve?.(ok);
  }, []);
  const accept = useCallback(() => settle(true), [settle]);
  const cancel = useCallback(() => settle(false), [settle]);

  const dialog = request ? (
    <ConfirmDialog
      key={request.id}
      options={request.options}
      onConfirm={accept}
      onCancel={cancel}
    />
  ) : null;

  return { confirm, dialog, open: request !== null };
}
