/** Closest remaining row first: the rows below, then the rows above, then the page heading. */
export function closedJobFocusTargets<T>(links: readonly T[], ownIndex: number, heading: T | null): T[] {
  if (ownIndex < 0) return heading == null ? [] : [heading];
  const targets = [...links.slice(ownIndex + 1), ...links.slice(0, ownIndex).reverse()];
  return heading == null ? targets : [...targets, heading];
}

/** Moves focus only when the removed control took it, and only to a target still on the page. */
export function restoreClosedJobFocus<T extends { isConnected: boolean }>(
  targets: readonly T[],
  active: unknown,
  body: unknown,
  focus: (target: T) => void,
) {
  if (active !== body) return;
  const target = targets.find(item => item.isConnected);
  if (target) focus(target);
}
