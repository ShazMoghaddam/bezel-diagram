import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { drawDiagram } from "../src/draw.js";
import { readDiagram } from "../src/read.js";
import { EXAMPLE, SMALL, energyYaml } from "./helpers.js";

describe("drawing", () => {
  it("matches the pictures saved in the repo", async () => {
    // If you meant to change the look, run `npm run example`, check both pictures and commit them.
    const { light, dark } = await drawDiagram(readDiagram(energyYaml()));
    expect(light === readFileSync(`${EXAMPLE}/diagram-light.svg`, "utf8")).toBe(true);
    expect(dark === readFileSync(`${EXAMPLE}/diagram-dark.svg`, "utf8")).toBe(true);
  }, 60_000);

  it("shows every name and label", async () => {
    const { light } = await drawDiagram(readDiagram(SMALL));
    for (const words of ["User", "Start", "start.ts", "App", "runs it"]) expect(light).toContain(`>${words}</text>`);
  });

  it("has a title and description for screen readers", async () => {
    const { light } = await drawDiagram(readDiagram(SMALL));
    expect(light).toContain("How Small fits together</title>");
    expect(light).toContain('role="img" aria-labelledby="diagram-title diagram-description"');
  });

  it("makes markup in the YAML harmless", async () => {
    const { light } = await drawDiagram(readDiagram(SMALL.replace("name: User", 'name: "<script>x</script>"')));
    expect(light).not.toContain("<script");
    expect(light).toContain("&#60;script&#62;");
  });

  it("loads nothing from the internet", async () => {
    const { light } = await drawDiagram(readDiagram(SMALL));
    expect(light.replace('xmlns="http://www.w3.org/2000/svg"', "")).not.toMatch(/https?:|@import|url\((?!#|data:)/);
  });
});
