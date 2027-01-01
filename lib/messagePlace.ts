/** From this width up messages show at the bottom right. Narrower pages have a top bar that holds them. */
export const WIDE_PAGE = 1024;

// The corner messages fill on a wide page, in px. A message is 356 wide and 32 from both edges, and three stack 114 high.
// The rest is room for the close button on a message's edge and for a scrollbar.
const corner = { width: 420, height: 130 };

/** Where a message about a control shows so the control stays in sight. Undefined is the usual place. */
export function placeClearOf(control: Element | null) {
  if (!control) return undefined;
  const { right, bottom } = control.getBoundingClientRect();
  const covered = window.innerWidth >= WIDE_PAGE &&
    right > window.innerWidth - corner.width && bottom > window.innerHeight - corner.height;
  return covered ? "top-right" as const : undefined;
}
