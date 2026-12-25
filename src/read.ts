/**
 * Step 1 of 4: read the YAML file and check it for mistakes.
 * Every problem says what's wrong, how to fix it and which line it's on.
 */
import { type Document, LineCounter, type YAMLParseError, isMap, isNode, isScalar, parseDocument } from "yaml";
import { z } from "zod";
import { GROUP_COLOURS } from "./theme.js";

/** What a box is. The shape follows from this, so shapes can change without touching anyone's YAML. */
export const KINDS = ["outside", "code", "automation", "check", "data", "page"] as const;
export type Kind = (typeof KINDS)[number];

const MAX_GROUPS = GROUP_COLOURS.length;

const id = z.string().regex(/^[a-z][a-z0-9-]*$/, "Use lower case letters, numbers and dashes, starting with a letter");
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "This can't be empty")
    .max(max, `Keep this to ${max} characters or fewer, so it stays easy to read`)
    .regex(/^[^\p{Cc}]*$/u, "Keep this on one line");

/** A path inside the repo. Nothing may point outside it. */
const repoPath = z
  .string()
  .min(1, "This can't be empty")
  .max(300)
  .refine(
    (path) => !path.startsWith("/") && !/^[a-z]:/i.test(path) && !path.includes("\\") && !path.split("/").includes(".."),
    "Use a path inside the repo, such as src/app.ts",
  );

const boxSchema = z.strictObject({
  name: text(32),
  kind: z.enum(KINDS, `Choose one of: ${KINDS.join(", ")}`),
  group: id.optional(),
  path: repoPath.optional(),
});

const arrowSchema = z.strictObject({
  from: id,
  to: id,
  label: text(24),
  main: z.boolean("Use true or false").default(false),
  proof: z.strictObject({
    file: repoPath,
    text: z.string().trim().min(4, "Quote a bit more of the code, so the proof is clear").max(300),
  }),
});

const diagramSchema = z.strictObject({
  repo: z.strictObject({
    name: text(60),
    link: z.url({ protocol: /^https$/, error: "Use a full link starting with https://" }),
    about: text(160).optional(),
    "built-with": text(40).optional(),
    "made-by": text(40).optional(),
    // The day a person last checked the diagram against the code. The tool never changes it.
    "last-checked": z.iso.date("Use a real date, written like 2026-12-31").optional(),
  }),
  direction: z.enum(["vertical", "horizontal"], "Choose vertical or horizontal").default("vertical"),
  groups: z.record(id, text(32)).default({}),
  boxes: z.record(id, boxSchema),
  arrows: z.array(arrowSchema).min(1, "Add at least one arrow"),
});

export type Diagram = z.infer<typeof diagramSchema>;
export type Box = Diagram["boxes"][string];
export type Arrow = Diagram["arrows"][number];

export interface Problem {
  message: string;
  line?: number;
}

/** Thrown when the YAML has mistakes. `problems` lists all of them, not just the first. */
export class DiagramError extends Error {
  readonly problems: Problem[];
  constructor(problems: Problem[]) {
    const inOrder = [...problems].sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
    super(inOrder.map(formatProblem).join("\n"));
    this.problems = inOrder;
    this.name = "DiagramError";
  }
}

export function formatProblem({ line, message }: Problem): string {
  return line ? `Line ${line}: ${message}` : message;
}

type Path = readonly PropertyKey[];

/** Finds the line for a place in the file, falling back to the nearest part that exists. */
function lineFinder(doc: Document, lines: LineCounter) {
  return (path: Path): number | undefined => {
    for (let length = path.length; length > 0; length--) {
      const parent = doc.getIn(path.slice(0, length - 1), true);
      const key = path[length - 1];
      if (isMap(parent)) {
        const pair = parent.items.find((item) => isScalar(item.key) && item.key.value === key);
        if (pair && isScalar(pair.key) && pair.key.range) return lines.linePos(pair.key.range[0]).line;
      }
      const node = doc.getIn(path.slice(0, length), true);
      if (isNode(node) && node.range) return lines.linePos(node.range[0]).line;
    }
    return undefined;
  };
}

function describe(issue: z.core.$ZodIssue): string {
  // People count from 1, so the first arrow is "arrow 1".
  const place = issue.path.map((part) => (typeof part === "number" ? String(part + 1) : String(part))).join(" > ");
  if (issue.code === "unrecognized_keys") {
    const keys = issue.keys.map((key) => `"${key}"`).join(", ");
    return `${place || "The file"} has something the tool doesn't know: ${keys}. Check the spelling.`;
  }
  if (issue.code === "invalid_key") {
    return `"${String(issue.path.at(-1))}" can't be used as an id. ${issue.issues[0]?.message ?? ""}.`;
  }
  if (issue.code === "invalid_type" && issue.input === undefined) return `${place} is missing.`;
  return `${place}: ${issue.message}.`;
}

/** Mistakes that only show up when you look at the whole file, such as an arrow to a box that isn't there. */
function crossCheck(diagram: Diagram, lineOf: (path: Path) => number | undefined): Problem[] {
  const problems: Problem[] = [];
  const add = (path: Path, message: string) => problems.push({ message, line: lineOf(path) });

  const groups = Object.keys(diagram.groups);
  if (groups.length > MAX_GROUPS) {
    add(["groups"], `There are ${groups.length} groups. Use ${MAX_GROUPS} or fewer, so each one has its own colour.`);
  }

  for (const [boxId, box] of Object.entries(diagram.boxes)) {
    const at = ["boxes", boxId];
    if (box.kind === "outside") {
      if (box.group) add([...at, "group"], `"${boxId}" is outside the repo, so it can't be in a group. Remove the group.`);
      continue;
    }
    if (!box.group) add(at, `"${boxId}" needs a group.`);
    else if (!groups.includes(box.group)) add([...at, "group"], `"${boxId}" is in "${box.group}", but there's no group with that id.`);
    if (!box.path) add(at, `"${boxId}" needs a path, so people can find it in the repo.`);
  }

  for (const group of groups) {
    if (!Object.values(diagram.boxes).some((box) => box.group === group)) {
      add(["groups", group], `The group "${group}" has no boxes in it. Add one or remove the group.`);
    }
  }

  const seen = new Set<string>();
  const connected = new Set<string>();
  diagram.arrows.forEach((arrow, index) => {
    for (const end of ["from", "to"] as const) {
      connected.add(arrow[end]);
      if (!Object.hasOwn(diagram.boxes, arrow[end])) {
        add(["arrows", index, end], `This arrow goes ${end} "${arrow[end]}", but there's no box with that id.`);
      }
    }
    if (arrow.from === arrow.to) add(["arrows", index], `This arrow goes from "${arrow.from}" to itself.`);
    const pair = `${arrow.from} ${arrow.to}`;
    if (seen.has(pair)) add(["arrows", index], `There's already an arrow from "${arrow.from}" to "${arrow.to}". Keep one.`);
    seen.add(pair);
  });

  for (const boxId of Object.keys(diagram.boxes)) {
    if (!connected.has(boxId)) add(["boxes", boxId], `"${boxId}" has no arrows. Connect it or remove it.`);
  }
  return problems;
}

/** The YAML reader's own messages are written for programmers, so the common ones get a plainer version. */
function explainYaml({ code, message }: YAMLParseError): string {
  switch (code) {
    case "TAB_AS_INDENT":
      return "This line starts with a tab. Use spaces instead.";
    case "BLOCK_AS_IMPLICIT_KEY":
    case "MULTILINE_IMPLICIT_KEY":
    case "BAD_INDENT":
      return "This line doesn't fit with the ones around it. Check its spacing, and put quotes around any text that has a colon followed by a space.";
    case "MISSING_CHAR":
      return "Something isn't closed here or just above. Look for a missing quote or colon.";
    case "DUPLICATE_KEY":
      return "This is here twice. Keep one.";
    case "BAD_SCALAR_START":
      return "Text can't start with this character. Put quotes around the text.";
    default:
      return `This isn't valid YAML. ${message.split("\n")[0]?.replace(/ at line \d+, column \d+:?$/, "")}`;
  }
}

/** Turns YAML text into a diagram, or throws a DiagramError listing everything that's wrong. */
export function readDiagram(source: string): Diagram {
  const lines = new LineCounter();
  // maxAliasCount stops a tiny file from expanding into an enormous one.
  const doc = parseDocument(source, { lineCounter: lines });
  // One slip can make every line after it look wrong too, so only the first is worth showing.
  const [first] = [...doc.errors].sort((a, b) => a.pos[0] - b.pos[0]);
  if (first) throw new DiagramError([{ message: explainYaml(first), line: first.linePos?.[0].line }]);

  const lineOf = lineFinder(doc, lines);
  const result = diagramSchema.safeParse(doc.toJS({ maxAliasCount: 50 }), { reportInput: true });
  if (!result.success) {
    throw new DiagramError(result.error.issues.map((issue) => ({ message: describe(issue), line: lineOf(issue.path) })));
  }

  const problems = crossCheck(result.data, lineOf);
  if (problems.length > 0) throw new DiagramError(problems);
  return result.data;
}
