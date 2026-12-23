import assert from "node:assert/strict";
import { test } from "node:test";
import { contentId, isReleaseRun, isVersionPr } from "../src/merged.mjs";

const CHANGELOGS = ["CHANGELOG.md", "CHANGELOG.fr.md"];

test("only a merged version PR of this repository publishes", () => {
  const pull = {
    merged_at: "2026-12-25T10:00:00Z",
    base: { ref: "main" },
    head: { repo: { full_name: "Owner/repo" } },
    labels: [{ name: "release" }],
  };
  assert.equal(isVersionPr(pull, "owner/repo"), true);
  assert.equal(isVersionPr({ ...pull, merged_at: null }, "owner/repo"), false);
  assert.equal(isVersionPr({ ...pull, labels: [] }, "owner/repo"), false);
  assert.equal(isVersionPr({ ...pull, base: { ref: "feat/idea" } }, "owner/repo"), false);
  assert.equal(isVersionPr({ ...pull, head: { repo: { full_name: "someone/repo" } } }, "owner/repo"), false);
  assert.equal(isVersionPr({ ...pull, head: { repo: null } }, "owner/repo"), false);
});

test("editing the changelogs does not build again, anything else does", () => {
  const tree = (...files) => files.map(([path, hash]) => `100644 blob ${hash}\t${path}\0`).join("");
  const built = contentId(tree(["CHANGELOG.fr.md", "a"], ["CHANGELOG.md", "b"], ["Cargo.toml", "c"]), CHANGELOGS);
  assert.equal(contentId(tree(["CHANGELOG.fr.md", "x"], ["CHANGELOG.md", "y"], ["Cargo.toml", "c"]), CHANGELOGS), built);
  assert.notEqual(contentId(tree(["CHANGELOG.fr.md", "a"], ["CHANGELOG.md", "b"], ["Cargo.toml", "x"]), CHANGELOGS), built);
  assert.notEqual(contentId(tree(["CHANGELOG.fr.md", "a"], ["Cargo.toml", "c"], ["docs/CHANGELOG.md", "b"]), CHANGELOGS), built);
});

test("only what release built on this repository is published without building again", () => {
  const run = {
    event: "workflow_dispatch",
    path: ".github/workflows/release.yml",
    head_repository: { full_name: "Owner/repo" },
  };
  assert.equal(isReleaseRun(run, "owner/repo"), true);
  assert.equal(isReleaseRun({ ...run, path: ".github/workflows/release.yml@main" }, "owner/repo"), true);
  assert.equal(isReleaseRun({ ...run, event: "pull_request" }, "owner/repo"), false);
  assert.equal(isReleaseRun({ ...run, path: ".github/workflows/checks.yml" }, "owner/repo"), false);
  assert.equal(isReleaseRun({ ...run, head_repository: { full_name: "someone/repo" } }, "owner/repo"), false);
});
