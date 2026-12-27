/** The only file that talks to an AI. */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { KINDS } from "./read.js";

/** Chosen by comparing three models on a repo we know well: as accurate as the others, simpler to read and far cheaper. */
export const DEFAULT_MODEL = "claude-haiku-5-5";

/** US dollars per million tokens, from platform.claude.com on 24 December 2026. Only used to estimate the cost. */
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-opus-5-6": { input: 4, output: 20 },
};

const answerSchema = z.object({
  name: z.string().describe("What the project is called"),
  about: z.string().describe("What it does, in one sentence"),
  builtWith: z.string().describe("The two or three main languages or tools, separated by commas"),
  groups: z.array(z.object({ id: z.string(), name: z.string() })),
  boxes: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.enum(KINDS),
      group: z.string().describe("The group's id, or empty for outside boxes"),
      path: z.string().describe("The file or folder, or empty for outside boxes"),
    }),
  ),
  arrows: z.array(
    z.object({
      from: z.string(),
      to: z.string(),
      label: z.string(),
      main: z.boolean(),
      proofFile: z.string(),
      proofQuote: z.string(),
    }),
  ),
});
/** What the AI sends back, before we've checked any of it. */
export type Answer = z.infer<typeof answerSchema>;

export interface Turn {
  role: "user" | "assistant";
  content: string;
}
export interface Usage {
  input: number;
  output: number;
}
export interface Ai {
  model: string;
  /** Counts the tokens in a request without paying for it. */
  count(instructions: string, turns: Turn[]): Promise<number>;
  ask(instructions: string, turns: Turn[]): Promise<{ answer: Answer; usage: Usage }>;
}

/** An estimate in US dollars, or undefined for a model we don't have a price for. */
export function costOf(model: string, { input, output }: Usage): number | undefined {
  const price = PRICES[model];
  return price && (input * price.input + output * price.output) / 1_000_000;
}

export class AiError extends Error {}

function explain(error: unknown): unknown {
  if (error instanceof Anthropic.AuthenticationError) return new AiError("Anthropic didn't accept the API key. Check it was copied in full and hasn't been deleted.");
  if (error instanceof Anthropic.PermissionDeniedError) return new AiError("This API key isn't allowed to use that model.");
  if (error instanceof Anthropic.NotFoundError) return new AiError("Anthropic doesn't know that model. Check its name.");
  if (error instanceof Anthropic.RateLimitError) return new AiError("Anthropic's limit was reached. Wait a minute and try again, or check your spending limit.");
  if (error instanceof Anthropic.APIConnectionError) return new AiError("Couldn't reach Anthropic. Try again in a few minutes.");
  if (error instanceof Anthropic.APIError) return new AiError(`Anthropic couldn't do this: ${error.message}`);
  return error;
}

/** Uses the key it's given, or the one set on this computer. */
export function connect(model: string, apiKey = process.env.ANTHROPIC_API_KEY): Ai {
  if (!apiKey) {
    throw new AiError("Drafting needs an Anthropic API key, in an environment variable called ANTHROPIC_API_KEY.");
  }
  const client = new Anthropic({ apiKey });
  return {
    model,
    async count(instructions, turns) {
      try {
        return (await client.messages.countTokens({ model, system: instructions, messages: turns })).input_tokens;
      } catch (error) {
        throw explain(error);
      }
    },
    async ask(instructions, turns) {
      let message: Anthropic.Message;
      try {
        message = await client.messages
          .stream({
            model,
            max_tokens: 32_000,
            system: instructions,
            messages: turns,
            output_config: { format: zodOutputFormat(answerSchema) },
          })
          .finalMessage();
      } catch (error) {
        throw explain(error);
      }
      if (message.stop_reason !== "end_turn") {
        throw new AiError(
          message.stop_reason === "refusal"
            ? "The AI declined to describe this repo."
            : `The AI stopped before finishing (${message.stop_reason}). Try again, or try another model.`,
        );
      }
      const text = message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
      const { input_tokens, cache_creation_input_tokens, cache_read_input_tokens, output_tokens } = message.usage;
      return {
        answer: answerSchema.parse(JSON.parse(text)),
        usage: { input: input_tokens + (cache_creation_input_tokens ?? 0) + (cache_read_input_tokens ?? 0), output: output_tokens },
      };
    },
  };
}
