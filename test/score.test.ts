import { expect, it } from "vitest";
import { score } from "../scripts/score.js";
import { readDiagram } from "../src/read.js";
import { energyYaml } from "./helpers.js";

const checked = readDiagram(energyYaml());

it("gives the checked version full marks", () => {
  const { facts, missed, extra } = score(checked, checked);
  expect(facts.map(({ result }) => result)).toEqual(["right", "right", "right", "right"]);
  expect([missed, extra]).toEqual([[], []]);
});

it("spots the mistakes GitDiagram made", () => {
  const draft = structuredClone(checked);
  draft.arrows = draft.arrows.filter(({ from, to }) => from !== "weekly" && to !== "main-readme");
  for (const from of ["starter", "brief-charts"]) draft.arrows.push({ ...(draft.arrows[0] as (typeof draft.arrows)[number]), from, to: "charts" });
  const { facts, extra } = score(draft, checked);
  expect(facts.map(({ result }) => result)).toEqual(["wrong", "wrong", "missing", "missing"]);
  expect(extra).toHaveLength(2);
});
