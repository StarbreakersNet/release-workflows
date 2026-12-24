import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { versionSection } from "./changelog.mjs";
import { readConfig } from "./config.mjs";
import { fileAt, gh, git, isAncestor, listTags } from "./git.mjs";
import { releaseBody } from "./notes.mjs";
import { report, setOutputs } from "./output.mjs";
import { isStamped, STAMP_FILE } from "./stamp.mjs";
import { currentVersion } from "./version-files.mjs";
import { compareVersions, latestStable, MAIN, parseTag, VERSION_COMMIT } from "./versions.mjs";

const RELEASE_LABEL = "release";

/** A version PR: merged from a branch of this repository, never of a fork, with the label. */
export function isVersionPr(pull, repo) {
  return (
    Boolean(pull.merged_at) &&
    pull.base.ref === MAIN &&
    pull.head.repo?.full_name.toLowerCase() === repo.toLowerCase() &&
    pull.labels.some(({ name }) => name === RELEASE_LABEL)
  );
}

/** The version commit and what was added to it by hand, but not what a merge of main brought after it. */
function releasedCommit(versionCommit, head) {
  let released = versionCommit;
  const log = git("rev-list", "--reverse", "--first-parent", "--parents", `${versionCommit}..${head}`).trim();
  for (const line of log.split("\n").filter(Boolean)) {
    const [commit, ...parents] = line.split(" ");
    if (parents.length > 1) {
      break;
    }
    released = commit;
  }
  return released;
}

/** From `release` run by hand on this repository: a fork's PR can upload an artifact of any name. */
export function isReleaseRun(run, repo) {
  return (
    run.event === "workflow_dispatch" &&
    run.path.split("@")[0] === ".github/workflows/release.yml" &&
    run.head_repository?.full_name.toLowerCase() === repo.toLowerCase()
  );
}

/**
 * Names a commit's files, but not the changelogs: the apps read their notes from the published
 * release, so these can be edited in the version PR without building again.
 */
export function contentId(tree, changelogs) {
  const files = tree.split("\0").filter(line => line && !changelogs.includes(line.split("\t")[1]));
  return createHash("sha256").update(files.join("\0")).digest("hex");
}

function contentOf(commit, { changelogs }) {
  return contentId(git("ls-tree", "-r", "-z", "--full-tree", commit), Object.values(changelogs));
}

/** The name of the artifact that keeps the built files of a version PR. */
export function buildName(commit, config = readConfig()) {
  return `release-build-${contentOf(commit, config)}`;
}

/** The run that built this content before the PR was opened; none if it changed since, or expired. */
function findBuild(commit, repo, config) {
  const name = buildName(commit, config);
  try {
    const { artifacts } = gh(`repos/${repo}/actions/artifacts?per_page=100&name=${name}`);
    const build = artifacts
      .filter(artifact => artifact.name === name && !artifact.expired)
      .find(artifact => isReleaseRun(gh(`repos/${repo}/actions/runs/${artifact.workflow_run.id}`), repo));
    return build ? { build_name: name, build_run: build.workflow_run.id } : {};
  } catch (error) {
    process.stdout.write(`::warning::cannot look for the files already built, they are built again: ${error.message}\n`);
    return {};
  }
}

/** After a push on main: the version to publish, if a version PR was just merged. */
export function merged(folder) {
  const { BEFORE: before, GH_REPO: repo } = process.env;
  const config = readConfig();
  const commits = git("log", "--format=%H%x1f%s", `${before}..HEAD`).split("\n").map(line => line.split("\x1f"));
  const [commit, subject] = commits.find(([, title]) => VERSION_COMMIT.test(title ?? "")) ?? [];
  if (!commit) {
    report("No version PR was merged: nothing to publish.");
    return;
  }
  const version = VERSION_COMMIT.exec(subject)[1];
  const tags = listTags();
  if (tags.includes(version)) {
    if (!isAncestor(commit, version)) {
      throw new Error(`${version} is already published, from another commit: run release again for a new number`);
    }
    report(`${version} is already published.`);
    return;
  }
  if (compareVersions(parseTag(version), latestStable(tags)) < 0) {
    throw new Error(`${version} is older than the latest stable: run release again for a new number`);
  }
  const pull = gh(`repos/${repo}/commits/${commit}/pulls`).find(candidate => isVersionPr(candidate, repo));
  if (!pull) {
    throw new Error(`${version} does not come from a version PR ("${RELEASE_LABEL}" label): nothing is published`);
  }
  const released = releasedCommit(commit, pull.head.sha);
  if (!isStamped(version, before, released)) {
    throw new Error(`${STAMP_FILE} was not changed for ${version}, which nobody was asked to approve: run release again`);
  }
  const [versionFile] = config.versionFiles;
  if (currentVersion(versionFile, fileAt(released, versionFile)) !== version) {
    throw new Error(`${versionFile} does not have the number ${version} in ${released}`);
  }
  const notes = Object.fromEntries(
    Object.entries(config.changelogs).map(([language, file]) => [language, versionSection(fileAt(released, file), version)]),
  );
  if (Object.values(notes).some(text => !text)) {
    throw new Error(`no notes for ${version} in the changelogs of ${released}`);
  }
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "notes.md"), releaseBody(notes));
  report(`# ${version}\n\nPublished from ${released} (#${pull.number}).`);
  const build = config.files.length > 0 ? findBuild(released, repo, config) : {};
  if (config.files.length > 0) {
    report(build.build_run ? `Already built by run ${build.build_run}.` : "To build: not built yet, or changed since.");
  }
  setOutputs({ version, commit: released, action: "publish", ...build });
}
