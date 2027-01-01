import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { load, loaded } from "./loadTsx.ts";

const partner = { slug: "orion-sleep", name: "Orion Sleep", website: "https://orionsleep.com" };
loaded["@/utils/prisma"] = { prisma: { company: {
  findUnique: async ({ where }: { where: { slug: string } }) => where.slug === partner.slug ? partner : null,
} } };

async function invitation(company: string) {
  const page = load("@/app/partnerships/[company]/page").default;
  const html = renderToStaticMarkup(await page({ params: Promise.resolve({ company }) }));
  const text = html.replace(/<[^>]+>/g, " ").replaceAll("&#x27;", "'").replace(/\s+/g, " ").trim();
  const logos = Array.from(html.matchAll(/<img [^>]*alt="([^"]+)"/g), match => match[1]);
  assert.equal(html.match(/<a |<button/g)?.length, 1);
  assert.match(html, /<a [^>]*href="\/post-job"[^>]*>Post a job<\/a>/);
  return { text, logos };
}

test("a saved partnership link shows both logos and only the invitation to post a job", async () => {
  assert.deepEqual(await invitation("Orion-Sleep"), {
    text: "Orion Sleep Let's work together to connect Orion Sleep with Waterloo students. Post a job",
    logos: ["Orion Sleep logo", "waterloo.app logo"],
  });
});

test("a saved link without a company record still works without inventing a logo", async () => {
  assert.deepEqual(await invitation("northland"), {
    text: "Northland Let's work together to connect Northland with Waterloo students. Post a job",
    logos: ["waterloo.app logo"],
  });
});
