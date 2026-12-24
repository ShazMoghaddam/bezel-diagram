import { describe, expect, it } from "vitest";
import { countUses } from "../src/uses.js";

/** Which files are used, given a set of files and what's in them. */
const used = (files: Record<string, string>) =>
  Object.fromEntries(countUses(Object.entries(files).map(([path, text]) => ({ path, text }))));

describe("counting which files are used", () => {
  it.each([
    ["import", 'import { a } from "./lib/a.js";'],
    ["import for its effect", 'import "./lib/a.js";'],
    ["export from", "export * from './lib/a.js';"],
    ["import when needed", 'await import("./lib/a.js")'],
    ["require without an ending", 'const a = require("./lib/a");'],
    ["over several lines", 'import {\n  a,\n  b,\n} from "./lib/a.js";'],
  ])("follows JavaScript: %s", (_, text) => {
    expect(used({ "main.js": text, "lib/a.js": "" })).toEqual({ "lib/a.js": 1 });
  });

  it("follows TypeScript files imported as .js, folders and web pages", () => {
    expect(used({ "src/main.ts": 'import "./a.js"; import x from "./parts";', "src/a.ts": "", "src/parts/index.ts": "" })).toEqual({
      "src/a.ts": 1,
      "src/parts/index.ts": 1,
    });
    expect(used({ "site/index.html": '<script type="module" src="app.js?v=2"></script>', "site/app.js": "" })).toEqual({ "site/app.js": 1 });
  });

  it.each([
    ["import", "import pkg.tools"],
    ["from a module", "from pkg.tools import thing"],
    ["from a package", "from pkg import tools as t"],
    ["in brackets", "from pkg import (\n    other,\n    tools,\n)"],
    ["inside a function", "def go():\n    from pkg import tools"],
  ])("follows Python: %s", (_, text) => {
    expect(used({ "main.py": text, "pkg/tools.py": "" })).toEqual({ "pkg/tools.py": 1 });
  });

  it("follows Python imports with dots", () => {
    expect(used({ "pkg/a.py": "from . import b", "pkg/b.py": "", "pkg/sub/c.py": "from ..b import x" })).toEqual({ "pkg/b.py": 2 });
  });

  it("counts each file once, and never itself or anything outside the repo", () => {
    expect(used({ "a.py": "import b\nfrom b import x\nimport a\nimport os", "b.py": "" })).toEqual({ "b.py": 1 });
    expect(used({ "a.js": 'import "react"; import "../../outside.js"; import "https://x.com/y.js";' })).toEqual({});
  });
});
