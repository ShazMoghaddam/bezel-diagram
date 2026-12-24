/** Counts how many other files use each file, so the AI reads the ones that hold a repo together first. */
import { dirname, join, normalize } from "node:path/posix";
import type { SourceFile } from "./gather.js";

/** `import x from "./y.js"`, `import("./y.js")`, `require("./y")` and `<script src="y.js">`. */
const SCRIPT_IMPORT = /\b(?:from|import|require)\s*\(?\s*["'](\.[^"'\n]+)["']|<script\b[^>]*\bsrc=["']([^"':\n]+)["']/g;
/** `import a.b, c` and `from ..a import b, c`, with or without brackets. */
const PYTHON_IMPORT = /^[ \t]*(?:from[ \t]+(\.*)([\w.]*)[ \t]+import[ \t]+(?:\(([^)]*)\)|([^\n#]+))|import[ \t]+([\w., \t]+))/gm;

const SCRIPT_ENDINGS = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".vue", ".svelte", "/index.ts", "/index.tsx", "/index.js"];

function scriptImports({ path, text }: SourceFile): string[][] {
  return [...text.matchAll(SCRIPT_IMPORT)].map((match) => {
    const target = join(dirname(path), (match[1] ?? match[2] ?? "").replace(/[?#].*$/, ""));
    // TypeScript files are often imported by the name they'll have once built, so a .js can really be a .ts.
    return [...SCRIPT_ENDINGS.map((ending) => target + ending), target.replace(/\.([mc]?)js(x?)$/, ".$1ts$2")];
  });
}

/** Each import as the files it could mean. The best guess comes first. */
function pythonImports({ path, text }: SourceFile): string[][] {
  const files = (module: string) => [`${module}.py`, `${module}/__init__.py`];
  // Where "import a" looks: next to this file, then in each folder above it, and in src/.
  const roots = [dirname(path)];
  while (roots.at(-1) !== ".") roots.push(dirname(roots.at(-1) as string));
  roots.push("src");

  return [...text.matchAll(PYTHON_IMPORT)].flatMap(([, dots, from, inBrackets, names, modules]) => {
    if (modules !== undefined) {
      return modules.split(",").map((module) => {
        const place = (module.trim().split(/\s/)[0] ?? "").replaceAll(".", "/");
        return roots.flatMap((root) => files(join(root, place)));
      });
    }
    const place = (from ?? "").replaceAll(".", "/");
    const bases = dots ? [join(dirname(path), "../".repeat(dots.length - 1), place)] : roots.map((root) => join(root, place));
    // "from a import b" can mean the file a/b.py, or something inside a.py.
    return (inBrackets ?? names ?? "").split(",").flatMap((name) => {
      const clean = name.trim().split(/\s/)[0];
      return clean ? [[...bases.flatMap((base) => files(join(base, clean))), ...bases.flatMap(files)]] : [];
    });
  });
}

export function countUses(files: SourceFile[]): Map<string, number> {
  const known = new Set(files.map(({ path }) => path));
  const uses = new Map<string, number>();
  for (const file of files) {
    const imports = file.path.endsWith(".py") ? pythonImports(file) : scriptImports(file);
    // A file counts once, however many things it takes from the other one.
    const used = new Set(imports.flatMap((guesses) => guesses.map(normalize).find((guess) => known.has(guess)) ?? []));
    used.delete(file.path);
    for (const path of used) uses.set(path, (uses.get(path) ?? 0) + 1);
  }
  return uses;
}
