/** The six shapes: how big each one is, its outline, and where an arrow should touch it. */
import type { Box, Kind } from "./read.js";
import { TEXT, balance, measure, shortPath } from "./text.js";

export type Side = "top" | "bottom" | "left" | "right";
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Words {
  name: string[];
  path?: string;
}

/** How thick each shape looks. Arrows leaving the bottom start below this. */
export const DEPTH = 5;
const FOLD = 20;
const POINT = 24;
const RIM = 12;

export function wordsFor(box: Box): Words {
  return {
    name: box.kind === "outside" ? balance(box.name) : [box.name],
    ...(box.path ? { path: shortPath(box.path) } : {}),
  };
}

export function sizeOf(kind: Kind, words: Words): { width: number; height: number } {
  const text = Math.max(
    ...words.name.map((line) => measure(line, "name", TEXT.name)),
    words.path ? measure(words.path, "small", TEXT.small) : 0,
  );
  switch (kind) {
    case "outside":
      return { width: Math.max(text + 56, 110), height: Math.max(text + 56, 110) };
    case "code":
      return { width: text + 44, height: 72 };
    case "automation":
      return { width: text + 84, height: 76 };
    case "check": {
      // Two lines of text only fit across the middle of a diamond, so it grows quickly with longer names.
      const width = Math.max(190, text * 1.65 + 64);
      return { width, height: Math.max(136, width * 0.62) };
    }
    case "data":
      return { width: text + 52, height: 96 };
    case "page":
      return { width: text + 54, height: 76 };
  }
}

type Point = [number, number];
const n = (value: number) => String(Math.round(value * 10) / 10);

/** Joins points into a closed outline with softly rounded corners. */
function rounded(points: Point[], radius: number): string {
  const steps = points.map((corner, i) => {
    const towards = (other: Point): Point => {
      const share = radius / Math.hypot(other[0] - corner[0], other[1] - corner[1]);
      return [corner[0] + (other[0] - corner[0]) * share, corner[1] + (other[1] - corner[1]) * share];
    };
    const [ax, ay] = towards(points.at(i - 1) as Point);
    const [bx, by] = towards(points[(i + 1) % points.length] as Point);
    return `${i ? "L" : "M"}${n(ax)} ${n(ay)}Q${n(corner[0])} ${n(corner[1])} ${n(bx)} ${n(by)}`;
  });
  return `${steps.join("")}Z`;
}

export function outline(kind: Kind, { x, y, width: w, height: h }: Rect): string {
  const [right, bottom, midX, midY] = [x + w, y + h, x + w / 2, y + h / 2];
  switch (kind) {
    case "outside":
      return `M${n(x)} ${n(midY)}a${n(w / 2)} ${n(h / 2)} 0 1 1 ${n(w)} 0a${n(w / 2)} ${n(h / 2)} 0 1 1 ${n(-w)} 0Z`;
    case "code":
      return rounded([[x, y], [right, y], [right, bottom], [x, bottom]], 13);
    case "automation":
      return rounded([[x + POINT, y], [right - POINT, y], [right, midY], [right - POINT, bottom], [x + POINT, bottom], [x, midY]], 9);
    case "check":
      return rounded([[midX, y], [right, midY], [midX, bottom], [x, midY]], 10);
    case "data":
      return `M${n(x)} ${n(y + RIM)}a${n(w / 2)} ${RIM} 0 0 1 ${n(w)} 0v${n(h - RIM * 2)}a${n(w / 2)} ${RIM} 0 0 1 ${n(-w)} 0Z`;
    case "page":
      return `M${n(x + 8)} ${n(y)}H${n(right - FOLD)}L${n(right)} ${n(y + FOLD)}V${n(bottom - 8)}q0 8 -8 8H${n(x + 8)}q-8 0 -8 -8V${n(y + 8)}q0 -8 8 -8Z`;
  }
}

/** The extra line that finishes a shape: the rim of a cylinder or the folded corner of a page. */
export function detail(kind: Kind, { x, y, width: w }: Rect): { path: string; filled: boolean } | undefined {
  if (kind === "data") return { path: `M${n(x)} ${n(y + RIM)}a${n(w / 2)} ${RIM} 0 0 0 ${n(w)} 0`, filled: false };
  if (kind === "page") {
    const right = x + w;
    return { path: `M${n(right - FOLD)} ${n(y)}V${n(y + 14)}q0 6 6 6H${n(right)}Z`, filled: true };
  }
  return undefined;
}

/** How far in from its box a shape's edge is, so an arrow touches a circle or diamond instead of stopping short. */
export function gapAt(kind: Kind, side: Side, { width: w, height: h }: Rect, along: number): number {
  const upright = side === "left" || side === "right";
  const [length, across] = upright ? [h, w] : [w, h];
  const off = Math.min(1, Math.abs(along - length / 2) / (length / 2)); // 0 in the middle, 1 at the corner
  switch (kind) {
    case "outside":
      return (across / 2) * (1 - Math.sqrt(1 - off * off));
    case "check":
      return Math.max(3, (off * across) / 2);
    case "automation":
      if (upright) return Math.max(1.5, off * POINT);
      return Math.max(0, ((off * w) / 2 - (w / 2 - POINT)) / POINT) * (h / 2);
    case "data":
      return upright ? 0 : RIM * (1 - Math.sqrt(1 - off * off));
    case "page":
      if (side === "top") return Math.max(0, along - (w - FOLD));
      return side === "right" ? Math.max(0, FOLD - along) : 0;
    case "code":
      return 0;
  }
}
