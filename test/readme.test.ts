import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type Diagram, readDiagram } from "../src/read.js";
import { END, START, updateReadme, writeSection } from "../src/readme.js";
import { mainPath, summarise } from "../src/words.js";
import { EXAMPLE, SMALL, energyYaml } from "./helpers.js";

const pictures = { light: "docs/diagram-light.svg", dark: "docs/diagram-dark.svg" };

describe("the words", () => {
  it("follows the main path from start to end", () => {
    expect(mainPath(readDiagram(energyYaml()))).toEqual([
      "Energy data publishers",
      "Data refresh",
      "Energy datasets",
      "Report builder",
      "Energy findings",
    ]);
  });

  it("says nothing about a main path that isn't one clear route", () => {
    const diagram = readDiagram(energyYaml());
    const split: Diagram = { ...diagram, arrows: diagram.arrows.map((arrow) => ({ ...arrow, main: arrow.from === "build" })) };
    const loop: Diagram = { ...diagram, arrows: [["build", "charts"], ["charts", "build"]].map(([from, to]) => ({ ...diagram.arrows[0], from, to, main: true }) as Diagram["arrows"][number]) };
    expect(mainPath(split)).toEqual([]);
    expect(mainPath(loop)).toEqual([]);
    expect(summarise(split)).not.toContain("main path");
  });

  it("gets singular and plural right", () => {
    expect(summarise(readDiagram(SMALL))).toBe("1 part of the repo in 1 group: App. Outside the repo: User.");
  });
});

describe("the README section", () => {
  it("is up to date in our own README", () => {
    // If you meant to change it, run `npm run example` and commit the result.
    const readme = readFileSync("README.md", "utf8");
    const section = writeSection(readDiagram(energyYaml()), {
      light: `${EXAMPLE}/diagram-light.svg`,
      dark: `${EXAMPLE}/diagram-dark.svg`,
    });
    expect(readme.includes(section)).toBe(true);
  });

  it("lists every arrow with a link to its proof", () => {
    const section = writeSection(readDiagram(SMALL), pictures);
    expect(section).toContain("| User | runs it | Start | [<code>README.md</code>](https://github.com/someone/small/blob/HEAD/README.md)<br><code>npm start</code> |");
  });

  it("shows file names without links when the repo isn't on GitHub", () => {
    const section = writeSection(readDiagram(SMALL.replace("github.com/someone/small", "example.com/small")), pictures);
    expect(section).toContain("| <code>README.md</code><br>");
  });

  it("keeps text from the YAML plain", () => {
    const nasty = '"<img src=x> [a](https://b.c) | **d** @someone"';
    const section = writeSection(readDiagram(SMALL.replace("text: npm start", `text: ${nasty}`)), pictures);
    const row = section.split("\n").find((line) => line.startsWith("| User")) ?? "";
    expect(row.match(/\|/g)).toHaveLength(5);
    for (const markup of ["<img", "[a]", "https://b.c", "**d**", "@someone"]) expect(row).not.toContain(markup);
  });

  it("only changes the part between the markers", () => {
    const readme = `# Mine\n\n${START}\nold\n${END}\n\nThe end, with $& and $1.\n`;
    expect(updateReadme(readme, `${START}\nnew $& $1\n${END}`)).toBe(readme.replace("old", () => "new $& $1"));
  });

  it("ignores markers shown inside a code block", () => {
    const example = `\`\`\`html\n${START}\n${END}\n\`\`\`\n`;
    expect(updateReadme(`${example}${START}\nold\n${END}\n${example}`, `${START}\nnew\n${END}`)).toBe(
      `${example}${START}\nnew\n${END}\n${example}`,
    );
    expect(() => updateReadme(example, "new")).toThrow("needs these two lines");
  });

  it("keeps Windows line endings", () => {
    expect(updateReadme(`a\r\n${START}\r\n${END}\r\n`, `${START}\nnew\n${END}`)).toBe(`a\r\n${START}\r\nnew\r\n${END}\r\n`);
  });

  it.each([
    ["missing", "# Mine\n"],
    ["the wrong way round", `${END}\n${START}\n`],
    ["there twice", `${START}\n${END}\n${START}\n${END}\n`],
  ])("explains what to add when the markers are %s", (_, readme) => {
    expect(() => updateReadme(readme, "new")).toThrow("needs these two lines");
  });
});
