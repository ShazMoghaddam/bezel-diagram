/** The diagram in plain English, for screen readers, search and anyone who'd rather read than look. */
import type { Diagram } from "./read.js";

const count = (amount: number, thing: string) => `${amount} ${thing}${amount === 1 ? "" : "s"}`;

function list(items: string[]): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** The names along the main path in order, or nothing if it splits, joins or has gaps. */
export function mainPath({ arrows, boxes }: Diagram): string[] {
  const main = arrows.filter((arrow) => arrow.main);
  const starts = main.filter(({ from }) => !main.some(({ to }) => to === from));
  if (starts.length !== 1 || !starts[0]) return [];
  const route = [starts[0].from];
  for (const here of route) {
    const next = main.filter(({ from }) => from === here);
    if (next.length > 1) return [];
    if (next[0]) route.push(next[0].to);
  }
  return route.length === main.length + 1 ? route.map((id) => boxes[id]?.name ?? id) : [];
}

/** A few sentences that give the gist. Used as the picture's alt text and at the top of the README section. */
export function summarise(diagram: Diagram): string {
  const boxes = Object.values(diagram.boxes);
  const outside = boxes.filter((box) => box.kind === "outside");
  const groups = Object.values(diagram.groups);

  const sentences: string[] = [];
  if (groups.length > 0) {
    sentences.push(`${count(boxes.length - outside.length, "part")} of the repo in ${count(groups.length, "group")}: ${list(groups)}.`);
  }
  if (outside.length > 0) sentences.push(`Outside the repo: ${list(outside.map((box) => box.name))}.`);
  const route = mainPath(diagram);
  if (route.length > 0) {
    const [start, ...rest] = route;
    sentences.push(`The main path goes from ${start} to ${rest.join(", then ")}.`);
  }
  return sentences.join(" ");
}
