/**
 * Copies the fonts we use out of Fontsource and measures every letter.
 * Run it with `npm run fonts` after a font update, then commit the result.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import opentype from "opentype.js";

const FONTS = [
  { id: "name", from: "figtree", weight: 700 },
  { id: "body", from: "figtree", weight: 500 },
  { id: "small", from: "ibm-plex-mono", weight: 500 },
  { id: "title", from: "ibm-plex-mono", weight: 600 },
];

const widths: Record<string, Record<string, number>> = {};
for (const { id, from, weight } of FONTS) {
  const source = `node_modules/@fontsource/${from}`;
  const file = `${from}-latin-${weight}-normal`;
  mkdirSync(`fonts/${from}`, { recursive: true });
  copyFileSync(`${source}/files/${file}.woff2`, `fonts/${from}/${file}.woff2`);
  copyFileSync(`${source}/LICENSE`, `fonts/${from}/LICENSE`);

  const bytes = readFileSync(`${source}/files/${file}.woff`);
  const font = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const letters: Record<string, number> = {};
  for (let code = 32; code < 256; code++) {
    const letter = String.fromCharCode(code);
    if (code < 127 || code > 160) letters[letter] = Number((font.getAdvanceWidth(letter, 1000) / 1000).toFixed(4));
  }
  widths[id] = letters;
}
writeFileSync("fonts/widths.json", `${JSON.stringify(widths)}\n`);
console.log("Fonts copied and measured.");
