/**
 * Asks several models to draft the energy repo, and scores each draft against the version a person checked.
 * Started by hand from the "Compare models" workflow, because every run costs money.
 *
 *   tsx scripts/compare-models.ts <energy repo folder> <results folder> [runs]
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect, costOf } from "../src/ai.js";
import { writeDraft } from "../src/draft.js";
import { drawDiagram } from "../src/draw.js";
import { readDiagram } from "../src/read.js";
import { type Score, score } from "./score.js";

const MODELS = ["claude-haiku-5-5", "claude-sonnet-5-6", "claude-opus-5-6"];
const EXAMPLE = "examples/europe-energy-economy/bezel-diagram.yml";

const [repo, results, runs = "2"] = process.argv.slice(2);
if (!repo || !results || !/^[1-5]$/.test(runs)) throw new Error("Use: compare-models <energy repo folder> <results folder> [1 to 5 runs]");
mkdirSync(results, { recursive: true });
const checked = readDiagram(readFileSync(EXAMPLE, "utf8"));

const rows: string[] = [];
const details: string[] = [];
let total = 0;
for (const model of MODELS) {
  for (let run = 1; run <= Number(runs); run++) {
    const name = `${model}-${run}`;
    const started = Date.now();
    console.log(`Drafting with ${name}...`);
    try {
      const draft = await writeDraft(repo, checked.repo.link, connect(model));
      const seconds = Math.round((Date.now() - started) / 1000);
      const cost = costOf(model, draft.usage) ?? 0;
      total += cost;
      const { light } = await drawDiagram(draft.diagram);
      writeFileSync(join(results, `${name}.yml`), draft.yaml);
      writeFileSync(join(results, `${name}.svg`), light);

      const result: Score = score(draft.diagram, checked);
      const right = result.facts.filter(({ result }) => result === "right").length;
      const wrong = result.facts.filter(({ result }) => result === "wrong").length;
      rows.push(
        `| ${name} | ${right} right, ${wrong} wrong, ${result.facts.length - right - wrong} not shown | ${result.found.length} of ${result.found.length + result.notShown.length} | ${result.extra.length} | ${draft.firstProblems.length} then ${draft.problems.length} | $${cost.toFixed(3)} | ${seconds}s |`,
      );
      const list = (title: string, items: string[]) => (items.length > 0 ? [`${title}`, ...items.map((item) => `- ${item}`), ""] : []);
      details.push(
        `### ${name}`,
        "",
        ...list("Known facts:", result.facts.map(({ fact, result }) => `${result}: ${fact}`)),
        ...list("Arrows we have that it doesn't:", result.notShown),
        ...list("Arrows it has that we don't, to check by eye:", result.extra),
        ...list("Left out or changed by our checks:", draft.problems),
      );
    } catch (error) {
      rows.push(`| ${name} | failed | | | | | |`);
      details.push(`### ${name}`, "", `Failed: ${error instanceof Error ? error.message : String(error)}`, "");
    }
  }
}

const report = [
  "## Which model drafts best?",
  "",
  "| Draft | Known facts | Same arrows as ours | Other arrows | Problems, first try then final | Cost | Time |",
  "|---|---|---|---|---|---|---|",
  ...rows,
  "",
  `Total: about $${total.toFixed(2)}. Only a wrong fact is a sure mistake. A draft can group things differently or show something true that we left out, so check the other arrows by eye.`,
  "",
  ...details,
].join("\n");
writeFileSync(join(results, "report.md"), report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
console.log(report);
if (rows.every((row) => row.includes("| failed |"))) process.exitCode = 1;
