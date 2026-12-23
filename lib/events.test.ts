import assert from "node:assert/strict";
import test from "node:test";
import { isPastCalendar } from "./events.ts";

const now = Date.UTC(2026, 2, 10);
const calendar = (body = "") => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${body}END:VCALENDAR\r\n`;
const event = (date: string, extra = "") =>
  `BEGIN:VEVENT\r\nDTSTART:${date}T100000Z\r\nDTEND:${date}T110000Z\r\n${extra}END:VEVENT\r\n`;

test("confirmed empty and past-only calendars have an empty agenda", () => {
  assert.ok(isPastCalendar(calendar(), now));
  assert.ok(isPastCalendar(calendar(event("20260309")), now));
});
test("keep the agenda for future or recurring events and invalid feeds", () => {
  assert.equal(isPastCalendar(calendar(event("20260309") + event("20260311")), now), false);
  assert.equal(isPastCalendar(calendar(event("20260309", "RRULE:FREQ=WEEKLY\r\n")), now), false);
  assert.equal(isPastCalendar("BEGIN:VCALENDAR", now), false);
  assert.equal(isPastCalendar("<html>Not available</html>", now), false);
});
