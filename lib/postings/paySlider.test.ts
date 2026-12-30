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
  assert.equal(dragged("max", open, "82537.5", year), "");
  assert.equal(dragged("min", 0, "96000", year), "");
  assert.equal(listed("82,537.50", dragged("max", open, "82537.5", year)!), "From CAD 82,537.50/year");
  assert.equal(listed(dragged("min", 0, "96000", year)!, "96k"), "Up to CAD 96,000/year");
});

test("a thumb stops short of the other typed amount and writes only its own round amount", () => {
  assert.equal(dragged("min", open - 1, "96000.5", year), "95000");
  assert.equal(dragged("min", open - 1, "95000", year), "95000");
  assert.equal(dragged("max", 1, "82537.5", year), "85000");
  assert.equal(dragged("max", 1, "85000", year), "85000");
  assert.equal(dragged("min", 5, "12000", year), null);
  assert.equal(dragged("max", 5, "900000", year), null);
  assert.equal(dragged("min", lastPosition(equityScale) - 1, "0.35", equityScale), "0.35");
});

test("amounts beyond the scale never read as an open end", () => {
  assert.equal(position("12", year, "min"), 1);
  assert.equal(position("900000", year, "max"), open - 1);
  assert.equal(position(null, year, "max"), open);
});

test("equity steps stay within the precision the form accepts", () => {
  for (let at = 1; at < lastPosition(equityScale); at += 1) {
    const amount = dragged("max", at, null, equityScale)!;
    assert.equal(readPercent(amount), amount);
  }
});
