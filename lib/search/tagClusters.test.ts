import { strict as assert } from "node:assert";
import test from "node:test";
import { tagCluster, tagClusters } from "./tagClusters.ts";

// Requested: "too many specific tags that can be clustered up better", with no duplicates and no
// work-arrangement tags in the Tags filter. These are the 26 tags the public jobs feed carried then.
const publicTags = {
  "On-site": null, "Hybrid": null, "Local or remote": null, "Remote": null,
  "Engineering": "engineering", "Platform Engineering & Infrastructure": "engineering", "Security & IT": "engineering",
  "Machine Learning & Research": "research", "Labs": "research",
  "Hardware Engineering": "hardware", "Hardware Ops & Deployment": "hardware", "Robotics Deployment": "hardware",
  "Design": "design", "Creative": "design",
  "Sales": "growth", "Sales & Delivery": "growth", "Delivery": "growth", "Growth": "growth",
  "Marketing": "growth", "Partnerships": "growth",
  "Operations": "operations", "People": "operations", "People Ops": "operations", "Talent Acquisition": "operations",
  "Finance & Legal": "finance", "Finance": "finance",
};

test("each public tag joins one cluster, and work-arrangement tags join none", () => {
  for (const [tag, cluster] of Object.entries(publicTags)) assert.equal(tagCluster(tag), cluster, tag);
});

test("a cluster's own value maps to itself, so a shared tags link reads back the same cluster", () => {
  for (const { value } of tagClusters) assert.equal(tagCluster(value), value);
});
