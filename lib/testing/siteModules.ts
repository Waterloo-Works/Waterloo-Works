import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

const root = new URL("../../", import.meta.url);
// Packages load the same way for a test and the site's files, because a second copy of one has its own React contexts.
const nodeRequire = createRequire(import.meta.url);

/** Loads the site's own files, which Node cannot run as written: they use JSX and "@/". Stand-ins replace whole modules. */
export function siteModules(standIns: Record<string, object>) {
  const loaded = new Map<string, object>();
  return function load(name: string, from: URL = root) {
    if (standIns[name]) return standIns[name];
    if (!/^(@|\.\.?)\//.test(name)) return nodeRequire(name);
    const path = name.startsWith("@/") ? new URL(name.slice(2), root) : new URL(name, from);
    const file = ["", ".ts", ".tsx"].map(end => new URL(path.href + end)).find(url => /\.\w+$/.test(url.pathname) && existsSync(url))!;
    const known = loaded.get(file.href);
    if (known) return known;
    const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
      },
    });
    const exports = {};
    loaded.set(file.href, exports);
    new Function("require", "exports", outputText)((next: string) => load(next, file), exports);
    return exports;
  };
}
