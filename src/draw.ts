/** Step 4 of 4: turn the layout into an SVG. */
import { readFileSync } from "node:fs";
import { type Layout, type PlacedArrow, type PlacedBox, type Point, layOut } from "./layout.js";
import type { Diagram } from "./read.js";
import { DEPTH, detail, outline } from "./shapes.js";
import { FONT_FOLDER, TEXT } from "./text.js";
import { type Paint, THEMES, type Theme, type ThemeName } from "./theme.js";

const NAME_FONT = "Figtree, 'Segoe UI', Helvetica, Arial, sans-serif";
const SMALL_FONT = "'IBM Plex Mono', Menlo, Consolas, monospace";

/** Text from the YAML is never trusted: anything that could act as markup is made harmless here. */
const safe = (text: string) =>
  text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);
const n = (value: number) => String(Math.round(value * 10) / 10);

/** GitHub doesn't load web fonts for pictures, so the fonts travel inside the SVG. */
function fontStyles(): string {
  const face = (family: string, weight: number, file: string) =>
    `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(new URL(file, FONT_FOLDER)).toString("base64")}) format('woff2')}`;
  return [
    face("Figtree", 700, "figtree/figtree-latin-700-normal.woff2"),
    face("IBM Plex Mono", 500, "ibm-plex-mono/ibm-plex-mono-latin-500-normal.woff2"),
    face("IBM Plex Mono", 600, "ibm-plex-mono/ibm-plex-mono-latin-600-normal.woff2"),
    `.name{font:700 ${TEXT.name}px ${NAME_FONT};text-anchor:middle}`,
    `.small{font:500 ${TEXT.small}px ${SMALL_FONT};text-anchor:middle}`,
    `.title{font:600 ${TEXT.title}px ${SMALL_FONT};letter-spacing:${TEXT.titleSpacing}px}`,
  ].join("");
}

function drawBox({ box, words, ...place }: PlacedBox, paint: Paint, fill: string): string {
  const { x, y, width, height } = place;
  const extra = detail(box.kind, place);
  const midX = n(x + width / 2);
  const midY = y + height / 2 + (box.kind === "data" ? 7 : 0);
  const firstLine = words.path ? midY - 4 : midY + 6 - ((words.name.length - 1) * TEXT.lineHeight) / 2;
  return [
    `<path d="${outline(box.kind, { ...place, y: y + DEPTH })}" fill="${paint.side}" filter="url(#shadow)"/>`,
    `<path d="${outline(box.kind, place)}" fill="url(#${fill})" stroke="${paint.edge}" stroke-width="1.3"/>`,
    extra &&
      `<path d="${extra.path}" fill="${extra.filled ? paint.side : "none"}" stroke="${paint.edge}" stroke-width="1.3" stroke-linejoin="round"/>`,
    ...words.name.map(
      (line, i) => `<text class="name" x="${midX}" y="${n(firstLine + i * TEXT.lineHeight)}" fill="${paint.name}">${safe(line)}</text>`,
    ),
    words.path && `<text class="small" x="${midX}" y="${n(midY + 18)}" fill="${paint.path}">${safe(words.path)}</text>`,
  ]
    .filter(Boolean)
    .join("");
}

/** A line with rounded corners and an arrowhead. The main path is thicker and darker than the rest. */
function drawArrow({ arrow, points }: PlacedArrow, theme: Theme): string {
  const colour = arrow.main ? theme.mainLine : theme.line;
  const [half, length, thickness] = arrow.main ? [8, 13, 3.6] : [6, 10, 1.8];
  const tip = points.at(-1) as Point;
  const before = points.at(-2) as Point;
  const distance = Math.hypot(tip[0] - before[0], tip[1] - before[1]) || 1;
  const [ux, uy] = [(tip[0] - before[0]) / distance, (tip[1] - before[1]) / distance];
  const base: Point = [tip[0] - ux * length, tip[1] - uy * length];

  const line = [...points.slice(0, -1), [base[0] + ux * 2, base[1] + uy * 2] as Point];
  let path = `M${n(line[0]?.[0] ?? 0)} ${n(line[0]?.[1] ?? 0)}`;
  for (let i = 1; i < line.length - 1; i++) {
    const [previous, corner, next] = [line[i - 1], line[i], line[i + 1]] as [Point, Point, Point];
    const size = (other: Point) => Math.hypot(other[0] - corner[0], other[1] - corner[1]) || 1;
    const radius = Math.min(12, size(previous) / 2, size(next) / 2);
    const towards = (other: Point) =>
      `${n(corner[0] + ((other[0] - corner[0]) * radius) / size(other))} ${n(corner[1] + ((other[1] - corner[1]) * radius) / size(other))}`;
    path += `L${towards(previous)}Q${n(corner[0])} ${n(corner[1])} ${towards(next)}`;
  }
  const last = line.at(-1) as Point;
  path += `L${n(last[0])} ${n(last[1])}`;

  const head = [tip, [base[0] - uy * half, base[1] + ux * half], [base[0] + uy * half, base[1] - ux * half]] as Point[];
  return (
    `<path d="${path}" fill="none" stroke="${colour}" stroke-width="${thickness}"/>` +
    `<path d="M${head.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z" fill="${colour}"/>`
  );
}

export function drawLayout(diagram: Diagram, layout: Layout, themeName: ThemeName): string {
  const theme: Theme = THEMES[themeName];
  const { width, height } = layout;
  const paintOf = (index: number) => theme.groups[index] as Paint;
  const indexOf = new Map(layout.groups.map((group) => [group.id, group.index]));

  const gradient = (id: string, { top, bottom }: Paint) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`;

  const boxes = layout.boxes.map((box) => {
    const index = box.box.group === undefined ? undefined : indexOf.get(box.box.group);
    return index === undefined ? drawBox(box, theme.outside, "outside") : drawBox(box, paintOf(index), `group-${index}`);
  });
  const labels = layout.arrows.map(({ arrow, label, labelOn }) => {
    const behind = labelOn ? paintOf(indexOf.get(labelOn) as number).panel : theme.page;
    return (
      `<rect x="${n(label.x)}" y="${n(label.y)}" width="${n(label.width)}" height="${n(label.height)}" rx="6" fill="${behind}"/>` +
      `<text class="small" x="${n(label.x + label.width / 2)}" y="${n(label.y + 17)}" fill="${theme.text}">${safe(arrow.label)}</text>`
    );
  });
  const panels = layout.groups.map(
    (g) =>
      `<rect x="${n(g.x)}" y="${n(g.y)}" width="${n(g.width)}" height="${n(g.height)}" rx="24" fill="${paintOf(g.index).panel}" stroke="${paintOf(g.index).panelEdge}" stroke-width="1.2"/>`,
  );
  const titles = layout.groups.map(
    ({ titleAt: at, title, index }) =>
      `<rect x="${n(at.x)}" y="${n(at.y)}" width="${n(at.width)}" height="${n(at.height)}" rx="6" fill="${paintOf(index).panel}"/>` +
      `<text class="title" x="${n(at.x + 3)}" y="${n(at.y + 17)}" fill="${paintOf(index).title}">${safe(title)}</text>`,
  );
  // Main arrows go on top, so nothing crosses over the most important route.
  const arrows = [...layout.arrows].sort((a, b) => Number(a.arrow.main) - Number(b.arrow.main)).map((arrow) => drawArrow(arrow, theme));

  const outsideCount = layout.boxes.filter(({ box }) => !box.group).length;
  return `${[
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="diagram-title diagram-description">`,
    `<title id="diagram-title">How ${safe(diagram.repo.name)} fits together</title>`,
    `<desc id="diagram-description">${layout.boxes.length - outsideCount} parts of the repo in ${layout.groups.length} groups, ${outsideCount} outside it and ${layout.arrows.length} labelled arrows.</desc>`,
    `<defs><style>${fontStyles()}</style>`,
    `<filter id="shadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="${theme.shadow}" flood-opacity="${theme.shadowStrength}"/></filter>`,
    gradient("outside", theme.outside),
    ...layout.groups.map(({ index }) => gradient(`group-${index}`, paintOf(index))),
    "</defs>",
    `<rect width="${width}" height="${height}" rx="24" fill="${theme.page}"/>`,
    ...panels,
    ...arrows,
    ...labels,
    ...titles,
    ...boxes,
    "</svg>",
  ].join("\n")}\n`;
}

/** Draws a diagram in light and dark. */
export async function drawDiagram(diagram: Diagram): Promise<Record<ThemeName, string> & { layout: Layout }> {
  const layout = await layOut(diagram);
  return { light: drawLayout(diagram, layout, "light"), dark: drawLayout(diagram, layout, "dark"), layout };
}
