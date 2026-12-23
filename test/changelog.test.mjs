import assert from "node:assert/strict";
import { test } from "node:test";
import { settledChangelog, unreleased, versionedChangelog } from "../src/changelog.mjs";

const CHANGELOG = "# Changelog\n\n## [Unreleased]\n\n### Added\n\n- First\n\n## [0.11.0] - 2026-12-24\n\n- Old\n";
const RELEASED = "# Changelog\n\n## [Unreleased]\n\n## [0.11.0] - 2026-12-24\n\n### Added\n\n- Old\n\n## [0.10.8] - 2026-12-23\n\n- Older\n";

test("a stable empties the Unreleased section", () => {
  const release = { version: "0.12.0", channel: "stable", notes: unreleased(CHANGELOG), date: "2026-12-25T10:00:00Z" };
  assert.equal(
    versionedChangelog(CHANGELOG, release),
    "# Changelog\n\n## [Unreleased]\n\n## [0.12.0] - 2026-12-25\n\n### Added\n\n- First\n\n## [0.11.0] - 2026-12-24\n\n- Old\n",
  );
});

test("a beta keeps the Unreleased section and gets its own", () => {
  const release = { version: "0.12.0-beta.1", channel: "beta", notes: "- $& new", date: "2026-12-25T10:00:00Z" };
  assert.equal(
    versionedChangelog(CHANGELOG, release),
    "# Changelog\n\n## [Unreleased]\n\n### Added\n\n- First\n\n## [0.12.0-beta.1] - 2026-12-25\n\n- $& new\n\n## [0.11.0] - 2026-12-24\n\n- Old\n",
  );
});

test("a line merged after the version PR was opened goes back under Unreleased", () => {
  const settled = settledChangelog(RELEASED.replace("- Old\n", "- Late\n- Old\n\n### Fixed\n\n- Later\n"), "0.11.0", RELEASED);
  assert.equal(settled, RELEASED.replace("## [Unreleased]", "## [Unreleased]\n\n### Added\n\n- Late\n\n### Fixed\n\n- Later"));
});

test("even when an urgent fix was published since", () => {
  const fix = text => text.replace("## [0.11.0]", "## [0.11.1] - 2026-12-25\n\n- Fix\n\n## [0.11.0]");
  const settled = settledChangelog(fix(RELEASED).replace("- Old\n", "- Late\n- Old\n"), "0.11.1", fix(RELEASED));
  assert.equal(settled, fix(RELEASED).replace("## [Unreleased]", "## [Unreleased]\n\n### Added\n\n- Late"));
});

test("a version merged but never published goes back under Unreleased, a reworded line stays", () => {
  assert.equal(settledChangelog(RELEASED, "0.11.0", RELEASED), RELEASED);
  const reworded = RELEASED.replace("- Old\n", "- Reworded\n");
  assert.equal(settledChangelog(reworded, "0.11.0", RELEASED), reworded);

  const changelog = RELEASED.replace(
    "## [Unreleased]",
    "## [Unreleased]\n\n### Added\n\n- New\n\n## [0.12.0] - 2026-12-25\n\n### Added\n\n- First\n\n### Fixed\n\n- Second",
  );
  const expected = "## [Unreleased]\n\n### Added\n\n- New\n- First\n\n### Fixed\n\n- Second";
  assert.equal(settledChangelog(changelog, "0.11.0", RELEASED), RELEASED.replace("## [Unreleased]", expected));
});

test("nothing goes back under Unreleased when the stable had no changelog yet", () => {
  const started = "# Changelog\n\n## [Unreleased]\n\n- First\n\n## [0.11.0] - 2026-12-24\n\n- Old\n";
  assert.equal(settledChangelog(started, "0.11.0", ""), started);
});
