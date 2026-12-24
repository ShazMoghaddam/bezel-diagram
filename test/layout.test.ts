import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { type Layout, type Point, TARGET_WIDTH, layOut, straighten } from "../src/layout.js";
import { readDiagram } from "../src/read.js";
import type { Rect } from "../src/shapes.js";
import { energyYaml } from "./helpers.js";

const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe.each(["vertical", "horizontal"] as const)("the energy diagram, %s", (direction) => {
  let layout: Layout;
  beforeAll(async () => {
    layout = await layOut({ ...readDiagram(energyYaml()), direction });
  });

  it("keeps everything on the page", () => {
    for (const { x, y, width, height } of [...layout.boxes, ...layout.groups, ...layout.arrows.map((a) => a.label)]) {
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(layout.width);
      expect(y + height).toBeLessThanOrEqual(layout.height);
    }
  });

  it("never overlaps boxes, groups or labels", () => {
    for (const set of [layout.boxes, layout.groups, layout.arrows.map((a) => a.label)] as Rect[][]) {
      set.forEach((a, i) => set.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)));
    }
    for (const box of layout.boxes) for (const { label } of layout.arrows) expect(overlap(box, label)).toBe(false);
  });

  it("draws every arrow with straight lines and square turns", () => {
    for (const { points } of layout.arrows) {
      points.slice(1).forEach((end, i) => {
        const start = points[i] as Point;
        expect(Math.min(Math.abs(end[0] - start[0]), Math.abs(end[1] - start[1]))).toBeLessThan(0.01);
      });
    }
  });

  it("never runs an arrow through a box it isn't connected to", () => {
    for (const { arrow, points } of layout.arrows) {
      for (const box of layout.boxes.filter(({ id }) => id !== arrow.from && id !== arrow.to)) {
        points.slice(1).forEach((end, i) => {
          const start = points[i] as Point;
          const line = {
            x: Math.min(start[0], end[0]),
            y: Math.min(start[1], end[1]),
            width: Math.abs(start[0] - end[0]),
            height: Math.abs(start[1] - end[1]),
          };
          expect(overlap(line, box), `${arrow.from} to ${arrow.to} crosses ${box.id}`).toBe(false);
        });
      }
    }
  });

  it("lands a box's only incoming arrow in the middle", () => {
    for (const box of layout.boxes) {
      const incoming = layout.arrows.filter(({ arrow }) => arrow.to === box.id);
      if (incoming.length !== 1) continue;
      const [x, y] = incoming[0]?.points.at(-1) as Point;
      const offCentre = direction === "vertical" ? x - (box.x + box.width / 2) : y - (box.y + box.height / 2);
      expect(Math.abs(offCentre), box.id).toBeLessThan(1);
    }
  });

  if (direction === "vertical") {
    it("stacks groups to stay about as wide as a README", () => {
      expect(layout.width).toBeLessThanOrEqual(TARGET_WIDTH * 1.05);
    });
  }
});

it.each(["vertical", "horizontal"] as const)("makes a group wide enough for a long title, %s", async (direction) => {
  const energy = readDiagram(energyYaml());
  const groups = Object.fromEntries(Object.keys(energy.groups).map((id) => [id, "Getting and storing the data"]));
  const layout = await layOut({ ...energy, direction, groups });
  for (const { x, width, titleAt } of layout.groups) {
    expect(titleAt.x).toBeGreaterThan(x);
    expect(titleAt.x + titleAt.width).toBeLessThanOrEqual(x + width);
  }
});

describe("a diagram with a loop", () => {
  it("runs the main path forwards and the other arrow back", async () => {
    const layout = await layOut(readDiagram(readFileSync("bezel-diagram.yml", "utf8")));
    const boxes = new Map(layout.boxes.map((box) => [box.id, box]));
    for (const { arrow } of layout.arrows.filter((a) => a.arrow.main)) {
      expect((boxes.get(arrow.from) as Rect).y, `${arrow.from} to ${arrow.to}`).toBeLessThan((boxes.get(arrow.to) as Rect).y);
    }
    const back = layout.arrows.find(({ arrow }) => arrow.to === "pull-request");
    const box = boxes.get("pull-request") as Rect;
    // It comes up from underneath, so it stops just below the circle and its shadow.
    expect(back?.points.at(-1)?.[1]).toBeGreaterThan(box.y + box.height / 2);
    expect(back?.points.at(-1)?.[1]).toBeLessThan(box.y + box.height + 12);
  });
});

describe("straightening", () => {
  it("smooths out a tiny sideways step", () => {
    expect(straighten([[10, 0], [10, 50], [13, 50], [13, 100]])).toEqual([[13, 0], [13, 50], [13, 100]]);
  });
  it("leaves real turns alone", () => {
    const turn: Point[] = [[10, 0], [10, 50], [90, 50], [90, 100]];
    expect(straighten(turn)).toEqual(turn);
  });
});
