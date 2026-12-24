import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Ai, type Answer, type Turn, connect, costOf } from "../src/ai.js";
import { MOST_LETTERS, MOST_TOKENS, gatherToFit, tidy, writeDraft, writeNotes } from "../src/draft.js";
import { gather } from "../src/gather.js";
import { checkProof } from "../src/proof.js";
import { readDiagram } from "../src/read.js";

const LINK = "https://github.com/someone/small";
const good: Answer = {
  name: "Small",
  about: "Does a small thing.",
  builtWith: "Python",
  groups: [{ id: "app", name: "App" }],
  boxes: [
    { id: "user", name: "User", kind: "outside", group: "", path: "" },
    { id: "main", name: "Main script", kind: "code", group: "app", path: "main.py" },
    { id: "out", name: "Results", kind: "data", group: "app", path: "out/" },
  ],
  arrows: [
    { from: "user", to: "main", label: "runs", main: true, proofFile: "README.md", proofQuote: "python main.py" },
    { from: "main", to: "out", label: "saves results", main: true, proofFile: "main.py", proofQuote: 'save("out/a.csv")' },
  ],
};
const change = (edit: (answer: Answer) => void): Answer => {
  const copy = structuredClone(good);
  edit(copy);
  return copy;
};

let repo: string;
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "bezel-diagram-"));
  mkdirSync(join(repo, "out"));
  writeFileSync(join(repo, "README.md"), "Run python main.py");
  writeFileSync(join(repo, "main.py"), 'save("out/a.csv")\n');
  writeFileSync(join(repo, "out/a.csv"), "1");
  execFileSync("git", ["init", "-q", repo]);
  execFileSync("git", ["-C", repo, "add", "."]);
});
afterEach(() => rmSync(repo, { recursive: true }));

/** An AI that gives set answers and remembers what it was asked. */
function pretend(...answers: Answer[]): Ai & { asked: Turn[][] } {
  const asked: Turn[][] = [];
  return {
    model: "claude-sonnet-5-6",
    asked,
    count: async () => 1000,
    ask: async (_, turns) => {
      asked.push(turns);
      return { answer: answers[asked.length - 1] as Answer, usage: { input: 1000, output: 100 } };
    },
  };
}

describe("checking the AI's answer", () => {
  it("keeps everything when it all holds up", () => {
    const { diagram, problems } = tidy(good, repo, LINK);
    expect(problems).toEqual([]);
    expect(diagram?.arrows).toHaveLength(2);
  });

  it.each<[string, (answer: Answer) => void, string]>([
    ["a made-up quote", (a) => void ((a.arrows[1] as Answer["arrows"][number]).proofQuote = 'save("charts/")'), "has a quote that isn't in main.py"],
    ["a quote from outside the repo", (a) => void ((a.arrows[1] as Answer["arrows"][number]).proofFile = "../../etc/passwd"), "has a quote that isn't in"],
    ["a made-up file", (a) => void ((a.boxes[2] as Answer["boxes"][number]).path = "results/"), "which isn't in the repo"],
    ["an arrow to nowhere", (a) => void ((a.arrows[1] as Answer["arrows"][number]).to = "ghost"), "joins a box that isn't there"],
    ["the same arrow twice", (a) => void a.arrows.push(a.arrows[1] as Answer["arrows"][number]), "is there twice"],
    ["a broken main path", (a) => void a.arrows.push({ ...(a.arrows[0] as Answer["arrows"][number]), to: "out" }), "isn't one unbroken line"],
    ["a label that's too long", (a) => void ((a.arrows[1] as Answer["arrows"][number]).label = "saves all of the results it made"), "over 24 characters"],
  ])("catches %s, and what's left still works", (_, edit, message) => {
    const { diagram, problems } = tidy(change(edit), repo, LINK);
    expect(problems.join("\n")).toContain(message);
    if (diagram) expect(checkProof(diagram, repo)).toEqual([]);
  });

  it("marks folders with a / at the end, but not files", () => {
    const { diagram } = tidy(change((a) => void ((a.boxes[2] as Answer["boxes"][number]).path = "out")), repo, LINK);
    expect(diagram?.boxes.out?.path).toBe("out/");
    expect(diagram?.boxes.main?.path).toBe("main.py");
  });

  it("gives nothing when no arrow holds up", () => {
    expect(tidy(change((a) => void (a.arrows = [])), repo, LINK).diagram).toBeUndefined();
  });
});

describe("writing a draft", () => {
  it("asks once when the first answer is good", async () => {
    const ai = pretend(good);
    const { yaml, usage } = await writeDraft(repo, LINK, ai);
    expect(ai.asked).toHaveLength(1);
    expect(usage).toEqual({ input: 1000, output: 100 });
    expect(checkProof(readDiagram(yaml), repo)).toEqual([]);
    expect(yaml).toContain("only a person can tell");
    expect(readDiagram(yaml).repo["last-checked"]).toBeUndefined();
  });

  const bad = change((a) => void ((a.arrows[1] as Answer["arrows"][number]).proofQuote = "invented"));

  it("gives the AI one chance to fix problems, and counts both costs", async () => {
    const ai = pretend(bad, good);
    const draft = await writeDraft(repo, LINK, ai);
    expect(ai.asked).toHaveLength(2);
    expect(ai.asked[1]?.at(-1)?.content).toContain("has a quote that isn't in main.py");
    expect(draft.diagram.arrows).toHaveLength(2);
    expect(draft.usage).toEqual({ input: 2000, output: 200 });
  });

  it("never asks a third time, and says what was left out", async () => {
    const ai = pretend(bad, bad);
    const draft = await writeDraft(repo, LINK, ai);
    expect(ai.asked).toHaveLength(2);
    expect(draft.diagram.arrows).toHaveLength(1);
    expect(writeNotes(draft)).toContain("Left out or changed by our checks");
  });

  it("keeps the first answer if fixing makes it worse", async () => {
    const worse = change((a) => void (a.arrows = []));
    expect((await writeDraft(repo, LINK, pretend(bad, worse))).diagram.arrows).toHaveLength(1);
  });

  it("copes with awkward text from the AI", async () => {
    const odd = change((a) => {
      a.name = "yes: #1\n---";
      a.about = "'\"{}[]&*!|>%@`";
    });
    expect(readDiagram((await writeDraft(repo, LINK, pretend(odd))).yaml).repo.name).toBe("yes: #1 ---");
  });

  it("cuts back until the real token count fits", async () => {
    for (let i = 0; i < 20; i++) writeFileSync(join(repo, `file${i}.py`), "x".repeat(20_000));
    execFileSync("git", ["-C", repo, "add", "."]);
    const count = async (text: string) => text.length; // Far more tokens than we'd guess.
    const { read, notRead } = await gatherToFit(repo, count);
    expect(read.reduce((sum, { text }) => sum + text.length, 0)).toBeLessThan(MOST_TOKENS);
    expect(read.length).toBeGreaterThan(2);
    expect(notRead.length).toBeGreaterThan(0);
    // What's sent is always the start of what --list shows.
    expect(gather(repo, MOST_LETTERS).read.slice(0, read.length)).toEqual(read);
  });

  it("shortens a long list of tools without cutting a word in half", () => {
    const { diagram } = tidy(change((a) => void (a.builtWith = "Python, JavaScript, HTML and CSS, GitHub Actions")), repo, LINK);
    expect(diagram?.repo["built-with"]).toBe("Python, JavaScript, HTML and CSS");
  });
});

it("works out the cost", () => {
  expect(costOf("claude-sonnet-5-6", { input: 40_000, output: 10_000 })).toBeCloseTo(0.18);
  expect(costOf("something-new", { input: 1, output: 1 })).toBeUndefined();
});

describe("talking to Anthropic", () => {
  let server: Server;
  let requests: { path?: string; key?: unknown; body: Record<string, unknown> }[];
  let reply: { status: number; stop: string };

  beforeEach(async () => {
    requests = [];
    reply = { status: 200, stop: "end_turn" };
    server = createServer((request, response) => {
      let body = "";
      request.on("data", (part) => (body += part));
      request.on("end", () => {
        requests.push({ path: request.url, key: request.headers["x-api-key"] ?? request.headers.authorization, body: JSON.parse(body) });
        if (reply.status !== 200) {
          response.writeHead(reply.status, { "content-type": "application/json" });
          return response.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "no" } }));
        }
        if (request.url?.includes("count_tokens")) {
          response.writeHead(200, { "content-type": "application/json" });
          return response.end('{"input_tokens":123}');
        }
        response.writeHead(200, { "content-type": "text/event-stream" });
        const usage = { input_tokens: 50, output_tokens: 1, cache_creation_input_tokens: null, cache_read_input_tokens: null };
        for (const event of [
          { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "x", content: [], stop_reason: null, stop_sequence: null, usage } },
          { type: "content_block_start", index: 0, content_block: { type: "text", text: "", citations: null } },
          { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: JSON.stringify(good) } },
          { type: "content_block_stop", index: 0 },
          { type: "message_delta", delta: { stop_reason: reply.stop, stop_sequence: null }, usage: { output_tokens: 20 } },
          { type: "message_stop" },
        ]) {
          response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
        }
        return response.end();
      });
    });
    await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("ANTHROPIC_BASE_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    server.closeAllConnections();
    server.close();
  });

  const turns: Turn[] = [{ role: "user", content: "hello" }];

  it("sends the question and reads the answer", async () => {
    const ai = connect("claude-sonnet-5-6");
    expect(await ai.count("rules", turns)).toBe(123);
    expect(await ai.ask("rules", turns)).toEqual({ answer: good, usage: { input: 50, output: 20 } });
    const sent = requests.at(-1);
    expect(sent?.key).toContain("test-key");
    expect(sent?.body).toMatchObject({ model: "claude-sonnet-5-6", system: "rules", messages: turns, output_config: { format: { type: "json_schema" } } });
  });

  it("explains a bad key without showing it", async () => {
    reply.status = 401;
    const error: Error = await connect("claude-sonnet-5-6").ask("rules", turns).then(() => new Error("no error"), (e: Error) => e);
    expect(error.message).toContain("didn't accept the API key");
    expect(error.message).not.toContain("test-key");
  });

  it("doesn't use an answer that was cut short", async () => {
    reply.stop = "max_tokens";
    await expect(connect("claude-sonnet-5-6").ask("rules", turns)).rejects.toThrow("stopped before finishing");
  });

  it("asks for a key when there isn't one", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(() => connect("claude-sonnet-5-6")).toThrow("needs an Anthropic API key");
  });
});
