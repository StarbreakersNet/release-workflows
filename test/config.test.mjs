import assert from "node:assert/strict";
import { test } from "node:test";
import { parseConfig } from "../src/config.mjs";

test("a project only has to list its files", () => {
  assert.deepEqual(parseConfig('{ "files": ["App-Windows.zip"] }'), {
    files: ["App-Windows.zip"],
    changelogs: { en: "CHANGELOG.md", fr: "CHANGELOG.fr.md" },
    versionFiles: ["Cargo.toml", "Cargo.lock"],
  });
});

test("a wrong setting is refused", () => {
  const refused = settings => () => parseConfig(JSON.stringify({ files: ["App.zip"], ...settings }));
  assert.throws(refused({ files: [] }), /files/);
  assert.throws(refused({ file: "App.zip" }), /unknown setting.*file /);
  assert.throws(refused({ changelogs: { de: "CHANGELOG.md" } }), /languages: en, fr/);
  assert.throws(refused({ versionFiles: ["Cargo.toml", "version.txt"] }), /cannot write a version in version\.txt/);
});
