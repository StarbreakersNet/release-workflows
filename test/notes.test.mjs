import assert from "node:assert/strict";
import { test } from "node:test";
import { addedLines } from "../src/changelog.mjs";
import { releaseBody, versionPrText, withVersionText, writeNotes } from "../src/notes.mjs";

const REPO_URL = "https://github.com/owner/repo";
const nested = notes => notes.replaceAll("### ", "#### ");
const BETA = { version: "0.12.0-beta.2", tags: ["0.11.0", "0.12.0-beta.1"], branch: "main", repoUrl: REPO_URL };
const CURRENT = {
  en: "### Added\n\n- First\n- Second, on\n  two lines\n\n### Fixed\n\n- Third",
  fr: "### Nouveautés\n\n- Un\n- Deux\n\n### Corrections\n\n- Trois",
};

test("the notes of a beta start with what is new, the same lines in both languages", () => {
  const added = addedLines(CURRENT.en, "### Added\n\n- First\n- Dropped");
  const link = `${REPO_URL}/compare/0.12.0-beta.1...0.12.0-beta.2`;
  assert.equal(
    writeNotes({ ...BETA, added, current: CURRENT.en, language: "en" }),
    `### New since [0.12.0-beta.1](${link})\n\n- Second, on\n  two lines\n- Third\n\n### Everything since 0.11.0\n\n${nested(CURRENT.en)}`,
  );
  assert.equal(
    writeNotes({ ...BETA, added, current: CURRENT.fr, language: "fr" }),
    `### Nouveau depuis la [0.12.0-beta.1](${link})\n\n- Deux\n- Trois\n\n### Tout ce qui change depuis la 0.11.0\n\n${nested(CURRENT.fr)}`,
  );
});

test("a beta with no new line links to its commits, an alpha names its branch", () => {
  const beta = { ...BETA, added: addedLines(CURRENT.en, CURRENT.en), current: CURRENT.en, language: "en" };
  assert.match(writeNotes(beta), /No new changelog line/);
  const alpha = { ...BETA, version: "0.13.0-alpha.1", current: "", added: [], branch: "feat/idea" };
  assert.match(writeNotes({ ...alpha, language: "en" }), /^### Everything since \[0\.11\.0\].*\n\n- .*`feat\/idea`/);
  assert.match(writeNotes({ ...alpha, language: "fr" }), /^### Tout ce qui change .*\n\n- .*`feat\/idea`/);
});

test("the text of the version PR keeps what the author of a fix wrote", () => {
  const first = withVersionText("Why this fix\n", "0.11.1");
  assert.equal(first, "<!-- release -->\n0.11.1\n<!-- /release -->\n\nWhy this fix");
  assert.equal(withVersionText(first, "0.11.2"), first.replace("0.11.1", "0.11.2"));
  assert.equal(withVersionText("", "0.12.0"), "<!-- release -->\n0.12.0\n<!-- /release -->");
});

test("the release shows the first language and folds the others", () => {
  assert.equal(releaseBody({ en: "One" }), "One\n");
  assert.equal(
    releaseBody({ en: "One", fr: "Un" }),
    "One\n\n<details>\n<summary>Français</summary>\n\nUn\n\n</details>\n",
  );
});

test("the version PR only talks about files when the project publishes some", () => {
  const pr = { version: "4.1.0", branch: "main", commit: "0123456789", tried: "4.0.0", merged: [], repoUrl: REPO_URL };
  const text = hasFiles => versionPrText({ ...pr, runUrl: "run", changelogs: ["CHANGELOG.md"], hasFiles });
  assert.match(text(true), /fichiers à publier sont déjà construits/);
  assert.doesNotMatch(text(false), /fichiers|l'app /);
});
