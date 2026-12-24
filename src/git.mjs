import { execFileSync } from "node:child_process";
import { normalized } from "./text.mjs";

const OPTIONS = { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] };

export function git(...args) {
  return execFileSync("git", args, OPTIONS);
}

/** GitHub's API: reads, or sends `body` when there is one. */
export function gh(path, body, method = "POST") {
  if (!body) {
    return JSON.parse(execFileSync("gh", ["api", path], OPTIONS));
  }
  const options = { ...OPTIONS, input: JSON.stringify(body), stdio: "pipe" };
  return JSON.parse(execFileSync("gh", ["api", "--method", method, path, "--input", "-"], options));
}

export function listTags() {
  return git("tag", "--list").split("\n").filter(Boolean);
}

/** A file of a commit, empty if it did not exist yet. */
export function fileAt(commit, file) {
  return git("ls-tree", "--name-only", commit, "--", file).trim() ? normalized(git("show", `${commit}:${file}`)) : "";
}

export function isAncestor(commit, of) {
  try {
    git("merge-base", "--is-ancestor", commit, of);
    return true;
  } catch {
    return false;
  }
}
