// Picks dark or white text for a background colour, so words stay readable on
// whatever colour the shop chose. It compares the two contrasts (WCAG formula).

export const DARK_INK = "#1d1210";
export const LIGHT_INK = "#ffffff";

// How bright a "#rrggbb" colour looks, from 0 (black) to 1 (white).
function brightness(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const part = parseInt(hex.slice(start, start + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function inkOn(background: string): string {
  const back = brightness(background);
  const withWhite = 1.05 / (back + 0.05);
  const withDark = (back + 0.05) / (brightness(DARK_INK) + 0.05);
  return withWhite >= withDark ? LIGHT_INK : DARK_INK;
}
