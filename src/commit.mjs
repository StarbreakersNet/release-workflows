import { gh, git } from "./git.mjs";

/** The files changed for the version, as the index holds them: git may check them out with other line endings. */
function changedFiles() {
  git("add", "--update");
  const paths = git("diff", "--cached", "--name-only", "-z").split("\0").filter(Boolean);
  return paths.map(path => {
    const [mode] = git("ls-files", "--stage", "--", path).split(" ");
    return { path, mode, type: "blob", content: git("show", `:${path}`) };
  });
}

/**
 * Commits what changed on a branch, created if needed. Through the API: GitHub signs the commits it
 * makes itself, without a custom author, and only then shows the version as "Verified".
 */
export function commitVersion(branch, message) {
  const { GH_REPO: repo } = process.env;
  const files = changedFiles();
  const parent = git("rev-parse", "HEAD").trim();
  const parentTree = git("rev-parse", "HEAD^{tree}").trim();
  const tree = files.length > 0 ? gh(`repos/${repo}/git/trees`, { base_tree: parentTree, tree: files }).sha : parentTree;
  if (tree !== git("write-tree").trim()) {
    throw new Error("the version commit made by GitHub does not have the same files as this one");
  }
  const { sha } = gh(`repos/${repo}/git/commits`, { message, tree, parents: [parent] });
  if (git("ls-remote", "origin", `refs/heads/${branch}`)) {
    gh(`repos/${repo}/git/refs/heads/${branch}`, { sha }, "PATCH");
  } else {
    gh(`repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha });
  }
  process.stdout.write(`${sha} on ${branch}\n`);
}
