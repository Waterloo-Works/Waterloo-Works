export const lineLimit = 300;
export const summaryLimit = 20_000;
export const urlLimit = 2048;
export const saveAgain = "Press Save again.";

// Older profiles may contain controls. Clean those values on load, before the editor can
// resubmit an untouched field along with an attachment. Direct writes still need validation.
export function draftLine(value?: string | null) {
  return (value ?? "").replace(/[\t\r\n\f\v]+/g, " ").replace(/\p{Cc}/gu, "");
}

export function draftUrl(value?: string | null) {
  return (value ?? "").replace(/\p{Cc}/gu, "");
}

export function draftList(values?: string[] | null) {
  return (values ?? []).map(draftLine).filter(Boolean);
}

export function draftSummary(value?: string | null) {
  return (value ?? "").replace(/(?![\t\r\n])\p{Cc}/gu, "");
}
