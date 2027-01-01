/** From this width up messages show at the bottom right. Narrower pages have a top bar that holds them. */
export const WIDE_PAGE = 1024;

// The corner messages fill on a wide page, in px. A message is 356 wide and 32 from both edges, and three stack 114 high.
// The rest is room for the close button on a message's edge and for a scrollbar.
const corner = { width: 420, height: 130 };

// Up to this width Sonner stretches a message across the page and puts it 16 px from the edges instead of 32.
const PHONE = 600;

/** Where a message about a control shows so the control stays in sight. Undefined is the usual place. */
export function placeClearOf(control: Element | null) {
  if (!control) return undefined;
  const { innerWidth, innerHeight } = window;
  const { right, top, bottom } = control.getBoundingClientRect();
  const phone = innerWidth <= PHONE;
  if (!phone && right <= innerWidth - corner.width) return undefined;
  if (innerWidth >= WIDE_PAGE) return bottom > innerHeight - corner.height ? "top-right" as const : undefined;
  // A bar can scroll away, as the Labs job board's does, and leave a row under the message. Three messages reach 98 px down on
  // a phone and 114 above that, less the 8 px a save button keeps above its icon. A job page's buttons start just below this.
  return top < (phone ? 90 : 106) ? "bottom-right" as const : undefined;
}
