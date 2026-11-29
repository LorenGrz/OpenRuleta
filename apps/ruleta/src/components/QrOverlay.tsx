"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect } from "react";

import { siteConfig } from "@openruleta/config";
import { buttonClass } from "@/components/buttons";

const m = siteConfig.ruleta.messages;

export function QrOverlay({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div onClick={onClose} className="fixed inset-0 z-[200] bg-black">
      <img
        src={siteConfig.assets.poster}
        alt={m.posterAlt}
        className="h-full w-full object-contain"
      />
      <button
        onClick={onClose}
        className={`absolute right-6 top-6 ${buttonClass("secondary")}`}
      >
        {m.close}
      </button>
    </div>
  );
}
