import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { check, path } from "./journey.ts";

const [, , requested, revision] = process.argv;
const widths = new Set(requested.split("-").map(Number));
const baseURL = process.env.NEXT_PUBLIC_APP_URL;
const browser = await chromium.launch({ channel: "chrome", args: ["--mute-audio"] });
const results = [];
let remaining = 7_900_000;
try {
  mkdirSync("pictures");
  for (const width of widths) {
    const page = await browser.newPage({ baseURL, viewport: { width, height: 900 }, reducedMotion: "reduce" });
    page.setDefaultTimeout(10_000);
    let stage = "navigation";
    let pageError = false;
    page.on("pageerror", () => { pageError = true; });
    try {
      const response = await page.goto(path);
      assert(response?.ok() && page.url() === new URL(path, baseURL).href);
      stage = "journey";
      await check(page);
      stage = "render";
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const image = await page.screenshot({ animations: "disabled", fullPage: true });
      assert(!pageError && image.readUInt32BE(16) === width);
      stage = "size";
      assert(image.length <= remaining);
      remaining -= image.length;
      const file = `${width}.png`;
      writeFileSync(`pictures/${file}`, image);
      results.push({ width, passed: true, file });
    } catch {
      // Assertions and page errors can contain rendered content. Keep only the failing stage.
      results.push({ width, passed: false, stage });
      process.exitCode = 1;
    } finally {
      writeFileSync("pictures/results.json", JSON.stringify({ revision, results }, null, 2));
      await page.close();
    }
  }
} finally {
  await browser.close();
}
