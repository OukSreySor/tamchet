// The cup picture: a glass cup drawn with SVG. What it shows comes from cupLook()
// in lib/cup.ts, and cup.module.css moves the pieces when a choice changes.

import { useId, type CSSProperties } from "react";
import { sitsOnTop, type CupLook, type CupTopping } from "@/lib/cup";
import styles from "./cup.module.css";

export const CUP_VIEW = { x: 40, y: 0, width: 220, height: 348 };

const CUP_SHAPE = "M78 70 L222 70 L203 318 Q202 332 188 332 L112 332 Q98 332 97 318 Z";
const CUP_MIDDLE = 150;
const CUP_BOTTOM = 334;
const SMALLEST = 0.86; // how big the smallest size is next to the largest

// Size grows from the bottom of the cup. The labels use this to follow the cup.
function cupScale(size: number) {
  return SMALLEST + (1 - SMALLEST) * size;
}

export function scaledX(x: number, size: number) {
  return CUP_MIDDLE + (x - CUP_MIDDLE) * cupScale(size);
}

export function scaledY(y: number, size: number) {
  return CUP_BOTTOM - (CUP_BOTTOM - y) * cupScale(size);
}

// Ice cubes from the top of the drink down: x, y and tilt.
const ICE_SPOTS = [
  [104, 94, -12],
  [160, 91, 9],
  [132, 108, 18],
  [186, 108, -8],
  [90, 119, 7],
  [160, 127, -14],
  [113, 139, 12],
  [184, 143, 10],
  [138, 153, -6],
  [91, 157, -10],
] as const;

const MAX_PILE = 4; // more toppings than this would cover the whole drink
const PILE_STEP = 29; // height of one topping in the pile
const JELLY_TILTS = [-9, 7, -4, 10, -12, 5];
const PEARL_SPOTS = [
  ...Array.from({ length: 6 }, (_, i) => [111 + i * 15.6, 321] as const),
  ...Array.from({ length: 7 }, (_, i) => [103.2 + i * 15.6, 306] as const),
];
const JELLY_SPOTS = Array.from({ length: 12 }, (_, i) => [106.5 + (i % 6) * 17 + (i > 5 ? 3 : 0), i > 5 ? 305 : 320] as const);
const PUDDING_SPOTS = [96.5, 123.5, 150.5, 177.5];

// Toppings that sit on the drink, under the lid.
const TOP_STEP = 10;
const MAX_TOP = 3;
const CRUMB_SPOTS = Array.from({ length: 18 }, (_, i) => [87 + i * 7.4, 90 + ((i * 5) % 4) * 2.5] as const);

// Pieces land a moment apart, in a mixed order, so it looks like they are poured in.
function wait(piece: number): CSSProperties {
  return { "--wait": `${((piece * 7) % 13) * 0.03}s` } as CSSProperties;
}

function TopTopping({ topping }: { topping: CupTopping }) {
  const shown = topping.level !== null && topping.level < MAX_TOP;
  const level = shown ? (topping.level ?? 0) : 0;
  return (
    <g className={styles.pile} style={{ transform: `translateY(${-level * TOP_STEP}px)` }}>
      {topping.kind === "foam" ? (
        <g className={styles.piece} data-in={shown} style={{ "--from": "-60px" } as CSSProperties}>
          <path
            d="M70 88 Q110 82 150 87 Q190 92 230 86 L230 104 Q216 116 204 106 Q192 98 180 110 Q166 122 152 108 Q140 98 128 109 Q114 120 102 107 Q90 98 70 110 Z"
            fill={topping.colour}
          />
        </g>
      ) : (
        CRUMB_SPOTS.map(([x, y], i) => (
          <g key={i} className={styles.piece} data-in={shown} style={{ "--from": "-90px", ...wait(i) } as CSSProperties}>
            <rect x={x} y={y} width="6" height="5" rx="1.5" fill={topping.colour} transform={`rotate(${(i * 37) % 90} ${x + 3} ${y + 2.5})`} />
          </g>
        ))
      )}
    </g>
  );
}

function SunkTopping({ topping }: { topping: CupTopping }) {
  const shown = topping.level !== null && topping.level < MAX_PILE;
  const level = shown ? (topping.level ?? 0) : 0;
  const pieces =
    topping.kind === "pudding"
      ? PUDDING_SPOTS.map((x) => (
          <g key={x} transform={`translate(${x} 305)`}>
            <path d="M0 22 L3 4 Q4 0 8 0 L18 0 Q22 0 23 4 L26 22 Z" fill={topping.colour} />
            <path d="M3 5 Q4 0 8 0 L18 0 Q22 0 23 5 Z" fill="#9a4f16" />
          </g>
        ))
      : topping.kind === "jelly"
        ? JELLY_SPOTS.map(([x, y], i) => (
            <g key={i} transform={`rotate(${JELLY_TILTS[i % JELLY_TILTS.length]} ${x} ${y})`}>
              <rect x={x - 7} y={y - 7} width="14" height="14" rx="3" fill={topping.colour} />
              <rect x={x - 4.5} y={y - 4.5} width="6" height="2.5" rx="1.2" fill="#fff" fillOpacity="0.35" />
            </g>
          ))
        : PEARL_SPOTS.map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="8" fill={topping.colour} />
              <ellipse cx={x - 2.6} cy={y - 3} rx="2.4" ry="1.6" fill="#fff" fillOpacity="0.55" />
            </g>
          ));

  return (
    // The cup is wider higher up, so higher toppings spread out a little.
    <g className={styles.pile} style={{ transform: `translateY(${-level * PILE_STEP}px) scaleX(${1 + level * 0.045})` }}>
      {pieces.map((piece, i) => (
        <g key={i} className={styles.piece} data-in={shown} style={wait(i)}>
          {piece}
        </g>
      ))}
    </g>
  );
}

type CupProps = {
  look: CupLook;
  brandColour: string;
  logoUrl: string | null;
  shopName: string;
};

// The round shape behind the cup. It grows and shrinks together with the cup.
export function CupHalo({ size, colour }: { size: number; colour: string }) {
  return (
    <g className={styles.cup} style={{ transform: `scale(${cupScale(size)})` }}>
      <circle cx={CUP_MIDDLE} cy="186" r="148" fill={colour} opacity="0.12" />
    </g>
  );
}

// Draws inside CUP_VIEW. Put it in an <svg> with that viewBox.
export function Cup({ look, brandColour, logoUrl, shopName }: CupProps) {
  const id = useId();
  const cubes = Math.round(look.ice * ICE_SPOTS.length);
  const sweetness = look.sweetness ?? 0;
  const tea = `hsl(28, ${38 + look.strength * 20}%, ${77 - look.strength * 14}%)`;

  return (
    <g className={styles.cup} style={{ transform: `scale(${cupScale(look.size)})` }}>
      <defs>
        <clipPath id={`${id}inside`}>
          <path d={CUP_SHAPE} />
        </clipPath>
        <clipPath id={`${id}logo`}>
          <circle cx="150" cy="200" r="21" />
        </clipPath>
        <linearGradient id={`${id}shine`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.16" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="0.78" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#2a0f04" stopOpacity="0.32" />
        </linearGradient>
      </defs>

      <ellipse cx="156" cy="335" rx="82" ry="10" fill="#1c0a03" fillOpacity="0.34" />

      {/* Straw */}
      <g transform="rotate(9 165 70)">
        <rect x="158" y="2" width="15" height="150" rx="4" fill="#fff" />
        <rect x="168" y="2" width="5" height="150" rx="2" fill="#000" fillOpacity="0.12" />
      </g>

      {/* Tea and rising sugar, cut to the cup's shape */}
      <g clipPath={`url(#${id}inside)`}>
        <path d={CUP_SHAPE} fill="#fff" fillOpacity="0.22" />
        <rect x="70" y="98" width="160" height="240" className={styles.tea} style={{ fill: tea }} />
        <g
          className={styles.syrup}
          style={{ transform: `scaleY(${0.04 + sweetness * 0.96})`, opacity: sweetness > 0 ? 0.72 : 0 }}
        >
          <path
            d="M70 340 L70 150 Q84 128 90 168 Q95 214 106 196 Q114 178 118 226 Q124 268 136 240 Q146 214 153 252 Q162 280 172 236 Q178 204 188 222 Q196 234 202 176 Q210 126 230 152 L230 340 Z"
            fill="#6b2f10"
          />
        </g>
        <ellipse cx="150" cy="98" rx="71" ry="6" fill="#fff" fillOpacity="0.5" />
      </g>

      {ICE_SPOTS.map(([x, y, tilt], cube) => (
        <g
          key={cube}
          className={styles.piece}
          data-in={cube < cubes}
          style={{ "--from": "-130px", "--wait": `${cube * 0.05}s` } as CSSProperties}
        >
          <g transform={`rotate(${tilt} ${x + 14} ${y + 14})`}>
            <rect x={x} y={y} width="28" height="28" rx="6" fill="#fff" fillOpacity="0.5" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.6" />
            <path d={`M${x + 5} ${y + 15} v-9 h9`} fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      ))}

      {look.toppings
        .filter((topping) => !sitsOnTop(topping.kind))
        .map((topping) => (
          <SunkTopping key={topping.id} topping={topping} />
        ))}
      {/* Foam before crumbs, so crumbs are never hidden under it */}
      <g clipPath={`url(#${id}inside)`}>
        {look.toppings
          .filter((topping) => sitsOnTop(topping.kind))
          .sort((a, b) => Number(a.kind === "crumbs") - Number(b.kind === "crumbs"))
          .map((topping) => (
            <TopTopping key={topping.id} topping={topping} />
          ))}
      </g>

      {/* The shop's sticker */}
      <circle cx="150" cy="200" r="24" fill="#fff" />
      {logoUrl ? (
        <image href={logoUrl} x="129" y="179" width="42" height="42" clipPath={`url(#${id}logo)`} preserveAspectRatio="xMidYMid slice" />
      ) : (
        <>
          <circle cx="150" cy="200" r="21" fill="none" stroke={brandColour} strokeWidth="1.5" />
          <text x="150" y="208" textAnchor="middle" fontSize="23" fontWeight="700" fill="#1d1210">
            {shopName.charAt(0).toUpperCase()}
          </text>
        </>
      )}

      {/* Glass and lid */}
      <path d={CUP_SHAPE} fill={`url(#${id}shine)`} stroke="#fff" strokeOpacity="0.7" strokeWidth="2" />
      <path d="M94 112 L105 296" stroke="#fff" strokeOpacity="0.6" strokeWidth="5" strokeLinecap="round" />
      <path
        d="M84 60 Q90 30 112 30 L188 30 Q210 30 216 60 Z"
        className={styles.fade}
        fill="#fff"
        fillOpacity="0.62"
        style={{ opacity: look.domeLid ? 1 : 0 }}
      />
      <rect x="70" y="60" width="160" height="13" rx="6" fill="#fff" stroke="#000" strokeOpacity="0.1" />
    </g>
  );
}

// A small cup on its own, for lists. The words next to it say what it is, so screen readers skip it.
export function SmallCup({ className, ...cup }: CupProps & { className: string }) {
  return (
    <svg viewBox={`${CUP_VIEW.x} ${CUP_VIEW.y} ${CUP_VIEW.width} ${CUP_VIEW.height}`} className={className} aria-hidden="true">
      <Cup {...cup} />
    </svg>
  );
}
