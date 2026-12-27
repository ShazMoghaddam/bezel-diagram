/** Asks questions in the terminal. */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import type { Talk } from "./init.js";

export class Stopped extends Error {}

function ask(question: string, hide = false): Promise<string> {
  return new Promise((resolve, reject) => {
    process.stdout.write(question);
    // When hiding, readline still handles the keys, but what it would show goes nowhere.
    const nowhere = new Writable({ write: (_chunk, _encoding, done) => done() });
    const lines = createInterface({ input: process.stdin, output: hide ? nowhere : process.stdout, terminal: true, historySize: 0 });
    let answer: string | undefined;
    // Without this, readline redraws the line and wipes the question when someone presses backspace.
    lines.setPrompt(hide ? "" : (question.split("\n").at(-1) ?? ""));
    lines.once("line", (line) => {
      answer = line.trim();
      lines.close();
    });
    // Ctrl+C or Ctrl+D closes it with no answer.
    lines.once("close", () => {
      if (hide || answer === undefined) process.stdout.write("\n");
      if (answer === undefined) reject(new Stopped("Stopped. Anything already saved is still there."));
      else resolve(answer);
    });
  });
}

export const terminal: Talk = {
  say: (text) => console.log(text),
  async yes(question) {
    for (;;) {
      const answer = (await ask(`${question} (y/n) `)).toLowerCase();
      if (answer === "y" || answer === "yes") return true;
      if (answer === "n" || answer === "no") return false;
      console.log("Please type y or n.");
    }
  },
  async number(question, most, suggested) {
    for (;;) {
      const answer = await ask(`${question}, or press Enter for ${suggested}: `);
      if (!answer) return suggested;
      if (/^\d{1,4}$/.test(answer) && Number(answer) <= most) return Number(answer);
      console.log(`Please type a number from 0 to ${most}.`);
    }
  },
  hidden: (question) => ask(question, true),
};
