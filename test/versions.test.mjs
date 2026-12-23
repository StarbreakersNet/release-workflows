import assert from "node:assert/strict";
import { test } from "node:test";
import { checkBranch, nextVersion, previousTag } from "../src/versions.mjs";

/** Publishes the steps one after the other: [channel, type, branch]. */
function publish(start, steps) {
  const tags = [start];
  for (const [channel, type, branch = channel === "alpha" ? "feat/idea" : "main"] of steps) {
    tags.push(nextVersion({ channel, type, branch, tags }));
  }
  return tags.slice(1);
}

test("a cycle goes from beta to stable, urgent fix and next alpha included", () => {
  const steps = [
    ["beta", "minor"],
    ["beta", "minor"],
    ["alpha", "minor"],
    ["stable", "patch", "fix/urgent"],
    ["beta", "patch"],
    ["stable", "patch"],
  ];
  assert.deepEqual(publish("0.10.8", steps), [
    "0.11.0-beta.1",
    "0.11.0-beta.2",
    "0.12.0-alpha.1",
    "0.10.9",
    "0.11.0-beta.3",
    "0.11.0",
  ]);
});

test("the largest type of a cycle wins", () => {
  const steps = [
    ["beta", "patch"],
    ["beta", "minor"],
    ["beta", "patch"],
    ["beta", "major"],
    ["stable", "patch"],
  ];
  assert.deepEqual(publish("0.11.0", steps), ["0.11.1-beta.1", "0.12.0-beta.1", "0.12.0-beta.2", "1.0.0-beta.1", "1.0.0"]);
});

test("an alpha leads to the beta of the same number", () => {
  const steps = [
    ["alpha", "minor"],
    ["alpha", "patch"],
    ["beta", "minor"],
    ["stable", "minor"],
  ];
  assert.deepEqual(publish("0.11.0", steps), ["0.12.0-alpha.1", "0.12.0-alpha.2", "0.12.0-beta.1", "0.12.0"]);
});

test("an urgent stable does not take the number of an open beta", () => {
  const release = { channel: "stable", type: "patch", branch: "fix/urgent", tags: ["0.11.0", "0.11.1-beta.1"] };
  assert.throws(() => nextVersion(release), /already in beta/);
});

test("other tags are ignored", () => {
  const tags = ["0.9.0", "0.10.8", "v2.0.0", "nightly", "3.0.0-rc.1"];
  assert.equal(nextVersion({ channel: "stable", type: "patch", branch: "main", tags }), "0.10.9");
});

test("each channel has its branches", () => {
  checkBranch("beta", "main");
  checkBranch("stable", "fix/urgent");
  checkBranch("alpha", "feat/idea");
  assert.throws(() => checkBranch("beta", "feat/idea"), /published from main/);
  assert.throws(() => checkBranch("stable", "feat/idea"), /main or from a fix\/ branch/);
  assert.throws(() => checkBranch("alpha", "main"), /choose beta/);
  assert.throws(() => checkBranch("nightly", "main"), /unknown channel/);
});

test("the notes of a beta compare with the previous beta, across numbers", () => {
  const tags = ["0.11.0", "0.11.1-beta.1", "0.12.0-alpha.1"];
  assert.equal(previousTag("0.12.0-beta.1", tags), "0.11.1-beta.1");
  assert.equal(previousTag("0.12.0-alpha.2", tags), "0.12.0-alpha.1");
  assert.equal(previousTag("0.11.1-beta.1", ["0.11.0", "0.11.0-beta.4"]), "0.11.0");
});
