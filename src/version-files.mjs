import { basename } from "node:path";

const WORKSPACE_VERSION = /(\[workspace\.package\]\n(?:(?!\[)[^\n]*\n)*?version = ")([^"]+)(")/;

const PACKAGE_VERSION = /"version"(\s*:\s*)"[^"]*"/g;
const JSON_STRING = /"(?:\\.|[^"\\])*"/g;

const WRITERS = {
  "Cargo.toml": (manifest, _current, version) => manifest.replace(WORKSPACE_VERSION, `$1${version}$3`),
  "Cargo.lock": versionedLock,
  "package.json": versionedPackage,
};

const READERS = {
  "Cargo.toml": { place: "under [workspace.package]", read: manifest => WORKSPACE_VERSION.exec(manifest)?.[2] },
  "package.json": { place: "at the top level", read: manifest => JSON.parse(manifest).version },
};

export function canWrite(file) {
  return basename(file) in WRITERS;
}

/** The version in the first of the version files, which must be a Cargo.toml or a package.json. */
export function currentVersion(file, manifest) {
  const reader = READERS[basename(file)];
  if (!reader) {
    throw new Error(`no version to read in ${file}: list ${Object.keys(READERS).join(" or ")} first in "versionFiles"`);
  }
  const current = reader.read(manifest);
  if (!current) {
    throw new Error(`no version ${reader.place} in ${file}`);
  }
  return current;
}

export function withVersion(file, text, current, version) {
  return WRITERS[basename(file)](text, current, version);
}

/** The workspace's packages are those without a source. */
function versionedLock(lock, current, version) {
  return lock
    .split("\n\n")
    .map(block =>
      block.startsWith("[[package]]") && !block.includes("\nsource = ")
        ? block.replace(`\nversion = "${current}"`, `\nversion = "${version}"`)
        : block,
    )
    .join("\n\n");
}

function depthAfter(json) {
  const marks = json.replace(JSON_STRING, "");
  return marks.replace(/[^{[]/g, "").length - marks.replace(/[^}\]]/g, "").length;
}

/** In the text itself: writing the parsed JSON again would lose the formatting of the project. */
function versionedPackage(manifest, _current, version) {
  return manifest.replace(PACKAGE_VERSION, (found, colon, offset) =>
    depthAfter(manifest.slice(0, offset)) === 1 ? `"version"${colon}"${version}"` : found,
  );
}
