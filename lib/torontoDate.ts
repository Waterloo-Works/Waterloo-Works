const zone = "America/Toronto";

export const torontoDate = new Intl.DateTimeFormat("en-US", {
  timeZone: zone,
  month: "short",
  day: "numeric",
  year: "numeric",
});

export const torontoShort = new Intl.DateTimeFormat("en-US", {
  timeZone: zone,
  month: "short",
  day: "numeric",
});

export const torontoLong = new Intl.DateTimeFormat("en-US", {
  timeZone: zone,
  month: "long",
  day: "numeric",
  year: "numeric",
});

export function torontoYmd(value: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}
