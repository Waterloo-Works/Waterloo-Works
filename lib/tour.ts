// This one-time preference stays in the current browser. It contains no account data.
const key = "waterloo:next-job-tour";
export function tourRequested() {
  try { return localStorage.getItem(key) === "yes"; }
  catch { return false; }
}

export function requestTour(enabled: boolean) {
  try {
    if (enabled) localStorage.setItem(key, "yes");
    else localStorage.removeItem(key);
    return true;
  } catch { return false; }
}
