// Intent: a key still held down after a press does nothing to the control that takes the focus next, and the next press works there.
// Source: one long press of Enter on a skill's Remove button removed every skill after it.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { act, createElement as el, useState, type ReactElement } from "react";
import { load, loaded } from "./loadTsx.ts";
import { PageNode } from "./testPage.ts";

const page: { activeElement?: Box; body?: Box } = {};

// A page that also knows where the focus is. Like a browser, it drops the focus to the body when the control that has it leaves.
class Box extends PageNode {
  declare children: Box[];
  declare parentElement: Box | null;
  // React writes an input's own name and type here, and every other control's on its attributes.
  name = "";
  type = "";
  removeEventListener() {}
  removeChild(child: Box) {
    if (child.contains(page.activeElement)) page.activeElement = page.body;
    super.removeChild(child);
    child.parentElement = null;
  }
  contains(other?: Box | null): boolean { return !!other && (other === this || this.contains(other.parentElement)); }
  focus() { page.activeElement = this; }
  get isConnected(): boolean { return page.body!.contains(this); }
  get all(): Box[] { return [this, ...this.children.flatMap(child => child.all)]; }
  querySelectorAll(selector: string) {
    const inputName = /^\[name="([^"]+)"\]$/.exec(selector)?.[1];
    if (inputName) return this.all.filter(box => box.name === inputName);
    return this.all.filter(box => selector.split(", ").some(one => {
      const [tag, state] = one.split(" ").at(-1)!.split(":");
      return box.tagName === tag && !(state && "disabled" in box.attributes);
    }));
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
}

const none = () => null, nothing = { __esModule: true, default: none };
const sent: string[] = [];
// Each notes what it was asked for. An alert answers with the state it was asked for, its second value, as the server does.
const answer = (what: string) => async (...asked: unknown[]) => { sent.push([what, ...asked].join(" ")); return { ok: true, success: true, active: asked[1], message: what }; };
const directory = { sendProof: answer("address"), confirmProof: answer("code") };
// Node cannot load the icons. The rest reach the server, another page or the visitor's browser.
Object.assign(loaded, {
  "lucide-react": new Proxy({}, { get: () => none }),
  "next/navigation": { useRouter: () => ({ push() {}, refresh() {} }), unstable_isUnrecognizedActionError: () => false },
  "next/link": { __esModule: true, default: "a" },
  "posthog-js": { __esModule: true, default: { capture() {} } },
  sonner: { toast: Object.assign(() => {}, { error() {} }) },
  // The real switch draws glass, which needs a browser. It hands its button every other prop, as this does.
  glisse: { Switch: ({ checked, onCheckedChange, ...props }: { checked: boolean; onCheckedChange: (on: boolean) => void }) =>
    el("button", { ...props, type: "button", role: "switch", "aria-checked": checked, onClick: () => onCheckedChange(!checked) }) },
  "@/components/FaviconImage": nothing,
  "@/components/profile/ResumeReview": { ResumeReview: none },
  "@/app/actions/bookmarks": { removeBookmark: answer("removal") },
  "@/app/actions/alerts": { setRegionAlert: answer("alert") },
  "@/app/actions/directory": directory,
});

async function open(t: TestContext, view: ReactElement) {
  sent.length = 0;
  const document = Object.assign(page, {
    createElement: (name: string) => new Box(name), createElementNS: (_: string, name: string) => new Box(name),
    createTextNode: (words: string) => Object.assign(new Box("text"), { words }),
    addEventListener() {}, removeEventListener() {},
    querySelector: (selector: string) => page.body!.querySelector(selector),
  });
  Object.assign(globalThis, { document, window: { document, HTMLIFrameElement: class {}, addEventListener() {}, removeEventListener() {} }, IS_REACT_ACT_ENVIRONMENT: true });
  const body = page.body = page.activeElement = new Box("body"), place = new Box("div");
  body.appendChild(place);
  const { QueryClient, QueryClientProvider } = load("@tanstack/react-query");
  const client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } }), root = load("react-dom/client").createRoot(place);
  const settle = async (change: () => void) => {
    await act(async () => change());
    // The answer to a press is stored a timer later.
    await act(async () => { do await new Promise(done => setTimeout(done, 5)); while (client.isMutating()); });
  };
  t.after(async () => {
    await act(async () => root.unmount());
    for (const name of ["document", "window", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, name);
  });
  await settle(() => root.render(el(QueryClientProvider, { client }, view)));
  const state: Record<string, string> = { true: " on", false: " off" };
  const name = (box: Box) => (box.attributes["aria-label"] ?? (box.name || box.type || box.textContent)) + (state[box.attributes["aria-checked"]] ?? "");
  const find = (named: string) => place.all.find(box => ["button", "input"].includes(box.tagName) && (name(box) === named || box.textContent === named))!;

  /** Enter on the control that has the focus, and then what a browser does with it unless the page stops it. */
  const enter = (repeat: boolean) => settle(() => {
    const target = page.activeElement!, { tagName } = target;
    let stopped = false;
    const key = { type: "keydown", key: "Enter", repeat, target, preventDefault() { stopped = true; } };
    target.listeners.keydown?.(key);
    place.listeners.keydown(key);
    if (stopped || target === page.body) return;
    // Safari and Firefox follow a link on each repeat. Only Chrome skips them.
    if (tagName === "a") sent.push("link");
    else if (target.type === "file") sent.push("file chooser");
    else if (tagName === "input" || target.attributes.type === "submit") {
      const form = place.all.find(box => box.tagName === "form" && box.contains(target))!;
      place.listeners.submit({ type: "submit", target: form, preventDefault() {} });
    } else place.listeners.click({ type: "click", button: 0, target });
  });
  return {
    focus: () => page.activeElement === page.body ? "nothing" : name(page.activeElement!),
    names: (start: string) => place.all.map(name).filter((each, n, every) => each?.startsWith(start) && each !== every[n - 1]),
    // React keeps what it drew an element with beside it, which is the only way to type without a browser.
    change: (named: string, target: object) => settle(() => {
      const box = find(named) as unknown as Record<string, { onChange: (event: object) => void }>;
      box[Object.keys(box).find(key => key.startsWith("__reactProps$"))!].onChange({ target, persist() {}, preventDefault() {} });
    }),
    /** Presses Enter wherever the focus is, and lets go. */
    press: () => enter(false),
    /** Presses Enter on a control and keeps it down. */
    async hold(named: string) {
      find(named).focus();
      await enter(false);
      for (let n = 0; n < 4; n++) await enter(true);
    },
  };
}

function Skills({ start, maxSkills }: { start: string[]; maxSkills?: number }) {
  const [skills, onChange] = useState(start);
  return el(load("@/components/profile/SkillsInput").SkillsInput, { skills, onChange, maxSkills, name: "box", maxLength: 99 });
}

test("the fifth of five skills stays after a held Enter, and a new press removes it", async t => {
  const { change, hold, press, focus, names } = await open(t, el(Skills, { start: ["Python", "SQL", "Figma", "Excel"], maxSkills: 5 }));
  for (const from of ["box", "Add"]) {
    await change("box", { value: "Welding" });
    await hold(from);
    assert.deepEqual([names("Remove").length, focus()], [5, "Remove Welding"], `added from ${from}`);
    await press();
    assert.deepEqual([names("Remove").length, focus()], [4, "box"], `added from ${from}`);
  }
});

test("a held Enter removes one skill, and a new press removes the next", async t => {
  const { hold, press, focus, names } = await open(t, el(Skills, { start: ["Rust", "Go", "Zig", "Lua"] }));
  await hold("Remove Go");
  assert.deepEqual([names("Remove"), focus()], [["Remove Rust", "Remove Zig", "Remove Lua"], "Remove Zig"]);
  await press();
  assert.deepEqual([names("Remove"), focus()], [["Remove Rust", "Remove Lua"], "Remove Lua"]);
});

test("removing the last skill with a held Enter does not add the words already in the box", async t => {
  const { change, hold, press, focus, names } = await open(t, el(Skills, { start: ["Rust", "Go"] }));
  await change("box", { value: "Ja" });
  await hold("Remove Go");
  assert.deepEqual([names("Remove"), focus()], [["Remove Rust"], "box"]);
  await press();
  assert.deepEqual([names("Remove"), focus()], [["Remove Rust", "Remove Ja"], "box"]);
});

test("directory status replaces each result while sending and verifying a code", async t => {
  const send = Promise.withResolvers<object>(), verify = Promise.withResolvers<object>();
  t.mock.method(directory, "sendProof", () => send.promise);
  t.mock.method(directory, "confirmProof", () => verify.promise);
  const { MemberSettings } = load("@/app/(shell)/directory/MemberSettings");
  const { change, hold } = await open(t, el(MemberSettings, { member: null }));
  const status = () => page.body!.all.find(box => box.attributes.role === "status")!.textContent;
  await change("Waterloo email", { value: "ada@uwaterloo.ca" });
  await hold("Waterloo email");
  const sending = status();
  await act(async () => send.resolve({ ok: true, message: "Check your inbox." }));
  assert.equal(status(), "Check your inbox.");
  await change("Waterloo email code", { value: "12345678" });
  await hold("Waterloo email code");
  const verifying = status();
  await act(async () => verify.resolve({ ok: false, message: "Incorrect code." }));
  assert.deepEqual([sending, verifying, status()], ["Sending code.", "Verifying code.", "Incorrect code."]);
});

test("a held Enter takes one step with an email address, and a new press takes the next", async t => {
  const { MemberSettings } = load("@/app/(shell)/directory/MemberSettings");
  const { change, hold, press, focus } = await open(t, el(MemberSettings, { member: { campus: "ada@example.com", other: "ada@example.org" } }));
  const email = "Waterloo email", code = email + " code", address = "address campus bao@example.com";
  await hold("Change " + email);
  assert.deepEqual([focus(), sent], [email, []]);
  await hold("Cancel");
  assert.equal(focus(), "Change " + email);
  await press();
  assert.equal(focus(), email);

  await change(email, { value: "bao@example.com" });
  await hold(email);
  assert.deepEqual([focus(), sent], [code, [address]]);
  await hold("Edit or resend");
  assert.deepEqual([focus(), sent], [email, [address]]);
  await press();
  assert.deepEqual([focus(), sent], [code, [address, address]]);
  await change(code, { value: "12345678" });
  await press();
  assert.deepEqual([focus(), sent], ["Change " + email, [address, address, "code campus bao@example.com 12345678"]]);
});

test("a held Enter on Undo or Discard opens no file chooser, and a new press opens it", async t => {
  const { ResumeUploader } = load("@/components/profile/ResumeUploader");
  const Resume = () => {
    const [pending, onStage] = useState<object | null>({ action: "remove" });
    return el(ResumeUploader, { current: { skills: [], resumeUrl: "/old.pdf", resumeFileName: "old.pdf" }, pending, disabled: false, onReview() {}, onStage });
  };
  const { change, hold, press, focus } = await open(t, el(Resume));
  await hold("Undo");
  assert.deepEqual([focus(), sent], ["file", []]);
  await press();
  assert.deepEqual(sent, ["file chooser"]);

  // The site reads no DOC files, so this one stops at its error, beside Discard.
  const old = new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])], "old.doc", { type: "application/msword" });
  await change("file", { files: [old] });
  await hold("Discard");
  assert.deepEqual([focus(), sent], ["file", ["file chooser"]]);
  await press();
  assert.deepEqual(sent, ["file chooser", "file chooser"]);
});

test("a held Enter that removes the last archived job does not open the job before it, and a new press does", async t => {
  const { ArchivedSavedCard } = load("@/components/ArchivedSavedCard");
  const job = { id: "old", position: "Designer", company: "Northwind", location: "Remote", label: "Archived", archivedAt: "2026-12-29", tags: [] };
  const { hold, press, focus } = await open(t, el("main", null, el("h1", { tabIndex: -1 }, "Saved"),
    el("div", null, el("article", null, el("a", { href: "/job-search", "aria-label": "Software Engineer" })), el(ArchivedSavedCard, { job }))));
  await hold("Remove Designer from Saved");
  assert.deepEqual([focus(), sent], ["Software Engineer", ["removal old"]]);
  await press();
  assert.deepEqual(sent, ["removal old", "link"]);
});

test("holding Enter on Add equity opens both boxes and only a new press submits", async t => {
  const { PayFields } = load("@/components/job-form/PayFields");
  const { flushSync } = load("react-dom");
  const Pay = () => {
    const [equity, setEquity] = useState(false);
    return el("form", { onSubmit: event => { event.preventDefault(); sent.push("submit"); } },
      el(PayFields, {
        initial: {}, values: {}, errors: {}, example: () => ({}), equity,
        onEquity: (offered: boolean) => flushSync(() => setEquity(offered)),
      }));
  };
  const { hold, press, focus, names } = await open(t, el(Pay));
  await hold("Add equity");
  assert.deepEqual([focus(), names("maxPct"), sent], ["minPct", ["maxPct"], []]);
  await press();
  assert.deepEqual(sent, ["submit"]);
});

test("a held Enter turns job alerts on, and a new press turns them off", async t => {
  const { SignedInProvider } = load("@/components/SignedIn");
  const { hold, press, focus } = await open(t, el(SignedInProvider, { signedIn: true },
    el(load("@/components/CreateAlertButton").default, { region: "ALL", initialActive: false })));
  await hold("Job alerts off");
  assert.deepEqual([focus(), sent], ["Job alerts on", ["alert ALL true"]]);
  await press();
  assert.deepEqual([focus(), sent], ["Job alerts off", ["alert ALL true", "alert ALL false"]]);
});
