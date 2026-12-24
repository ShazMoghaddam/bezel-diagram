/** Rehearses the draft action's last step with real git and a local stand-in for GitHub. */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

describe("saving a draft", () => {
  let folder: string;
  let repo: string;
  const at = (name: string) => join(folder, name);
  const git = (where: string, ...args: string[]) => execFileSync("git", ["-C", at(where), ...args], { encoding: "utf8" }).trim();
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "bezel-diagram-"));
    repo = at("repo");
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", at("github.git")]);
    execFileSync("git", ["clone", "-q", at("github.git"), repo], { stdio: "ignore" });
    writeFileSync(join(repo, "app.py"), "app");
    git("repo", "add", ".");
    git("repo", "-c", "user.name=T", "-c", "user.email=t@t.t", "commit", "-qm", "first");
    git("repo", "push", "-q", "origin", "HEAD:main");
    mkdirSync(join(repo, "docs"));
    for (const file of ["bezel-diagram.yml", "docs/diagram-light.svg", "docs/diagram-dark.svg", "stray.txt"]) writeFileSync(join(repo, file), `new ${file}`);
    writeFileSync(at("notes.md"), "The notes\n");
  });
  afterEach(() => rmSync(folder, { recursive: true }));

  const push = () =>
    spawnSync("bash", [resolve("draft/push.sh")], {
      cwd: repo,
      encoding: "utf8",
      env: {
        ...process.env,
        GH_TOKEN: "secret-token",
        BRANCH: "draft-diagram",
        MAIN: "main",
        FILE: "bezel-diagram.yml",
        PICTURES: "docs",
        NOTES: at("notes.md"),
        REPO_LINK: "https://github.com/someone/repo",
        GITHUB_STEP_SUMMARY: at("summary.md"),
      },
    });
  const summary = () => readFileSync(at("summary.md"), "utf8");

  it("puts only the draft on a new branch, with a link to open the pull request", () => {
    expect(push().status).toBe(0);
    expect(git("github.git", "show", "--name-only", "--format=", "draft-diagram").split("\n")).toEqual([
      "bezel-diagram.yml",
      "docs/diagram-dark.svg",
      "docs/diagram-light.svg",
    ]);
    expect(git("github.git", "log", "-1", "--format=%s", "main")).toBe("first");
    expect(summary()).toContain("https://github.com/someone/repo/compare/main...draft-diagram?expand=1");
  });

  it("never touches a branch that already exists, but doesn't waste the draft", () => {
    git("github.git", "branch", "draft-diagram", "main");
    expect(push().status).toBe(1);
    expect(git("github.git", "log", "-1", "--format=%s", "draft-diagram")).toBe("first");
    expect(summary()).toContain("new bezel-diagram.yml");
  });

  it("never shows the token", () => {
    const { stdout, stderr } = push();
    expect(stdout + stderr + summary()).not.toContain("secret-token");
  });
});
