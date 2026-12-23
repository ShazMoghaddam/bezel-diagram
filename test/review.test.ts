import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readDiagram } from "../src/read.js";
import { COMMENT_MARKER, type Findings, filesAddedSince, notInDiagram, textSizeInReadme, writeComment } from "../src/review.js";
import { SMALL } from "./helpers.js";

const nothing: Findings = { mistakes: [], outOfDate: [], missing: [] };

describe("what's new", () => {
  let repo: string;
  const git = (...args: string[]) => execFileSync("git", ["-C", repo, "-c", "user.name=T", "-c", "user.email=t@t.t", ...args]);
  const add = (file: string) => {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    writeFileSync(join(repo, file), `${file}\n`);
  };
  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "bezel-diagram-"));
    git("init", "-q", "-b", "main");
    add("old.py");
    git("add", ".");
    git("commit", "-qm", "first");
    git("switch", "-qc", "work");
  });
  afterEach(() => rmSync(repo, { recursive: true }));

  it("lists only files the branch added", () => {
    add("new name.py");
    writeFileSync(join(repo, "old.py"), "changed\n");
    git("add", ".");
    git("commit", "-qm", "second");
    expect(filesAddedSince(repo, "main")).toEqual(["new name.py"]);
  });

  it("won't treat a branch name as a git option", () => {
    expect(() => filesAddedSince(repo, "--output=oops")).toThrow();
  });
});

describe("what's worth a box", () => {
  const missing = (...files: string[]) => notInDiagram(readDiagram(SMALL), files);
  it("suggests scripts and workflows", () => {
    const files = ["tools/sync.py", ".github/workflows/nightly.yml"];
    expect(missing(...files)).toEqual(files);
  });
  it("leaves out tests, config, docs and data", () => {
    expect(missing("tests/a.py", "src/a.test.ts", "test_a.py", "vite.config.ts", "types.d.ts", "notes.md", "data.csv", "pkg/__init__.py")).toEqual([]);
  });
  it("knows a folder's box covers what's inside, but not its neighbours", () => {
    const diagram = readDiagram(SMALL.replace("path: src/start.ts", "path: src/"));
    expect(notInDiagram(diagram, ["src/deep/a.ts", "src-old/b.ts"])).toEqual(["src-old/b.ts"]);
  });
});

describe("the comment", () => {
  it("puts everything in one warning box", () => {
    const comment = writeComment({ ...nothing, outOfDate: [{ message: "Arrow gone" }], missing: ["sync.py"], smallText: 9 }, "bezel-diagram.yml");
    const [marker, title, ...lines] = comment.trimEnd().split("\n");
    expect([marker, title]).toEqual([COMMENT_MARKER, "> [!WARNING]"]);
    expect(lines.every((line) => line.startsWith(">"))).toBe(true);
    for (const text of ["Arrow gone", "<code>sync.py</code>", "about 9 pixels", "won't stop you merging"]) expect(comment).toContain(text);
  });
  it("turns green when it's all sorted", () => {
    expect(writeComment(nothing, "x.yml")).toContain("> [!TIP]\n> **The diagram is up to date again.**");
  });
  it("explains mistakes in the YAML", () => {
    expect(writeComment({ ...nothing, mistakes: [{ line: 4, message: "Oops" }] }, "x.yml")).toContain("couldn't be redrawn");
  });
  it("keeps long lists short", () => {
    const comment = writeComment({ ...nothing, missing: Array.from({ length: 40 }, (_, i) => `f${i}.py`) }, "x.yml");
    expect(comment).toContain("and 25 more");
  });
  it("keeps file names plain, even odd ones", () => {
    const comment = writeComment({ ...nothing, missing: ["a\n@someone <img> [x](https://y.z).py"] }, "x.yml");
    for (const markup of ["@someone", "<img>", "[x]", "https://y.z", "\n@"]) expect(comment).not.toContain(markup);
  });
});

it("knows when text gets too small", () => {
  expect(textSizeInReadme({ width: 500 })).toBe(17);
  expect(textSizeInReadme({ width: 1700 })).toBe(8.5);
});
