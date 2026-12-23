import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const PROJECT = fileURLToPath(new URL("project", import.meta.url));
const CLI = fileURLToPath(new URL("../src/cli.mjs", import.meta.url));
const FILES = [".github/release.json", "Cargo.toml", "Cargo.lock", "CHANGELOG.md", "CHANGELOG.fr.md"];
const RELEASE = { CHANNEL: "stable", TYPE: "minor", BRANCH: "main", REPO_URL: "https://github.com/owner/repo", RUN_URL: "" };

/** A stable planned then applied in a project whose files all have these line endings, committed as they are. */
function release(context, ending) {
  const root = mkdtempSync(join(tmpdir(), "project-"));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  const project = join(root, "project");
  cpSync(PROJECT, project, { recursive: true });
  for (const file of FILES) {
    writeFileSync(join(project, file), readFileSync(join(project, file), "utf8").replace(/\r?\n/g, ending));
  }
  const env = { ...process.env, ...RELEASE, GITHUB_OUTPUT: "", GITHUB_STEP_SUMMARY: "" };
  const run = (program, ...args) => execFileSync(program, args, { cwd: project, env, encoding: "utf8" });
  run("git", "init", "--quiet", "--initial-branch=main");
  run("git", "config", "core.autocrlf", "false");
  run("git", "add", "--all");
  run("git", "-c", "user.name=test", "-c", "user.email=test@localhost", "commit", "--quiet", "--message=test");
  run("git", "tag", "0.1.0");
  run(process.execPath, CLI, "check-changelog");
  run(process.execPath, CLI, "plan", join(root, "plan"));
  run(process.execPath, CLI, "apply", join(root, "plan"));
  const read = folder => file => readFileSync(join(folder, file), "utf8");
  return { files: Object.fromEntries(FILES.map(file => [file, read(project)(file)])), notes: read(root)("plan/notes.md") };
}

test("a project checked out on Windows is released like the others, and keeps its line endings", context => {
  const unix = release(context, "\n");
  const windows = release(context, "\r\n");
  assert.match(unix.files["Cargo.toml"], /version = "0\.2\.0"/);
  assert.match(unix.files["Cargo.lock"], /name = "app"\nversion = "0\.2\.0"/);
  assert.match(unix.files["CHANGELOG.fr.md"], /## \[Unreleased\]\n\n## \[0\.2\.0\].*\n\n### Nouveautés\n\n- Nouveau\n/);
  assert.equal(windows.notes, unix.notes);
  for (const file of FILES) {
    assert.equal(windows.files[file], unix.files[file].replaceAll("\n", "\r\n"), file);
  }
});
