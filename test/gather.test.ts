import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { gather } from "../src/gather.js";
import { END, START } from "../src/readme.js";

describe("choosing what the AI reads", () => {
  let folder: string;
  let repo: string;
  const add = (files: Record<string, string>) => {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(repo, file)), { recursive: true });
      writeFileSync(join(repo, file), text);
    }
    execFileSync("git", ["-C", repo, "add", "-f", "."]);
  };
  const choose = (room = 100_000) => {
    const { read, ...rest } = gather(repo, room);
    return { ...rest, read: read.map(({ path }) => path), text: read.map(({ text }) => text).join("\n") };
  };
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "bezel-diagram-"));
    repo = join(folder, "repo");
    execFileSync("git", ["init", "-q", repo]);
  });
  afterEach(() => rmSync(folder, { recursive: true }));

  it("reads the README, then workflows, then code", () => {
    add({ "src/app.py": "a", ".github/workflows/go.yml": "b", "README.md": "c" });
    expect(choose().read).toEqual(["README.md", ".github/workflows/go.yml", "src/app.py"]);
  });

  it("only gives the names of tests, data and pictures", () => {
    add({ "tests/a.py": "x", "data.csv": "x", "pic.svg": "x", "package-lock.json": "x", "app.min.js": "x" });
    const { read, names } = choose();
    expect(read).toEqual([]);
    expect(names).toHaveLength(5);
  });

  it.each([".env", ".env.local", "deploy/server.pem", "id_rsa", "config/credentials.json", "secrets.yml", ".npmrc", "gcp-service-account.json"])(
    "never sends %s, or even its name",
    (file) => {
      add({ [file]: "hush", "app.py": "ok" });
      const { read, names, secret } = choose();
      expect(read).toEqual(["app.py"]);
      expect(names).toEqual(["app.py"]);
      expect(secret).toEqual([file]);
    },
  );

  // Put together here, so these made-up keys don't set off GitHub's own secret scanner.
  it.each([
    ["an Anthropic key", `sk-${"ant"}-api03-${"a1".repeat(20)}`],
    ["a GitHub token", `gh${"p"}_${"a1".repeat(18)}`],
    ["an AWS key", `AK${"IA"}ABCDEFGHIJKLMNOP`],
    ["a private key", `-----BEGIN ${"PRIVATE"} KEY-----`],
  ])("never sends a file with %s in it", (_, key) => {
    add({ "app.py": `KEY = "${key}"`, "other.py": "ok" });
    const { read, secret, text } = choose();
    expect([read, secret]).toEqual([["other.py"], ["app.py"]]);
    expect(text).not.toContain(key);
  });

  it("doesn't follow links or read files git doesn't track", () => {
    writeFileSync(join(folder, "outside.py"), "private");
    symlinkSync(join(folder, "outside.py"), join(repo, "link.py"));
    add({ "app.py": "ok" });
    writeFileSync(join(repo, "untracked.py"), "private");
    expect(choose().text).toBe("ok");
  });

  it("says what didn't fit", () => {
    add({ "a.py": "x".repeat(300), "b.py": "y".repeat(5000), "c.py": "z" });
    expect(choose(1000)).toMatchObject({ read: ["a.py", "c.py"], notRead: ["b.py"] });
  });

  it("starts with the files that tie things together, and leaves side folders until last", () => {
    add({ "examples/main.py": "", "src/zebra.py": "", "src/apple.py": "", "src/main.py": "" });
    expect(choose().read).toEqual(["src/main.py", "src/apple.py", "src/zebra.py", "examples/main.py"]);
  });

  it("reads what many files use first, then a couple from each folder", () => {
    const user = 'import { x } from "../zz-shared.js";';
    add({ "src/zz-shared.ts": "x", "src/a.ts": "", "src/b.ts": "", "src/c.ts": "", "src/parts/a.ts": user, "src/parts/b.ts": user, "src/parts/c.ts": user });
    expect(choose().read).toEqual([
      ...["src/zz-shared.ts", "src/parts/a.ts", "src/a.ts", "src/parts/b.ts"],
      ...["src/b.ts", "src/parts/c.ts", "src/c.ts"],
    ]);
  });

  it("doesn't fill up on files that look alike", () => {
    add(Object.fromEntries(["a", "b", "c", "d", "e", "f"].map((name) => [`lists/${name}.py`, "x".repeat(200)])));
    const { read, notRead } = choose(1000);
    expect(read).toEqual(["lists/a.py", "lists/b.py"]);
    expect(notRead).toHaveLength(4);
  });

  it("always reads every workflow", () => {
    const files = ["a", "b", "c", "d"].map((name) => `.github/workflows/${name}.yml`);
    add(Object.fromEntries(files.map((file) => [file, "x".repeat(200)])));
    expect(choose(1000).read).toEqual(files);
  });

  it("only reads the start of a very long file", () => {
    add({ "long.py": "x".repeat(50_000), "main.py": "y".repeat(50_000), "README.md": "z".repeat(50_000) });
    const { text } = choose(200_000);
    expect(text.match(/z{100,}/)?.[0]).toHaveLength(30_000);
    expect(text.match(/x{100,}/)?.[0]).toHaveLength(25_000);
    expect(text.match(/y{100,}/)?.[0]).toHaveLength(50_000);
  });

  it("doesn't show the AI our own section", () => {
    add({ "README.md": `Hello\n${START}\nold diagram\n${END}\nBye` });
    expect(choose().text).toBe("Hello\n\nBye");
  });
});
