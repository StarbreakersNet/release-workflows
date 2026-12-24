import { items } from "./changelog.mjs";
import { LANGUAGES } from "./languages.mjs";
import { latestStable, MAIN, parseTag, previousTag } from "./versions.mjs";

const BODY_START = "<!-- release -->";
const BODY_END = "<!-- /release -->";

export function writeNotes({ version, tags, current, added, branch, repoUrl, language }) {
  if (parseTag(version).channel === "stable") {
    return current;
  }
  const texts = LANGUAGES[language];
  const from = previousTag(version, tags);
  const stable = latestStable(tags).tag;
  const everything = current.replace(/^### /gm, "#### ") || `- ${texts.noLineYet(branch)}`;
  const link = `${repoUrl}/compare/${from}...${version}`;
  if (from === stable) {
    return `### ${texts.everythingSince(`[${stable}](${link})`)}\n\n${everything}`;
  }
  const lines = items(current);
  const news = added.map(index => lines[index]).join("\n") || `- ${texts.noNewLine(link)}`;
  return `### ${texts.newSince(`[${from}](${link})`)}\n\n${news}\n\n### ${texts.everythingSince(stable)}\n\n${everything}`;
}

/**
 * The body of the GitHub release: the first language in plain sight, each other one folded. The apps
 * look for these blocks by their summary to show the notes in their own language.
 */
export function releaseBody(notes) {
  const [[, first], ...others] = Object.entries(notes);
  const folded = others.map(
    ([language, text]) => `<details>\n<summary>${LANGUAGES[language].name}</summary>\n\n${text}\n\n</details>`,
  );
  return `${[first, ...folded].join("\n\n")}\n`;
}

/** What the version PR says, in French like every PR. */
export function versionPrText({ version, branch, commit, tried, merged, repoUrl, runUrl, changelogs, hasFiles }) {
  const isFix = branch !== MAIN;
  const source = `[${commit.slice(0, 7)}](${repoUrl}/commit/${commit})`;
  const content = isFix
    ? `Elle contient la dernière stable et cette correction, sans le reste de \`${MAIN}\`. Un commit ajouté ici ensuite est publié aussi${hasFiles ? ", reconstruit au merge" : ""} : relance \`release\` sur \`${branch}\` pour le vérifier avant.`
    : `Elle contient \`${MAIN}\` au commit ${source}. Ce qui est mergé ensuite attend la version suivante ; pour l'inclure, relance \`release\` : une nouvelle PR remplace celle-ci.`;
  const files = changelogs.map(file => `\`${file}\``).join(" et ");
  const effect = hasFiles
    ? "Les fichiers à publier sont déjà construits : ils sont mis en ligne, puis l'app propose la mise à jour."
    : `Le tag \`${version}\` et sa release GitHub sont créés au merge, et l'hébergeur peut mettre cette version en production.`;
  const otherChange = hasFiles
    ? "Tout autre changement fait reconstruire les fichiers au merge, avant la publication."
    : "Tout autre changement est publié aussi : attends que les vérifications de la PR passent avant de merger.";
  return [
    `**Merger cette PR publie la ${version}.** ${effect}`,
    `**La fermer ne publie rien**, et ne change rien dans \`${MAIN}\`.`,
    `- ${content}`,
    `- Les notes de version sont dans ${files} : elles peuvent être retouchées dans cette PR avant le merge. ${otherChange}`,
    `- Les vérifications et la construction ont réussi [avant son ouverture](${runUrl}). Si GitHub propose d'approuver un workflow, ce n'est pas nécessaire : il relancerait les mêmes vérifications.`,
    ...(isFix ? [] : [`## Mergé depuis la ${tried}`, merged.join("\n") || "Rien"]),
  ].join("\n\n");
}

/** Keeps what the author of a fix wrote in the PR. */
export function withVersionText(body, text) {
  const block = `${BODY_START}\n${text}\n${BODY_END}`;
  const start = body.indexOf(BODY_START);
  const end = body.indexOf(BODY_END);
  if (start >= 0 && end > start) {
    return `${body.slice(0, start)}${block}${body.slice(end + BODY_END.length)}`;
  }
  return body.trim() ? `${block}\n\n${body.trim()}` : block;
}
