import { existsSync, readFileSync, writeFileSync } from "node:fs";

/** With "\n" line endings only: git checks files out with "\r\n" on Windows, unless the project says otherwise. */
export function normalized(text) {
  return text.replaceAll("\r\n", "\n");
}

export function readText(file) {
  return normalized(readFileSync(file, "utf8"));
}

/** Writes a text with the line endings that the file already has. */
export function writeText(file, text) {
  const isWindows = existsSync(file) && /^[^\n]*\r\n/.test(readFileSync(file, "utf8"));
  writeFileSync(file, isWindows ? normalized(text).replaceAll("\n", "\r\n") : text);
}
