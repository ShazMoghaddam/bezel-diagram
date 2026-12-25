import { describe, expect, it } from "vitest";
import { DiagramError, readDiagram } from "../src/read.js";
import { SMALL, energyYaml } from "./helpers.js";

function problemsIn(yaml: string): string {
  try {
    readDiagram(yaml);
  } catch (error) {
    if (error instanceof DiagramError) return error.message;
    throw error;
  }
  return "no problems";
}

describe("reading the YAML", () => {
  it("fills in vertical and main: false when they're left out", () => {
    const diagram = readDiagram(SMALL);
    expect(diagram.direction).toBe("vertical");
    expect(diagram.arrows[0]?.main).toBe(false);
  });

  it("reads the energy example", () => {
    expect(problemsIn(energyYaml())).toBe("no problems");
  });

  it.each([
    ["an arrow to a missing box", ["to: start", "to: strat"], 'Line 17: This arrow goes to "strat", but there\'s no box with that id.'],
    ["a misspelt setting", ["label: runs it", "label: runs it\n    mian: true"], '"mian". Check the spelling.'],
    ["an unknown kind", ["kind: code", "kind: robot"], "Choose one of: outside, code, automation, check, data, page"],
    ["a missing group", ["group: app", "group: web"], 'there\'s no group with that id'],
    ["an outside box in a group", ["kind: outside", "kind: outside\n    group: app"], "can't be in a group"],
    ["a box without a path", ["    path: src/start.ts\n", ""], "needs a path"],
    ["an arrow without a label", ["    label: runs it\n", ""], "arrows > 1 > label is missing"],
    ["an arrow without proof", ["    proof:\n      file: README.md\n      text: npm start\n", ""], "arrows > 1 > proof is missing"],
    ["an arrow to itself", ["from: user", "from: start"], "to itself"],
    ["a name that's too long", ["name: Start", `name: ${"long ".repeat(10)}`], "32 characters or fewer"],
    ["a link that isn't https", ["https://", "javascript:"], "starting with https://"],
    ["a date that doesn't exist", ["groups:", "  last-checked: 2026-02-30\ngroups:"], "Use a real date, written like 2026-12-31"],
    ["a missing quote", ["label: runs it", 'label: "runs it'], "Look for a missing quote or colon"],
    ["a colon that needs quotes", ["text: npm start", "text: run: npm start"], "put quotes around any text that has a colon"],
    ["a line that's out of place", ["    name: Start", "   name: Start"], "Check its spacing"],
    ["a tab", ["    name: Start", "\tname: Start"], "Use spaces instead"],
    ["text that starts with a symbol", ["text: npm start", "text: @npm start"], "Put quotes around the text"],
    ["the same setting twice", ["    label: runs it", "    label: runs it\n    label: starts it"], "Keep one"],
  ])("explains %s", (_, [from, to], message) => {
    expect(SMALL).toContain(from);
    expect(problemsIn(SMALL.replace(from as string, to as string))).toContain(message);
  });

  it("shows one problem for one slip in the YAML, not every line after it", () => {
    for (const slip of ["   name: Start", "\tname: Start"]) {
      const problems = problemsIn(SMALL.replace("    name: Start", slip));
      expect(problems.split("\n")).toHaveLength(1);
      expect(problems).toMatch(/^Line \d+: /);
    }
  });

  it.each(["../secret", "/etc/passwd", "src/../../secret", "C:/secret", "src\\start.ts"])("refuses the path %s", (path) => {
    expect(problemsIn(SMALL.replace("README.md", path))).toContain("Use a path inside the repo");
  });

  it("allows six groups but not seven, as there are six colours", () => {
    const more = (count: number) => {
      const ids = Array.from({ length: count }, (_, i) => `extra-${i}`);
      return SMALL.replace("  app: App\n", `  app: App\n${ids.map((id) => `  ${id}: Extra\n`).join("")}`)
        .replace("arrows:\n", `${ids.map((id) => `  ${id}:\n    name: Extra\n    kind: code\n    group: ${id}\n    path: src/\n`).join("")}arrows:\n`)
        .concat(ids.map((id) => `  - from: start\n    to: ${id}\n    label: uses\n    proof:\n      file: a.ts\n      text: import b\n`).join(""));
    };
    expect(problemsIn(more(5))).toBe("no problems");
    expect(problemsIn(more(6))).toContain("Use 6 or fewer");
  });
});
