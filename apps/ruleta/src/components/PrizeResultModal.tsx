"use client";

import { useEffect, useId, useRef } from "react";
import confetti from "canvas-confetti";

import { siteConfig } from "@openruleta/config";

import { useDialog } from "./useDialog";
import { buttonClass } from "@/components/buttons";
import { MODAL_BACKDROP, MODAL_TITLE } from "@/components/modal";

const m = siteConfig.ruleta.prizeWheel.messages;
const confettiColors = siteConfig.ruleta.confettiColors;

type Props = {
  prize: string;
  reducedMotion: boolean;
  onClose: () => void;
};

/** Shows the prize that came up, with confetti. Nothing is stored. */
export function PrizeResultModal({ prize, reducedMotion, onClose }: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialog(dialogRef, closeRef, onClose);

  useEffect(() => {
    if (reducedMotion) return;
    const end = Date.now() + 1200;
    let frame = 0;
    const tick = () => {
      confetti({
        particleCount: 4,
        angle: 60,
        spread: 70,
        origin: { x: 0 },
        colors: confettiColors,
      });
      confetti({
        particleCount: 4,
        angle: 120,
        spread: 70,
        origin: { x: 1 },
        colors: confettiColors,
      });
      if (Date.now() < end) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      confetti.reset();
    };
  }, [reducedMotion]);

  return (
    <div className={MODAL_BACKDROP}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-2xl border border-white/10 bg-panel p-8 text-center shadow-2xl"
      >
        <h3 id={titleId} className={MODAL_TITLE}>
          {m.resultHeading}
        </h3>
        <p className="my-6 break-words rounded-xl border border-white/10 bg-panel-sunken p-6 text-3xl font-bold text-white">
          {prize}
        </p>
        <button
          ref={closeRef}
          onClick={onClose}
          className={buttonClass("primary", "lg", { block: true })}
        >
          {m.resultClose}
        </button>
      </div>
    </div>
  );
}
