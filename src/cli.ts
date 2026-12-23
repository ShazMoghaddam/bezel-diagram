#!/usr/bin/env node
/** The commands you run. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { drawDiagram } from "./draw.js";
import { checkProof } from "./proof.js";
import { DiagramError, type Problem, formatProblem, readDiagram } from "./read.js";

const HELP = `Bezel Diagram draws how a repo fits together, from a YAML file.

  bezel-diagram draw  [file] [--out folder]    Draw diagram-light.svg and diagram-dark.svg
  bezel-diagram check [file] [--repo folder]   Check every quote is really in the code

file      The YAML file. Default: bezel-diagram.yml
--out     Where to save the pictures. Default: this folder
--repo    The repo the diagram describes. Default: this folder
`;

function report(heading: string, problems: Problem[]): number {
  console.error(`${heading}\n${problems.map((problem) => `  - ${formatProblem(problem)}`).join("\n")}`);
  return 1;
}

async function run(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: "string" }, repo: { type: "string" }, help: { type: "boolean", short: "h" } },
  });
  const [command, file = "bezel-diagram.yml", ...rest] = positionals;
  if (values.help || !command) {
    console.log(HELP);
    return 0;
  }
  if ((command !== "draw" && command !== "check") || rest.length > 0) {
    console.error(HELP);
    return 1;
  }
  if (command === "draw" && values.repo !== undefined) throw new Error("--repo only works with check.");
  if (command === "check" && values.out !== undefined) throw new Error("--out only works with draw.");

  let diagram;
  try {
    diagram = readDiagram(readFileSync(file, "utf8"));
  } catch (error) {
    if (error instanceof DiagramError) return report(`${file} needs fixing:`, error.problems);
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new Error(`Can't find ${file}.`);
    throw error;
  }

  if (command === "check") {
    const problems = checkProof(diagram, values.repo ?? ".");
    if (problems.length > 0) return report("Some of the diagram may be out of date:", problems);
    console.log(`All ${diagram.arrows.length} quotes are in the code. Only a person can check that the arrows describe it correctly.`);
    return 0;
  }

  const { light, dark, layout } = await drawDiagram(diagram);
  const folder = values.out ?? ".";
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "diagram-light.svg"), light);
  writeFileSync(join(folder, "diagram-dark.svg"), dark);
  console.log(`Drew diagram-light.svg and diagram-dark.svg in ${folder} (${layout.width} by ${layout.height} pixels).`);
  return 0;
}

try {
  process.exitCode = await run();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
