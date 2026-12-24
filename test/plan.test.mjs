import assert from "node:assert/strict";
import { test } from "node:test";
import { mergedPull } from "../src/plan.mjs";

test("a merged PR is named whatever title GitHub gave to the merge", () => {
  const merged = { title: "feat: idea", pull: "12" };
  assert.deepEqual(mergedPull("Merge pull request #12 from owner/feat/idea", "feat: idea\n\nWhy"), merged);
  assert.deepEqual(mergedPull("feat: idea (#12)", "Why"), merged);
  assert.deepEqual(mergedPull("feat: idea", ""), { title: "feat: idea", pull: undefined });
});
