/**
 * What the GitHub Action runs on a pull request: find anything that suggests the diagram is out of date,
 * and write it up as one friendly warning. It never fails because of what it finds.
 */
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Layout, README_WIDTH } from "./layout.js";
import { plain } from "./markdown.js";
import { checkProof } from "./proof.js";
import { type Diagram, type Problem, formatProblem } from "./read.js";
import { TEXT } from "./text.js";

/** Marks our comment, so the action can update it instead of adding another. */
export const COMMENT_MARKER = "<!-- bezel-diagram:comment -->";

/** Below this many pixels, box names are hard to read in a README. */
const SMALLEST_TEXT = 12;
const MOST_SHOWN = 15;

const CODE = /\.(?:py|ipynb|js|jsx|mjs|cjs|ts|tsx|mts|cts|vue|svelte|sh|rb|go|rs|java|kt|swift|cs|php|r|sql|c|cc|cpp)$/i;
const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const NOT_WORTH_A_BOX =
  /(?:^|\/)(?:tests?|__tests__|spec|node_modules|dist|build|vendor)\/|(?:\.|_)(?:test|spec)\.[^/]+$|(?:^|\/)(?:test_[^/]+|conftest|__init__)\.py$|\.config\.[^/]+$|\.d\.ts$/i;

/** Files added since the branch started, straight from git. */
export function filesAddedSince(repoFolder: string, since: string): string[] {
  const output = execFileSync(
    "git",
    ["-C", repoFolder, "diff", "--name-only", "--diff-filter=A", "--no-renames", "-z", "--end-of-options", `${since}...HEAD`],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  return output.split("\0").filter(Boolean);
}

/** New scripts and workflows that no box covers. A box for a folder covers everything inside it. */
export function notInDiagram(diagram: Diagram, files: string[]): string[] {
  const covered = Object.values(diagram.boxes).flatMap(({ path }) => (path ? [path.replace(/\/$/, "")] : []));
  return files.filter(
    (file) =>
      (WORKFLOW.test(file) || (CODE.test(file) && !NOT_WORTH_A_BOX.test(file))) &&
      !covered.some((path) => file === path || file.startsWith(`${path}/`)),
  );
}

/**
 * Whether a workflow only runs Bezel Diagram. Everyone who sets it up adds one, so warning about it would be noise.
 * A workflow that does anything else as well still counts as new.
 */
export function onlyRunsUs(workflow: string): boolean {
  const steps = [...workflow.matchAll(/^[ \t-]*(uses|run):[ \t]*["']?([^\s"'#]*)/gm)];
  const ours = steps.filter(([, , value]) => /^ShazMoghaddam\/bezel-diagram(?:\/draft)?@/i.test(value ?? ""));
  const others = steps.filter(([, key, value]) => key === "run" || !/^(?:ShazMoghaddam\/bezel-diagram(?:\/draft)?|actions\/checkout)@/i.test(value ?? ""));
  return ours.length > 0 && others.length === 0;
}

/** Files added since the branch started that might need a box. */
export function newFiles(diagram: Diagram, repoFolder: string, since: string): string[] {
  return notInDiagram(diagram, filesAddedSince(repoFolder, since)).filter((file) => {
    if (!WORKFLOW.test(file)) return true;
    const path = join(repoFolder, file);
    // A link could point outside the repo, so only real files are read.
    return !(lstatSync(path, { throwIfNoEntry: false })?.isFile() && onlyRunsUs(readFileSync(path, "utf8")));
  });
}

/** How big box names look once GitHub shrinks the picture to fit a README. */
export function textSizeInReadme({ width }: Pick<Layout, "width">): number {
  return TEXT.name * Math.min(1, README_WIDTH / width);
}

export interface Findings {
  /** Mistakes that stopped the diagram being drawn. */
  mistakes: Problem[];
  /** Quotes that have gone, and files that have moved. */
  outOfDate: Problem[];
  /** New files that might need a box. */
  missing: string[];
  /** Set when text would be too small to read in a README. */
  smallText?: number;
}

export function findProblems(diagram: Diagram, layout: Layout, repoFolder: string, since?: string): Findings {
  const size = textSizeInReadme(layout);
  return {
    mistakes: [],
    outOfDate: checkProof(diagram, repoFolder),
    missing: since ? newFiles(diagram, repoFolder, since) : [],
    ...(size < SMALLEST_TEXT ? { smallText: Math.round(size) } : {}),
  };
}

export const hasProblems = ({ mistakes, outOfDate, missing, smallText }: Findings) =>
  mistakes.length + outOfDate.length + missing.length > 0 || smallText !== undefined;

function bullets(items: string[]): string[] {
  const shown = items.slice(0, MOST_SHOWN).map((item) => `- ${item}`);
  return items.length > MOST_SHOWN ? [...shown, `- and ${items.length - MOST_SHOWN} more`] : shown;
}

/** The comment for the pull request: a warning in a box, or a green one once everything's sorted. */
export function writeComment(findings: Findings, file: string): string {
  const box = (kind: "WARNING" | "TIP", lines: string[]) =>
    [COMMENT_MARKER, `> [!${kind}]`, ...lines.map((line) => (line ? `> ${line}` : ">"))].join("\n").concat("\n");
  const yaml = `<code>${plain(file)}</code>`;

  if (!hasProblems(findings)) return box("TIP", ["**The diagram is up to date again.** Every quote is in the code."]);

  const { mistakes, outOfDate, missing, smallText } = findings;
  const lines: string[] = [];
  if (mistakes.length > 0) {
    lines.push(`**The diagram couldn't be redrawn.** Fix these in ${yaml}:`, "", ...bullets(mistakes.map((p) => plain(formatProblem(p)))));
  } else {
    lines.push("**The diagram may be out of date.**");
    if (outOfDate.length > 0) lines.push("", "Please recheck:", "", ...bullets(outOfDate.map((p) => plain(formatProblem(p)))));
    if (missing.length > 0) {
      lines.push("", "New here, but not in the diagram:", "", ...bullets(missing.map((path) => `<code>${plain(path)}</code>`)));
      lines.push("", "Only add the ones a newcomer needs to know about.");
    }
    if (smallText !== undefined) {
      lines.push("", `Box names will only be about ${smallText} pixels tall in a README. Fewer boxes or shorter names will help.`);
    }
    lines.push("", `To update it, change ${yaml} in this pull request. The picture redraws itself.`);
  }
  lines.push("", "This is only a reminder. It won't stop you merging.");
  return box("WARNING", lines);
}
