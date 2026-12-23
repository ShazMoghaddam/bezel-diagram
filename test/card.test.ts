import { describe, expect, it } from "vitest";
import { buildCard, readableDate } from "../src/card.js";
import { layOut } from "../src/layout.js";
import { readDiagram } from "../src/read.js";
import type { Rect } from "../src/shapes.js";
import { SMALL, energyYaml } from "./helpers.js";

const wordsOn = (yaml: string) => buildCard(readDiagram(yaml)).items.flatMap((item) => (item.type === "text" ? [item.text] : []));
const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("the card", () => {
  it("shows everything about the repo", () => {
    const words = wordsOn(energyYaml());
    for (const text of [
      "Energy & the Economy",
      "github.com/ShazMoghaddam/europe-energy-economy",
      "Python, Bezel Charts, GitHub Actions",
      "Shaz Moghaddam",
      "23 December 2026",
    ]) {
      expect(words).toContain(text);
    }
  });

  it("only explains the shapes and lines the diagram uses", () => {
    expect(wordsOn(SMALL)).toEqual(["Small", "github.com/someone/small", "How to read it", "Outside the repo", "Code that runs"]);
    expect(wordsOn(SMALL.replace("label: runs it", "label: runs it\n    main: true"))).toContain("The main path");
  });

  it("writes dates the same way on every computer", () => {
    expect(readableDate("2027-01-05")).toBe("5 January 2027");
  });

  it("goes in the top right corner of the energy diagram", async () => {
    const { card, width } = await layOut(readDiagram(energyYaml()));
    expect([card.x + card.width, card.y]).toEqual([width - 30, 30]);
  });

  it.each([
    ["the energy diagram", energyYaml(), "vertical"],
    ["the energy diagram on its side", energyYaml(), "horizontal"],
    ["a diagram narrower than the card", SMALL, "vertical"],
    ["a flat diagram shorter than the card", SMALL, "horizontal"],
  ] as const)("never covers anything in %s", async (_, yaml, direction) => {
    const { card, boxes, groups, arrows, width, height } = await layOut({ ...readDiagram(yaml), direction });
    for (const item of [...boxes, ...groups, ...arrows.map((arrow) => arrow.label)]) {
      expect(overlap(card, item)).toBe(false);
      expect(item.x).toBeGreaterThanOrEqual(0);
      expect(item.x + item.width).toBeLessThanOrEqual(width);
      expect(item.y + item.height).toBeLessThanOrEqual(height);
    }
    for (const { points } of arrows) {
      points.slice(1).forEach(([x2, y2], i) => {
        const [x1, y1] = points[i] as [number, number];
        const line = { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x1 - x2), height: Math.abs(y1 - y2) };
        expect(overlap(card, line)).toBe(false);
      });
    }
    expect(card.y + card.height).toBeLessThanOrEqual(height);
  });
});
