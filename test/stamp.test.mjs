import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { isStamped, STAMP_FILE, stampText } from "../src/stamp.mjs";

/** Commits these stamps one after the other, and returns the commits. */
function history(context, ...stamps) {
  const folder = mkdtempSync(join(tmpdir(), "stamp-"));
  const previous = process.cwd();
  process.chdir(folder);
  context.after(() => {
    process.chdir(previous);
    rmSync(folder, { recursive: true, force: true });
  });
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
  git("init", "--quiet");
  return stamps.map(stamp => {
    if (stamp) {
      mkdirSync(dirname(STAMP_FILE), { recursive: true });
      writeFileSync(STAMP_FILE, stamp);
      git("add", "--all");
    }
    git("-c", "user.name=test", "-c", "user.email=test@localhost", "commit", "--quiet", "--allow-empty", "--message=test");
    return git("rev-parse", "HEAD");
  });
}

test("a version is only published if its merge changed the stamp", context => {
  const [none, first, unchanged, again, next] = history(
    context,
    "",
    stampText("0.1.0", 1),
    "",
    stampText("0.1.0", 2),
    stampText("0.2.0", 3),
  );
  assert.equal(isStamped("0.1.0", none, first), true);
  assert.equal(isStamped("0.1.0", first, unchanged), false);
  assert.equal(isStamped("0.1.0", unchanged, again), true);
  assert.equal(isStamped("0.3.0", again, next), false);
  assert.equal(isStamped("0.1.0", none, none), false);
});
