#!/usr/bin/env node
// The steps of the workflows, run from the project's folder (README.md > Development).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { changelogErrors } from "./check-changelog.mjs";
import { commitVersion } from "./commit.mjs";
import { readConfig } from "./config.mjs";
import { gather } from "./gather.mjs";
import { buildName, merged } from "./merged.mjs";
import { withVersionText } from "./notes.mjs";
import { apply, plan } from "./plan.mjs";
import { writeStamp } from "./stamp.mjs";
import { readText } from "./text.mjs";

/** The PR's description, from the current one (`current.md`) when it already exists. */
function body(folder) {
  const current = join(folder, "current.md");
  const text = readText(join(folder, "pr.md"));
  process.stdout.write(`${withVersionText(existsSync(current) ? readText(current) : "", text)}\n`);
}

function checkChangelog() {
  const files = Object.entries(readConfig().changelogs);
  const errors = changelogErrors(files.map(([language, file]) => ({ language, file, text: readText(file) })));
  if (errors.length > 0) {
    throw new Error(errors.join("; "));
  }
  process.stdout.write(`${files.map(([, file]) => file).join(" and ")} match\n`);
}

const COMMANDS = {
  plan: { usage: "<folder>", run: plan },
  apply: { usage: "<folder>", run: apply },
  stamp: { usage: "<version>", run: writeStamp },
  commit: { usage: "<branch> <message>", run: commitVersion },
  body: { usage: "<folder>", run: body },
  merged: { usage: "<folder>", run: merged },
  gather: { usage: "<artifacts> <folder>", run: gather },
  "build-name": { usage: "<commit>", run: commit => process.stdout.write(`${buildName(commit)}\n`) },
  "check-changelog": { usage: "", run: checkChangelog },
};

const [name, ...args] = process.argv.slice(2);
const command = COMMANDS[name];
if (!command || args.length !== command.usage.split(" ").filter(Boolean).length) {
  const usages = Object.entries(COMMANDS).map(([other, { usage }]) => `  cli.mjs ${other} ${usage}`.trimEnd());
  console.error(`Usage:\n${usages.join("\n")}`);
  process.exit(2);
}
try {
  command.run(...args);
} catch (error) {
  process.stdout.write(`::error::${error.message}\n`);
  process.exit(1);
}
