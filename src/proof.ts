/**
 * Step 2 of 4: check that every quote is really in the code.
 * This proves a quote exists. It can't prove the arrow describes it correctly, so a person still has to check.
 */
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import type { Diagram, Problem } from "./read.js";

/** Spaces and line breaks don't matter, so reformatting the code doesn't break a quote. */
const squash = (text: string) => text.replace(/\s+/g, " ").trim();

/** The real place on disk, or undefined if it's missing or (through a link) outside the repo. */
function findInRepo(root: string, path: string): string | undefined {
  const full = resolve(root, path);
  if (!existsSync(full)) return undefined;
  const real = realpathSync(full);
  return real === root || real.startsWith(root.endsWith(sep) ? root : root + sep) ? real : undefined;
}

/** Whether a path is really in the repo. */
export const isInRepo = (repoFolder: string, path: string) => findInRepo(realpathSync(repoFolder), path) !== undefined;

/** Whether a path is a folder in the repo. */
export function isFolder(repoFolder: string, path: string): boolean {
  const real = findInRepo(realpathSync(repoFolder), path);
  return real !== undefined && statSync(real).isDirectory();
}

/** Whether a quote is really in a file. */
export function hasQuote(repoFolder: string, path: string, quote: string): boolean {
  const file = findInRepo(realpathSync(repoFolder), path);
  return file !== undefined && statSync(file).isFile() && squash(readFileSync(file, "utf8")).includes(squash(quote));
}

export function checkProof(diagram: Diagram, repoFolder: string): Problem[] {
  const root = realpathSync(repoFolder);
  const problems: Problem[] = [];

  for (const box of Object.values(diagram.boxes)) {
    if (box.path && !findInRepo(root, box.path)) {
      problems.push({ message: `"${box.name}": ${box.path} isn't in the repo.` });
    }
  }

  // Use the names people see in the picture, not the ids from the YAML.
  const nameOf = (id: string) => diagram.boxes[id]?.name ?? id;
  for (const { from, to, proof } of diagram.arrows) {
    const arrow = `The arrow from "${nameOf(from)}" to "${nameOf(to)}"`;
    const file = findInRepo(root, proof.file);
    if (!file || !statSync(file).isFile()) {
      problems.push({ message: `${arrow}: ${proof.file} isn't a file in the repo.` });
    } else if (!hasQuote(root, proof.file, proof.text)) {
      problems.push({ message: `${arrow}: the quote isn't in ${proof.file} any more.` });
    }
  }
  return problems;
}
