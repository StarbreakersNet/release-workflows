/** The fixed text around the notes, and the titles of the changelog sections (Keep a Changelog). */
export const LANGUAGES = {
  en: {
    name: "English",
    sections: {},
    newSince: version => `New since ${version}`,
    everythingSince: version => `Everything since ${version}`,
    noNewLine: link => `No new changelog line: see [the commits](${link})`,
    noLineYet: branch => `No changelog line yet: a try of the \`${branch}\` branch`,
  },
  fr: {
    name: "Français",
    sections: {
      added: "Nouveautés",
      changed: "Changements",
      deprecated: "Bientôt retiré",
      removed: "Retiré",
      fixed: "Corrections",
      security: "Sécurité",
    },
    newSince: version => `Nouveau depuis la ${version}`,
    everythingSince: version => `Tout ce qui change depuis la ${version}`,
    noNewLine: link => `Pas de nouvelle ligne dans le changelog : voir [les commits](${link})`,
    noLineYet: branch => `Pas encore de ligne dans le changelog : un essai de la branche \`${branch}\``,
  },
};
