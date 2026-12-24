import { fileAt, git } from "./git.mjs";
import { writeText } from "./text.mjs";

/** Only changed by the version commit of a stable: a project can place its approval rule on it. */
export const STAMP_FILE = ".github/release-version";

/** The run makes it different each time, even when the same number is prepared again. */
export function stampText(version, run) {
  return `# Written by release for each stable version, never by hand\nversion ${version}\nrun ${run}\n`;
}

export function writeStamp(version) {
  writeText(STAMP_FILE, stampText(version, process.env.GITHUB_RUN_ID));
  git("add", "--", STAMP_FILE);
}

/** Whether what was merged since `before` changed the stamp for this version: otherwise nobody was asked to approve it. */
export function isStamped(version, before, released) {
  const stamp = fileAt(released, STAMP_FILE);
  return stamp !== fileAt(before, STAMP_FILE) && stamp.split("\n").includes(`version ${version}`);
}
