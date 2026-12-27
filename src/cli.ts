#!/usr/bin/env node
/** The commands you run. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { parseArgs } from "node:util";
import { DEFAULT_MODEL, connect } from "./ai.js";
import { MOST_LETTERS, describeCost, writeDraft, writeNotes } from "./draft.js";
import { drawDiagram } from "./draw.js";
import { gather } from "./gather.js";
import { init } from "./init.js";
import { MarkerError, updateReadme, writeSection } from "./readme.js";
import { checkProof } from "./proof.js";
import { type Findings, findProblems, hasProblems, newFiles, writeComment } from "./review.js";
import { type Diagram, DiagramError, type Problem, formatProblem, readDiagram } from "./read.js";
import { Stopped, terminal } from "./talk.js";

const HELP = `Bezel Diagram draws how a repo fits together, from a YAML file.

  bezel-diagram init  [file] [--link url] [--model name]       Set up this repo with a few questions. Start here
  bezel-diagram draw  [file] [--out folder] [--readme file]    Draw diagram-light.svg and diagram-dark.svg
  bezel-diagram check [file] [--repo folder] [--since ref]     Check every quote is really in the code
  bezel-diagram draft [file] [--repo folder] [--link url] [--model name] [--notes file] [--list]
                                                               Write a first draft with AI, for you to check
  bezel-diagram review [file] --comment file [all of the above]
                                                               Draw and check, then write a comment for a pull request

file      The YAML file. Default: bezel-diagram.yml
--out     Where to save the pictures. Default: this folder
--readme  A README to put the diagram in, with every arrow's proof underneath
--repo    The repo the diagram describes. Default: this folder
--since   A branch or commit. Also lists scripts and workflows added since then that aren't in the diagram
--link    The repo's web address. Default: worked out from git
--model   The Anthropic model that writes the draft. Default: ${DEFAULT_MODEL}
--notes   Where to save notes for whoever checks the draft
--list    Only list the files that would be sent. Nothing is sent and it costs nothing
--comment Where to save the comment. Always saved, even when there's nothing to warn about
--version Show which version this is
`;

function report(heading: string, problems: Problem[]): number {
  console.error(`${heading}\n${problems.map((problem) => `  - ${formatProblem(problem)}`).join("\n")}`);
  return 1;
}

interface Options {
  out?: string;
  readme?: string;
  repo?: string;
  since?: string;
  comment?: string;
  link?: string;
  model?: string;
  notes?: string;
  list?: boolean;
}
/** Which options go with which command. */
const COMMANDS: Record<string, (keyof Options)[]> = {
  draw: ["out", "readme"],
  check: ["repo", "since"],
  draft: ["repo", "link", "model", "notes", "list"],
  init: ["link", "model"],
  review: ["out", "readme", "repo", "since", "comment"],
};

function read(file: string): Diagram {
  try {
    return readDiagram(readFileSync(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new Error(`Can't find ${file}.`);
    throw error;
  }
}

/** Draws both pictures and updates the README if there is one. */
async function draw(diagram: Diagram, { out: folder = ".", readme: readmeFile }: Options) {
  const { light, dark, layout } = await drawDiagram(diagram);
  // Work out the README before saving anything, so a missing marker doesn't leave the job half done.
  let readme: string | undefined;
  if (readmeFile) {
    if (!existsSync(readmeFile)) throw new Error(`Can't find ${readmeFile}.`);
    const address = (name: string) => relative(dirname(readmeFile), join(folder, name)).split(sep).join("/");
    const section = writeSection(diagram, { light: address("diagram-light.svg"), dark: address("diagram-dark.svg") });
    readme = updateReadme(readFileSync(readmeFile, "utf8"), section);
  }
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "diagram-light.svg"), light);
  writeFileSync(join(folder, "diagram-dark.svg"), dark);
  console.log(`Drew diagram-light.svg and diagram-dark.svg in ${folder} (${layout.width} by ${layout.height} pixels).`);
  if (readmeFile && readme !== undefined) {
    writeFileSync(readmeFile, readme);
    console.log(`Updated ${readmeFile}.`);
  }
  return layout;
}

/** The repo's web address, from git. Any name or password in it is dropped. */
function linkFromGit(repo: string): string | undefined {
  try {
    const remote = execFileSync("git", ["-C", repo, "remote", "get-url", "origin"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    const match = /^(?:https:\/\/(?:[^@/]+@)?|ssh:\/\/git@|git@)([^:/]+)[:/](.+?)(?:\.git)?\/?$/.exec(remote);
    return match ? `https://${match[1]}/${match[2]}` : undefined;
  } catch {
    return undefined;
  }
}

async function draft(file: string, { repo = ".", link = linkFromGit(repo), model = DEFAULT_MODEL, notes, list }: Options): Promise<number> {
  if (list) {
    const { read: files, notRead, secret } = gather(repo, MOST_LETTERS);
    const show = (title: string, paths: string[]) => paths.length > 0 && console.log(`${title}\n${paths.map((path) => `  ${path}`).join("\n")}\n`);
    show("These files would be sent to Anthropic. If that turns out to be too much, the last ones are left out:", files.map(({ path }) => path));
    show("Not sent, as they don't fit or look like files above:", notRead);
    show("Never sent, as they might hold secrets:", secret);
    console.log("The names of all your other tracked files would be sent too, but not what's in them.");
    return 0;
  }
  if (existsSync(file)) throw new Error(`${file} already exists, and drafting never overwrites it. Move or delete it first if you want a new draft.`);
  if (!link) throw new Error("Couldn't work out the repo's web address. Add it with --link.");
  console.log(`Reading the repo and asking ${model}. This can take a few minutes.`);
  const result = await writeDraft(repo, link, connect(model));
  writeFileSync(file, result.yaml);
  if (notes) writeFileSync(notes, writeNotes(result));
  console.log(`Wrote ${file}: ${Object.keys(result.diagram.boxes).length} boxes and ${result.diagram.arrows.length} arrows (${describeCost(model, result.usage)}).`);
  if (result.problems.length > 0) console.log(`Left out or changed by our checks:\n${result.problems.map((problem) => `  - ${problem}`).join("\n")}`);
  console.log("Now check every arrow. Only a person can tell whether they're true.");
  return 0;
}

/** Sets up the repo you're in, from its top folder. */
async function setUp(file: string, { link, model = DEFAULT_MODEL }: Options): Promise<number> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("init asks questions, so it only works in a terminal. In a script, use draft and draw instead.");
  let root: string;
  try {
    root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    throw new Error("This isn't a git repo. Go to your repo's folder first, then try again.");
  }
  const address = link ?? linkFromGit(root);
  if (!address) throw new Error("Couldn't work out the repo's web address. Add it with --link.");
  try {
    await init({ root, file, link: address, model, version: version(), hasKey: Boolean(process.env.ANTHROPIC_API_KEY), connect: (key) => connect(model, key), talk: terminal });
    return 0;
  } catch (error) {
    if (error instanceof DiagramError) return report(`${file} needs fixing. Then run this again:`, error.problems);
    throw error;
  }
}

const version = () => (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version;

/** For pull requests. Mistakes in the diagram become part of the comment, so they never fail the run. */
async function review(file: string, options: Options): Promise<number> {
  if (!options.comment) throw new Error("review needs --comment, to know where to save the comment.");
  let findings: Findings;
  try {
    const diagram = read(file);
    const layout = await draw(diagram, options);
    findings = findProblems(diagram, layout, options.repo ?? ".", options.since);
  } catch (error) {
    const fixable = error instanceof DiagramError || error instanceof MarkerError;
    if (!fixable) throw error;
    const mistakes = error instanceof DiagramError ? error.problems : [{ message: error.message }];
    findings = { mistakes, outOfDate: [], missing: [] };
  }
  writeFileSync(options.comment, writeComment(findings, file));
  console.log(hasProblems(findings) ? "warnings" : "up to date");
  return 0;
}

async function run(): Promise<number> {
  const text = { type: "string" } as const;
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: text, readme: text, repo: text, since: text, comment: text, link: text, model: text, notes: text, list: { type: "boolean" }, help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" } },
  });
  const { help, version: showVersion, ...options } = values;
  const [command, file = "bezel-diagram.yml", ...rest] = positionals;
  if (showVersion) {
    console.log(version());
    return 0;
  }
  if (help || !command) {
    console.log(HELP);
    return 0;
  }
  const allowed = Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : undefined;
  if (!allowed || rest.length > 0) {
    console.error(HELP);
    return 1;
  }
  const wrong = Object.keys(options).find((option) => !allowed.includes(option as keyof Options));
  if (wrong) throw new Error(`--${wrong} doesn't work with ${command}.`);

  if (command === "init") return setUp(file, options);
  if (command === "review") return review(file, options);
  if (command === "draft") return draft(file, options);
  let diagram: Diagram;
  try {
    diagram = read(file);
  } catch (error) {
    if (error instanceof DiagramError) return report(`${file} needs fixing:`, error.problems);
    throw error;
  }

  if (command === "draw") {
    await draw(diagram, options);
    return 0;
  }
  const repo = options.repo ?? ".";
  const problems = checkProof(diagram, repo);
  const missing = options.since ? newFiles(diagram, repo, options.since) : [];
  problems.push(...missing.map((path) => ({ message: `${path} is new, but isn't in the diagram.` })));
  if (problems.length > 0) return report("Some of the diagram may be out of date:", problems);
  console.log(`All ${diagram.arrows.length} quotes are in the code. Only a person can check that the arrows describe it correctly.`);
  return 0;
}

try {
  process.exitCode = await run();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = error instanceof Stopped ? 130 : 1;
}
