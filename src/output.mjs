import { appendFileSync } from "node:fs";

/** Prints a text, also shown on the page of the run. */
export function report(text) {
  process.stdout.write(`${text}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n\n`);
  }
}

export function setOutputs(outputs) {
  if (process.env.GITHUB_OUTPUT) {
    const lines = Object.entries(outputs).map(([name, value]) => `${name}=${value}\n`);
    appendFileSync(process.env.GITHUB_OUTPUT, lines.join(""));
  }
}
