/** Scores a draft of the energy repo against the version a person checked. */
import type { Diagram } from "../src/read.js";

export interface Score {
  /** The things we know people and tools get wrong about this repo. */
  facts: { fact: string; result: "right" | "wrong" | "not shown" }[];
  /**
   * Arrows compared with the checked version. "Not shown" and "extra" aren't mistakes on their own: a draft can
   * draw several files as one box, or show something true that we left out. Only "wrong" facts are sure mistakes.
   */
  found: string[];
  notShown: string[];
  extra: string[];
}

const CHALLENGE = "challenges/2027-01-two-shocks";

/** A folder and its README count as the same place, and a file inside data/ counts as data/. */
function placeOf(path: string): string {
  const clean = path.replace(/\/$/, "");
  if (clean === `${CHALLENGE}/README.md`) return CHALLENGE;
  if (/^data\/.+\.(csv|json)$/.test(clean)) return "data";
  if (/^charts\//.test(clean)) return "charts";
  if (/^tests\//.test(clean)) return "tests";
  if (/^submissions\//.test(clean)) return "submissions";
  return clean;
}

export function score(draft: Diagram, checked: Diagram): Score {
  const arrowsOf = (diagram: Diagram) =>
    diagram.arrows.map(({ from, to }) => {
      const place = (id: string) => {
        const path = diagram.boxes[id]?.path;
        return path === undefined ? "outside" : placeOf(path);
      };
      return `${place(from)} → ${place(to)}`;
    });
  const [ours, theirs] = [new Set(arrowsOf(checked)), new Set(arrowsOf(draft))];
  const places = new Set(Object.values(draft.boxes).flatMap(({ path }) => (path === undefined ? [] : [placeOf(path)])));

  const never = (fact: string, from: string, to: string) => ({
    fact,
    result: !places.has(from) ? ("not shown" as const) : theirs.has(`${from} → ${to}`) ? ("wrong" as const) : ("right" as const),
  });
  const always = (fact: string, from: string, to: string) => ({
    fact,
    result: theirs.has(`${from} → ${to}`) ? ("right" as const) : ("not shown" as const),
  });
  return {
    facts: [
      never("make_charts.py doesn't save into charts/", `${CHALLENGE}/make_charts.py`, "charts"),
      never("starter.py doesn't save into charts/", `${CHALLENGE}/starter.py`, "charts"),
      always("the weekly refresh runs fetch.py", ".github/workflows/refresh.yml", "data/fetch.py"),
      always("build.py updates the main README", "findings/build.py", "README.md"),
    ],
    found: [...ours].filter((arrow) => theirs.has(arrow)),
    notShown: [...ours].filter((arrow) => !theirs.has(arrow)),
    extra: [...theirs].filter((arrow) => !ours.has(arrow)),
  };
}
