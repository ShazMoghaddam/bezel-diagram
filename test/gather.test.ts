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
    add({ "a.py": "x".repeat(500), "b.py": "y".repeat(5000), "c.py": "z" });
    expect(choose(1000)).toMatchObject({ read: ["a.py", "c.py"], noRoom: ["b.py"] });
  });

  it("starts with the files that tie things together, and leaves side folders until last", () => {
    add({ "examples/main.py": "", "src/zebra.py": "", "src/apple.py": "", "src/main.py": "" });
    expect(choose().read).toEqual(["src/main.py", "src/apple.py", "src/zebra.py", "examples/main.py"]);
  });

  it("doesn't show the AI our own section", () => {
    add({ "README.md": `Hello\n${START}\nold diagram\n${END}\nBye` });
    expect(choose().text).toBe("Hello\n\nBye");
  });
});
