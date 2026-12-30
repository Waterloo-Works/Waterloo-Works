import assert from "node:assert/strict";
import { test } from "node:test";
import { checkJobForm } from "./jobForm.ts";
import { groupAmount, payText, readPercent } from "./pay.ts";
import { cashScales, equityScale, lastPosition, position, slide } from "./paySlider.ts";

// Requested of the pay fields: a minimum to maximum slider that allows no maximum, showing only a minimum.
const year = cashScales.YEAR;
const open = lastPosition(year);
const typed = { min: "$82,537.50", max: "96k" };
const from = [position("82537.5", year, "min"), position("96000", year, "max")];
const listed = (range: { min: string; max: string }) => payText({ cash: checkJobForm(
  { currency: "CAD", period: "YEAR", salaryMin: range.min, salaryMax: range.max },
  { create: false, equity: false }).cash });

test("a thumb at its end lists only the other bound and keeps that typed amount", () => {
  const noMaximum = slide(typed, from, [from[0], open], year, groupAmount);
  assert.deepEqual(noMaximum, { min: "$82,537.50", max: "" });
  assert.equal(listed(noMaximum), "From CAD 82,537.50/year");
  const noMinimum = slide(typed, from, [0, from[1]], year, groupAmount);
  assert.deepEqual(noMinimum, { min: "", max: "96k" });
  assert.equal(listed(noMinimum), "Up to CAD 96,000/year");
});

test("a thumb passing the other leaves the resting amount as typed", () => {
  assert.deepEqual(slide(typed, from, [from[1], from[1] + 2], year, groupAmount),
    { min: "96k", max: "105,000" });
  assert.deepEqual(slide(typed, from, [from[0] - 2, from[0]], year, groupAmount),
    { min: "75,000", max: "$82,537.50" });
});

test("amounts beyond the scale never read as an open end", () => {
  assert.equal(position("12", year, "min"), 1);
  assert.equal(position("900000", year, "max"), open - 1);
  assert.equal(position(null, year, "max"), open);
});

test("equity steps stay within the precision the form accepts", () => {
  const last = lastPosition(equityScale);
  for (let at = 1; at < last; at += 1) {
    const { max } = slide({ min: "", max: "" }, [0, last], [0, at], equityScale, amount => amount);
    assert.equal(readPercent(max), max);
  }
});
