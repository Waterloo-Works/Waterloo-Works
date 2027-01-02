// Intent: on a phone a suggested value wraps to show whole, and still acts as the one-line field it is on a wide screen.
import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { load, loaded } from "../loadTsx.ts";
import { openTestPage, PageNode } from "../testPage.ts";

// Node cannot load the icons, and the read text below the fields is not what this tests.
Object.assign(loaded, { "lucide-react": { Check: () => null }, "@/components/profile/ResumeEvidence": { ResumeEvidence: () => null } });

// Like a browser, an input checks its own link.
class Field extends PageNode {
  type = "";
  value = "";
  refused = "";
  get validationMessage() { return this.type === "url" && !URL.canParse(this.value) ? "Enter a URL." : ""; }
  setCustomValidity(message: string) { this.refused = message; }
}

test("a wrapped value takes no line break, refuses a broken link and is used on Enter", async t => {
  const place = openTestPage(t);
  Object.assign(document, { createElement: (name: string) => new Field(name) });
  Object.assign(window, { innerWidth: 390 });
  const review = { fields: { school: "Northlake", linkedinUrl: "https://a.example" }, evidence: { school: [], linkedinUrl: [] }, lines: [], workHistory: [] };
  const { ResumeReview } = load("@/components/profile/ResumeReview"), root = load("react-dom/client").createRoot(place);
  const props: object = { preview: { review, links: [] }, current: { skills: [] }, accept() {}, discard() {} };
  await act(async () => root.render(createElement(ResumeReview, props)));
  const all = (node: PageNode): PageNode[] => [node, ...node.children.flatMap(all)];
  const field = (name: string) => {
    const box = all(place).find(each => each.attributes["aria-label"] === "Suggested " + name) as Field;
    // React keeps what it drew an element with beside it, which is the only way to type without a browser.
    const drawn = Object.entries(box).find(([key]) => key.startsWith("__reactProps$"))![1] as unknown as Record<string, any>;
    return { box, drawn, type: (value: string) => act(async () => drawn.onChange({ target: { value } })) };
  };

  await field("School").type("Northlake\r\nUniversity");
  await field("LinkedIn").type("https://a.example/\nwren");
  assert.deepEqual(["School", "LinkedIn"].map(name => [field(name).box.tagName, field(name).drawn.value, field(name).box.refused]), [
    ["textarea", "Northlake University", ""], ["textarea", "https://a.example/wren", ""],
  ]);
  await field("LinkedIn").type("a dot example");
  assert.equal(field("LinkedIn").box.refused, "Enter a URL.");

  const used: string[] = [];
  const press = (key: string, isComposing: boolean) => field("School").drawn.onKeyDown({
    key, nativeEvent: { isComposing }, preventDefault() { used.push("no line break"); }, currentTarget: { form: { requestSubmit() { used.push("used"); } } },
  });
  press("a", false);
  press("Enter", true);
  assert.deepEqual(used, []);
  press("Enter", false);
  assert.deepEqual(used, ["no line break", "used"]);
});
