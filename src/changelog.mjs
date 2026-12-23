import { compareVersions, parseTag } from "./versions.mjs";

const UNRELEASED = "## [Unreleased]";

/** Body of a "## [version]" section, `undefined` without one. */
export function versionSection(changelog, version) {
  const lines = changelog.split("\n");
  const start = lines.findIndex(line => line.startsWith(`## [${version}]`));
  if (start === -1) {
    return undefined;
  }
  const rest = lines.slice(start + 1);
  const end = rest.findIndex(line => line.startsWith("## "));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n").trim();
}

export function unreleased(changelog) {
  const section = versionSection(changelog, "Unreleased");
  if (section === undefined) {
    throw new Error(`no "${UNRELEASED}" section in the changelog`);
  }
  return section;
}

export function items(section) {
  const found = [];
  let isInItem = false;
  for (const line of section.split("\n")) {
    if (line.startsWith("- ")) {
      found.push(line);
      isInItem = true;
    } else if (isInItem && /^\s+\S/.test(line)) {
      found[found.length - 1] += `\n${line}`;
    } else {
      isInItem = false;
    }
  }
  return found;
}

/** Adds the lines to a section, each under its "### " title. */
function addItems(section, added) {
  const blocks = section ? section.split(/\n+(?=### )/) : [];
  for (const block of added.split(/\n+(?=### )/)) {
    const title = /^### .+/.exec(block)?.[0] ?? "";
    const lines = items(block).join("\n");
    const index = blocks.findIndex(other => (/^### .+/.exec(other)?.[0] ?? "") === title);
    if (lines && index >= 0) {
      blocks[index] += `\n${lines}`;
    } else if (lines) {
      blocks.push(title ? `${title}\n\n${lines}` : lines);
    }
  }
  return blocks.join("\n\n");
}

function withoutItems(section, known) {
  return section
    .split(/\n+(?=### )/)
    .map(block => {
      const kept = items(block).filter(item => !known.has(item));
      return `${/^### .+/.exec(block)?.[0] ?? ""}\n\n${kept.join("\n")}`;
    })
    .join("\n\n");
}

/**
 * Brings back under "Unreleased" what no release has: git puts a line merged between the opening and
 * the merge of a version PR in that version's section, and a merged version may have failed to build.
 * `released`: the changelog of the latest stable's tag.
 */
export function settledChangelog(changelog, stable, released) {
  const [head, ...sections] = changelog.split(/^(?=## \[)/m);
  let pending = unreleased(changelog);
  const kept = sections.flatMap(section => {
    const name = /^## \[([^\]]+)\]/.exec(section)[1];
    const version = parseTag(name);
    const [title] = section.split("\n", 1);
    const body = section.slice(title.length).trim();
    if (version && compareVersions(version, parseTag(stable)) > 0) {
      pending = addItems(pending, body);
      return [];
    }
    const published = version && versionSection(released, name);
    // As many lines: at most a published line was reworded
    if (published !== undefined && items(body).length > items(published).length) {
      pending = addItems(pending, withoutItems(body, new Set(items(published))));
      return [`${title}\n\n${published}\n\n`];
    }
    return [section];
  });
  const rest = kept.filter(section => !section.startsWith(UNRELEASED)).join("");
  return `${head}${UNRELEASED}\n\n${pending ? `${pending}\n\n` : ""}${rest}`.trimEnd() + "\n";
}

/** Positions of the lines that the previous release did not have. */
export function addedLines(current, previous) {
  const known = new Set(items(previous));
  return [...items(current).entries()].filter(([, item]) => !known.has(item)).map(([index]) => index);
}

/** A stable takes the "Unreleased" section; a beta or an alpha gets its own, in the built app only. */
export function versionedChangelog(changelog, { version, channel, notes, date }) {
  const body = unreleased(changelog);
  const start = changelog.indexOf(UNRELEASED) + UNRELEASED.length;
  const next = changelog.indexOf("\n## ", start);
  const rest = next === -1 ? "\n" : changelog.slice(next);
  const kept = channel === "stable" || !body ? "" : `\n\n${body}`;
  return `${changelog.slice(0, start)}${kept}\n\n## [${version}] - ${date.slice(0, 10)}\n\n${notes}\n${rest}`.trimEnd() + "\n";
}
