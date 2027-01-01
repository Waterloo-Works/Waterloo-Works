import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { posix } from "node:path";
import ts from "typescript";

const nodeRequire = createRequire(import.meta.url);

/** What a test's "@/" or package imports resolve to. A test puts its stand-in here before it loads what imports the real one. */
export const loaded: Record<string, object> = {};

/**
 * Loads one of the site's files, or a package, for a test. Node cannot run JSX or resolve "@/", so TypeScript compiles
 * the site's own files first. A test takes packages from here too, because a second copy of one has its own React
 * contexts and its own messages.
 */
export function load<T = any>(name: string, importer = "@/"): T {
  // A relative import takes its "@/" name, so a file has one copy however it is imported.
  if (/^\.\.?\//.test(name)) name = posix.join(posix.dirname(importer), name).replace(/\.tsx?$/, "");
  if (loaded[name]) return loaded[name] as T;
  if (!name.startsWith("@/")) return nodeRequire(name);
  if (name.endsWith(".json")) return nodeRequire(`../${name.slice(2)}`);
  const file = [".ts", ".tsx"].map(end => new URL(`../${name.slice(2)}${end}`, import.meta.url)).find(url => existsSync(url))!;
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
      // Without a target TypeScript writes ES5, where a spread Set becomes an empty list with no error.
      target: ts.ScriptTarget.ES2022,
      // ES2022 would define class fields. Next assigns them while tsconfig.json does not ask otherwise.
      useDefineForClassFields: false,
    },
  });
  // A function's body is not a module, so the file's own address goes in by name.
  new Function("require", "exports", "meta", outputText.replaceAll("import.meta", "meta"))((next: string) => load(next, name), loaded[name] = {}, { url: file.href });
  return loaded[name] as T;
}
