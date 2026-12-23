/** The card in the corner: what the repo is, where it lives, and what the shapes mean. */
import { type Diagram, KINDS, type Kind } from "./read.js";
import { type Rect, detail, outline } from "./shapes.js";
import { NAME_FONT, SMALL_FONT, n, safe } from "./svg.js";
import { fit, wrap } from "./text.js";
import type { Theme } from "./theme.js";

/** What each shape means, in the fewest words. */
export const MEANINGS: Record<Kind, string> = {
  outside: "Outside the repo",
  code: "Code that runs",
  automation: "Automation",
  check: "Pass or fail check",
  data: "Stored data",
  page: "Something to read",
};

const WIDTH = 424;
const PADDING = 24;
const INSIDE = WIDTH - PADDING * 2;
const VALUE_AT = 116;
const NAME = { size: 21, line: 26 };
const ABOUT = { size: 15, line: 21 };
const ROW = { size: 13.5, line: 25 };
const LINK_SIZE = 12.3;
const KEY = { size: 14.5, line: 42, column: 192, textAt: 57 };

type Item =
  | { type: "text"; y: number; x: number; text: string; style: "name" | "about" | "label" | "value" | "link" }
  | { type: "rule"; y: number }
  | { type: "shape"; y: number; x: number; kind: Kind }
  | { type: "main"; y: number; x: number };

export interface Card {
  width: number;
  height: number;
  items: Item[];
}

const MONTHS = "January February March April May June July August September October November December".split(" ");

/** 2026-12-23 becomes 23 December 2026, the same on every computer. */
export function readableDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${day} ${MONTHS[(month ?? 1) - 1]} ${year}`;
}

/** Works out what goes on the card and how tall it needs to be. */
export function buildCard({ repo, boxes, arrows }: Diagram): Card {
  const items: Item[] = [];
  let y = PADDING - 6;

  for (const text of wrap(repo.name, "name", NAME.size, INSIDE)) {
    y += NAME.line;
    items.push({ type: "text", style: "name", x: PADDING, y: y - 4, text: fit(text, "name", NAME.size, INSIDE) });
  }
  y += 20;
  const link = repo.link.replace(/^https:\/\/(www\.)?|\/$/g, "");
  items.push({ type: "text", style: "link", x: PADDING, y, text: fit(link, "small", LINK_SIZE, INSIDE) });
  if (repo.about) {
    y += 9;
    for (const text of wrap(repo.about, "body", ABOUT.size, INSIDE)) {
      y += ABOUT.line;
      items.push({ type: "text", style: "about", x: PADDING, y: y - 3, text: fit(text, "body", ABOUT.size, INSIDE) });
    }
  }

  const rows: [label: string, value: string | undefined][] = [
    ["Built with", repo["built-with"]],
    ["Made by", repo["made-by"]],
    ["Last checked", repo["last-checked"] && readableDate(repo["last-checked"])],
  ];
  if (rows.some(([, value]) => value)) {
    y += 16;
    items.push({ type: "rule", y });
  }
  for (const [label, value] of rows) {
    if (!value) continue;
    y += ROW.line;
    items.push({ type: "text", style: "label", x: PADDING, y, text: label });
    items.push({ type: "text", style: "value", x: VALUE_AT, y, text: fit(value, "body", KEY.size, WIDTH - VALUE_AT - PADDING) });
  }

  y += 16;
  items.push({ type: "rule", y });
  y += ROW.line;
  items.push({ type: "text", style: "label", x: PADDING, y, text: "How to read it" });

  // Only the shapes in this diagram, so there's nothing to learn that isn't there.
  const used = KINDS.filter((kind) => Object.values(boxes).some((box) => box.kind === kind));
  const key: (Kind | "main")[] = arrows.some((arrow) => arrow.main) ? [...used, "main"] : used;
  key.forEach((entry, i) => {
    const x = PADDING + (i % 2) * KEY.column;
    const middle = y + 32 + Math.floor(i / 2) * KEY.line;
    items.push(entry === "main" ? { type: "main", x: x + 23, y: middle } : { type: "shape", x: x + 23, y: middle, kind: entry });
    items.push({ type: "text", style: "value", x: x + KEY.textAt, y: middle + 5, text: entry === "main" ? "The main path" : MEANINGS[entry] });
  });
  y += 32 + (Math.ceil(key.length / 2) - 1) * KEY.line;

  return { width: WIDTH, height: y + 21 + 14, items };
}

/** The real shapes, drawn small, so the key always matches the diagram. */
const ICON_SCALE = 0.35;
const ICON_SIZES: Record<Kind, [width: number, height: number]> = {
  outside: [78, 78],
  code: [108, 72],
  automation: [122, 72],
  check: [122, 84],
  data: [98, 84],
  page: [92, 84],
};

function drawIcon(kind: Kind, x: number, y: number, theme: Theme): string {
  const [width, height] = ICON_SIZES[kind];
  const place: Rect = { x: -width / 2, y: -height / 2, width, height };
  const extra = detail(kind, place);
  return (
    `<g transform="translate(${n(x)} ${n(y)}) scale(${ICON_SCALE})" fill="${theme.page}" stroke="${theme.line}" stroke-width="4.8" stroke-linejoin="round">` +
    `<path d="${outline(kind, place)}"/>${extra ? `<path d="${extra.path}"${extra.filled ? "" : ' fill="none"'}/>` : ""}</g>`
  );
}

export function drawCard(card: Card & Rect, theme: Theme): string {
  const styles = {
    name: `font-family="${NAME_FONT}" font-weight="700" font-size="${NAME.size}" fill="${theme.text}"`,
    about: `font-family="${NAME_FONT}" font-weight="500" font-size="${ABOUT.size}" fill="${theme.text}"`,
    label: `font-family="${NAME_FONT}" font-weight="500" font-size="${ROW.size}" fill="${theme.cardQuiet}"`,
    value: `font-family="${NAME_FONT}" font-weight="500" font-size="${KEY.size}" fill="${theme.text}"`,
    link: `font-family="${SMALL_FONT}" font-weight="500" font-size="${LINK_SIZE}" fill="${theme.text}"`,
  };
  const items = card.items.map((item) => {
    const y = card.y + item.y;
    if (item.type === "rule") return `<path d="M${n(card.x + PADDING)} ${n(y)}h${INSIDE}" stroke="${theme.cardEdge}"/>`;
    const x = card.x + item.x;
    if (item.type === "text") return `<text x="${n(x)}" y="${n(y)}" ${styles[item.style]}>${safe(item.text)}</text>`;
    if (item.type === "shape") return drawIcon(item.kind, x, y, theme);
    return (
      `<path d="M${n(x - 21)} ${n(y)}h32" stroke="${theme.mainLine}" stroke-width="3.6"/>` +
      `<path d="M${n(x + 21)} ${n(y)}l-13 -8v16Z" fill="${theme.mainLine}"/>`
    );
  });
  return [
    `<rect x="${n(card.x)}" y="${n(card.y)}" width="${card.width}" height="${n(card.height)}" rx="18" fill="${theme.card}" stroke="${theme.cardEdge}" stroke-width="1.2" filter="url(#shadow)"/>`,
    ...items,
  ].join("\n");
}
