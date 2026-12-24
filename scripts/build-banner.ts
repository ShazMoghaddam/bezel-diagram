/**
 * Draws the README banner and the social preview with the tool's own shapes, colours and fonts: npm run banner
 * Every arrow is a real one from examples/europe-energy-economy. GitHub needs the social preview as a PNG, so
 * assets/social-preview.png is a picture of assets/social-preview.svg, saved by hand at 1280 by 640.
 */
import { writeFileSync } from "node:fs";
import { drawBox, fontStyles, gradient, shadow } from "../src/draw.js";
import type { Kind } from "../src/read.js";
import { NAME_FONT, SMALL_FONT, n, safe } from "../src/svg.js";
import { type Paint, THEMES, type Theme } from "../src/theme.js";

const WIDTH = 1280;
const SCALE = 1.35; // Arrows are a bit bigger than in a real diagram, so they show up in a small preview.
type Way = "right" | "down" | "up";

function drawBanner(theme: Theme, social: boolean): string {
  const height = social ? 640 : 480;
  const top = social ? 292 : 238;
  const low = top + (social ? 182 : 162);
  const paint = (group: number) => (group < 0 ? theme.outside : theme.groups[group]) as Paint;

  const words = (x: number, y: number, text: string, size: number, weight: 500 | 700, anchor = "start") =>
    `<text x="${x}" y="${y}" font-family="${NAME_FONT}" font-weight="${weight}" font-size="${size}" text-anchor="${anchor}" fill="${theme.text}">${safe(text)}</text>`;
  const code = (x: number, y: number, text: string, size: number, fill = theme.text, anchor = "middle") =>
    `<text x="${x}" y="${y}" font-family="${SMALL_FONT}" font-weight="500" font-size="${size}" text-anchor="${anchor}" fill="${fill}">${safe(text)}</text>`;

  const box = (kind: Kind, x: number, y: number, width: number, tall: number, group: number, name: string, path?: string, scale = 1.15) => {
    const place = { x: -width / 2, y: -tall / 2, width, height: tall };
    const drawn = drawBox({ ...place, box: { name, kind }, words: { name: [name], ...(path ? { path } : {}) } }, paint(group), `paint${group}`);
    return `<g transform="translate(${x} ${y}) scale(${scale})">${drawn}</g>`;
  };
  const arrow = (x: number, y: number, length: number, way: Way, main = true) => {
    const [half, head, thickness] = (main ? [8, 13, 3.6] : [6, 10, 1.8]).map((size) => size * SCALE) as [number, number, number];
    const turn = { right: 0, down: 90, up: -90 }[way];
    const colour = main ? theme.mainLine : theme.line;
    return (
      `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="M0 0H${n(length - head + 2)}" stroke="${colour}" stroke-width="${n(thickness)}"/>` +
      `<path d="M${length} 0L${n(length - head)} ${n(half)}V${n(-half)}Z" fill="${colour}"/></g>`
    );
  };
  /** A label that sits on an upright arrow, with a gap behind it. */
  const onArrow = (x: number, y: number, text: string, width: number) =>
    `<rect x="${x - width / 2}" y="${y - 16}" width="${width}" height="22" fill="${theme.page}"/>${code(x, y, text, 14)}`;

  const title = social
    ? [words(52, 116, "Bezel Diagram", 76, 700), words(55, 166, "Your repo in one clear diagram. Every arrow has its proof.", 27, 500), words(1228, 590, "Shaz Moghaddam · London", 23, 700, "end")]
    : [words(52, 88, "Bezel Diagram", 57, 700), words(54, 126, "Your repo in one clear diagram. Every arrow has its proof.", 22, 500), words(1228, 84, "Shaz Moghaddam · London", 21, 700, "end")];
  const proof = low - 42;
  const middle = (top + low) / 2;

  return `${[
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="Bezel Diagram, by Shaz Moghaddam, London">`,
    `<defs><style>${fontStyles()}</style>${shadow(theme)}${[-1, 0, 1, 3].map((group) => gradient(`paint${group}`, paint(group))).join("")}</defs>`,
    `<rect width="${WIDTH}" height="${height}" fill="${theme.page}"/>`,
    ...title,
    arrow(168, top, 102, "right"),
    arrow(470, top, 228, "right"),
    arrow(906, top, 122, "right"),
    arrow(1130, top + 46, low - top - 96, "down"),
    arrow(372, low - 42, low - top - 93, "up", false),
    code(219, top - 18, "gives data", 14),
    code(584, top - 20, "writes data", 17),
    code(966, top - 18, "feeds report", 14),
    onArrow(1130, middle + 3, "writes it", 100),
    onArrow(372, middle + 8, "runs weekly", 116),
    // The proof, tied to the arrow it belongs to.
    `<path d="M584 ${top}V${proof}" stroke="${theme.line}" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round"/>`,
    `<circle cx="584" cy="${top}" r="8" fill="${theme.page}" stroke="${theme.mainLine}" stroke-width="3.6"/>`,
    `<rect x="506" y="${proof}" width="466" height="82" rx="14" fill="${theme.card}" stroke="${theme.cardEdge}" stroke-width="1.3" filter="url(#shadow)"/>`,
    code(528, proof + 32, "data/fetch.py", 15, paint(0).title, "start"),
    code(528, proof + 60, "frame.to_csv(HERE / filename, index=False)", 17, theme.text, "start"),
    box("outside", 110, top, 112, 112, -1, "Sources", undefined, 1.04),
    box("code", 372, top, 170, 74, 0, "Data refresh", "fetch.py"),
    box("data", 802, top, 176, 96, 0, "Datasets", "data/"),
    box("code", 1130, top, 170, 74, 1, "Report builder", "build.py"),
    box("automation", 372, low, 182, 74, 3, "Weekly refresh", "refresh.yml", 1.08),
    box("page", 1130, low, 160, 78, 1, "Findings", "README.md"),
    "</svg>",
  ].join("\n")}\n`;
}

writeFileSync("assets/banner-light.svg", drawBanner(THEMES.light, false));
writeFileSync("assets/banner-dark.svg", drawBanner(THEMES.dark, false));
writeFileSync("assets/social-preview.svg", drawBanner(THEMES.light, true));
console.log("Drew the banner and the social preview in assets/.");
