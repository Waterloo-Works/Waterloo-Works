// Intent: unread alerts look different, Mark all as read clears them, and an inbox with nothing in it shows no empty
// message. An audit found the button saved a time no page read. The real page and action run on a real Postgres.
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { PrismaClient } from "@prisma/client";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { siteDatabase } from "./testing/siteDatabase.ts";
import { siteModules } from "./testing/siteModules.ts";

let prisma: PrismaClient;
let close: () => Promise<void>;
let load: ReturnType<typeof siteModules>;
let signedIn = "";
let redrawn: string[] = [];

before(async () => {
  ({ prisma, close } = await siteDatabase());
  load = siteModules({
    "@/utils/prisma": { prisma },
    "@/utils/supabase/server": { createClient: async () => ({
      auth: { getUser: async () => ({ data: { user: { id: signedIn } } }) },
    }) },
    "next/cache": { revalidatePath: (path: string) => redrawn.push(path) },
  });
});
after(() => close());

beforeEach(async () => {
  redrawn = [];
  await prisma.user.deleteMany();
  await prisma.user.createMany({ data: ["ada", "bao"].map(id => ({ id, email: `${id}@uwaterloo.ca` })) });
});

const alert = (userId: string, position: string, readAt: Date | null = null) => prisma.notification.create({ data: {
  userId, type: "job_alert", readAt, payload: { jobId: position, company: "Avidbots", position, location: "Kitchener, ON" },
} });

async function inbox(person: string) {
  signedIn = person;
  const { default: InboxPage } = load("@/app/(shell)/inbox/page") as { default: () => Promise<ReactElement> };
  const html = renderToStaticMarkup(await InboxPage());
  const unread = html.split("<li").slice(1).filter(item => item.includes("Unread")).map(item => /<h2[^>]*>([^<]*)/.exec(item)?.[1]);
  return { html, unread, button: html.includes("Mark all as read") };
}

test("Mark all as read clears the mark on this person's unread alerts only", async () => {
  await alert("ada", "Firmware Developer");
  await alert("ada", "Backend Developer", new Date("2026-12-01T17:00:00Z"));
  await alert("bao", "Firmware Developer");
  const opened = await inbox("ada");
  assert.deepEqual([opened.unread, opened.button], [["Firmware Developer"], true]);

  const { markAllRead } = load("@/app/actions/notifications") as typeof import("../app/actions/notifications.ts");
  await markAllRead();
  assert.deepEqual(redrawn, ["/inbox"]);
  const pressed = await inbox("ada");
  assert.deepEqual([pressed.unread, pressed.button], [[], false]);
  assert.match(pressed.html, /Firmware Developer/);
  assert.deepEqual((await inbox("bao")).unread, ["Firmware Developer"]);
});

test("an inbox with no alerts shows only where to manage them", async () => {
  // The record an edit leaves for a published job is not an alert, so its poster never sees it.
  await prisma.notification.create({ data: { userId: "ada", type: "job_published", payload: { jobId: "firmware" } } });
  const { html } = await inbox("ada");
  assert.deepEqual(html.replace(/<[^>]*>/g, "|").split("|").filter(Boolean), ["Inbox", "Manage job alerts"]);
});
