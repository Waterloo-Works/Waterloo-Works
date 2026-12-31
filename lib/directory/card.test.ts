import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";

const world = {
  userId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  writes: [] as Record<string, unknown>[],
};
Object.assign(globalThis, { cardWorld: world });

const standIns: Record<string, string> = {
  "server-only": "",
  "next/cache": "export const revalidatePath = () => {};",
  "@opennextjs/cloudflare": "export const getCloudflareContext = () => ({ env: {} });",
  "@/utils/supabase/server": `export const createClient = async () => ({ auth: { getUser: async () =>
    ({ data: { user: { id: globalThis.cardWorld.userId, email_confirmed_at: "2026-12-24T00:24:35Z" } } }) } });`,
  "@/utils/prisma": `export const prisma = {
      userProfile: { findUnique: async () => ({ userId: globalThis.cardWorld.userId }) },
      directoryMember: {
        findUnique: async () => ({ userId: globalThis.cardWorld.userId, campus: "student@uwaterloo.ca", other: "person@example.org" }),
        updateMany: async ({ data }) => { globalThis.cardWorld.writes.push(data); return { count: 1 }; },
      },
    };`,
};

registerHooks({
  resolve(specifier, context, next) {
    if (specifier in standIns)
      return { url: "data:text/javascript," + encodeURIComponent(standIns[specifier]), shortCircuit: true };
    const path = specifier.startsWith("@/") ? new URL("../../" + specifier.slice(2), import.meta.url)
      : specifier.startsWith(".") && context.parentURL?.startsWith("file:") ? new URL(specifier, context.parentURL) : null;
    const source = path && new URL(path.href + ".ts");
    return source && existsSync(source) ? { url: source.href, shortCircuit: true } : next(specifier, context);
  },
});

const { publishCard } = await import("../../app/actions/directory.ts");

const card = {
  name: "Jane Doe",
  headline: "Software intern @ Acme",
  organization: "Women@Waterloo",
  linkedin: "https://www.linkedin.com/in/jane-doe?utm_source=share&utm_medium=ios_app",
};

test("ordinary card text publishes, and a share link is stored without its query", async () => {
  world.writes.length = 0;
  const result = await publishCard(card);
  assert.deepEqual(result, { ok: true, message: "Your directory card is public." });
  assert.equal(world.writes.length, 1);
  assert.equal(world.writes[0].headline, "Software intern @ Acme");
  assert.equal(world.writes[0].organization, "Women@Waterloo");
  assert.equal(world.writes[0].linkedin, "https://www.linkedin.com/in/jane-doe");
});

test("an email in the role is refused by name and is not written", async () => {
  world.writes.length = 0;
  const result = await publishCard({ ...card, headline: "intern@acme.com" });
  assert.deepEqual(result, { ok: false, message: "The role contains an email address." });
  assert.equal(world.writes.length, 0);
});

test("a regional accented profile link publishes, and a company link names the field", async () => {
  world.writes.length = 0;
  const regional = await publishCard({
    ...card,
    linkedin: "https://ca.linkedin.com/in/ren%C3%A9e-c%C3%B4t%C3%A9-1a2b3c",
  });
  assert.equal(regional.ok, true);
  assert.equal(world.writes.at(-1)?.linkedin, "https://ca.linkedin.com/in/ren%C3%A9e-c%C3%B4t%C3%A9-1a2b3c");
  const company = await publishCard({ ...card, linkedin: "https://www.linkedin.com/company/acme" });
  assert.deepEqual(company, { ok: false, message: "Use a LinkedIn profile link, or leave it blank." });
  world.writes.length = 0;
  const blank = await publishCard({ ...card, linkedin: "https://www.linkedin.com/in/%20" });
  assert.deepEqual(blank, { ok: false, message: "Use a LinkedIn profile link, or leave it blank." });
  assert.equal(world.writes.length, 0);
});
