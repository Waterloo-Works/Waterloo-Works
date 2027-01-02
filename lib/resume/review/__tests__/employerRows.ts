import assert from "node:assert/strict";
import { jobNames, threeJobs } from "./markedJobs.ts";

export const written = (layout: (title: string, employer: string, date: string, i: number) => string[]) =>
  threeJobs.flatMap(([title, employer, date], i) => layout(title, employer, date, i));
export const placesInFull = ["Toronto, Ontario, Canada", "Greater Toronto Area", "Bengaluru, Karnataka, India"];

// “Works”, “Press” and “Labs” mark a company by themselves. “Kite Harbour, Canada” could also be a place.
const unmarked = (names: string[]) => names.map((name) =>
  name.replace("Kite Works", "Kite Harbour").replace("Walnut Press", "Walnut Bay").replace("Fern Labs", "Fern Harvest"));
export function checkNames(rows: string[], names: string[], message = rows.join(" / ")) {
  assert.deepEqual(jobNames(rows), names, message);
  assert.deepEqual(jobNames(unmarked(rows)), unmarked(names), `without a company ending: ${message}`);
}
