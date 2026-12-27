/** Writes the README section: the picture, then an "About this diagram" part that opens when you click it. */
import { MEANINGS, readableDate } from "./card.js";
import { plain } from "./markdown.js";
import type { Diagram } from "./read.js";
import { summarise } from "./words.js";

export const START = "<!-- bezel-diagram:start -->";
export const END = "<!-- bezel-diagram:end -->";

/** A link to a file, or just its name when the repo isn't on GitHub. */
function fileLink(repo: string, path: string): string {
  const name = `<code>${plain(path)}</code>`;
  if (!/^https:\/\/github\.com\/[^/]+\/[^/]+\/?$/.test(repo)) return name;
  const address = path.split("/").map(encodeURIComponent).join("/").replace(/[()]/g, (letter) => `%${letter.charCodeAt(0).toString(16)}`);
  return `[${name}](${repo.replace(/\/$/, "")}/blob/HEAD/${address})`;
}

export interface Pictures {
  light: string;
  dark: string;
}

export function writeSection(diagram: Diagram, pictures: Pictures): string {
  const { repo, boxes, groups, arrows } = diagram;
  const nameOf = (id: string) => plain(boxes[id]?.name ?? id);
  const address = (path: string) => path.split("/").map(encodeURIComponent).join("/");

  const facts = [
    `**Repo:** [${plain(repo.name)}](<${repo.link}>)`,
    repo["built-with"] && `**Built with:** ${plain(repo["built-with"])}`,
    repo["made-by"] && `**Made by:** ${plain(repo["made-by"])}`,
    repo["last-checked"] && `**Last checked by a person:** ${readableDate(repo["last-checked"])}`,
  ].filter(Boolean);

  const parts = Object.entries(groups).map(([id, title]) => {
    const inside = Object.values(boxes).filter((box) => box.group === id);
    return `- **${plain(title)}:** ${inside.map((box) => `${plain(box.name)} (${MEANINGS[box.kind].toLowerCase()})`).join(", ")}`;
  });

  const rows = arrows.map(({ from, to, label, main, proof }) => {
    const what = main ? `**${plain(label)}**` : plain(label);
    return `| ${nameOf(from)} | ${what} | ${nameOf(to)} | ${fileLink(repo.link, proof.file)}<br><code>${plain(proof.text)}</code> |`;
  });

  return [
    START,
    "<!-- Written by Bezel Diagram. Change bezel-diagram.yml instead of this part, or your edits will be lost. -->",
    "<picture>",
    `  <source media="(prefers-color-scheme: dark)" srcset="${address(pictures.dark)}">`,
    `  <img src="${address(pictures.light)}" alt="${plain(`Diagram of how ${repo.name} fits together. ${summarise(diagram)}`)}">`,
    "</picture>",
    "",
    "<details>",
    "<summary><strong>About this diagram</strong></summary>",
    "",
    ...(repo.about ? [plain(repo.about), ""] : []),
    facts.join("<br>\n"),
    "",
    "**In words**",
    "",
    plain(summarise(diagram)),
    "",
    ...parts,
    "",
    `**Every arrow, with its proof**${arrows.some((arrow) => arrow.main) ? " (the main path is in bold)" : ""}`,
    "",
    "| From | What happens | To | Proof in the code |",
    "|---|---|---|---|",
    ...rows,
    "",
    "</details>",
    END,
  ].join("\n");
}

/** Where a marker sits on a line of its own. Code blocks are skipped, so a README can show the markers as an example. */
function findMarker(readme: string, marker: string): number[] {
  const found: number[] = [];
  let fence = "";
  let at = 0;
  for (const line of readme.split("\n")) {
    const ticks = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (ticks?.startsWith(fence) && line.trim() === ticks) fence = "";
    } else if (ticks) fence = ticks;
    else if (line.trim() === marker) found.push(at + line.indexOf(marker));
    at += line.length + 1;
  }
  return found;
}

/** Thrown when the README doesn't have the two marker lines. */
export class MarkerError extends Error {}

export interface Place {
  /** Where in the README, counted in letters. */
  at: number;
  /** The heading just below it, or undefined at the end of the README. */
  heading?: string;
}

/** Everywhere a new diagram could go: above each section, then at the end. Headings in code blocks don't count. */
export function findPlaces(readme: string): Place[] {
  const places: Place[] = [];
  let fence = "";
  let at = 0;
  for (const line of readme.split("\n")) {
    const ticks = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (ticks?.startsWith(fence) && line.trim() === ticks) fence = "";
    } else if (ticks) fence = ticks;
    else if (/^##\s+\S/.test(line)) places.push({ at, heading: line.replace(/^##\s+/, "").replace(/\s+#*\s*$/, "") });
    at += line.length + 1;
  }
  return [...places, { at: readme.length }];
}

/** Sections about how the code fits together, where readers would expect a diagram. */
const ABOUT_THE_CODE = /\b(?:how it works|architecture|(?:project|repo|repository|code|folder|file) (?:layout|structure)|structure|under the hood|what's inside)\b/i;

/** Which place to suggest: by a section about the code if there is one, or else above the first section. */
export function suggestPlace(places: Place[]): number {
  return Math.max(0, places.findIndex(({ heading }) => heading !== undefined && ABOUT_THE_CODE.test(heading)));
}

/** Adds the two marker lines, with an empty line on each side. */
export function addMarkers(readme: string, { at }: Place): string {
  const lineEnding = readme.includes("\r\n") ? "\r\n" : "\n";
  const [before, after] = [readme.slice(0, at), readme.slice(at)];
  const gap = before === "" || /\n\r?\n$/.test(before) ? "" : before.endsWith("\n") ? lineEnding : lineEnding.repeat(2);
  return [before, gap, START, lineEnding, END, lineEnding, after && lineEnding, after].join("");
}

/** Swaps the part between the two markers and leaves the rest of the README exactly as it was. */
export function updateReadme(readme: string, section: string): string {
  const [starts, ends] = [findMarker(readme, START), findMarker(readme, END)];
  const [start, end] = [starts[0], ends[0]];
  if (start === undefined || end === undefined || starts.length > 1 || ends.length > 1 || end < start) {
    throw new MarkerError(`The README needs these two lines, once each, where the diagram should go:\n\n${START}\n${END}`);
  }
  const lineEnding = readme.includes("\r\n") ? "\r\n" : "\n";
  return readme.slice(0, start) + section.replaceAll("\n", lineEnding) + readme.slice(end + END.length);
}
