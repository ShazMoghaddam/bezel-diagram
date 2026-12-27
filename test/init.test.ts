import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import type { Ai, Answer } from "../src/ai.js";
import { type Setup, init, mostCost, writeStarter, writeWorkflow } from "../src/init.js";
import { readDiagram } from "../src/read.js";
import { END, START, addMarkers, findPlaces, suggestPlace } from "../src/readme.js";

const answer: Answer = {
  name: "Small",
  about: "Does a small thing.",
  builtWith: "Python",
  groups: [{ id: "app", name: "App" }],
  boxes: [
    { id: "user", name: "User", kind: "outside", group: "", path: "" },
    { id: "main", name: "Main script", kind: "code", group: "app", path: "main.py" },
  ],
  arrows: [{ from: "user", to: "main", label: "runs", main: true, proofFile: "README.md", proofQuote: "python main.py" }],
};
const KEY = "sk-ant-a-pretend-key";
const README = "# Small\n\nA small thing.\n\n## Use it\n\nRun python main.py\n";
const WORKFLOW = ".github/workflows/diagram.yml";

let root: string;
const at = (path: string) => join(root, path);
const text = (path: string) => readFileSync(at(path), "utf8");
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "bezel-diagram-"));
  writeFileSync(at("README.md"), README);
  writeFileSync(at("main.py"), "print(1)\n");
  writeFileSync(at(".env"), "PASSWORD=1");
  execFileSync("git", ["init", "-q", root]);
  execFileSync("git", ["-C", root, "add", "."]);
});
afterEach(() => rmSync(root, { recursive: true }));

/** Runs init, answering its questions in order. */
async function run(answers: (boolean | string | number)[], changes: Partial<Setup> = {}) {
  const said: string[] = [];
  const keys: (string | undefined)[] = [];
  const next = (question: string) => {
    said.push(question);
    if (answers.length === 0) throw new Error(`Didn't expect: ${question}`);
    return answers.shift();
  };
  const ai: Ai = { model: "claude-haiku-5-5", count: async () => 1000, ask: async () => ({ answer, usage: { input: 1000, output: 100 } }) };
  const setup: Setup = {
    root,
    file: "bezel-diagram.yml",
    link: "https://github.com/someone/small",
    model: "claude-haiku-5-5",
    version: "1.2.3",
    hasKey: false,
    connect: (key) => (keys.push(key), ai),
    talk: { say: (line) => void said.push(line), yes: async (question) => next(question) as boolean, number: async (question) => next(question) as number, hidden: async (question) => next(question) as string },
    ...changes,
  };
  await init(setup);
  expect(answers).toEqual([]);
  return { said: said.join("\n"), keys };
}

describe("init", () => {
  it("sets everything up when the answers are yes", async () => {
    const { said, keys } = await run([true, KEY, 1, true]);
    expect(keys).toEqual([KEY]);
    expect(readDiagram(text("bezel-diagram.yml")).arrows).toHaveLength(1);
    expect(text("docs/diagram-light.svg")).toContain("<svg");
    expect(text("docs/diagram-dark.svg")).toContain("<svg");
    expect(text("README.md")).toMatch(/^# Small\n\nA small thing\.\n\n<!-- bezel-diagram:start -->[^]+<!-- bezel-diagram:end -->\n\n## Use it\n\nRun python main\.py\n$/);
    expect(parse(text(WORKFLOW)).jobs.diagram.steps).toEqual([{ uses: "ShazMoghaddam/bezel-diagram@v1.2.3" }]);
    expect(said).toContain("Check every arrow");
  });

  it("never saves or repeats the key, and never commits", async () => {
    const { said } = await run([true, KEY, 1, true]);
    expect(said).not.toContain(KEY);
    expect(() => execFileSync("grep", ["-r", KEY, root])).toThrow();
    expect(() => execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { stdio: "ignore" })).toThrow();
  });

  it("shows what would be sent, what never is and the most it can cost, before asking", async () => {
    const { said } = await run([false]);
    const before = said.slice(0, said.indexOf("Send them"));
    expect(before).toContain("  main.py");
    expect(before).toMatch(/Never sent[^]+ {2}\.env/);
    expect(before).toContain(mostCost("claude-haiku-5-5"));
  });

  it("doesn't ask for a key when there's one on the computer", async () => {
    const { keys } = await run([true, 0, false], { hasKey: true });
    expect(keys).toEqual([undefined]);
  });

  it.each([["they'd rather not use AI", [false]], ["they have no key", [true, ""]]])("writes a starter when %s", async (_, answers) => {
    const { keys } = await run(answers);
    expect(keys).toEqual([]);
    expect(text("bezel-diagram.yml")).toBe(writeStarter("small", "https://github.com/someone/small"));
    expect(existsSync(at("docs"))).toBe(false);
    expect(text("README.md")).toBe(README);
  });

  it("carries on from a starter once it's filled in, and says what's wrong until then", async () => {
    await run([false]);
    await expect(run([])).rejects.toThrow("src/change-me.py isn't in the repo");
    const filled = text("bezel-diagram.yml").replaceAll("src/change-me.py", "main.py").replace("paste a line of your code here", "print(1)");
    writeFileSync(at("bezel-diagram.yml"), filled);
    await run([1, true]);
    expect(text("bezel-diagram.yml")).toBe(filled);
    expect(text("README.md")).toContain("Main script");
  });

  it("lists every place in the README and uses the one they choose", async () => {
    const { said } = await run([true, KEY, 2, false]);
    expect(said).toMatch(/ {2}1\. Above "Use it"\n {2}2\. At the end\n {2}0\. Nowhere/);
    expect(text("README.md").startsWith(README)).toBe(true);
    expect(text("README.md").trimEnd().endsWith(END)).toBe(true);
  });

  it("leaves the README alone when they say no, and tells the workflow", async () => {
    await run([true, KEY, 0, true]);
    expect(text("README.md")).toBe(README);
    expect(parse(text(WORKFLOW)).jobs.diagram.steps[0].with).toEqual({ readme: "" });
  });

  it("uses markers that are already there without asking", async () => {
    writeFileSync(at("README.md"), `# Small\n${START}\n${END}\nThe end\nRun python main.py\n`);
    await run([true, KEY, false]);
    expect(text("README.md")).toMatch(/<\/details>\n<!-- bezel-diagram:end -->\nThe end/);
  });

  it("leaves a README with only one marker as it was", async () => {
    const half = `${README}${START}\n`;
    writeFileSync(at("README.md"), half);
    const { said } = await run([true, KEY, false]);
    expect(text("README.md")).toBe(half);
    expect(said).toContain("left as it is");
  });

  it("does nothing when it's already set up", async () => {
    await run([true, KEY, 1, true]);
    const before = text("README.md");
    expect((await run([])).said).toContain("already set up");
    expect(text("README.md")).toBe(before);
  });

  it("never replaces another workflow or pictures it didn't draw", async () => {
    mkdirSync(at(".github/workflows"), { recursive: true });
    writeFileSync(at(WORKFLOW), "name: Mine");
    await run([true, KEY, 0, true]);
    expect(text(WORKFLOW)).toBe("name: Mine");
    expect(text(".github/workflows/bezel-diagram.yml")).toContain("bezel-diagram@v1.2.3");

    rmSync(at("bezel-diagram.yml"));
    await expect(run([])).rejects.toThrow("already exists");
  });

  it("skips the workflow when the repo isn't on GitHub", async () => {
    await run([true, KEY, 0], { link: "https://gitlab.com/someone/small" });
    expect(existsSync(at(".github"))).toBe(false);
  });

  it("stops before asking anything when nothing is in git, or the file is outside the repo", async () => {
    execFileSync("git", ["-C", root, "rm", "-rq", "--cached", "."]);
    await expect(run([])).rejects.toThrow("Commit your files");
    await expect(run([], { file: "../out.yml" })).rejects.toThrow("inside the repo");
  });

  it("gives another YAML file's name to the workflow", () => {
    expect(parse(writeWorkflow("1.2.3", "docs/map.yml", true)).jobs.diagram.steps[0].with).toEqual({ file: "docs/map.yml" });
  });

  it("doesn't guess the cost of a model it doesn't know", () => {
    expect(mostCost("something-else")).toBeUndefined();
  });
});

describe("finding a place in the README", () => {
  const headings = (readme: string) => findPlaces(readme).map(({ heading }) => heading);

  it("offers every section and the end, but not headings in code blocks", () => {
    expect(headings("# A\n\n```md\n## Not this\n```\n\n## This ##\n\n### Nor this\n\n## That\n")).toEqual(["This", "That", undefined]);
    expect(headings("# A\n\nHello")).toEqual([undefined]);
  });

  it.each([
    ["a section about the code", "# A\n\n## Play\n\n## Project layout\n\n## Licence\n", 1],
    ["the first section when none are", "# A\n\n## Play\n\n## Licence\n", 0],
    ["the end when there are no sections", "# A\n", 0],
  ])("suggests %s", (_, readme, place) => expect(suggestPlace(findPlaces(readme))).toBe(place));

  it("changes nothing but the new lines, and keeps Windows line endings", () => {
    const readme = "# A\r\n\r\nHi\r\n## B\r\n";
    const [first] = findPlaces(readme);
    expect(first && addMarkers(readme, first)).toBe(`# A\r\n\r\nHi\r\n\r\n${START}\r\n${END}\r\n\r\n## B\r\n`);
  });
});
