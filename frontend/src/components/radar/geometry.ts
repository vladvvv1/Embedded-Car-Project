export const CENTER_X = 250;
export const CENTER_Y = 250;

export interface Point {
  x: number;
  y: number;
}

/**
 * Converts a polar coordinate to SVG cartesian space, with 0deg pointing
 * "up" (12 o'clock / FRONT) instead of the math-default "right" (3 o'clock),
 * so sector angles line up directly with FRONT=0, RIGHT=90, BACK=180, LEFT=270.
 */
export function polarToCartesian(
  cx: number,
  cy: number,
  r: number,
  angleDeg: number,
): Point {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

/**
 * Builds an SVG elliptical-arc path `d` string spanning from startAngle to
 * endAngle (in the same 0deg-is-up convention as polarToCartesian). start/end
 * are swapped relative to the naive reading because of that same angle flip.
 */
export function arcPath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}
