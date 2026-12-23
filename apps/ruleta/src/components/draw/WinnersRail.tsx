"use client";

import { useEffect, useRef } from "react";

import { siteConfig } from "@openruleta/config";

import { fill } from "@/lib/fill";

const { drawModes } = siteConfig.ruleta;
const bm = siteConfig.ruleta.batchDraw.messages;

type Props = {
  /** Winners shown so far, in reveal order. */
  names: readonly string[];
  /** How many winners the draw has in all. */
  total: number;
};

/**
 * Right-hand column of a multi-winner draw (wheel, slot, grid): each winner
 * joins it as the animation lands on them; the newest is lit, and the list
 * keeps it in view.
 */
export function WinnersRail({ names, total }: Props) {
  const endRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [names.length]);

  return (
    <aside
      className="flex h-full w-60 flex-none flex-col gap-2 overflow-hidden"
      aria-label={fill(bm.railHeading, {
        n: String(names.length),
        total: String(total),
      })}
    >
      <h3 className="flex-none text-sm font-semibold text-white/60">
        {fill(bm.railHeading, {
          n: String(names.length),
          total: String(total),
        })}
      </h3>
      <ol className="flex min-h-0 flex-col gap-1.5 overflow-y-auto">
        {names.map((name, k) => {
          const newest = k === names.length - 1;
          return (
            <li
              key={k}
              ref={newest ? endRef : undefined}
              title={name}
              className="flex flex-none items-center gap-2 rounded-md bg-white/[0.06] px-3 py-2 text-base text-white/85"
              style={
                newest
                  ? {
                      backgroundColor: drawModes.winColor,
                      color: drawModes.winInk,
                    }
                  : undefined
              }
            >
              <span className="w-6 flex-none text-sm tabular-nums opacity-70">
                {k + 1}
              </span>
              <span className="truncate font-medium">{name}</span>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
