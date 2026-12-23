import { LANGUAGES } from "./languages.mjs";

function versions(changelog) {
  const found = [];
  for (const line of changelog.split("\n")) {
    const version = /^## \[([^\]]+)\]/.exec(line)?.[1];
    if (version) {
      found.push({ version, sections: [{ title: "", lines: 0 }] });
    } else if (found.length > 0) {
      countLine(found.at(-1).sections, line);
    }
  }
  return found;
}

function countLine(sections, line) {
  const title = /^### (.+)$/.exec(line)?.[1];
  if (title) {
    sections.push({ title: title.trim(), lines: 0 });
  } else if (line.startsWith("- ")) {
    sections.at(-1).lines += 1;
  }
}

/** The sections with the English titles, whatever the changelog's language. */
function describe(sections, language) {
  const english = Object.entries(LANGUAGES[language].sections);
  const nameOf = title => english.find(([, translated]) => translated === title)?.[0] ?? title.toLowerCase();
  const filled = sections.filter(({ lines }) => lines > 0);
  return filled.map(({ title, lines }) => `${nameOf(title) || "no section"}: ${lines}`).join(", ") || "nothing";
}

/**
 * Every changelog must say the same thing as the first one: same versions, same sections, same number
 * of lines. A translation may start later: the versions older than its oldest one are not compared.
 */
export function changelogErrors(changelogs) {
  const [reference, ...translations] = changelogs.map(changelog => ({ ...changelog, versions: versions(changelog.text) }));
  return translations.flatMap(translation => translationErrors(reference, translation));
}

function translationErrors(reference, translation) {
  const oldest = translation.versions.at(-1)?.version;
  const last = reference.versions.findIndex(({ version }) => version === oldest);
  const expected = last === -1 ? reference.versions : reference.versions.slice(0, last + 1);
  const errors = expected.flatMap(({ version, sections }) => {
    const other = translation.versions.find(entry => entry.version === version);
    if (!other) {
      return [`"## [${version}]" is missing in ${translation.file}`];
    }
    const wanted = describe(sections, reference.language);
    const actual = describe(other.sections, translation.language);
    return wanted === actual
      ? []
      : [`[${version}] in ${translation.file}: expected "${wanted}" as in ${reference.file}, found "${actual}"`];
  });
  const unknown = translation.versions.filter(({ version }) => !reference.versions.some(entry => entry.version === version));
  return [...errors, ...unknown.map(({ version }) => `"## [${version}]" is only in ${translation.file}`)];
}
