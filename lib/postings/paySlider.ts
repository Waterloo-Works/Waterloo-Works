// A slider position for each bound of a pay or equity range. The first position is "no minimum", the
// last is "no maximum", and the ones between are round amounts. Typed text stays the value that is saved.
export type Scale = { floor: number; top: number; step: number };
export type Range = { min: string; max: string };
type Show = (amount: string) => string;

export const cashScales = {
  YEAR: { floor: 20_000, top: 300_000, step: 5_000 },
  HOUR: { floor: 15, top: 100, step: 1 },
} as const;
export const equityScale: Scale = { floor: 0.05, top: 5, step: 0.05 };

export const lastPosition = ({ floor, top, step }: Scale) => Math.round((top - floor) / step) + 2;

const within = (position: number, scale: Scale) => Math.min(Math.max(position, 1), lastPosition(scale) - 1);

// Amounts beyond the scale sit next to the open end, never on it.
export function position(value: string | null, scale: Scale, end: keyof Range) {
  if (!value) return end === "min" ? 0 : lastPosition(scale);
  return within(Math.round((Number(value) - scale.floor) / scale.step) + 1, scale);
}

function amountAt(at: number, scale: Scale, end: keyof Range, show: Show) {
  if (at === (end === "min" ? 0 : lastPosition(scale))) return "";
  return show(String(Number((scale.floor + (within(at, scale) - 1) * scale.step).toFixed(2))));
}

// Only the thumb that moved gets a new amount, so a typed value beside it is never rounded.
export function slide(range: Range, from: number[], to: number[], scale: Scale, show: Show): Range {
  const [low, high] = to;
  if (low === from[0]) return high === from[1] ? range : { ...range, max: amountAt(high, scale, "max", show) };
  if (high === from[1]) return { ...range, min: amountAt(low, scale, "min", show) };
  // One thumb passed the other: the slider re-sorts them, so the resting amount changes sides.
  return low === from[1]
    ? { min: range.max, max: amountAt(high, scale, "max", show) }
    : { min: amountAt(low, scale, "min", show), max: range.min };
}
