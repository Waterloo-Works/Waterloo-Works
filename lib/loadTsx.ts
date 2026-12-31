import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

const nodeRequire = createRequire(import.meta.url);

/** What a test's "@/" imports resolve to. A test puts its stand-in here before it loads what imports the real file. */
export const loaded: Record<string, object> = {};

/**
 * Loads one of the site's files, or a package, for a test. Node cannot run JSX or resolve "@/", so TypeScript compiles
 * the site's own files first. A test takes packages from here too, because a second copy of one has its own React
 * contexts and its own messages.
 */
export function load<T = any>(name: string): T {
  if (!name.startsWith("@/")) return nodeRequire(name);
  if (loaded[name]) return loaded[name] as T;
  const file = [".ts", ".tsx"].map(end => new URL(`../${name.slice(2)}${end}`, import.meta.url)).find(url => existsSync(url))!;
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  new Function("require", "exports", outputText)(load, loaded[name] = {});
  return loaded[name] as T;
}
