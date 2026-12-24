import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { readConfig } from "./config.mjs";
import { setOutputs } from "./output.mjs";

// "release-plan" and "release-build-…", the artifacts of these workflows
const OWN_ARTIFACTS = /^release-/;

/** Where each file to publish is in the downloaded artifacts, one folder per artifact. */
export function findFiles(artifacts, files) {
  const built = readdirSync(artifacts, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !OWN_ARTIFACTS.test(entry.name))
    .flatMap(({ name }) =>
      readdirSync(join(artifacts, name), { recursive: true }).map(file => join(artifacts, name, file)),
    );
  return files.map(file => {
    const [found, ...others] = built.filter(path => basename(path) === file);
    if (!found || others.length > 0) {
      throw new Error(`${file} is ${found ? "in several artifacts" : "in no artifact"} of the build`);
    }
    return found;
  });
}

/** Puts the files to publish in one folder, with the SHA256SUMS that the apps check: nothing for a project without files. */
export function gather(artifacts, folder) {
  mkdirSync(folder, { recursive: true });
  const { files } = readConfig();
  setOutputs({ files: files.length });
  if (files.length === 0) {
    process.stdout.write("This project publishes no file.\n");
    return;
  }
  const sums = findFiles(artifacts, files).map(path => {
    copyFileSync(path, join(folder, basename(path)));
    return `${createHash("sha256").update(readFileSync(path)).digest("hex")}  ${basename(path)}\n`;
  });
  writeFileSync(join(folder, "SHA256SUMS"), sums.join(""));
  process.stdout.write(sums.join(""));
}
