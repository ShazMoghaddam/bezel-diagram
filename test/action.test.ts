/** Rehearses the action's last step with real git, a local stand-in for GitHub and a pretend `gh`. */
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const script = resolve("action/publish.sh");

describe("publishing", () => {
  let folder: string;
  let repo: string;
  const git = (...args: string[]) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }).trim();
  const at = (name: string) => join(folder, name);
  const text = (name: string) => (existsSync(at(name)) ? readFileSync(at(name), "utf8") : "");

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "bezel-diagram-"));
    repo = at("repo");
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", at("github.git")]);
    execFileSync("git", ["clone", "-q", at("github.git"), repo], { stdio: "ignore" });
    mkdirSync(join(repo, "docs"));
    for (const file of ["README.md", "app.py", "docs/diagram-light.svg", "docs/diagram-dark.svg"]) writeFileSync(join(repo, file), "old");
    git("add", ".");
    git("-c", "user.name=T", "-c", "user.email=t@t.t", "commit", "-qm", "first");
    git("push", "-q", "origin", "HEAD:main", "HEAD:refs/heads/work");

    // Writes down what it was asked to do. Pretends there's a comment already when asked for one.
    mkdirSync(at("bin"));
    writeFileSync(at("bin/gh"), `#!/bin/sh\nif [ "$2" = --paginate ]; then cat "${at("comment-id")}" 2>/dev/null; exit 0; fi\necho "$@" >> "${at("gh.log")}"\n`);
    chmodSync(at("bin/gh"), 0o755);
    writeFileSync(at("comment.md"), "The comment");
  });
  afterEach(() => rmSync(folder, { recursive: true }));

  const publish = (settings: Record<string, string> = {}) =>
    execFileSync("bash", [script], {
      cwd: repo,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      env: {
        ...process.env,
        PATH: `${at("bin")}:${process.env.PATH}`,
        GH_TOKEN: "secret-token",
        GH_REPO: "someone/repo",
        BRANCH: "work",
        PULL_REQUEST: "7",
        CAN_WRITE: "true",
        RESULT: "up to date",
        COMMENT: at("comment.md"),
        PICTURES: "docs",
        README: "README.md",
        CHECKS: "",
        GITHUB_STEP_SUMMARY: at("summary.md"),
        ...settings,
      },
    });
  const redraw = () => writeFileSync(join(repo, "docs/diagram-light.svg"), "new");
  const latest = (branch: string) => execFileSync("git", ["-C", at("github.git"), "log", "-1", "--format=%s", branch], { encoding: "utf8" }).trim();

  it("commits a redraw to the pull request's branch, never to main", () => {
    redraw();
    publish();
    expect(latest("work")).toBe("Redraw the diagram");
    expect(latest("main")).toBe("first");
  });

  it("only commits the pictures and the README", () => {
    redraw();
    writeFileSync(join(repo, "README.md"), "new");
    writeFileSync(join(repo, "app.py"), "changed by mistake");
    writeFileSync(join(repo, "extra.txt"), "left behind");
    publish();
    expect(git("show", "--name-only", "--format=", "HEAD").split("\n")).toEqual(["README.md", "docs/diagram-light.svg"]);
  });

  it("does nothing when nothing has changed", () => {
    publish();
    expect(latest("work")).toBe("first");
    expect(text("gh.log")).toBe("");
  });

  it("starts the checks after a redraw, if asked", () => {
    redraw();
    publish({ CHECKS: "checks.yml" });
    expect(text("gh.log")).toContain("workflow run checks.yml --ref work");
  });

  it("adds a comment at the first warning", () => {
    publish({ RESULT: "warnings" });
    expect(text("gh.log")).toContain("--method POST repos/someone/repo/issues/7/comments");
  });

  it("updates its own comment after that, even when it's good news", () => {
    writeFileSync(at("comment-id"), "42\n");
    publish();
    expect(text("gh.log")).toContain("--method PATCH repos/someone/repo/issues/comments/42");
  });

  it("only writes a summary for a fork", () => {
    redraw();
    publish({ CAN_WRITE: "false", RESULT: "warnings" });
    expect(latest("work")).toBe("first");
    expect(text("gh.log")).toBe("");
    expect(text("summary.md")).toContain("The comment");
    expect(text("summary.md")).toContain("needs redrawing");
  });

  it("warns instead of failing when it can't push", () => {
    redraw();
    rmSync(at("github.git"), { recursive: true });
    expect(publish()).toContain("::warning title=Bezel Diagram::Couldn't commit");
  });

  it("never shows the token", () => {
    redraw();
    const output = publish({ CHECKS: "checks.yml", RESULT: "warnings" });
    expect(output + text("summary.md") + text("gh.log")).not.toContain("secret-token");
    expect(git("config", "--list", "--local")).not.toContain("authorization");
  });
});
