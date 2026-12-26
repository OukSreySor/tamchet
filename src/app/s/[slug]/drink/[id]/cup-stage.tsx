"use client";

// The cup with labels that point at its parts. Each label shows the current choice,
// and tapping it opens that question below. Groups that change nothing on the cup
// have no label; the tabs under the cup still reach them.

import { CUP_VIEW, Cup, CupHalo, scaledX, scaledY } from "@/components/cup";
import type { BuilderGroup, Picks } from "@/lib/builder";
import { cupLook, groupLayer, isTopGroup, pickedNames } from "@/lib/cup";
import type { PreviewLayer } from "@/lib/menu";

// The stage's own units. The picture and the labels share them, so lines always meet labels.
const STAGE = { width: 360, height: 330 };
const ZOOM = STAGE.height / CUP_VIEW.height;
const CUP_WIDTH = CUP_VIEW.width * ZOOM;
const CUP_LEFT = 4;
const LABEL_LEFT = 238;
const LABEL_TOP = 24; // middle of the first label
const LABEL_BOTTOM = 284; // middle of the last label
const MAX_LABELS = 6;

// The spot each label points at, in the cup's units, from top to bottom.
const SPOTS: Record<PreviewLayer, { x: number; y: number }> = {
  lid: { x: 196, y: 48 },
  cup: { x: 221, y: 67 },
  ice: { x: 176, y: 108 },
  tea: { x: 192, y: 226 },
  toppings: { x: 187, y: 312 },
};

const TOP_TOPPING_SPOT = { x: 206, y: 93 };

type Props = {
  groups: BuilderGroup[];
  picks: Picks;
  openId: string | undefined;
  onOpen: (groupId: string) => void;
  shop: { name: string; brandColour: string; logoUrl: string | null };
  ink: string; // text colour that is readable on the shop's colour
  drinkName: string;
  noneWord: string;
};

export function CupStage({ groups, picks, openId, onOpen, shop, ink, drinkName, noneWord }: Props) {
  const look = cupLook(groups, picks);
  const labels = groups
    .flatMap((group) => {
      const layer = groupLayer(group);
      if (!layer) return [];
      return [{ group, spot: layer === "toppings" && isTopGroup(group) ? TOP_TOPPING_SPOT : SPOTS[layer] }];
    })
    .sort((a, b) => a.spot.y - b.spot.y)
    .slice(0, MAX_LABELS)
    .map((label, index, all) => ({
      ...label,
      text: pickedNames(label.group, picks) || noneWord,
      y: all.length === 1 ? 110 : LABEL_TOP + (index * (LABEL_BOTTOM - LABEL_TOP)) / (all.length - 1),
    }));

  const cupLeft = labels.length > 0 ? CUP_LEFT : (STAGE.width - CUP_WIDTH) / 2;
  const summary = labels.map((label) => `${label.group.name}: ${label.text}`).join("; ");

  return (
    // Never taller than 42% of the screen, so the choices stay in view on small phones.
    <div className="relative mx-auto" style={{ width: `min(100%, calc(42svh * ${STAGE.width / STAGE.height}))`, color: ink }}>
      <svg
        viewBox={`0 0 ${STAGE.width} ${STAGE.height}`}
        className="block w-full overflow-visible"
        role="img"
        aria-label={summary ? `${drinkName}. ${summary}` : drinkName}
      >
        <svg
          x={cupLeft}
          y="0"
          width={CUP_WIDTH}
          height={STAGE.height}
          viewBox={`${CUP_VIEW.x} ${CUP_VIEW.y} ${CUP_VIEW.width} ${CUP_VIEW.height}`}
          overflow="visible"
        >
          <CupHalo size={look.size} colour={ink} />
          <Cup look={look} brandColour={shop.brandColour} logoUrl={shop.logoUrl} shopName={shop.name} />
        </svg>
        {labels.map(({ group, spot, y }) => {
          const spotX = cupLeft + (scaledX(spot.x, look.size) - CUP_VIEW.x) * ZOOM;
          const spotY = scaledY(spot.y, look.size) * ZOOM;
          return (
            <g key={group.id} opacity={group.id === openId ? 1 : 0.75}>
              <path
                d={`M${spotX} ${spotY} L${LABEL_LEFT - 20} ${y} H${LABEL_LEFT - 4}`}
                fill="none"
                stroke={ink}
                strokeWidth={group.id === openId ? 2.5 : 1.5}
              />
              <circle cx={spotX} cy={spotY} r="4.5" fill={ink} stroke={shop.brandColour} strokeWidth="2" />
            </g>
          );
        })}
      </svg>

      {labels.map(({ group, text, y }) => (
        <button
          key={group.id}
          type="button"
          onClick={() => onOpen(group.id)}
          aria-pressed={group.id === openId}
          className="absolute right-0 flex min-h-11 -translate-y-1/2 flex-col justify-center overflow-hidden rounded-lg px-1 text-left focus-visible:outline-2 focus-visible:outline-current"
          style={{ left: `${(LABEL_LEFT / STAGE.width) * 100}%`, top: `${(y / STAGE.height) * 100}%` }}
        >
          <span className="block w-full truncate text-xs leading-normal">{group.name}</span>
          {/* Long lists wrap instead of being cut, so every topping can be checked */}
          <span className={`line-clamp-3 w-full leading-snug font-bold ${text.length > 14 ? "text-sm" : "text-base"} ${group.id === openId ? "underline underline-offset-4" : ""}`}>
            {text}
          </span>
        </button>
      ))}
    </div>
  );
}
