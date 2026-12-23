/** Measures and shortens text. Uses letter widths saved by scripts/build-fonts.ts, so no browser is needed. */
import { readFileSync } from "node:fs";

export const FONT_FOLDER = new URL("../fonts/", import.meta.url);

export type Font = "name" | "body" | "small" | "title";
const widths = JSON.parse(readFileSync(new URL("widths.json", FONT_FOLDER), "utf8")) as Record<Font, Record<string, number>>;

export const TEXT = { name: 17, small: 14, title: 14, titleSpacing: 0.8, lineHeight: 22 } as const;

/** Letters our fonts don't have fall back to another font, so allow a full square for those. */
export function measure(text: string, font: Font, size: number): number {
  let width = 0;
  for (const letter of text) width += widths[font][letter] ?? 1;
  return width * size;
}

/** Breaks text into lines that fit a width. A single word that's too long gets a line of its own. */
export function wrap(text: string, font: Font, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const longer = lines.length > 0 ? `${lines.at(-1)} ${word}` : word;
    if (lines.length > 0 && measure(longer, font, size) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Cuts text to fit a width, ending in … when something had to go. */
export function fit(text: string, font: Font, size: number, width: number): string {
  if (measure(text, font, size) <= width) return text;
  let short = text;
  while (short && measure(`${short}…`, font, size) > width) short = short.slice(0, -1);
  return `${short.trimEnd()}…`;
}

/** Splits a name over two lines where that makes it narrowest. Used in circles, where width costs the most. */
export function balance(name: string): string[] {
  const words = name.split(/\s+/);
  let best = [name];
  let bestWidth = measure(name, "name", TEXT.name);
  for (let at = 1; at < words.length; at++) {
    const lines = [words.slice(0, at).join(" "), words.slice(at).join(" ")];
    const width = Math.max(...lines.map((line) => measure(line, "name", TEXT.name)));
    if (width < bestWidth) [best, bestWidth] = [lines, width];
  }
  return best;
}

/** A short version of a path: the file, plus its folder when the file name alone says little (README.md, index.ts). */
export function shortPath(path: string): string {
  const folder = path.endsWith("/") ? "/" : "";
  const parts = path.split("/").filter(Boolean);
  const last = parts.at(-1) ?? path;
  const vague = /^(readme|index|main|__init__)\./i.test(last);
  const short = (vague ? parts.slice(-2).join("/") : last) + folder;
  return short.length > 30 ? `…${short.slice(-29)}` : short;
}
