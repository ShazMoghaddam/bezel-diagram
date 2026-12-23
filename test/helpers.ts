import { readFileSync } from "node:fs";

export const EXAMPLE = "examples/europe-energy-economy";
export const energyYaml = () => readFileSync(`${EXAMPLE}/bezel-diagram.yml`, "utf8");

/** The smallest useful diagram. Tests change one thing at a time from here. */
export const SMALL = `repo:
  name: Small
  link: https://github.com/someone/small
groups:
  app: App
boxes:
  user:
    name: User
    kind: outside
  start:
    name: Start
    kind: code
    group: app
    path: src/start.ts
arrows:
  - from: user
    to: start
    label: runs it
    proof:
      file: README.md
      text: npm start
`;
