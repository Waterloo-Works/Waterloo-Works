import type { TestContext } from "node:test";

// Node has no page for React to draw on, so this stands in for one: it only keeps elements, their attributes, their words,
// React's listeners and the box a test gives them.
export class PageNode {
  nodeType = 1;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  ownerDocument: unknown = globalThis.document;
  style = {};
  attributes: Record<string, string> = {};
  children: PageNode[] = [];
  listeners: Record<string, (event: object) => void> = {};
  parentElement: PageNode | null = null;
  words = "";
  box = { right: 0, top: 0, bottom: 0 };
  tagName: string;
  constructor(tagName: string) { this.tagName = tagName; }
  addEventListener(name: string, listener: (event: object) => void, capture: boolean) { if (!capture) this.listeners[name] = listener; }
  getBoundingClientRect() { return this.box; }
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
  removeAttribute(name: string) { delete this.attributes[name]; }
  // React empties a form once its action is done.
  reset() {}
  appendChild(child: PageNode) { this.children.push(child); child.parentElement = this; }
  insertBefore(child: PageNode, next: PageNode) { this.children.splice(this.children.indexOf(next), 0, child); child.parentElement = this; }
  removeChild(child: PageNode) { this.children.splice(this.children.indexOf(child), 1); }
  get textContent(): string { return this.words + this.children.map(child => child.textContent).join(""); }
  set textContent(words) { this.words = words; this.children = []; }
}

export function openTestPage(t: TestContext) {
  const document = {
    createElement: (name: string) => new PageNode(name),
    createTextNode: (words: string) => Object.assign(new PageNode("text"), { words }),
    addEventListener() {},
    // React draws on a place of its own, outside this document, so a search of the document finds nothing.
    querySelector: () => null,
  };
  Object.assign(globalThis, { document, window: { document, HTMLIFrameElement: class {} }, IS_REACT_ACT_ENVIRONMENT: true });
  t.after(() => {
    for (const name of ["document", "window", "IS_REACT_ACT_ENVIRONMENT"]) Reflect.deleteProperty(globalThis, name);
  });
  return new PageNode("div");
}
