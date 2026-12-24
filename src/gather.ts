/**
 * Chooses what the AI gets to read. Only files git tracks, never anything that looks like a secret,
 * and never more than the limit. Everything left out is listed, so nothing is hidden.
 */
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { END, START } from "./readme.js";
import { countUses } from "./uses.js";

export interface SourceFile {
  path: string;
  text: string;
}
export interface Gathered {
  /** Every tracked file's name, so the AI knows what exists. */
  names: string[];
  read: SourceFile[];
  /** Useful files that didn't fit, or are probably like the ones that were read. */
  notRead: string[];
  /** Files that might hold secrets. Never sent. */
  secret: string[];
}

/** One very long file shouldn't push out all the others, so only the start is read. Files that start things get longer. */
const LONGEST_FILE = 60_000;
const LONGEST_OTHER_CODE = 25_000;
/** A README says what matters near the top. After that, it's often a long list of options. */
const LONGEST_README = 30_000;
const MOST_NAMES = 1_500;

const SECRET_NAME =
  /(?:^|\/)(?:\.env(?:\..*)?|\.npmrc|\.pypirc|\.netrc|\.aws\/.*|\.ssh\/.*|id_(?:rsa|dsa|ecdsa|ed25519).*|.*\.(?:pem|key|p12|pfx|keystore|jks|kdbx|tfvars|tfstate)|.*(?:secrets?|credentials?|service[-_]?account)[^/]*\.(?:json|ya?ml|toml|ini|txt|env|cfg|conf))$/i;
const SECRET_TEXT =
  /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-ant-[\w-]{20,}|\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{40,}|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-[\w-]{20,}|\bAIza[\w-]{35}\b|\bsk_live_\w{20,}/;

const CODE = /\.(?:py|js|jsx|mjs|cjs|ts|tsx|mts|cts|vue|svelte|sh|rb|go|rs|java|kt|swift|cs|php|r|sql|c|cc|cpp|html)$/i;
const TESTS = /(?:^|\/)(?:tests?|__tests__|spec|fixtures|__mocks__)\/|(?:\.|_)(?:test|spec)\.[^/]+$|(?:^|\/)(?:test_[^/]+|conftest)\.py$/i;
const MADE_BY_MACHINE = /(?:^|\/)(?:node_modules|dist|build|vendor|coverage|\.next|__pycache__)\/|\.min\.|\.d\.ts$|\.lock$|-lock\./i;
const OUR_OWN = /(?:^|\/)(?:bezel-diagram\.ya?ml|diagram-(?:light|dark)\.svg)$/;

const CODE_RANK = 3;
/** The order files are read in: what the repo says about itself, what runs by itself, then the code. */
function rank(path: string): number | undefined {
  if (TESTS.test(path) || MADE_BY_MACHINE.test(path) || OUR_OWN.test(path)) return undefined;
  const name = basename(path).toLowerCase();
  if (/^readme(\.\w+)?$/.test(path.toLowerCase())) return 0;
  if (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(path)) return 1;
  if (/^(?:package\.json|pyproject\.toml|action\.ya?ml|cargo\.toml|go\.mod|dockerfile|docker-compose\.ya?ml|netlify\.toml|vercel\.json)$/.test(name)) return 2;
  if (CODE.test(path)) return CODE_RANK;
  if (/^readme(\.\w+)?$/.test(name) || /^contributing\.md$/.test(name)) return 4;
  return undefined;
}

/** Files that usually start things or tie them together, so they say the most about how a repo fits together. */
const STARTING_POINT = /^(?:index|main|app|cli|server|build|run|render|__main__|__init__|manage|core)\.\w+$/i;
/** Folders that rarely matter to a newcomer. Still read, but last. */
const SIDE_FOLDER = /(?:^|\/)(?:experiments?|legacy|examples?|docs?|archive|old|benchmarks?)(?:\/|$)/i;

/** Used by this many others, a file is part of what holds the repo together. */
const MANY_USES = 3;
/** How many files to read from a folder before moving on. Big folders are often full of files that do the same job. */
const FROM_EACH_FOLDER = 2;
/** Extras are only read while this much of the room is free, as they add cost more than they add understanding. */
const EXTRAS_FROM = 0.5;

/**
 * Sorts code by how much it's likely to explain:
 * 1. what starts things, and what many files use
 * 2. the best couple of files from each folder
 * 3. other files that something uses
 * 4. extras: files nothing seems to use, beyond that first couple, and side folders
 */
function sortCode(files: SourceFile[]): { main: SourceFile[]; extras: SourceFile[] } {
  const uses = countUses(files);
  const usesOf = ({ path }: SourceFile) => uses.get(path) ?? 0;
  const starts = ({ path }: SourceFile) => STARTING_POINT.test(basename(path));

  const folders = new Map<string, SourceFile[]>();
  const best = [...files].sort(
    (a, b) => Number(starts(b)) - Number(starts(a)) || usesOf(b) - usesOf(a) || (a.path < b.path ? -1 : 1),
  );
  for (const file of best) folders.set(dirname(file.path), [...(folders.get(dirname(file.path)) ?? []), file]);

  const level = (file: SourceFile, place: number) => {
    if (SIDE_FOLDER.test(dirname(file.path))) return 5;
    if (starts(file) || usesOf(file) >= MANY_USES) return 1;
    if (place < FROM_EACH_FOLDER) return 2;
    return usesOf(file) > 0 ? 3 : 4;
  };
  const depth = (folder: string) => (folder === "." ? 0 : folder.split("/").length);
  const queues = [...folders].sort(([a], [b]) => depth(a) - depth(b) || (a < b ? -1 : 1)).map(([, queue]) => queue);
  const at = (wanted: number) => takeTurns(queues.map((queue) => queue.filter((file, place) => level(file, place) === wanted)));
  return { main: [...at(1), ...at(2), ...at(3)], extras: [...at(4), ...at(5)] };
}

/** One from each folder at a time, so one big folder can't use up all the room. */
function takeTurns(queues: SourceFile[][]): SourceFile[] {
  const longest = Math.max(0, ...queues.map(({ length }) => length));
  return Array.from({ length: longest }, (_, turn) => queues.flatMap((queue) => queue[turn] ?? [])).flat();
}

function longestFor(path: string, place: number): number {
  if (/\.md$/i.test(path) || place === 0) return LONGEST_README;
  return place === CODE_RANK && !STARTING_POINT.test(basename(path)) ? LONGEST_OTHER_CODE : LONGEST_FILE;
}

/** Leaves out our own README section, so a new draft isn't copied from an old one. */
function withoutOurSection(text: string): string {
  const [start, end] = [text.indexOf(START), text.lastIndexOf(END)];
  return start !== -1 && end > start ? text.slice(0, start) + text.slice(end + END.length) : text;
}

export function gather(repoFolder: string, room: number): Gathered {
  const tracked = execFileSync("git", ["-C", repoFolder, "ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\0")
    .filter(Boolean);
  const secret = tracked.filter((path) => SECRET_NAME.test(path));
  const names = tracked.filter((path) => !SECRET_NAME.test(path) && !OUR_OWN.test(path));

  const notRead: string[] = [];
  const ranked = new Map<number, SourceFile[]>();
  for (const path of names) {
    const place = rank(path);
    if (place === undefined) continue;
    const file = join(repoFolder, path);
    // A link could point at something outside the repo, so links are never followed.
    const info = lstatSync(file, { throwIfNoEntry: false });
    if (!info?.isFile()) continue;
    if (info.size > 2_000_000) {
      notRead.push(path);
      continue;
    }
    const raw = readFileSync(file, "utf8");
    if (raw.includes("\0")) continue;
    if (SECRET_TEXT.test(raw)) {
      secret.push(path);
      continue;
    }
    const whole = withoutOurSection(raw);
    const longest = longestFor(path, place);
    const text = whole.length > longest ? `${whole.slice(0, longest)}\n(The rest of this file is left out.)` : whole;
    ranked.set(place, [...(ranked.get(place) ?? []), { path, text }]);
  }
  const code = sortCode(ranked.get(CODE_RANK) ?? []);
  ranked.set(CODE_RANK, code.main);
  const main = [...ranked].sort(([a], [b]) => a - b).flatMap(([, files]) => files);

  const shown = names.length > MOST_NAMES ? [...names.slice(0, MOST_NAMES), `(and ${names.length - MOST_NAMES} more)`] : names;
  let left = room - shown.join("\n").length;
  const read: SourceFile[] = [];
  const add = (file: SourceFile, keepFree: number) => {
    if (left - file.text.length < keepFree) notRead.push(file.path);
    else {
      read.push(file);
      left -= file.text.length;
    }
  };
  for (const file of main) add(file, 0);
  for (const file of code.extras) add(file, room * EXTRAS_FROM);
  return { names: shown, read, notRead, secret };
}
