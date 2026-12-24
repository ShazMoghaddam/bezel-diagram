/**
 * Writes the first version of the YAML with AI, then checks it like any other. Anything the code doesn't back up
 * is sent back once to be fixed, then left out. The result still needs a person to check it.
 */
import { stringify } from "yaml";
import { type Ai, type Answer, type Usage, costOf } from "./ai.js";
import { type Gathered, gather } from "./gather.js";
import { plain } from "./markdown.js";
import { INSTRUCTIONS, askForFixes, describeRepo } from "./prompt.js";
import { hasQuote, isFolder, isInRepo } from "./proof.js";
import { type Diagram, readDiagram } from "./read.js";
import { GROUP_COLOURS } from "./theme.js";
import { mainPath } from "./words.js";

/** The most the AI reads for one draft, in tokens. Keeps the cost of any repo small and predictable. */
export const MOST_TOKENS = 90_000;
/** Code is roughly three letters to a token. The real number is checked before anything is paid for. */
export const MOST_LETTERS = MOST_TOKENS * 3;

const slug = (id: string) => {
  const clean = id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return /^[a-z]/.test(clean) ? clean : `box-${clean}`;
};

const shorten = (text: string, most: number) => {
  const line = text.replace(/[\s\p{Cc}]+/gu, " ").trim();
  return line.length <= most ? line : `${line.slice(0, most - 1).trimEnd()}…`;
};

/** Shortens a list by leaving out whole items, so it never ends halfway through a word. */
const shortenList = (text: string, most: number) => {
  const items = text.split(",").map((item) => item.trim()).filter(Boolean);
  while (items.length > 1 && items.join(", ").length > most) items.pop();
  return shorten(items.join(", "), most);
};

export interface Tidied {
  diagram?: Diagram;
  /** What was wrong, in words that make sense to both the AI and a person. */
  problems: string[];
}

/** Keeps everything that holds up and says what doesn't. */
export function tidy(answer: Answer, repoFolder: string, link: string): Tidied {
  const problems: string[] = [];

  const groups = new Map<string, string>();
  for (const { id, name } of answer.groups) {
    if (groups.size < GROUP_COLOURS.length) groups.set(slug(id), shorten(name, 32) || slug(id));
    else problems.push(`There are more than ${GROUP_COLOURS.length} groups, so "${name}" was left out.`);
  }

  const boxes = new Map<string, Diagram["boxes"][string]>();
  for (const box of answer.boxes) {
    const id = slug(box.id);
    const name = shorten(box.name, 32) || id;
    if (box.name.trim().length > 32) problems.push(`The box name "${box.name}" is over 32 characters.`);
    const path = box.path.trim().replace(/^\.\//, "");
    if (boxes.has(id)) problems.push(`Two boxes have the id "${id}".`);
    else if (box.kind === "outside") boxes.set(id, { name, kind: "outside" });
    else if (!groups.has(slug(box.group))) problems.push(`The box "${name}" isn't in a group that exists.`);
    else if (!path || path === "." || path.startsWith("/") || path.split("/").includes("..") || !isInRepo(repoFolder, path)) {
      problems.push(`The box "${name}" points to "${path}", which isn't in the repo.`);
    } else {
      // The / at the end shows readers it's a folder.
      const shown = isFolder(repoFolder, path) ? `${path.replace(/\/+$/, "")}/` : path;
      boxes.set(id, { name, kind: box.kind, group: slug(box.group), path: shown });
    }
  }

  const arrows: Diagram["arrows"] = [];
  const seen = new Set<string>();
  for (const arrow of answer.arrows) {
    const [from, to] = [slug(arrow.from), slug(arrow.to)];
    const nameOf = (id: string) => boxes.get(id)?.name ?? id;
    const what = `The arrow from "${nameOf(from)}" to "${nameOf(to)}"`;
    const [file, text] = [arrow.proofFile.trim().replace(/^\.\//, ""), arrow.proofQuote.replace(/\s+/g, " ").trim()];
    if (!boxes.has(from) || !boxes.has(to)) problems.push(`${what} joins a box that isn't there.`);
    else if (from === to) problems.push(`${what} goes nowhere.`);
    else if (seen.has(`${from} ${to}`)) problems.push(`${what} is there twice.`);
    else if (text.length < 4 || text.length > 300) problems.push(`${what} needs a quote of 4 to 300 characters.`);
    else if (file.startsWith("/") || file.split("/").includes("..") || !hasQuote(repoFolder, file, text)) {
      problems.push(`${what} has a quote that isn't in ${file || "any file"}: ${text}`);
    } else {
      if (arrow.label.trim().length > 24) problems.push(`The label "${arrow.label}" is over 24 characters.`);
      seen.add(`${from} ${to}`);
      arrows.push({ from, to, label: shorten(arrow.label, 24) || "leads to", main: arrow.main, proof: { file, text } });
    }
  }

  for (const [id, { name }] of boxes) {
    if (!arrows.some((arrow) => arrow.from === id || arrow.to === id)) {
      problems.push(`The box "${name}" has no arrows with proof.`);
      boxes.delete(id);
    }
  }
  for (const id of [...groups.keys()]) if (![...boxes.values()].some(({ group }) => group === id)) groups.delete(id);
  if (arrows.length === 0) return { problems: [...problems, "No arrow had proof."] };

  const [about, builtWith] = [shorten(answer.about, 160), shortenList(answer.builtWith, 40)];
  const diagram: Diagram = {
    repo: { name: shorten(answer.name, 60) || "This repo", link, ...(about ? { about } : {}), ...(builtWith ? { "built-with": builtWith } : {}) },
    direction: "vertical",
    groups: Object.fromEntries(groups),
    boxes: Object.fromEntries(boxes),
    arrows,
  };
  // A main path with a gap or a fork is worse than none, so the person can choose it instead.
  if (arrows.some(({ main }) => main) && mainPath(diagram).length === 0) {
    problems.push("The main path isn't one unbroken line.");
    for (const arrow of arrows) arrow.main = false;
  }
  return { diagram, problems };
}

export function writeYaml({ repo, groups, boxes, arrows }: Diagram, model: string): string {
  const part = (value: object) => stringify(value, { lineWidth: 0 });
  const yaml = [
    `# First draft by AI (${model}), checked so far only by a computer.`,
    "# Every quote below is really in the code, but only a person can tell whether each arrow is true.",
    "# Once you've checked them all, add the date under repo, like this:  last-checked: 2026-12-31",
    "",
    part({ repo }),
    part({ groups }),
    part({ boxes }),
    part({ arrows: arrows.map(({ main, ...arrow }) => ({ from: arrow.from, to: arrow.to, label: arrow.label, ...(main ? { main } : {}), proof: arrow.proof })) }),
  ].join("\n");
  readDiagram(yaml); // Has to pass the same checks as a file written by hand.
  return yaml;
}

export interface Draft {
  yaml: string;
  diagram: Diagram;
  gathered: Gathered;
  /** Problems on the first try, before the AI had a chance to fix them. */
  firstProblems: string[];
  /** What's still been left out or shortened. */
  problems: string[];
  model: string;
  usage: Usage;
}

/**
 * Reads as much as fits, using the real token count rather than a guess. When it's too much, files are dropped from
 * the end, so what's sent is never more than what `draft --list` shows.
 */
export async function gatherToFit(repoFolder: string, count: (text: string) => Promise<number>): Promise<Gathered> {
  let gathered = gather(repoFolder, MOST_LETTERS);
  for (;;) {
    const text = describeRepo(gathered);
    const tokens = await count(text);
    if (tokens <= MOST_TOKENS) return gathered;
    if (gathered.read.length === 0) throw new Error("This repo has too many files to draft.");
    let extra = text.length * (1 - (MOST_TOKENS * 0.98) / tokens);
    const read = [...gathered.read];
    const dropped: string[] = [];
    while (extra > 0 && read.length > 0) {
      const file = read.pop() as Gathered["read"][number];
      dropped.unshift(file.path);
      extra -= file.text.length;
    }
    gathered = { ...gathered, read, notRead: [...dropped, ...gathered.notRead] };
  }
}

export async function writeDraft(repoFolder: string, link: string, ai: Ai): Promise<Draft> {
  const gathered = await gatherToFit(repoFolder, (text) => ai.count(INSTRUCTIONS, [{ role: "user", content: text }]));
  if (gathered.read.length === 0) throw new Error("There's nothing here to read. Is everything committed to git?");
  const question = { role: "user", content: describeRepo(gathered) } as const;

  const first = await ai.ask(INSTRUCTIONS, [question]);
  const usage = { ...first.usage };
  const firstTry = tidy(first.answer, repoFolder, link);
  let best = firstTry;
  if (firstTry.problems.length > 0) {
    const second = await ai.ask(INSTRUCTIONS, [
      question,
      { role: "assistant", content: JSON.stringify(first.answer) },
      { role: "user", content: askForFixes(firstTry.problems) },
    ]);
    usage.input += second.usage.input;
    usage.output += second.usage.output;
    const secondTry = tidy(second.answer, repoFolder, link);
    // Fixing one thing can break another, so keep whichever try has more arrows that hold up.
    if ((secondTry.diagram?.arrows.length ?? 0) >= (firstTry.diagram?.arrows.length ?? 0)) best = secondTry;
  }
  const { diagram, problems } = best;
  if (!diagram) throw new Error("None of the AI's arrows were backed up by the code, so there's no draft. Try again, or try another model.");
  return { yaml: writeYaml(diagram, ai.model), diagram, gathered, firstProblems: firstTry.problems, problems, model: ai.model, usage };
}

const listed = (items: string[], most = 20) => [
  ...items.slice(0, most).map((item) => `- ${plain(item)}`),
  ...(items.length > most ? [`- and ${items.length - most} more`] : []),
];

export function describeCost(model: string, usage: Usage): string {
  const cost = costOf(model, usage);
  const tokens = `${(usage.input + usage.output).toLocaleString("en-GB")} tokens`;
  return cost === undefined ? tokens : `about $${cost.toFixed(cost < 0.1 ? 3 : 2)}, ${tokens}`;
}

/** Notes for the person checking the draft. */
export function writeNotes({ diagram, gathered, problems, model, usage }: Draft): string {
  const { read, notRead, secret } = gathered;
  const section = (title: string, items: string[]) => (items.length > 0 ? [`**${title}**`, "", ...listed(items), ""] : []);
  return [
    "## The first draft is ready to check",
    "",
    `${Object.keys(diagram.boxes).length} boxes and ${diagram.arrows.length} arrows, by ${plain(model)} (${describeCost(model, usage)}).`,
    "",
    "Every quote is really in the code. **That doesn't mean every arrow is true**, so please:",
    "",
    "1. Look at each arrow and its quote. Does the code really do that?",
    "2. Look for anything important that's missing.",
    "3. Fix the YAML, then add today's date as `last-checked`.",
    "",
    ...section("Left out or changed by our checks", problems),
    ...section("Not read, as they didn't fit or looked like ones that were read", notRead),
    ...section("Never sent, as they might hold secrets", secret),
    `The AI read ${read.length} files. It saw the names of the rest, but not what's in them.`,
    "",
  ].join("\n");
}
