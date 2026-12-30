// A slider position for each bound of a pay or equity range. The first position is "no minimum", the
// last is "no maximum", and the ones between are round amounts. Typed text stays the value that is saved.
export type Scale = { floor: number; top: number; step: number };
export type End = "min" | "max";

export const cashScales = {
  YEAR: { floor: 20_000, top: 300_000, step: 5_000 },
  HOUR: { floor: 15, top: 100, step: 1 },
} as const;
export const equityScale: Scale = { floor: 0.05, top: 5, step: 0.05 };

export const lastPosition = ({ floor, top, step }: Scale) => Math.round((top - floor) / step) + 2;

const within = (position: number, scale: Scale) => Math.min(Math.max(position, 1), lastPosition(scale) - 1);

// Amounts beyond the scale sit next to the open end, never on it.
export function position(value: string | null, scale: Scale, end: End) {
  if (!value) return end === "min" ? 0 : lastPosition(scale);
  return within(Math.round((Number(value) - scale.floor) / scale.step) + 1, scale);
}

// What moving a thumb from one position to another writes into its own bound, or null to leave it.
// A thumb stops at the last round amount that does not pass the other bound, so it never takes or
// rounds that amount.
export function dragged(
  end: End, from: number, to: number, current: string | null, other: string | null, scale: Scale,
): string | null {
  if (to === (end === "min" ? 0 : lastPosition(scale))) return "";
  const amount = (position: number) => Number((scale.floor + (position - 1) * scale.step).toFixed(2));
  let at = within(to, scale);
  if (other) {
    // The tolerance absorbs binary fractions, so an amount exactly on a step counts as that step.
    const steps = (Number(other) - scale.floor) / scale.step;
    if (end === "min" && amount(at) > Number(other)) at = Math.floor(steps + 1e-9) + 1;
    if (end === "max" && amount(at) < Number(other)) at = Math.ceil(steps - 1e-9) + 1;
    if (at < 1 || at > lastPosition(scale) - 1) return null;
  }
  // Stopping at the scale or the other bound can land behind a typed amount, which would move it backwards.
  if (current && (to > from ? amount(at) <= Number(current) : amount(at) >= Number(current))) return null;
  return String(amount(at));
}
