import { existsSync, readFileSync } from "node:fs";
import { LANGUAGES } from "./languages.mjs";
import { canWrite } from "./version-files.mjs";

export const CONFIG_FILE = ".github/release.json";
const DEFAULTS = {
  changelogs: { en: "CHANGELOG.md", fr: "CHANGELOG.fr.md" },
  versionFiles: ["Cargo.toml", "Cargo.lock"],
};
const SETTINGS = ["files", ...Object.keys(DEFAULTS)];

/** The settings of a project, checked: a typo must stop a release before its build, not after. */
export function parseConfig(text) {
  const config = { ...DEFAULTS, ...JSON.parse(text) };
  const unknown = Object.keys(config).filter(name => !SETTINGS.includes(name));
  if (unknown.length > 0) {
    throw new Error(`unknown setting in ${CONFIG_FILE}: ${unknown.join(", ")} (known: ${SETTINGS.join(", ")})`);
  }
  if (!Array.isArray(config.files)) {
    throw new Error(`"files" in ${CONFIG_FILE} must list the files to publish, or be [] for a project that has none`);
  }
  const languages = Object.keys(config.changelogs);
  const untranslated = languages.filter(language => !LANGUAGES[language]);
  if (languages.length === 0 || untranslated.length > 0) {
    throw new Error(`"changelogs" in ${CONFIG_FILE} takes these languages: ${Object.keys(LANGUAGES).join(", ")}`);
  }
  const unwritable = config.versionFiles.filter(file => !canWrite(file));
  if (config.versionFiles.length === 0 || unwritable.length > 0) {
    throw new Error(`"versionFiles" in ${CONFIG_FILE}: cannot write a version in ${unwritable.join(", ") || "no file"}`);
  }
  return config;
}

export function readConfig() {
  if (!existsSync(CONFIG_FILE)) {
    throw new Error(`${CONFIG_FILE} is missing: it lists the files to publish`);
  }
  return parseConfig(readFileSync(CONFIG_FILE, "utf8"));
}
