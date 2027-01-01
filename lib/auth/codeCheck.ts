// Give the server time to return its own timeout before the page stops waiting for the action.
export const VERIFY_TIMEOUT_MS = 10_000;
export const CODE_ACTION_TIMEOUT_MS = VERIFY_TIMEOUT_MS + 5_000;

// Next actions do not take an abort signal. Race the result as well as cancelling fetch where we can,
// so a late answer never replaces a newer edit or starts account setup.
export async function checkWithin<T>(ms: number, check: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>(resolve => {
    timer = setTimeout(() => {
      resolve(null);
      controller.abort();
    }, ms);
  });
  try {
    return await Promise.race([check(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
