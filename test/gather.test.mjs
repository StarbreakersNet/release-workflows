import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { findFiles } from "../src/gather.mjs";

function artifacts(context, ...files) {
  const folder = mkdtempSync(join(tmpdir(), "artifacts-"));
  context.after(() => rmSync(folder, { recursive: true }));
  for (const file of files) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    writeFileSync(join(folder, file), file);
  }
  return folder;
}

test("each file is found in its artifact, whatever its name", context => {
  const folder = artifacts(context, "App-Windows/App-Windows.zip", "mac/dist/App-macOS.zip", "release-build-1/App-macOS.zip");
  assert.deepEqual(findFiles(folder, ["App-Windows.zip", "App-macOS.zip"]), [
    join(folder, "App-Windows/App-Windows.zip"),
    join(folder, "mac/dist/App-macOS.zip"),
  ]);
});

test("a file missing from the build, or built twice, is refused", context => {
  const folder = artifacts(context, "one/App.zip", "two/App.zip");
  assert.throws(() => findFiles(folder, ["Other.zip"]), /in no artifact/);
  assert.throws(() => findFiles(folder, ["App.zip"]), /in several artifacts/);
});
