/**
 * Chooses what the AI gets to read. Only files git tracks, never anything that looks like a secret,
 * and never more than the limit. Everything left out is listed, so nothing is hidden.
 */
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { END, START } from "./readme.js";

export interface SourceFile {
  path: string;
  text: string;
}
export interface Gathered {
  /** Every tracked file's name, so the AI knows what exists. */
  names: string[];
  read: SourceFile[];
  /** Useful files that didn't fit. */
  noRoom: string[];
  /** Files that might hold secrets. Never sent. */
  secret: string[];
}

/** One very long file shouldn't push out all the others. */
const LONGEST_FILE = 60_000;
const MOST_NAMES = 1_500;

const SECRET_NAME =
  /(?:^|\/)(?:\.env(?:\..*)?|\.npmrc|\.pypirc|\.netrc|\.aws\/.*|\.ssh\/.*|id_(?:rsa|dsa|ecdsa|ed25519).*|.*\.(?:pem|key|p12|pfx|keystore|jks|kdbx|tfvars|tfstate)|.*(?:secrets?|credentials?|service[-_]?account)[^/]*\.(?:json|ya?ml|toml|ini|txt|env|cfg|conf))$/i;
const SECRET_TEXT =
  /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-ant-[\w-]{20,}|\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{40,}|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-[\w-]{20,}|\bAIza[\w-]{35}\b|\bsk_live_\w{20,}/;

const CODE = /\.(?:py|js|jsx|mjs|cjs|ts|tsx|mts|cts|vue|svelte|sh|rb|go|rs|java|kt|swift|cs|php|r|sql|c|cc|cpp|html)$/i;
const TESTS = /(?:^|\/)(?:tests?|__tests__|spec|fixtures|__mocks__)\/|(?:\.|_)(?:test|spec)\.[^/]+$|(?:^|\/)(?:test_[^/]+|conftest)\.py$/i;
const MADE_BY_MACHINE = /(?:^|\/)(?:node_modules|dist|build|vendor|coverage|\.next|__pycache__)\/|\.min\.|\.d\.ts$|\.lock$|-lock\./i;
const OUR_OWN = /(?:^|\/)(?:bezel-diagram\.ya?ml|diagram-(?:light|dark)\.svg)$/;

/** The order files are read in: what the repo says about itself, what runs by itself, then the code. */
function rank(path: string): number | undefined {
  if (TESTS.test(path) || MADE_BY_MACHINE.test(path) || OUR_OWN.test(path)) return undefined;
  const name = basename(path).toLowerCase();
  if (/^readme(\.\w+)?$/.test(path.toLowerCase())) return 0;
  if (/^\.github\/workflows\/[^/]+\.ya?ml$/.test(path)) return 1;
  if (/^(?:package\.json|pyproject\.toml|action\.ya?ml|cargo\.toml|go\.mod|dockerfile|docker-compose\.ya?ml|netlify\.toml|vercel\.json)$/.test(name)) return 2;
  if (CODE.test(path)) return 3;
  if (/^readme(\.\w+)?$/.test(name) || /^contributing\.md$/.test(name)) return 4;
  return undefined;
}

/** Files that usually start things or tie them together, so they say the most about how a repo fits together. */
const STARTING_POINT = /^(?:index|main|app|cli|server|build|run|render|__main__|manage|core)\.\w+$/i;
/** Folders that rarely matter to a newcomer. Still read, but last. */
const SIDE_FOLDER = /(?:^|\/)(?:experiments?|legacy|examples?|docs?|archive|old|benchmarks?)(?:\/|$)/i;

/** The main folders first, then the side ones. */
function inOrder(paths: string[]): string[] {
  const side = (path: string) => SIDE_FOLDER.test(dirname(path));
  return [...takeTurns(paths.filter((path) => !side(path))), ...takeTurns(paths.filter(side))];
}

/** Takes turns between folders, nearest the top first, so one big folder can't use up all the room. */
function takeTurns(paths: string[]): string[] {
  const first = (path: string) => (STARTING_POINT.test(basename(path)) ? 0 : 1);
  const folders = new Map<string, string[]>();
  for (const path of [...paths].sort((a, b) => first(a) - first(b) || (a < b ? -1 : 1))) {
    const folder = dirname(path);
    folders.set(folder, [...(folders.get(folder) ?? []), path]);
  }
  const depth = (folder: string) => (folder === "." ? 0 : folder.split("/").length);
  const queues = [...folders].sort(([a], [b]) => depth(a) - depth(b)).map(([, files]) => files);
  const result: string[] = [];
  while (result.length < paths.length) for (const queue of queues) if (queue[0]) result.push(queue.shift() as string);
  return result;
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

  const ranked = new Map<number, string[]>();
  for (const path of names) {
    const place = rank(path);
    if (place !== undefined) ranked.set(place, [...(ranked.get(place) ?? []), path]);
  }
  const order = [...ranked].sort(([a], [b]) => a - b).flatMap(([, paths]) => inOrder(paths));

  const shown = names.length > MOST_NAMES ? [...names.slice(0, MOST_NAMES), `(and ${names.length - MOST_NAMES} more)`] : names;
  let left = room - shown.join("\n").length;
  const read: SourceFile[] = [];
  const noRoom: string[] = [];
  for (const path of order) {
    const file = join(repoFolder, path);
    // A link could point at something outside the repo, so links are never followed.
    const info = lstatSync(file, { throwIfNoEntry: false });
    if (!info?.isFile()) continue;
    if (info.size > 2_000_000) {
      noRoom.push(path);
      continue;
    }
    const raw = readFileSync(file, "utf8");
    if (raw.includes("\0")) continue;
    if (SECRET_TEXT.test(raw)) {
      secret.push(path);
      continue;
    }
    const whole = withoutOurSection(raw);
    const text = whole.length > LONGEST_FILE ? `${whole.slice(0, LONGEST_FILE)}\n(The rest of this file is left out.)` : whole;
    if (text.length > left) noRoom.push(path);
    else {
      read.push({ path, text });
      left -= text.length;
    }
  }
  return { names: shown, read, noRoom, secret };
}
