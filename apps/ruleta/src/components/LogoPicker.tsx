/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";

import { siteConfig } from "@openruleta/config";

import { FOCUS_RING } from "@/components/focusRing";
import { fetchLogos } from "@/lib/api";
import { logoFileName } from "@/lib/logos";

const m = siteConfig.ruleta.prizeCatalog.messages;

type Props = {
  /** The logo path saved with the prize ("" = no logo). */
  value: string;
  onChange: (path: string) => void;
  /** Id of the visible label that names the picker. */
  labelledBy: string;
  describedBy?: string;
};

type Load =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; logos: string[] };

const TILE = `relative grid aspect-square place-items-center overflow-hidden rounded-lg ring-inset transition disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`;

function tileState(selected: boolean): string {
  return selected
    ? "ring-2 ring-primary"
    : "ring-1 ring-white/15 hover:ring-white/40";
}

/**
 * Logo of a prize, picked with one click from the images in the wheel's
 * `public/logos/` (GET /api/logos), plus "No logo". A saved path that is not
 * in the folder stays selectable, so editing a prize never drops its logo.
 */
export function LogoPicker({
  value,
  onChange,
  labelledBy,
  describedBy,
}: Props) {
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetchLogos(controller.signal)
      .then((logos) => setLoad({ status: "ready", logos }))
      .catch(() => {
        if (!controller.signal.aborted) setLoad({ status: "failed" });
      });
    return () => controller.abort();
  }, []);

  const current = value.trim();
  const logos = load.status === "ready" ? load.logos : [];
  const options =
    current && !logos.includes(current) ? [current, ...logos] : logos;

  return (
    <div>
      <div
        role="group"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        className="grid grid-cols-4 gap-2 sm:grid-cols-6"
      >
        <button
          type="button"
          onClick={() => onChange("")}
          aria-pressed={current === ""}
          className={`${TILE} ${tileState(current === "")} px-1 text-center text-xs font-medium text-white/70`}
        >
          {m.logoNone}
        </button>
        {options.map((path) => {
          const selected = path === current;
          const name = logoFileName(path);
          return (
            <button
              key={path}
              type="button"
              onClick={() => onChange(path)}
              aria-pressed={selected}
              aria-label={name}
              title={name}
              className={`${TILE} ${tileState(selected)} bg-surface p-2`}
            >
              <img
                src={path}
                alt=""
                loading="lazy"
                className="h-full w-full object-contain"
              />
            </button>
          );
        })}
      </div>
      {current && (
        <p className="mt-2 truncate text-xs text-white/60">
          {logoFileName(current)}
        </p>
      )}
      {load.status === "failed" && (
        <p role="alert" className="mt-2 text-xs text-error">
          {m.logoLoadFailed}
        </p>
      )}
      {load.status === "ready" && logos.length === 0 && (
        <p className="mt-2 text-xs text-white/50">{m.logoEmpty}</p>
      )}
    </div>
  );
}
