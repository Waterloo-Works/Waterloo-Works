// Intent: unread alerts look different, Mark all as read clears them, also on an open page that is not drawn again, and
// an inbox with nothing in it shows no empty message. The real page and action run on a real Postgres.
import assert from "node:assert/strict";
import { after, before, beforeEach, test, type TestContext } from "node:test";
import type { PrismaClient } from "@prisma/client";
import { renderToStaticMarkup } from "react-dom/server";
import { act, type ReactElement, type ReactNode } from "react";
import { load, loaded } from "./loadTsx.ts";
import { siteDatabase } from "./siteDatabase.ts";
import { openTestPage, type PageNode } from "./testPage.ts";

let prisma: PrismaClient;
let close: () => Promise<void>;
let signedIn = "";
let redrawn: string[] = [];

before(async () => {
  ({ prisma, close } = await siteDatabase());
  Object.assign(loaded, {
    "@/utils/prisma": { prisma },
    "@/utils/supabase/server": { createClient: async () => ({
      auth: { getUser: async () => ({ data: { user: signedIn ? { id: signedIn } : null } }) },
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

const alert = (userId: string, position: string, times: { createdAt?: Date; readAt?: Date } = {}) => prisma.notification.create({ data: {
  userId, type: "job_alert", ...times, payload: { jobId: position, company: "Avidbots", position, location: "Kitchener, ON" },
} });

async function inbox(person: string) {
  signedIn = person;
  const { default: InboxPage } = load<{ default: () => Promise<ReactElement> }>("@/app/(shell)/inbox/page");
  const html = renderToStaticMarkup(await InboxPage());
  const unread = html.split("<li").slice(1).filter(item => item.includes("Unread")).map(item => /<h2[^>]*>([^<]*)/.exec(item)?.[1]);
  return { html, unread, button: html.includes("Mark all as read") };
}

test("Inbox sends the client only the four job fields, even when an alert stores more", async () => {
  const job = { jobId: "job-7", company: "Avidbots", position: "Firmware Developer", location: "Kitchener, ON" };
  const { id } = await prisma.notification.create({ data: {
    userId: "ada", type: "job_alert", createdAt: new Date(Date.now() - 86_400_000),
    payload: { ...job, notes: "Internal", review: { draft: true } },
  } });

  signedIn = "ada";
  const { default: InboxPage } = load<typeof import("../app/(shell)/inbox/page.tsx")>("@/app/(shell)/inbox/page");
  const page = await InboxPage();
  // HTML alone cannot tell us which unused fields React sends to the client.
  assert.deepEqual(page.props.children.props.alerts, [{ id, job, readAt: null, age: "1 day ago" }]);
  const html = renderToStaticMarkup(page);
  assert.match(html, /Firmware Developer/);
  assert.match(html, /Avidbots · Kitchener, ON/);
  assert.match(html, /href="\/job-search\?selected=job-7"/);
});

test("Mark all as read clears the mark on this person's unread alerts only", async () => {
  await alert("ada", "Firmware Developer");
  await alert("ada", "Backend Developer", { readAt: new Date("2026-12-01T17:00:00Z") });
  await alert("bao", "Firmware Developer");
  const opened = await inbox("ada");
  assert.deepEqual([opened.unread, opened.button], [["Firmware Developer"], true]);

  const { markAllRead } = load<typeof import("../app/actions/notifications.ts")>("@/app/actions/notifications");
  await markAllRead();
  assert.deepEqual(redrawn, ["/inbox"]);
  const pressed = await inbox("ada");
  assert.deepEqual([pressed.unread, pressed.button], [[], false]);
  assert.match(pressed.html, /Firmware Developer/);
  assert.deepEqual((await inbox("bao")).unread, ["Firmware Developer"]);
});

const all = (node: PageNode, tagName: string): PageNode[] =>
  node.children.flatMap(child => [...(child.tagName === tagName ? [child] : []), ...all(child, tagName)]);

function openInbox(t: TestContext) {
  const place = openTestPage(t), root = load("react-dom/client").createRoot(place);
  // Loaded again for each open page, because Inbox keeps the last press for as long as its page is open.
  const again = ["@/components/InboxAlerts", "@/app/(shell)/inbox/page"];
  const actions = load<typeof import("../app/actions/notifications.ts")>("@/app/actions/notifications");
  let pressed: Promise<unknown>;
  const standIns = {
    // The real link watches the page, which this one cannot answer.
    "next/link": { __esModule: true, default: "a" },
    "@/app/actions/notifications": { ...actions, markAllRead: () => pressed = actions.markAllRead() },
  };
  for (const name of again) delete loaded[name];
  Object.assign(loaded, standIns);
  t.after(() => {
    for (const name of [...again, "next/link"]) delete loaded[name];
    loaded["@/app/actions/notifications"] = actions;
  });
  const submit = () => {
    const { FormData } = globalThis;
    // Node's FormData cannot read a form.
    globalThis.FormData = class {} as typeof FormData;
    try { place.listeners.submit({ type: "submit", target: all(place, "form")[0], preventDefault() {} }); }
    finally { globalThis.FormData = FormData; }
  };
  return {
    draw: (view: ReactNode) => act(async () => root.render(view)),
    async fetched(person: string) {
      signedIn = person;
      return load<{ default: () => Promise<ReactElement> }>("@/app/(shell)/inbox/page").default();
    },
    press: () => act(async () => { submit(); await pressed; }),
    shown: () => ({
      unread: all(place, "li").filter(item => item.textContent.includes("Unread")).map(item => all(item, "h2")[0].textContent.replace("Unread", "")),
      button: place.textContent.includes("Mark all as read"),
    }),
  };
}

// Source: during a deploy the other release answered the press. The alerts were read, and the open page kept their dots.
test("a press clears the open inbox when the page is not drawn again", async t => {
  const { fetched, draw, press, shown } = openInbox(t);
  await alert("ada", "Firmware Developer");
  const page = await fetched("ada");
  await draw(page);
  assert.deepEqual(shown(), { unread: ["Firmware Developer"], button: true });

  await press();
  assert.deepEqual(shown(), { unread: [], button: false });
  assert.equal(await prisma.notification.count({ where: { userId: "ada", readAt: null } }), 0);

  // Back draws the copy of the page the browser kept from before the press.
  await draw(null);
  await draw(page);
  assert.deepEqual(shown(), { unread: [], button: false });
});

test("only the alerts a press marked show as read", async t => {
  const { fetched, draw, press, shown } = openInbox(t);
  await alert("ada", "Firmware Developer");
  await alert("bao", "Backend Developer");
  await draw(await fetched("ada"));

  // The session can end while the page is open, and another tab can sign someone else in.
  for (const person of ["", "bao"]) {
    signedIn = person;
    await press();
    assert.deepEqual(shown(), { unread: ["Firmware Developer"], button: true });
  }

  signedIn = "ada";
  const createdAt = new Date();
  await press();
  // An alert gets its time before it is stored, so the press can miss one that looks older than it.
  await alert("ada", "Embedded Developer", { createdAt });
  await draw(await fetched("ada"));
  assert.deepEqual(shown(), { unread: ["Embedded Developer"], button: true });
});

test("an inbox with no alerts shows only where to manage them", async () => {
  // The record an edit leaves for a published job is not an alert, so its poster never sees it.
  await prisma.notification.create({ data: { userId: "ada", type: "job_published", payload: { jobId: "firmware" } } });
  const { html } = await inbox("ada");
  assert.deepEqual(html.replace(/<[^>]*>/g, "|").split("|").filter(Boolean), ["Inbox", "Manage job alerts"]);
});
