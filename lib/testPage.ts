import type { TestContext } from "node:test";

// Node has no page for React to draw on, so this stands in for one: it only keeps elements, their attributes and their words.
export class PageNode {
  nodeType = 1;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  ownerDocument: unknown = globalThis.document;
  style = {};
  attributes: Record<string, string> = {};
  children: PageNode[] = [];
  words = "";
  tagName: string;
  constructor(tagName: string) { this.tagName = tagName; }
  addEventListener() {}
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
  removeAttribute(name: string) { delete this.attributes[name]; }
  appendChild(child: PageNode) { this.children.push(child); }
  removeChild(child: PageNode) { this.children.splice(this.children.indexOf(child), 1); }
  get textContent(): string { return this.words + this.children.map(child => child.textContent).join(""); }
  set textContent(words) { this.words = words; this.children = []; }
}

export function openTestPage(t: TestContext) {
  const document = {
    createElement: (name: string) => new PageNode(name),
    createTextNode: (words: string) => Object.assign(new PageNode("text"), { words }),
    addEventListener() {},
  };
  Object.assign(globalThis, { document, window: { document, HTMLIFrameElement: class {} }, IS_REACT_ACT_ENVIRONMENT: true });
  t.after(() => {
    for (const name of ["document", "window", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, name);
  });
  return new PageNode("div");
}
