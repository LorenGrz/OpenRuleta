"use client";

import { siteConfig } from "@openruleta/config";

import { pickSegmentFill } from "@/lib/wheelFills";
import {
  fitLabel,
  isUpsideDown,
  LABEL_LINE_HEIGHT,
  LABEL_TEXT_END_RADIUS,
  shortLabel,
  shortLabelFontSize,
  singleLabelFontSize,
} from "@/lib/wheelLabel";

const { wheelSegmentFills, wheelRimColor } = siteConfig.ruleta;

const VB = 100;
const C = VB / 2;
const R = 48;

type WheelEntry = { id: string; name: string };

type Props = {
  entries: WheelEntry[];
  /** Absolute rotation in degrees, controlled by the parent. */
  rotation: number;
  /** Spin animation length in ms (from config). */
  durationMs: number;
  spinning: boolean;
  onSettled: () => void;
  /** Segment fills; defaults to the raffle's two-colour `wheelSegmentFills`. */
  fills?: readonly string[];
  /** Show each entry's whole name (radial, up to two lines) instead of its
   *  first word or initials. */
  fullLabels?: boolean;
  /** Tailwind max-width of the wheel; defaults to the raffle's 820px, or
   *  less when its size container is smaller. */
  maxWidthClassName?: string;
};

function polar(angleDeg: number, radius: number): [number, number] {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return [C + radius * Math.cos(a), C + radius * Math.sin(a)];
}

function segmentPath(i: number, seg: number): string {
  const [x1, y1] = polar(i * seg, R);
  const [x2, y2] = polar((i + 1) * seg, R);
  const largeArc = seg > 180 ? 1 : 0;
  return `M ${C} ${C} L ${x1} ${y1} A ${R} ${R} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

/**
 * Placement of a radial label that ends at the rim. A label that would read
 * upside down (see isUpsideDown) is turned 180° more and anchored from the
 * opposite side, so it still sits against the rim and reads left to right.
 * It follows `rotation`, the wheel's resting (or target) angle: during a spin
 * the labels flip once, as the spin starts, so they are upright when it ends.
 */
function radialPlacement(midDeg: number, rotation: number) {
  const flip = isUpsideDown(midDeg, rotation);
  return {
    x: flip ? C - LABEL_TEXT_END_RADIUS : C + LABEL_TEXT_END_RADIUS,
    textAnchor: flip ? ("start" as const) : ("end" as const),
    transform: `rotate(${midDeg - 90 + (flip ? 180 : 0)} ${C} ${C})`,
  };
}

/**
 * Presentational wheel. All spin math lives in the parent event handler; this
 * component only renders `rotation` and reports when the CSS transition ends.
 */
export function Wheel({
  entries,
  rotation,
  durationMs,
  spinning,
  onSettled,
  fills = wheelSegmentFills,
  fullLabels = false,
  maxWidthClassName = "max-w-[min(820px,100cqmin)]",
}: Props) {
  const n = entries.length;
  const seg = n > 0 ? 360 / n : 360;
  const mid = (i: number) => i * seg + seg / 2;
  const shortLabels = fullLabels
    ? []
    : entries.map((entry) => shortLabel(entry.name, n));
  const shortFont = n > 1 ? shortLabelFontSize(shortLabels, n) : 0;
  const singleLabel = n === 1 ? shortLabels[0] : "";

  return (
    <div className={`relative aspect-square w-full ${maxWidthClassName}`}>
      <div className="absolute -top-2 left-1/2 z-10 -translate-x-1/2 drop-shadow-lg">
        <svg width="34" height="30" viewBox="0 0 34 30" aria-hidden>
          <path d="M17 30 L0 0 L34 0 Z" fill="#ffffff" />
        </svg>
      </div>

      <svg viewBox={`0 0 ${VB} ${VB}`} className="h-full w-full rounded-full">
        <defs>
          <clipPath id="wheel-hub-clip">
            <circle cx={C} cy={C} r={11.5} />
          </clipPath>
        </defs>

        <circle cx={C} cy={C} r={R} fill={wheelRimColor} />
        <g
          style={{
            transform: `rotate(${rotation}deg)`,
            transformOrigin: "50% 50%",
            transition: `transform ${durationMs}ms cubic-bezier(0.16, 1, 0.3, 1)`,
          }}
          onTransitionEnd={() => {
            if (spinning) onSettled();
          }}
        >
          {n === 0 && <circle cx={C} cy={C} r={R} fill={wheelRimColor} />}
          {n === 1 && <circle cx={C} cy={C} r={R} fill={fills[0]} />}
          {n > 1 &&
            entries.map((entry, i) => (
              <path
                key={entry.id}
                d={segmentPath(i, seg)}
                fill={pickSegmentFill(i, n, fills)}
                stroke="#ffffff"
                strokeWidth={0.5}
              />
            ))}

          {fullLabels &&
            n > 1 &&
            entries.map((entry, i) => {
              const { lines, fontSize: size } = fitLabel(entry.name, n);
              const lineHeight = size * LABEL_LINE_HEIGHT;
              const { x, textAnchor, transform } = radialPlacement(
                mid(i),
                rotation,
              );
              return (
                <text
                  key={`t-${entry.id}`}
                  x={x}
                  y={C}
                  fill="#ffffff"
                  fontSize={size}
                  fontWeight={600}
                  textAnchor={textAnchor}
                  dominantBaseline="central"
                  transform={transform}
                >
                  {lines.map((line, k) => (
                    <tspan
                      key={k}
                      x={x}
                      dy={
                        k === 0
                          ? -((lines.length - 1) * lineHeight) / 2
                          : lineHeight
                      }
                    >
                      {line}
                    </tspan>
                  ))}
                </text>
              );
            })}

          {shortFont > 0 &&
            entries.map((entry, i) => {
              const text = shortLabels[i];
              if (!text) return null;
              const { x, textAnchor, transform } = radialPlacement(
                mid(i),
                rotation,
              );
              return (
                <text
                  key={`t-${entry.id}`}
                  x={x}
                  y={C}
                  fill="#ffffff"
                  fontSize={shortFont}
                  fontWeight={600}
                  textAnchor={textAnchor}
                  dominantBaseline="central"
                  transform={transform}
                >
                  {text}
                </text>
              );
            })}
        </g>

        {/* A lone entry has no segment to point at: its name is written
            level across the top of the wheel, outside the spinning group,
            so it always reads upright. */}
        {singleLabel && (
          <text
            x={C}
            y={C - R * 0.6}
            fill="#ffffff"
            fontSize={singleLabelFontSize(singleLabel)}
            fontWeight={600}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {singleLabel}
          </text>
        )}

        <circle
          cx={C}
          cy={C}
          r={12}
          fill="#ffffff"
          stroke="#0b1220"
          strokeWidth={1.2}
        />
        <image
          href={siteConfig.assets.wheelLogo}
          x={C - 11}
          y={C - 11}
          width={22}
          height={22}
          clipPath="url(#wheel-hub-clip)"
          preserveAspectRatio="xMidYMid meet"
        />
      </svg>
    </div>
  );
}
