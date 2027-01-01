/** From this width up messages show at the bottom right. Narrower pages have a top bar that holds them. */
export const WIDE_PAGE = 1024;

// The corner messages fill where they do not stretch across the page, in px. A message is 356 wide and 32 from both edges, and
// three stack 114 high. The rest is room for the close button on a message's edge and for a scrollbar.
const corner = { width: 420, height: 130 };

// Up to this width Sonner stretches a message across the page and puts it 16 px from the edges instead of 32.
const PHONE = 600;

/** Where a message about a control, in a list or in a job's details, shows so the control stays in sight. Undefined is the usual place. */
export function placeClearOf(control: Element | null, inDetails = false) {
  if (!control) return undefined;
  const { innerWidth, innerHeight } = window;
  const { right, top, bottom } = control.getBoundingClientRect();
  const phone = innerWidth <= PHONE;
  if (!phone && right <= innerWidth - corner.width) return undefined;
  if (innerWidth >= WIDE_PAGE) return bottom > innerHeight - corner.height ? "top-right" as const : undefined;
  // A bar can scroll away, as the Labs job board's does, and leave a row under the messages. A list's rows start well below the
  // corner. A job page's buttons start in it, at least 92 px down, or 112 from 768 px up, where its padding grows. One message
  // does not reach them, so there it moves only once the page is scrolled. Three in a row can reach their icons from 601 to 767 px.
  const reach = !inDetails ? corner.height : innerWidth < 768 ? 90 : 106;
  return top < reach ? "bottom-right" as const : undefined;
}
