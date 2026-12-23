#!/usr/bin/env node
/** The commands you run. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { parseArgs } from "node:util";
import { drawDiagram } from "./draw.js";
import { MarkerError, updateReadme, writeSection } from "./readme.js";
import { checkProof } from "./proof.js";
import { type Findings, filesAddedSince, findProblems, hasProblems, notInDiagram, writeComment } from "./review.js";
import { type Diagram, DiagramError, type Problem, formatProblem, readDiagram } from "./read.js";

const HELP = `Bezel Diagram draws how a repo fits together, from a YAML file.

  bezel-diagram draw  [file] [--out folder] [--readme file]    Draw diagram-light.svg and diagram-dark.svg
  bezel-diagram check [file] [--repo folder] [--since ref]     Check every quote is really in the code
  bezel-diagram review [file] --comment file [all of the above]
                                                               Draw and check, then write a comment for a pull request

file      The YAML file. Default: bezel-diagram.yml
--out     Where to save the pictures. Default: this folder
--readme  A README to put the diagram in, with every arrow's proof underneath
--repo    The repo the diagram describes. Default: this folder
--since   A branch or commit. Also lists scripts and workflows added since then that aren't in the diagram
--comment Where to save the comment. Always saved, even when there's nothing to warn about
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
}
/** Which options go with which command. */
const COMMANDS: Record<string, (keyof Options)[]> = {
  draw: ["out", "readme"],
  check: ["repo", "since"],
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
    options: { out: text, readme: text, repo: text, since: text, comment: text, help: { type: "boolean", short: "h" } },
  });
  const { help, ...options } = values;
  const [command, file = "bezel-diagram.yml", ...rest] = positionals;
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

  if (command === "review") return review(file, options);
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
  const missing = options.since ? notInDiagram(diagram, filesAddedSince(repo, options.since)) : [];
  problems.push(...missing.map((path) => ({ message: `${path} is new, but isn't in the diagram.` })));
  if (problems.length > 0) return report("Some of the diagram may be out of date:", problems);
  console.log(`All ${diagram.arrows.length} quotes are in the code. Only a person can check that the arrows describe it correctly.`);
  return 0;
}

try {
  process.exitCode = await run();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
