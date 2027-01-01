/** Closest first. A page heading that leads the list comes last, because the items before this one are reversed. */
export function nearbyFocusTargets<T>(items: readonly T[], ownIndex: number): T[] {
  return [...items.slice(ownIndex + 1), ...items.slice(0, ownIndex).reverse()];
}

/** Moves focus only when removal left it on the document, and only to a target still on the page. */
export function restoreLostFocus<T extends { isConnected: boolean }>(
  targets: readonly T[],
  active: unknown,
  body: unknown,
  focus: (target: T) => void,
) {
  if (active !== body) return;
  const target = targets.find(item => item.isConnected);
  if (target) focus(target);
}

/** Moves focus to what `area` now asks for, unless the person has gone on to another part of the page. */
export function focusStep(area: HTMLElement, target: HTMLElement, options?: FocusOptions) {
  const active = document.activeElement;
  if (active === document.body || area.contains(active)) target.focus(options);
}

/**
 * For a control that takes the focus after a press of Enter. That key, still held down, repeats on it, so one press
 * would also press the control: remove the next chip, or send the form.
 */
export function ignoreHeldEnter(event: { key: string; repeat: boolean; preventDefault(): void }) {
  if (event.key === "Enter" && event.repeat) event.preventDefault();
}
