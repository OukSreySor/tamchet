// The cup picture. It is a stack of layers (cup, tea, ice, toppings, lid), drawn with SVG.
// Each option the shop links to a layer changes that one layer, and CSS transitions
// make the change smooth. v2 can swap these drawings for real photo layers.

import type { BuilderGroup, Picks } from "@/lib/builder";

// Where a picked option sits in its group, from 0 (first) to 1 (last).
// Shops list options from least to most (Small, Medium, Large or No ice, Less, Normal),
// so the position says how big, how dark or how much.
type LayerPick = { position: number; index: number };

function picksForLayer(groups: BuilderGroup[], picks: Picks, layer: string): LayerPick[] {
  const found: LayerPick[] = [];
  for (const group of groups) {
    const picked = picks[group.id] ?? [];
    group.options.forEach((option, index) => {
      if (option.preview_layer === layer && picked.includes(option.id)) {
        const last = Math.max(group.options.length - 1, 1);
        found.push({ position: index / last, index });
      }
    });
  }
  return found;
}

const TOPPING_COLOURS = ["#3b2416", "#f2c14e", "#e4572e", "#76b041", "#f4f1ea"];
const MAX_TOPPING_ROWS = 4;
const SMOOTH = "all 300ms ease";

type Props = {
  groups: BuilderGroup[];
  picks: Picks;
  brandColour: string;
  logoUrl: string | null;
  shopName: string;
};

export function CupPreview({ groups, picks, brandColour, logoUrl, shopName }: Props) {
  const size = picksForLayer(groups, picks, "cup")[0];
  const tea = picksForLayer(groups, picks, "tea")[0];
  const ice = picksForLayer(groups, picks, "ice")[0];
  const toppings = picksForLayer(groups, picks, "toppings").slice(0, MAX_TOPPING_ROWS);
  const lid = picksForLayer(groups, picks, "lid")[0];

  const scale = size ? 0.82 + 0.22 * size.position : 1;
  const teaColour = `hsl(30, 45%, ${tea ? 80 - 40 * tea.position : 62}%)`;
  const iceCubes = ice ? Math.round(ice.position * 3) : 0;
  const domeLid = lid ? lid.position > 0 : false;

  return (
    <svg viewBox="0 0 200 270" className="mx-auto h-64 w-auto" role="img" aria-label={shopName}>
      <defs>
        <clipPath id="cup-inside">
          <path d="M42 62 L158 62 L144 248 L56 248 Z" />
        </clipPath>
        <clipPath id="logo-circle">
          <circle cx="100" cy="168" r="17" />
        </clipPath>
      </defs>

      <g style={{ transform: `scale(${scale})`, transformOrigin: "100px 252px", transition: SMOOTH }}>
        {/* Straw */}
        <rect x="112" y="8" width="9" height="120" rx="3" transform="rotate(12 116 70)" fill={brandColour} opacity="0.85" />

        {/* Tea and what is in it, cut to the cup's shape */}
        <g clipPath="url(#cup-inside)">
          <rect x="30" y="78" width="140" height="180" style={{ fill: teaColour, transition: SMOOTH }} />
          {[0, 1, 2].map((cube) => (
            <rect
              key={cube}
              x={58 + cube * 30}
              y={88 + (cube % 2) * 14}
              width="24"
              height="24"
              rx="4"
              fill="white"
              transform={`rotate(${cube * 15 - 10} ${70 + cube * 30} ${100 + (cube % 2) * 14})`}
              style={{ opacity: cube < iceCubes ? 0.6 : 0, transition: SMOOTH }}
            />
          ))}
          {Array.from({ length: MAX_TOPPING_ROWS }, (_, row) => {
            const topping = toppings[row];
            return (
              <g key={row} style={{ opacity: topping ? 1 : 0, transition: SMOOTH }}>
                {Array.from({ length: 8 }, (_, dot) => (
                  <circle
                    key={dot}
                    cx={60 + dot * 11.5 + (row % 2) * 5}
                    cy={240 - row * 11}
                    r="5.5"
                    fill={TOPPING_COLOURS[(topping?.index ?? 0) % TOPPING_COLOURS.length]}
                  />
                ))}
              </g>
            );
          })}
          {/* The shop's colour band with its logo */}
          <rect x="30" y="148" width="140" height="40" fill={brandColour} opacity="0.92" />
        </g>
        <circle cx="100" cy="168" r="18" fill="white" />
        {logoUrl ? (
          <image href={logoUrl} x="83" y="151" width="34" height="34" clipPath="url(#logo-circle)" preserveAspectRatio="xMidYMid slice" />
        ) : (
          <text x="100" y="175" textAnchor="middle" fontSize="20" fontWeight="bold" fill={brandColour}>
            {shopName.charAt(0).toUpperCase()}
          </text>
        )}

        {/* Cup outline */}
        <path d="M42 62 L158 62 L144 248 L56 248 Z" fill="none" stroke="#d1d5db" strokeWidth="3" strokeLinejoin="round" />

        {/* Lid: flat seal, or a dome when a later lid option is picked */}
        <rect x="36" y="55" width="128" height="9" rx="3" fill="#e5e7eb" />
        <path d="M38 56 Q100 0 162 56 Z" fill="#f3f4f6" stroke="#d1d5db" strokeWidth="2" style={{ opacity: domeLid ? 0.9 : 0, transition: SMOOTH }} />
      </g>
    </svg>
  );
}
