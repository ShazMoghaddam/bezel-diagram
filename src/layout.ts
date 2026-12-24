/**
 * Step 3 of 4: decide where everything goes. ELK places the boxes and routes the arrows.
 * We add two things: stacking groups when the diagram is too wide, and tidying the arrows so they touch each shape.
 */
import ElkModule, { type ElkExtendedEdge, type ElkNode, type LayoutOptions } from "elkjs/lib/elk.bundled.js";
import type { Arrow, Box, Diagram } from "./read.js";
import { type Card, buildCard } from "./card.js";
import { DEPTH, type Rect, type Side, type Words, gapAt, sizeOf, wordsFor } from "./shapes.js";
import { TEXT, measure } from "./text.js";

/** Roughly how wide a README is on GitHub. Wider pictures are shrunk to fit. */
export const README_WIDTH = 850;
/** A little wider than that is fine, as text only shrinks slightly. */
export const TARGET_WIDTH = 1000;
const MARGIN = 30;
/** Space inside a group, around its boxes. */
const GROUP_PADDING = { top: 58, side: 26, bottom: 28 };
/** Where a group's title starts, and the least space after it. */
const TITLE_INDENT = 21;
const TITLE_END = 12;
/** Clear space around the card. */
const CARD_GAP = 24;
const LABEL_HEIGHT = 24;
const ARROW_GAP = 4;

export type Point = [number, number];
export interface PlacedBox extends Rect {
  id: string;
  box: Box;
  words: Words;
}
export interface PlacedGroup extends Rect {
  id: string;
  title: string;
  /** Position in the YAML, which decides the colour. */
  index: number;
  titleAt: Rect;
}
export interface PlacedArrow {
  arrow: Arrow;
  points: Point[];
  label: Rect;
  /** The group the label sits on, if any, so the label's background can match it. */
  labelOn?: string;
}
export interface Layout {
  width: number;
  height: number;
  boxes: PlacedBox[];
  groups: PlacedGroup[];
  arrows: PlacedArrow[];
  card: Card & Rect;
}

/** "Everything in the first group goes above everything in the second." */
type Stack = [above: string, below: string];

// elkjs is a CommonJS module, so TypeScript and Node disagree about where its class lives.
const Elk = ElkModule as unknown as typeof ElkModule.default;
const elk = new Elk();

const spacing: LayoutOptions = {
  "elk.layered.spacing.nodeNodeBetweenLayers": "46",
  "elk.layered.spacing.edgeNodeBetweenLayers": "28",
  "elk.spacing.nodeNode": "34",
  "elk.spacing.edgeNode": "26",
  "elk.spacing.edgeEdge": "18",
};

/** How hard ELK works to untangle the arrows. Comparing options only needs a quick look; the winner gets the full effort. */
const QUICK = 7;
const FULL = 60;

/** How much room a title takes. */
const titleWidth = (title: string) => measure(title, "title", TEXT.title) + title.length * TEXT.titleSpacing + 6;

function buildGraph(diagram: Diagram, stacks: Stack[], effort: number, widen: Map<string, number>): ElkNode {
  const node = ([id, box]: [string, Box]): ElkNode => ({ id: `box:${id}`, ...sizeOf(box.kind, wordsFor(box)) });
  const boxes = Object.entries(diagram.boxes);

  const arrows: ElkExtendedEdge[] = diagram.arrows.map((arrow, i) => ({
    id: `arrow:${i}`,
    sources: [`box:${arrow.from}`],
    targets: [`box:${arrow.to}`],
    // When arrows form a loop, one of them has to run backwards. This makes sure it isn't the main path.
    layoutOptions: { "elk.layered.priority.direction": arrow.main ? "10" : "0" },
    labels: [
      {
        text: arrow.label,
        width: measure(arrow.label, "small", TEXT.small) + 12,
        height: LABEL_HEIGHT,
        layoutOptions: { "elk.edgeLabels.placement": "CENTER", "elk.edgeLabels.inline": "true" },
      },
    ],
  }));

  // Invisible arrows from group to group hold a stack in place. They join the groups, not the boxes,
  // so they never take up a spot where a real arrow should land.
  const holds: ElkExtendedEdge[] = stacks.map(([above, below]) => ({
    id: `hold:${above}:${below}`,
    sources: [`group:${above}`],
    targets: [`group:${below}`],
  }));

  return {
    id: "root",
    layoutOptions: {
      ...spacing,
      "elk.algorithm": "layered",
      "elk.direction": diagram.direction === "vertical" ? "DOWN" : "RIGHT",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      "elk.layered.thoroughness": String(effort),
      "elk.padding": `[top=${MARGIN},left=${MARGIN},bottom=${MARGIN},right=${MARGIN}]`,
      "elk.randomSeed": "3", // The same file must always give the same picture.
    },
    children: [
      ...boxes.filter(([, box]) => !box.group).map(node),
      ...Object.keys(diagram.groups).map((group) => {
        const side = GROUP_PADDING.side + (widen.get(group) ?? 0);
        return {
          id: `group:${group}`,
          layoutOptions: {
            ...spacing,
            "elk.padding": `[top=${GROUP_PADDING.top},left=${side},bottom=${GROUP_PADDING.bottom},right=${side}]`,
          },
          children: boxes.filter(([, box]) => box.group === group).map(node),
        };
      }),
    ],
    edges: [...arrows, ...holds],
  };
}

/** Which groups already lead to which, so stacking never fights the arrows. */
function leadsTo(diagram: Diagram, stacks: Stack[]): (from: string, to: string) => boolean {
  const place = (id: string) => diagram.boxes[id]?.group ?? `box:${id}`;
  const links: Stack[] = [...diagram.arrows.map((a): Stack => [place(a.from), place(a.to)]), ...stacks];
  return (from, to) => {
    const seen = new Set([from]);
    for (const here of seen) for (const [a, b] of links) if (a === here) seen.add(b);
    return seen.has(to);
  };
}

/** Notes how much wider each group has to be for its title. Says whether anything needs to change. */
function widenForTitles(diagram: Diagram, result: ElkNode, widen: Map<string, number>): boolean {
  let changed = false;
  for (const [group, title] of Object.entries(diagram.groups)) {
    const width = result.children?.find(({ id }) => id === `group:${group}`)?.width ?? 0;
    const short = TITLE_INDENT + titleWidth(title) + TITLE_END - width;
    if (short <= 0) continue;
    widen.set(group, (widen.get(group) ?? 0) + Math.ceil(short / 2));
    changed = true;
  }
  return changed;
}

interface Option {
  stacks: Stack[];
  result: ElkNode;
  cost: number;
}
/** How many of the best options to build on at each round, and how many rounds to try. */
const KEEP = 3;
const ROUNDS = 3;

/** The routes in a result, for judging it. Positions inside groups are moved to match the whole picture. */
function routes(result: ElkNode): Point[][] {
  const offsets = new Map((result.children ?? []).map((node) => [node.id, [node.x ?? 0, node.y ?? 0] as const]));
  return (result.edges ?? [])
    .filter((edge) => edge.id.startsWith("arrow:"))
    .map((edge) => {
      const [dx, dy] = offsets.get((edge as { container?: string }).container ?? "root") ?? [0, 0];
      const section = edge.sections?.[0];
      if (!section) return [];
      return [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(({ x, y }): Point => [x + dx, y + dy]);
    });
}

const between = (value: number, a: number, b: number) => value > Math.min(a, b) + 1 && value < Math.max(a, b) - 1;

/** Lower is better: fit the width first, then keep it short, with short arrows that rarely cross. */
function costOf(result: ElkNode): number {
  const lines = routes(result).map((points) => points.slice(1).map((end, i) => [points[i] as Point, end] as const));
  const length = lines.flat().reduce((sum, [a, b]) => sum + Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]), 0);
  let crossings = 0;
  lines.forEach((first, i) => {
    for (const second of lines.slice(i + 1)) {
      for (const [a, b] of first) {
        for (const [c, d] of second) {
          if (between(a[0], c[0], d[0]) && between(c[1], a[1], b[1])) crossings++;
          if (between(c[0], a[0], b[0]) && between(a[1], c[1], d[1])) crossings++;
        }
      }
    }
  });
  const tooWide = Math.max(0, (result.width ?? 0) - TARGET_WIDTH);
  return tooWide * 10 + (result.height ?? 0) + length * 0.25 + crossings * 150;
}

/**
 * ELK puts groups side by side whenever it can, which makes wide diagrams with tiny text in a README.
 * When it's too wide, try putting groups under each other, keep the best few options and build on those.
 */
async function place(diagram: Diagram): Promise<ElkNode> {
  // Extra space on each side of a group that's too narrow for its title. ELK has a setting for the smallest width,
  // but ignores it for most of our groups, so we measure and try again. Later attempts start from what we learnt.
  const widen = new Map<string, number>();
  const attempt = async (stacks: Stack[], effort: number): Promise<Option> => {
    let result = await elk.layout(buildGraph(diagram, stacks, effort, widen));
    if (widenForTitles(diagram, result, widen)) result = await elk.layout(buildGraph(diagram, stacks, effort, widen));
    return { stacks, result, cost: costOf(result) };
  };
  const start = await attempt([], FULL);
  if (diagram.direction === "horizontal" || (start.result.width ?? 0) <= TARGET_WIDTH) return start.result;

  const groups = Object.keys(diagram.groups);
  const tried = new Set<string>();
  let best = start;
  let options = [start];
  for (let round = 0; round < ROUNDS; round++) {
    const next: Option[] = [];
    for (const { stacks } of options) {
      const blocked = leadsTo(diagram, stacks);
      for (const above of groups) {
        for (const below of groups) {
          if (above === below || blocked(below, above) || stacks.some(([a, b]) => a === above && b === below)) continue;
          const wanted = [...stacks, [above, below] as Stack].sort((a, b) => a.join().localeCompare(b.join(), "en"));
          const key = JSON.stringify(wanted);
          if (tried.has(key)) continue;
          tried.add(key);
          next.push(await attempt(wanted, QUICK));
        }
      }
    }
    options = next.sort((a, b) => a.cost - b.cost).slice(0, KEEP);
    if (options[0] && options[0].cost < best.cost) best = options[0];
  }
  const final = await attempt(best.stacks, FULL);
  return (final.cost < best.cost ? final : best).result;
}

/** Sideways steps smaller than this look like a wobble, so they are smoothed out. */
const SMALLEST_STEP = 8;

/** Straightens lines that ELK leaves a pixel or two off, working back from the arrowhead. */
export function straighten(points: Point[]): Point[] {
  const kept = points.filter((point, i) => {
    const before = points[i - 1];
    const isEnd = i === 0 || i === points.length - 1;
    return isEnd || !before || Math.hypot(point[0] - before[0], point[1] - before[1]) >= SMALLEST_STEP;
  });
  const result = kept.map(([x, y]): Point => [x, y]);
  for (let i = result.length - 1; i > 0; i--) {
    const [end, start] = [result[i] as Point, result[i - 1] as Point];
    if (Math.abs(end[0] - start[0]) < Math.abs(end[1] - start[1])) start[0] = end[0];
    else start[1] = end[1];
  }
  return result;
}

/** Which side of a box a point is on. Usually top or bottom, but arrows that loop back can use any side. */
function sideOf(box: Rect, [x, y]: Point): Side {
  const distances: [Side, number][] = [
    ["top", Math.abs(y - box.y)],
    ["bottom", Math.abs(y - (box.y + box.height))],
    ["left", Math.abs(x - box.x)],
    ["right", Math.abs(x - (box.x + box.width))],
  ];
  return distances.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
}

/** Moves the end of an arrow from the edge of a box to the edge of the shape inside it, plus or minus a bit. */
function touch(box: PlacedBox, point: Point, side: Side, extra: number) {
  const axis = side === "top" || side === "bottom" ? 1 : 0;
  const along = axis === 1 ? point[0] - box.x : point[1] - box.y;
  const inwards = gapAt(box.box.kind, side, box, along) + extra;
  point[axis] += side === "top" || side === "left" ? inwards : -inwards;
}

const crosses = (points: Point[], { x, y, width, height }: Rect) =>
  points.slice(1).some((end, i) => {
    const start = points[i] as Point;
    return (
      Math.min(start[0], end[0]) < x + width &&
      Math.max(start[0], end[0]) > x &&
      Math.min(start[1], end[1]) < y + height &&
      Math.max(start[1], end[1]) > y
    );
  });

/** Puts a group's title at the top left, or as far right as it takes to stay clear of arrows. */
function placeTitle(title: string, group: Rect, arrows: PlacedArrow[]): Rect {
  const width = titleWidth(title);
  const spot = { x: group.x + TITLE_INDENT, y: group.y + 14, width, height: LABEL_HEIGHT };
  for (let x = spot.x; x + width < group.x + group.width - TITLE_END; x += 2) {
    const clear = { ...spot, x: x - 4, width: width + 8 };
    if (!arrows.some(({ points }) => crosses(points, clear))) return { ...spot, x };
  }
  return spot;
}

/** Moves the whole drawing. */
function shift(drawing: Omit<Layout, "card">, dx: number, dy: number) {
  const everything = [
    ...drawing.boxes,
    ...drawing.groups,
    ...drawing.groups.map((group) => group.titleAt),
    ...drawing.arrows.map((arrow) => arrow.label),
  ];
  for (const item of everything) {
    item.x += dx;
    item.y += dy;
  }
  for (const point of drawing.arrows.flatMap((arrow) => arrow.points)) {
    point[0] += dx;
    point[1] += dy;
  }
}

/**
 * Puts the card in a free corner. If there isn't one, the picture grows at whichever corner needs the least
 * extra height, so the card never covers anything.
 */
export function addCard(drawing: Omit<Layout, "card">, card: Card): Layout {
  const width = Math.max(drawing.width, card.width + MARGIN * 2);
  shift(drawing, (width - drawing.width) / 2, 0);

  const taken: Rect[] = [
    ...drawing.boxes,
    ...drawing.groups,
    ...drawing.arrows.map((arrow) => arrow.label),
    ...drawing.arrows.flatMap(({ points }) =>
      points.slice(1).map((end, i) => {
        const start = points[i] as Point;
        const [x, y] = [Math.min(start[0], end[0]), Math.min(start[1], end[1])];
        return { x, y, width: Math.abs(start[0] - end[0]), height: Math.abs(start[1] - end[1]) };
      }),
    ),
  ];
  const [left, right] = [MARGIN, width - MARGIN - card.width];
  const corners = [
    { x: right, top: true },
    { x: left, top: true },
    { x: right, top: false },
    { x: left, top: false },
  ].map(({ x, top }) => {
    const inTheWay = taken.filter((item) => item.x < x + card.width + CARD_GAP && item.x + item.width > x - CARD_GAP);
    const room = top
      ? Math.min(drawing.height, ...inTheWay.map((item) => item.y))
      : drawing.height - Math.max(0, ...inTheWay.map((item) => item.y + item.height));
    return { x, top, grow: Math.max(0, Math.ceil(MARGIN + card.height + CARD_GAP - room)) };
  });
  // The first corner wins a tie, so the card goes top right whenever it can.
  const best = corners.reduce((a, b) => (b.grow < a.grow ? b : a));

  if (best.top) shift(drawing, 0, best.grow);
  const height = drawing.height + best.grow;
  const y = best.top ? MARGIN : height - MARGIN - card.height;
  return { ...drawing, width, height, card: { ...card, x: best.x, y } };
}

const rect = ({ x = 0, y = 0, width = 0, height = 0 }: Partial<Rect>, dx = 0, dy = 0): Rect => ({ x: x + dx, y: y + dy, width, height });

export async function layOut(diagram: Diagram): Promise<Layout> {
  const placed = await place(diagram);
  const groupRects = new Map<string, Rect>();
  const boxes: PlacedBox[] = [];
  const addBox = (node: ElkNode, parent?: Rect) => {
    const id = node.id.slice("box:".length);
    const box = diagram.boxes[id] as Box;
    boxes.push({ id, box, words: wordsFor(box), ...rect(node, parent?.x, parent?.y) });
  };
  for (const node of placed.children ?? []) {
    if (node.id.startsWith("box:")) addBox(node);
    else {
      const group = rect(node);
      groupRects.set(node.id.slice("group:".length), group);
      for (const child of node.children ?? []) addBox(child, group);
    }
  }
  const boxById = new Map(boxes.map((box) => [box.id, box]));
  const arrows = (placed.edges ?? [])
    .filter((edge) => edge.id.startsWith("arrow:"))
    .map((edge): PlacedArrow => {
      const arrow = diagram.arrows[Number(edge.id.slice("arrow:".length))] as Arrow;
      const [from, to] = [boxById.get(arrow.from) as PlacedBox, boxById.get(arrow.to) as PlacedBox];
      // ELK gives positions inside whichever group holds the whole arrow.
      const container = (edge as { container?: string }).container ?? "root";
      const { x: dx, y: dy } = groupRects.get(container.slice("group:".length)) ?? { x: 0, y: 0 };

      const section = edge.sections?.[0];
      if (!section) throw new Error(`No route found from "${arrow.from}" to "${arrow.to}".`);
      const points = straighten(
        [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(({ x, y }): Point => [x + dx, y + dy]),
      );

      const leaving = sideOf(from, points[0] as Point);
      touch(from, points[0] as Point, leaving, leaving === "bottom" ? -DEPTH : 0);
      const arriving = sideOf(to, points.at(-1) as Point);
      touch(to, points.at(-1) as Point, arriving, -ARROW_GAP - (arriving === "bottom" ? DEPTH : 0));

      const label = rect(edge.labels?.[0] ?? {}, dx, dy);
      const [midX, midY] = [label.x + label.width / 2, label.y + label.height / 2];
      const labelOn = [...groupRects].find(
        ([, g]) => midX > g.x && midX < g.x + g.width && midY > g.y && midY < g.y + g.height,
      )?.[0];
      return { arrow, points, label, ...(labelOn ? { labelOn } : {}) };
    });

  const groups = Object.entries(diagram.groups).map(([id, title], index): PlacedGroup => {
    const group = groupRects.get(id) as Rect;
    return { id, title, index, ...group, titleAt: placeTitle(title, group, arrows) };
  });

  const drawing = { width: Math.ceil(placed.width ?? 0), height: Math.ceil(placed.height ?? 0), boxes, groups, arrows };
  return addCard(drawing, buildCard(diagram));
}
