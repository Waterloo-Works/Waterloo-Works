import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import icons from "../public/company-icons/index.json" with { type: "json" };
import { getFaviconUrl } from "./favicon.ts";
import { domainFromUrl } from "./company.ts";

test("every verified domain uses the same static asset for bare and www addresses", () => {
  for (const [domain, { file, source }] of Object.entries(icons)) {
    assert.equal(domainFromUrl(source), domain);
    const expected = "/company-icons/" + file;
    assert.equal(getFaviconUrl(source), expected);
    assert.equal(getFaviconUrl("https://www." + domain + "/"), expected);
    assert.equal(getFaviconUrl("https://" + domain + "/careers"), expected);
    const asset = readFileSync(new URL("../public" + expected, import.meta.url));
    const hash = createHash("sha256").update(asset).digest("hex").slice(0, 12);
    assert.ok(file.startsWith(domain + "." + hash + "."));
    if (file.endsWith(".svg")) assert.doesNotMatch(asset.toString(), /<script|<foreignObject|href=|\son\w+=/i);
  }
});
test("missing, unlisted and lookalike websites get no invented mark", () => {
  for (const url of [null, "Not a website", "https://example.org", "https://" + Object.keys(icons)[0] + ".example.org/"]) {
    assert.equal(getFaviconUrl(url), null);
  }
});
