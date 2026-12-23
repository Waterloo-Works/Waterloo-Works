import ICAL from "ical.js";

// Only replace the Google agenda when every event is known to have ended.
// Let Google handle recurrence, all-day events and non-UTC timezones.
export function isPastCalendar(ics: string, now = Date.now()): boolean {
  try {
    if (!ics.trimEnd().endsWith("END:VCALENDAR")) return false;
    const calendar = new ICAL.Component(ICAL.parse(ics));
    if (calendar.name !== "vcalendar") return false;
    return calendar.getAllSubcomponents("vevent").every(component => {
      if (component.getFirstPropertyValue("status") === "CANCELLED") return true;
      const event = new ICAL.Event(component);
      if (event.isRecurring() || !component.hasProperty("dtend")) return false;
      const end = event.endDate;
      return !end.isDate && end.zone.tzid === "UTC" && end.toJSDate().getTime() <= now;
    });
  } catch {
    return false;
  }
}

export async function hasEmptyAgenda(id: string) {
  try {
    const src = encodeURIComponent(id + "@group.calendar.google.com");
    const feed = await fetch(`https://calendar.google.com/calendar/ical/${src}/public/basic.ics`, {
      cache: "no-store", signal: AbortSignal.timeout(3500),
    });
    return feed.ok && isPastCalendar(await feed.text());
  } catch {
    return false;
  }
}
