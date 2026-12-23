import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkProof } from "../src/proof.js";
import { readDiagram } from "../src/read.js";
import { SMALL } from "./helpers.js";

describe("checking the proof", () => {
  let folder: string;
  let repo: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "bezel-diagram-"));
    repo = join(folder, "repo");
    mkdirSync(join(repo, "src"), { recursive: true });
    writeFileSync(join(repo, "src/start.ts"), "start();\n");
    writeFileSync(join(repo, "README.md"), "Run it with npm start.\n");
  });
  afterEach(() => rmSync(folder, { recursive: true }));

  const check = () => checkProof(readDiagram(SMALL), repo).map(({ message }) => message);

  it("passes when every quote is in the code", () => {
    expect(check()).toEqual([]);
  });

  it("ignores spacing and line breaks", () => {
    writeFileSync(join(repo, "README.md"), "npm\n    start");
    expect(check()).toEqual([]);
  });

  it("names the arrow when its quote is gone", () => {
    writeFileSync(join(repo, "README.md"), "Run it with pnpm dev.");
    expect(check()).toEqual(['The arrow from "User" to "Start": the quote isn\'t in README.md any more.']);
  });

  it("notices missing files", () => {
    rmSync(join(repo, "README.md"));
    rmSync(join(repo, "src/start.ts"));
    expect(check()).toEqual([
      '"Start": src/start.ts isn\'t in the repo.',
      'The arrow from "User" to "Start": README.md isn\'t a file in the repo.',
    ]);
  });

  it("won't follow a link out of the repo", () => {
    writeFileSync(join(folder, "secret.txt"), "npm start");
    rmSync(join(repo, "README.md"));
    symlinkSync(join(folder, "secret.txt"), join(repo, "README.md"));
    expect(check()).toEqual(['The arrow from "User" to "Start": README.md isn\'t a file in the repo.']);
  });
});
