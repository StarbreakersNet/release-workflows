import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addedLines, settledChangelog, unreleased, versionedChangelog, versionSection } from "./changelog.mjs";
import { changelogErrors } from "./check-changelog.mjs";
import { readConfig } from "./config.mjs";
import { fileAt, git, listTags } from "./git.mjs";
import { releaseBody, versionPrText, writeNotes } from "./notes.mjs";
import { report, setOutputs } from "./output.mjs";
import { readText, writeText } from "./text.mjs";
import { currentVersion, withVersion } from "./version-files.mjs";
import { checkBranch, latestBeta, latestStable, MAIN, nextVersion, previousTag, VERSION_COMMIT } from "./versions.mjs";

/** A project's first version with these workflows may be its first one with a changelog. */
function checkHistory(branch, changelog, released, stable) {
  if (versionSection(released, stable) !== undefined && versionSection(changelog, stable) === undefined) {
    throw new Error(
      branch === MAIN
        ? `the changelog of ${stable} is not in ${MAIN}: merge its PR first`
        : `${branch} does not have the changelog of ${stable}: start it from ${stable}, or update it`,
    );
  }
}

/** An urgent stable must not carry what main has not released yet. */
function checkFixBranch(stable) {
  const fork = git("merge-base", "HEAD", `origin/${MAIN}`).trim();
  if (git("diff", "--name-only", stable, fork).trim()) {
    throw new Error(`this branch contains unreleased changes of ${MAIN}: start it from the ${stable} tag`);
  }
}

/** The title and the number of a merged PR, with either of the titles that GitHub gives to merge commits. */
export function mergedPull(subject, body) {
  const [, title, pull] = /^(.*) \(#(\d+)\)$/.exec(subject) ?? [];
  if (pull) {
    return { title, pull };
  }
  const merged = /^Merge pull request #(\d+)/.exec(subject)?.[1];
  return { title: (merged && body.trim().split("\n")[0]) || subject, pull: merged };
}

function mergedSince(tag, repoUrl) {
  const log = git("log", "--first-parent", "--format=%h%x1f%s%x1f%b%x1e", `${tag}..HEAD`);
  return log
    .split("\x1e")
    .map(entry => entry.trim())
    .filter(Boolean)
    .map(entry => {
      const [hash, subject, body = ""] = entry.split("\x1f");
      const { title, pull } = mergedPull(subject, body);
      return { title, source: pull ? `[#${pull}](${repoUrl}/pull/${pull})` : hash };
    })
    .filter(({ title }) => !VERSION_COMMIT.test(title))
    .map(({ title, source }) => `- ${title} (${source})`);
}

/** The number, the notes and the changelogs of the next version, written in a folder. */
export function plan(folder) {
  const { CHANNEL: channel, TYPE: type, BRANCH: branch, REPO_URL: repoUrl, RUN_URL: runUrl } = process.env;
  const { changelogs: files, files: published } = readConfig();
  checkBranch(channel, branch);
  const tags = listTags();
  const version = nextVersion({ channel, type, branch, tags });
  const stable = latestStable(tags).tag;
  const changelogs = Object.entries(files).map(([language, file]) => {
    const text = readText(file);
    const released = fileAt(stable, file);
    checkHistory(branch, text, released, stable);
    return { language, file, text: settledChangelog(text, stable, released) };
  });
  if (channel === "stable" && branch !== MAIN) {
    checkFixBranch(stable);
  }
  const errors = changelogErrors(changelogs);
  if (errors.length > 0) {
    throw new Error(errors.join("; "));
  }
  const [reference] = changelogs;
  const current = unreleased(reference.text);
  if (!current && channel !== "alpha") {
    throw new Error(`nothing under "## [Unreleased]" in ${reference.file}: nothing to publish`);
  }
  const from = previousTag(version, tags);
  const previous = from === stable ? "" : fileAt(from, reference.file);
  const added = addedLines(current, previous && unreleased(previous));
  const notes = Object.fromEntries(
    changelogs.map(({ language, text }) => [
      language,
      writeNotes({ version, tags, added, branch, repoUrl, language, current: unreleased(text) }),
    ]),
  );

  mkdirSync(folder, { recursive: true });
  const release = { version, channel, notes, date: new Date().toISOString(), changelogs };
  writeFileSync(join(folder, "plan.json"), JSON.stringify(release, null, 2));
  writeFileSync(join(folder, "notes.md"), releaseBody(notes));

  // What still has to be tried before a stable: everything merged since the latest beta
  const tried = channel === "stable" ? latestBeta(tags) : from;
  const merged = mergedSince(tried, repoUrl);
  const summary = [
    `# ${version}`,
    `${channel}, from \`${branch}\` (latest stable: ${stable})`,
    `## Merged since ${tried}`,
    merged.join("\n") || "Nothing",
    "## Notes",
    releaseBody(notes),
  ].join("\n\n");
  report(summary);
  if (channel === "stable") {
    const commit = git("rev-parse", "HEAD").trim();
    const hasFiles = published.length > 0;
    const text = { version, branch, commit, tried, merged, repoUrl, runUrl, hasFiles, changelogs: Object.values(files) };
    writeFileSync(join(folder, "pr.md"), versionPrText(text));
  }
  const action = channel === "stable" ? "prepare" : "publish";
  setOutputs({ version, action: process.env.DRY_RUN === "true" ? "" : action });
}

/** Writes the planned number and changelogs in the project's files. */
export function apply(folder) {
  const release = JSON.parse(readText(join(folder, "plan.json")));
  const { versionFiles } = readConfig();
  const current = currentVersion(versionFiles[0], readText(versionFiles[0]));
  for (const file of versionFiles) {
    writeText(file, withVersion(file, readText(file), current, release.version));
  }
  for (const { language, file, text } of release.changelogs) {
    writeText(file, versionedChangelog(text, { ...release, notes: release.notes[language] }));
  }
}
