import { unstable_isUnrecognizedActionError } from "next/navigation";

export const outOfDate = "This page is out of date. Reload and try again.";
export const outOfDateText = "This page is out of date. Copy your text, then reload.";

/**
 * What to say when a call to a server action throws. A page opened before a deploy can name an action the site no
 * longer has, and then trying again never helps.
 */
export function actionError(error: unknown, otherwise: string, stale = outOfDate) {
  return unstable_isUnrecognizedActionError(error) ? stale : otherwise;
}
