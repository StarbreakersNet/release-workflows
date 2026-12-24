import assert from "node:assert/strict";
import { test } from "node:test";
import { currentVersion, withVersion } from "../src/version-files.mjs";

const MANIFEST =
  '[workspace]\nmembers = ["core"]\n\n[workspace.package]\nedition = "2024"\nversion = "0.11.0"\n\n[package]\nname = "app"\nversion.workspace = true\n\n[dependencies]\nserde = { version = "0.11.0" }\n';
const LOCK =
  'version = 4\n\n[[package]]\nname = "app"\nversion = "0.11.0"\ndependencies = [\n "core",\n]\n\n[[package]]\nname = "core"\nversion = "0.11.0"\n\n[[package]]\nname = "serde"\nversion = "0.11.0"\nsource = "registry"\n';

test("only the version of the workspace changes in the Cargo files", () => {
  const manifest = withVersion("Cargo.toml", MANIFEST, "0.11.0", "0.12.0-beta.1");
  assert.equal(manifest, MANIFEST.replace('version = "0.11.0"\n\n[package]', 'version = "0.12.0-beta.1"\n\n[package]'));
  assert.equal(currentVersion("Cargo.toml", manifest), "0.12.0-beta.1");
  const lock = withVersion("Cargo.lock", LOCK, "0.11.0", "0.12.0-beta.1");
  assert.equal(lock.split('version = "0.12.0-beta.1"').length - 1, 2);
  assert.match(lock, /name = "serde"\nversion = "0\.11\.0"/);
});

test("a project without a workspace version is refused", () => {
  assert.throws(() => currentVersion("Cargo.toml", '[package]\nversion = "0.11.0"\n'), /workspace\.package/);
  assert.throws(() => currentVersion("Cargo.lock", LOCK), /no version to read.*first/);
});

test("only the version of the project changes in package.json, not its formatting", () => {
  const manifest = String.raw`{
    "description": "a \"version\": \"4.0.0\" { in a text",
    "volta": { "version": "4.0.0" },
    "tools": [{ "version": "4.0.0" }],
    "version" : "4.0.0",
    "files": ["a", "b"],
    "other": { "version": "4.0.0" }
}
`;
  const next = withVersion("package.json", manifest, "4.0.0", "4.1.0");
  assert.equal(next, manifest.replace('"version" : "4.0.0"', '"version" : "4.1.0"'));
  assert.equal(currentVersion("package.json", next), "4.1.0");
  assert.throws(() => currentVersion("package.json", '{ "volta": { "version": "1.0.0" } }'), /at the top level/);
});
