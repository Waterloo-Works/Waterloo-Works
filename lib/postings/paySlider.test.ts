import assert from "node:assert/strict";
import { test } from "node:test";
import { checkJobForm } from "./jobForm.ts";
import { payText, readPercent } from "./pay.ts";
import { cashScales, dragged, equityScale, lastPosition, position } from "./paySlider.ts";

const year = cashScales.YEAR;
const open = lastPosition(year);
const listed = (salaryMin: string, salaryMax: string) => payText({
  cash: checkJobForm({ currency: "CAD", period: "YEAR", salaryMin, salaryMax }, { create: false, equity: false }).cash,
});

test("a thumb at its end leaves that bound unset, so only the other is listed", () => {
  assert.equal(dragged("max", open - 1, open, "96000", "82537.5", year), "");
  assert.equal(dragged("min", 1, 0, "20000", "96000", year), "");
  assert.equal(listed("82,537.50", dragged("max", open - 1, open, "96000", "82537.5", year)!), "From CAD 82,537.50/year");
  assert.equal(listed(dragged("min", 1, 0, "20000", "96000", year)!, "96k"), "Up to CAD 96,000/year");
});

test("a thumb stops short of the other typed amount and writes only its own round amount", () => {
  assert.equal(dragged("min", 13, open - 1, "80000", "96000.5", year), "95000");
  assert.equal(dragged("max", 16, 1, "96000", "82537.5", year), "85000");
  assert.equal(dragged("min", 0, 5, null, "12000", year), null);
  assert.equal(dragged("max", open, 5, null, "900000", year), null);
  const last = lastPosition(equityScale);
  assert.equal(dragged("min", 1, last - 1, "0.05", "0.35", equityScale), "0.35");
});

test("a move never takes a typed amount the opposite way", () => {
  assert.equal(dragged("min", open - 1, open, "900000", null, year), null);
  assert.equal(dragged("max", 1, 0, "12000", null, year), null);
  assert.equal(dragged("min", 16, 17, "96000.5", "96000.5", year), null);
  assert.equal(dragged("max", 16, 15, "96000.5", "96000.5", year), null);
  assert.equal(dragged("max", 101, 100, "50", "50", equityScale), null);
  assert.equal(dragged("min", open - 1, open - 2, "900000", null, year), "295000");
  assert.equal(dragged("max", 16, 17, "96000.5", "96000.5", year), "100000");
});

test("amounts beyond the scale never read as an open end", () => {
  assert.equal(position("12", year, "min"), 1);
  assert.equal(position("900000", year, "max"), open - 1);
  assert.equal(position(null, year, "max"), open);
});

test("equity steps stay within the precision the form accepts", () => {
  for (let at = 1; at < lastPosition(equityScale); at += 1) {
    const amount = dragged("max", at - 1, at, null, null, equityScale)!;
    assert.equal(readPercent(amount), amount);
  }
});
