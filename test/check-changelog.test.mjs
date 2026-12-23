import assert from "node:assert/strict";
import { test } from "node:test";
import { changelogErrors } from "../src/check-changelog.mjs";

const OLD = "\n## [0.10.8] - 2026-12-23\n\n- Old\n";
const ENGLISH = `# Changelog\n\n## [Unreleased]\n\n### Added\n\n- One\n- Two\n\n### Fixed\n\n- Three\n\n## [0.11.0] - 2026-12-24\n\n- Four\n${OLD}`;
const FRENCH =
  "# Journal\n\n## [Unreleased]\n\n### Nouveautés\n\n- Un\n- Deux\n\n### Corrections\n\n- Trois\n\n## [0.11.0] - 2026-12-24\n\n- Quatre\n";

function errors(english, french) {
  return changelogErrors([
    { language: "en", file: "CHANGELOG.md", text: english },
    { language: "fr", file: "CHANGELOG.fr.md", text: french },
  ]);
}

test("both changelogs match, the versions before the translation aside", () => {
  assert.deepEqual(errors(ENGLISH, FRENCH), []);
  assert.deepEqual(changelogErrors([{ language: "en", file: "CHANGELOG.md", text: ENGLISH }]), []);
});

test("a line missing on one side is refused", () => {
  assert.match(errors(ENGLISH, FRENCH.replace("- Deux\n", ""))[0], /added: 2.*added: 1/);
  assert.equal(errors(ENGLISH.replace("- Two\n", ""), FRENCH).length, 1);
});

test("a section or a version missing on one side is refused", () => {
  assert.equal(errors(ENGLISH, FRENCH.replace("Corrections", "Nouveautés")).length, 1);
  assert.equal(errors(ENGLISH, FRENCH.replace("Corrections", "Correction")).length, 1);
  const released = "## [0.12.0] - 2026-12-25\n\n- One\n\n## [0.11.0]";
  assert.match(errors(ENGLISH.replace("## [0.11.0]", released), FRENCH)[0], /0\.12\.0.*missing in CHANGELOG\.fr\.md/);
  assert.match(errors(ENGLISH, FRENCH.replace("## [0.11.0]", released))[0], /only in CHANGELOG\.fr\.md/);
});

test("each section has its French title", () => {
  const section = title => `# Changelog\n\n## [Unreleased]\n\n### ${title}\n\n- One\n`;
  const titles = {
    Added: "Nouveautés",
    Changed: "Changements",
    Deprecated: "Déprécié",
    Removed: "Retiré",
    Fixed: "Corrections",
    Security: "Sécurité",
  };
  for (const [english, french] of Object.entries(titles)) {
    assert.deepEqual(errors(section(english), section(french)), []);
  }
});
