import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };

it("has the same version in the package, the README's workflows and the changelog", () => {
  const used = [...readFileSync("README.md", "utf8").matchAll(/uses: ShazMoghaddam\/bezel-diagram\S*@v(\S+)/g)].map((match) => match[1]);
  expect(used).toEqual([version, version]);
  expect(readFileSync("CHANGELOG.md", "utf8")).toContain(`## [${version}] - `);
});
