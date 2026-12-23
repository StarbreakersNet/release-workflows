import { basename } from "node:path";

const WORKSPACE_VERSION = /(\[workspace\.package\]\n(?:(?!\[)[^\n]*\n)*?version = ")([^"]+)(")/;

const WRITERS = {
  "Cargo.toml": (manifest, _current, version) => manifest.replace(WORKSPACE_VERSION, `$1${version}$3`),
  "Cargo.lock": versionedLock,
};

export function canWrite(file) {
  return basename(file) in WRITERS;
}

/** The version in the first of the version files, which must be a Cargo.toml. */
export function currentVersion(file, manifest) {
  const current = basename(file) === "Cargo.toml" ? WORKSPACE_VERSION.exec(manifest)?.[2] : undefined;
  if (!current) {
    throw new Error(`no version under [workspace.package] in ${file}`);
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
