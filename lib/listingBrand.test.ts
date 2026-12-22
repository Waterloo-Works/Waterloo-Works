import { strict as assert } from "node:assert";
import test from "node:test";
import icons from "../public/company-icons/index.json" with { type: "json" };
import { companyCard, collectionCard, jobCard, jobPath, legacySlug, listingMetadata, origin, touchIcon } from "./listingBrand.ts";
import { getFaviconUrl } from "./favicon.ts";

const company = { name: "Sample Labs", slug: "sample-labs", summary: "Test company" };
const job = { id: "a b&c", position: "R&D Lead", location: "New York", company: company.name, employmentType: "FULL_TIME" };

test("all reviewed company and posting links share one icon and a local PNG for Messages", () => {
  for (const { source } of Object.values(icons)) {
    const icon = getFaviconUrl(source);
    assert.ok(icon);
    for (const card of [companyCard(company, 2, icon), jobCard({ ...job, companyImageUrl: icon }), companyCard(company, 2, icon, true)]) {
      const meta = listingMetadata(card, "/companies/sample-labs");
      assert.deepEqual(meta.icons, { icon, apple: { url: touchIcon(icon), type: "image/png", sizes: "180x180" } });
      assert.match(touchIcon(icon), /^\/(company-icons|share-assets)\/.+\.png$/);
      assert.deepEqual(meta.openGraph?.images, meta.twitter?.images);
      assert.equal(meta.openGraph?.url, origin + "/companies/sample-labs");
      assert.ok(JSON.stringify(meta.openGraph?.images).includes(origin + "/share/" + card.key));
    }
  }
});

test("only public identifiers form card URLs and job paths", () => {
  const card = jobCard({ ...job, companyImageUrl: null });
  assert.equal(card.key, "job/a%20b%26c");
  assert.equal(jobPath(job.id, company.slug), "/companies/sample-labs/jobs/a%20b%26c");
  assert.equal(jobPath(job.id), "/jobs/a%20b%26c");
  assert.equal(legacySlug(job), "rd-lead-sample-labs-new-york");
  assert.equal(collectionCard("constructor"), null);
  assert.equal(touchIcon(null), "/share-assets/waterloo.png");
});

test("live role count has useful zero and singular forms", () => {
  assert.equal(companyCard(company, 0, null).caption, "Company profile");
  assert.equal(companyCard(company, 1, null).caption, "1 open role");
  assert.equal(companyCard(company, 7, null).caption, "7 open roles");
});
