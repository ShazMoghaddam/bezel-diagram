/**
 * Sets up a repo with a few questions: a first draft, the pictures, the README and the workflow that keeps it all up
 * to date. It asks before sending or changing anything that's already there, and it never commits.
 */
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, join } from "node:path";
import { stringify } from "yaml";
import { type Ai, costOf } from "./ai.js";
import { MOST_LETTERS, MOST_TOKENS, describeCost, writeDraft } from "./draft.js";
import { drawDiagram } from "./draw.js";
import { gather } from "./gather.js";
import { checkProof, isInRepo } from "./proof.js";
import { type Diagram, DiagramError, readDiagram } from "./read.js";
import { END, MarkerError, START, addMarkers, findPlaces, suggestPlace, updateReadme, writeSection } from "./readme.js";

const PICTURES = "docs";
const LIGHT = `${PICTURES}/diagram-light.svg`;
const DARK = `${PICTURES}/diagram-dark.svg`;
const README = "README.md";
const WORKFLOWS = ".github/workflows";
const KEYS_PAGE = "https://platform.claude.com/settings/keys";

/** How init talks to the person. Tests answer for them. */
export interface Talk {
  say(text: string): void;
  /** Asks until the answer is yes or no. */
  yes(question: string): Promise<boolean>;
  /** Asks for a number from 0 to the most. Pressing Enter gives the suggested one. */
  number(question: string, most: number, suggested: number): Promise<number>;
  /** Asks for something that mustn't show on the screen. Empty if they press Enter. */
  hidden(question: string): Promise<string>;
}

export interface Setup {
  /** The top folder of the repo. */
  root: string;
  file: string;
  link: string;
  model: string;
  /** The version the new workflow should use. */
  version: string;
  /** Whether there's already an API key on this computer. */
  hasKey: boolean;
  connect(key?: string): Ai;
  talk: Talk;
}

/** The most one draft can cost: two goes, each reading and writing as much as it's allowed. */
export function mostCost(model: string): string | undefined {
  const answer = 32_000;
  const cost = costOf(model, { input: MOST_TOKENS * 2 + answer + 8_000, output: answer * 2 });
  return cost === undefined ? undefined : `$${(Math.ceil(cost * 100) / 100).toFixed(2)}`;
}

export function writeStarter(name: string, link: string): string {
  return `# A starter to fill in. The box and quote below are only an example, so change them to match your repo.
# Every kind of box and setting is explained here: https://github.com/ShazMoghaddam/bezel-diagram#the-yaml-file
# When you're done, run this again:  npx bezel-diagram init

${stringify({ repo: { name: name.slice(0, 60), link } }, { lineWidth: 0 })}
groups:
  app: The app

boxes:
  visitor:
    name: Visitor
    kind: outside # anything outside the repo, so it has no group or path
  main:
    name: Main script
    kind: code # or automation, check, data or page
    group: app
    path: src/change-me.py

arrows:
  - from: visitor
    to: main
    label: runs it
    proof: # a short quote, copied from your code, that shows this is true
      file: src/change-me.py
      text: paste a line of your code here
`;
}

export function writeWorkflow(version: string, file: string, readme: boolean): string {
  const settings = [
    ...(file === "bezel-diagram.yml" ? [] : [`          file: ${JSON.stringify(file)}`]),
    ...(readme ? [] : ['          readme: "" # only draws the pictures. Delete this line once your README has the two marker lines']),
  ];
  return `name: Diagram

on:
  pull_request:

permissions:
  contents: write # to commit the redrawn picture
  pull-requests: write # to leave the comment

jobs:
  diagram:
    runs-on: ubuntu-latest
    steps:
      - uses: ShazMoghaddam/bezel-diagram@v${version}
${settings.length > 0 ? `        with:\n${settings.join("\n")}\n` : ""}`;
}

/** The workflow that already keeps this diagram up to date, if there is one. */
function findWorkflow(root: string): string | undefined {
  const folder = join(root, WORKFLOWS);
  if (!existsSync(folder)) return undefined;
  const name = readdirSync(folder).find(
    (file) => /\.ya?ml$/.test(file) && lstatSync(join(folder, file)).isFile() && /^[^#]*uses:\s*["']?ShazMoghaddam\/bezel-diagram@/im.test(readFileSync(join(folder, file), "utf8")),
  );
  return name && `${WORKFLOWS}/${name}`;
}

const count = (number: number, one: string, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;

/** A real file, not a link that could point outside the repo. */
const isFile = (path: string) => lstatSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

/** Saves a new file, and fails rather than replace one. */
const saveNew = (path: string, text: string) => writeFileSync(path, text, { flag: "wx" });

/** Asks before sending anything. Gives nothing back if they'd rather not use AI. */
async function draft({ root, link, model, hasKey, connect, talk }: Setup) {
  const { read, secret } = gather(root, MOST_LETTERS);
  if (read.length === 0) throw new Error("There's nothing here to read. Commit your files to git first, then try again.");
  const most = mostCost(model);
  talk.say(`
AI can write the first draft. It would send ${read.length === 1 ? "this file" : `these ${read.length} files`} to Anthropic, plus the names of the others:
${read.map(({ path }) => `  ${path}`).join("\n")}
${secret.length > 0 ? `\nNever sent, as they might hold secrets:\n${secret.map((path) => `  ${path}`).join("\n")}\n` : ""}
${most ? `It would cost ${most} at the very most with ${model}, and usually much less.` : `We don't know what ${model} costs, so check its price first.`}`);
  if (!(await talk.yes("Send them and write a draft?"))) return undefined;

  let key: string | undefined;
  if (hasKey) talk.say("Using the API key already set on this computer.");
  else {
    talk.say(`\nYou need an Anthropic API key. You can make one at ${KEYS_PAGE}\nIt's used once and never saved. It won't show as you paste it.`);
    key = await talk.hidden("Paste your key, or press Enter to go on without AI: ");
    if (!key) return undefined;
  }
  talk.say("Writing the draft. This can take a few minutes.");
  return writeDraft(root, link, connect(key));
}

/** Puts the diagram in the README if they say yes. Returns whether it's there. */
async function addToReadme(root: string, diagram: Diagram, talk: Talk): Promise<boolean> {
  const path = join(root, README);
  if (!isFile(path)) {
    talk.say(`\nThere's no ${README} here, so the diagram is only in ${PICTURES}/.`);
    return false;
  }
  const section = writeSection(diagram, { light: LIGHT, dark: DARK });
  const readme = readFileSync(path, "utf8");
  try {
    writeFileSync(path, updateReadme(readme, section));
    talk.say(`\nPut the diagram between the two marker lines in ${README}.`);
    return true;
  } catch (error) {
    if (!(error instanceof MarkerError)) throw error;
    if (readme.includes(START) || readme.includes(END)) {
      talk.say(`\n${error.message}\n\nIt has some already, so ${README} was left as it is.`);
      return false;
    }
  }
  const places = findPlaces(readme);
  const list = places.map(({ heading }, index) => `  ${index + 1}. ${heading ? `Above "${heading}"` : "At the end"}`);
  talk.say(`\nWhere should the diagram go in ${README}?\n${list.join("\n")}\n  0. Nowhere, leave my README alone`);
  const place = places[(await talk.number("Type a number", places.length, suggestPlace(places) + 1)) - 1];
  if (!place) return false;
  writeFileSync(path, updateReadme(addMarkers(readme, place), section));
  talk.say(`Added it to ${README}.`);
  return true;
}

/** Adds the workflow if they say yes. Returns the new file, if there is one. */
async function addWorkflow({ root, file, link, version, talk }: Setup, inReadme: boolean): Promise<string | undefined> {
  if (findWorkflow(root) || !link.startsWith("https://github.com/")) return undefined;
  const path = [`${WORKFLOWS}/diagram.yml`, `${WORKFLOWS}/bezel-diagram.yml`].find((name) => !existsSync(join(root, name)));
  if (!path) return undefined;
  talk.say("\nA GitHub workflow can redraw the diagram in your pull requests, and warn you when it may be out of date.\nIt uses no AI, needs no API key and never commits to your main branch.");
  if (!(await talk.yes(`Add it as ${path}?`))) return undefined;
  mkdirSync(join(root, WORKFLOWS), { recursive: true });
  saveNew(join(root, path), writeWorkflow(version, file, inReadme));
  return path;
}

export async function init(setup: Setup): Promise<void> {
  const { root, file, link, talk } = setup;
  if (isAbsolute(file) || file.split(/[\\/]/).includes("..")) throw new Error("The YAML file has to be inside the repo.");
  const yamlPath = join(root, file);
  const already = existsSync(yamlPath);
  const workflow = findWorkflow(root);
  if (already && workflow) {
    talk.say(`This repo is already set up: ${file} is the diagram, and ${workflow} keeps it up to date.`);
    return;
  }
  // Both of these are checked first, so nobody pays for a draft that can't be saved.
  if (existsSync(join(root, PICTURES)) && !isInRepo(root, PICTURES)) throw new Error(`${PICTURES} is a link to somewhere outside the repo, so the pictures can't go there.`);
  const old = already ? undefined : [LIGHT, DARK].find((path) => existsSync(join(root, path)));
  if (old) throw new Error(`${old} already exists, and this never replaces pictures it didn't draw. Move or delete it first.`);

  talk.say("This sets up a diagram of your repo. Nothing is sent or added to your README without asking, and nothing is committed.");

  let diagram: Diagram;
  let drafted = false;
  if (already) {
    talk.say(`\nUsing the ${file} you already have.`);
    diagram = readDiagram(readFileSync(yamlPath, "utf8"));
    const problems = checkProof(diagram, root);
    if (problems.length > 0) throw new DiagramError(problems);
  } else {
    const result = await draft(setup);
    if (!result) {
      saveNew(yamlPath, writeStarter(basename(link), link));
      talk.say(`\nWrote ${file} for you to fill in. The notes inside say how.\nWhen it's ready, run npx bezel-diagram init again to draw it and finish setting up.`);
      return;
    }
    saveNew(yamlPath, result.yaml);
    drafted = true;
    diagram = result.diagram;
    talk.say(`\nWrote ${file}: ${count(Object.keys(diagram.boxes).length, "box", "boxes")} and ${count(diagram.arrows.length, "arrow")} (${describeCost(setup.model, result.usage)}).`);
    if (result.problems.length > 0) talk.say(`Left out or changed by our checks:\n${result.problems.map((problem) => `  - ${problem}`).join("\n")}`);
  }

  const { light, dark } = await drawDiagram(diagram);
  mkdirSync(join(root, PICTURES), { recursive: true });
  writeFileSync(join(root, LIGHT), light);
  writeFileSync(join(root, DARK), dark);
  talk.say(`Drew ${LIGHT} and ${DARK}. Open one to have a look.`);

  const inReadme = await addToReadme(root, diagram, talk);
  const added = await addWorkflow(setup, inReadme);

  const files = [file, LIGHT, DARK, ...(inReadme ? [README] : []), ...(added ? [added] : [])];
  const redraw = `npx bezel-diagram draw${file === "bezel-diagram.yml" ? "" : ` ${file}`} --out ${PICTURES}${inReadme ? ` --readme ${README}` : ""}`;
  const steps = [
    ...(drafted
      ? [
          `Check every arrow in ${file} against the code. The quotes are real, but only a person can tell whether the arrows are true.`,
          `Fix anything that's wrong, add today's date as last-checked under repo, then redraw it:\n     ${redraw}`,
        ]
      : []),
    `Commit these on a new branch and open a pull request:\n${files.map((path) => `     ${path}`).join("\n")}`,
  ];
  talk.say(`\nWhat's next\n${steps.map((step, index) => `  ${index + 1}. ${step}`).join("\n")}`);
}
