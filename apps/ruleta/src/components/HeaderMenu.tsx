"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { siteConfig } from "@openruleta/config";
import { ICON_BUTTON } from "@/components/buttons";

const m = siteConfig.ruleta.messages;
const catalogMessages = siteConfig.ruleta.prizeCatalog.messages;

type RaffleItems = {
  /** Raffle-only menu items (default). */
  raffle?: true;
  onRefresh: () => void;
  refreshing: boolean;
  onExportParticipantsCsv: () => void;
  onImportCsv: () => void;
  /** Importing is blocked during a spin, with a winner modal open, or while busy. */
  importDisabled: boolean;
  /** Opens the prize catalog ("Prizes"). */
  onPrizeCatalog: () => void;
  /** Blocked under the same conditions as importing. */
  prizeCatalogDisabled: boolean;
  onDeleteAll: () => void;
  deletingAll: boolean;
};

/** The prize wheel menu has no participant items, only the shared ones. */
type NoRaffleItems = { raffle: false };

type Props = (RaffleItems | NoRaffleItems) & {
  soundOn: boolean;
  onToggleSound: () => void;
  /** Slot for another feature (e.g. a draw-mode selector) to render as extra
   *  menu content, after the built-in items. */
  extra?: ReactNode;
};

/** Header hamburger menu: accessible dropdown (`aria-haspopup`,
 *  `aria-expanded`, `role="menu"`/`menuitem`) with arrow-key navigation,
 *  closing on Escape or an outside click, and focus returning to the
 *  trigger button on close. */
export function HeaderMenu(props: Props) {
  const { soundOn, onToggleSound, extra } = props;
  const raffle = props.raffle === false ? null : props;
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  const focusItem = useCallback((index: number) => {
    const items = itemRefs.current.filter(
      (el): el is HTMLButtonElement => el !== null,
    );
    if (items.length === 0) return;
    const next = ((index % items.length) + items.length) % items.length;
    items[next]?.focus();
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    focusItem(0);

    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        menuRef.current?.contains(target) ||
        buttonRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      const items = itemRefs.current.filter(
        (el): el is HTMLButtonElement => el !== null,
      );
      const index = items.findIndex((el) => el === document.activeElement);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        focusItem(index + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        focusItem(index - 1);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close, focusItem]);

  function runAndClose(action: () => void) {
    close();
    action();
  }

  // The colour lives only in the variants: two text colours on one element
  // resolve by stylesheet order, not by class order.
  const itemBase =
    "flex w-full items-center px-4 py-2 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-40";
  const itemClass = `${itemBase} text-white hover:bg-white/10`;
  const dangerItemClass = `${itemBase} font-medium text-error hover:bg-error/15`;

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={open ? m.menuClose : m.menuOpen}
        title={m.menu}
        onClick={() => setOpen((o) => !o)}
        className={ICON_BUTTON}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
        </svg>
      </button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={m.menu}
          className="absolute right-0 top-full z-[150] mt-2 w-56 overflow-hidden rounded-lg border border-white/10 bg-panel-sunken py-1 shadow-xl"
        >
          {raffle && (
            <>
              <button
                ref={(el) => {
                  itemRefs.current[0] = el;
                }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={raffle.refreshing}
                onClick={() => runAndClose(raffle.onRefresh)}
                className={itemClass}
              >
                {raffle.refreshing ? m.refreshing : m.refresh}
              </button>

              <button
                ref={(el) => {
                  itemRefs.current[1] = el;
                }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => runAndClose(raffle.onExportParticipantsCsv)}
                className={itemClass}
              >
                {m.exportParticipantsCsv}
              </button>

              <button
                ref={(el) => {
                  itemRefs.current[2] = el;
                }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={raffle.importDisabled}
                onClick={() => runAndClose(raffle.onImportCsv)}
                className={itemClass}
              >
                {m.importCsv}
              </button>

              <button
                ref={(el) => {
                  itemRefs.current[3] = el;
                }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={raffle.prizeCatalogDisabled}
                onClick={() => runAndClose(raffle.onPrizeCatalog)}
                className={itemClass}
              >
                {catalogMessages.menuItem}
              </button>
            </>
          )}

          <button
            ref={(el) => {
              itemRefs.current[4] = el;
            }}
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={() => runAndClose(onToggleSound)}
            className={itemClass}
          >
            {soundOn ? m.muteSound : m.unmuteSound}
          </button>

          {extra}

          {/* Destructive, so last and set apart: a divider and error text. */}
          {raffle && (
            <>
              <div role="separator" className="my-1 border-t border-white/10" />
              <button
                ref={(el) => {
                  itemRefs.current[5] = el;
                }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={raffle.deletingAll}
                onClick={() => runAndClose(raffle.onDeleteAll)}
                className={dangerItemClass}
              >
                {raffle.deletingAll ? m.deletingAll : m.deleteAll}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
