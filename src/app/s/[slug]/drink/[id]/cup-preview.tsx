// The cup picture. It is a stack of layers (cup, tea, ice, toppings, lid), drawn with SVG.
// Each option the shop links to a layer changes that one layer, and CSS transitions
// make the change smooth. v2 can swap these drawings for real photo layers.

import type { BuilderGroup, Picks } from "@/lib/builder";

// How much a picked option means, from 0 (none) to 1 (the most).
// The option's own name decides when it says so ("No ice", "Less", "50%", "Extra"),
// otherwise its place in the group does (first = least, last = most).
type LayerPick = { amount: number; index: number };

function amountFromName(name: string): number | null {
  const text = name.toLowerCase();
  const percent = text.match(/(\d{1,3})\s*%/);
  if (percent) return Math.min(Number(percent[1]) / 100, 1);
  if (/\b(no|none|without|zero)\b|គ្មាន|អត់/.test(text)) return 0;
  if (/\b(less|light|little|half|low)\b|តិច|ពាក់កណ្ដាល/.test(text)) return 0.4;
  if (/\b(extra|more|full|lots|heavy)\b|ច្រើន|បន្ថែម/.test(text)) return 1;
  if (/\b(normal|regular|standard|medium)\b|ធម្មតា|មធ្យម/.test(text)) return 0.7;
  return null;
}

// When the shop didn't set a preview layer on an option, guess it from the group's name,
// so a group called "Ice" still changes the ice.
function layerFromGroupName(name: string): string | null {
  const text = name.toLowerCase();
  if (/ice|ទឹកកក/.test(text)) return "ice";
  if (/size|ទំហំ|កែវ/.test(text)) return "cup";
  if (/sugar|sweet|ស្ករ|ផ្អែម/.test(text)) return "tea";
  if (/topping|ល្បាយ|គ្រាប់/.test(text)) return "toppings";
  if (/lid|គម្រប/.test(text)) return "lid";
  return null;
}

function picksForLayer(groups: BuilderGroup[], picks: Picks, layer: string): LayerPick[] {
  const found: LayerPick[] = [];
  for (const group of groups) {
    const picked = picks[group.id] ?? [];
    const groupLayer = layerFromGroupName(group.name);
    group.options.forEach((option, index) => {
      if ((option.preview_layer ?? groupLayer) === layer && picked.includes(option.id)) {
        const last = Math.max(group.options.length - 1, 1);
        found.push({ amount: amountFromName(option.name) ?? index / last, index });
      }
    });
  }
  return found;
}

const TOPPING_COLOURS = ["#3b2416", "#f2c14e", "#e4572e", "#76b041", "#f4f1ea"];
const MAX_TOPPING_ROWS = 4;
// Ice cube spots near the top of the drink: x, y and tilt.
const ICE_SPOTS = [
  [62, 86, -12],
  [104, 82, 10],
  [84, 108, 20],
  [124, 106, -8],
  [58, 120, 6],
] as const;
const MAX_ICE = ICE_SPOTS.length;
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

  const scale = size ? 0.82 + 0.22 * size.amount : 1;
  const teaColour = `hsl(30, 45%, ${tea ? 80 - 40 * tea.amount : 62}%)`;
  const iceCubes = ice ? Math.round(ice.amount * MAX_ICE) : 0;
  const domeLid = lid ? lid.amount > 0 : false;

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
          {ICE_SPOTS.map(([x, y, tilt], cube) => (
            <rect
              key={cube}
              x={x}
              y={y}
              width="26"
              height="26"
              rx="5"
              fill="#f0f9ff"
              stroke="#7dd3fc"
              strokeWidth="2"
              transform={`rotate(${tilt} ${x + 13} ${y + 13})`}
              style={{ opacity: cube < iceCubes ? 0.95 : 0, transition: SMOOTH }}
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
