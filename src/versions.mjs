export const MAIN = "main";
const TAG = /^(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta)\.(\d+))?$/;
export const VERSION_COMMIT = /^chore\(release\): version (\d+\.\d+\.\d+)$/;
const CHANNEL_ORDER = { alpha: 0, beta: 1, stable: 2 };

export function parseTag(tag) {
  const match = TAG.exec(tag);
  return match
    ? { tag, base: match.slice(1, 4).map(Number), channel: match[4] ?? "stable", count: Number(match[5] ?? 0) }
    : undefined;
}

function compareNumbers(left, right) {
  const index = left.findIndex((value, position) => value !== right[position]);
  return index === -1 ? 0 : left[index] - right[index];
}

export function compareVersions(left, right) {
  const key = version => [...version.base, CHANNEL_ORDER[version.channel], version.count];
  return compareNumbers(key(left), key(right));
}

function bump([major, minor, patch], type) {
  const bases = { major: [major + 1, 0, 0], minor: [major, minor + 1, 0], patch: [major, minor, patch + 1] };
  if (!bases[type]) {
    throw new Error(`unknown type "${type}": patch, minor or major`);
  }
  return bases[type];
}

function highest(bases) {
  return [...bases].sort(compareNumbers).at(-1);
}

export function latestStable(tags) {
  const stables = tags.map(parseTag).filter(version => version?.channel === "stable");
  return stables.sort(compareVersions).at(-1);
}

export function nextVersion({ channel, type, branch, tags }) {
  const versions = tags.map(parseTag).filter(Boolean);
  const stable = latestStable(tags);
  if (!stable) {
    throw new Error("no stable tag to count from");
  }
  const open = wanted =>
    versions
      .filter(version => version.channel === wanted && compareNumbers(version.base, stable.base) > 0)
      .map(version => version.base);
  const requested = bump(stable.base, type);

  if (channel === "stable" && branch !== MAIN) {
    if (open("beta").some(base => compareNumbers(base, requested) === 0)) {
      throw new Error(`${requested.join(".")} is already in beta: merge the fix, then publish the stable from ${MAIN}`);
    }
    return requested.join(".");
  }

  let base = highest([requested, ...open("beta")]);
  if (channel === "stable") {
    return base.join(".");
  }
  if (channel === "alpha") {
    base = highest([base, ...open("alpha")]);
    if (open("beta").some(beta => compareNumbers(beta, base) === 0)) {
      base = bump(base, "minor");
    }
  }
  const counts = versions
    .filter(version => version.channel === channel && compareNumbers(version.base, base) === 0)
    .map(version => version.count);
  return `${base.join(".")}-${channel}.${Math.max(0, ...counts) + 1}`;
}

/** The release to compare with: the previous one of the same channel, since the latest stable. */
export function previousTag(version, tags) {
  const next = parseTag(version);
  const stable = latestStable(tags);
  const earlier = tags
    .map(parseTag)
    .filter(
      tag => tag?.channel === next.channel && compareVersions(tag, next) < 0 && compareVersions(tag, stable) > 0,
    );
  return (earlier.sort(compareVersions).at(-1) ?? stable).tag;
}

export function checkBranch(channel, branch) {
  if (!(channel in CHANNEL_ORDER)) {
    throw new Error(`unknown channel "${channel}": beta, stable or alpha`);
  }
  if (channel === "beta" && branch !== MAIN) {
    throw new Error(`a beta is published from ${MAIN}, not from ${branch}: choose alpha to try a branch`);
  }
  if (channel === "stable" && branch !== MAIN && !branch.startsWith("fix/")) {
    throw new Error(`a stable is published from ${MAIN} or from a fix/ branch, not from ${branch}`);
  }
  if (channel === "alpha" && branch === MAIN) {
    throw new Error(`an alpha is published from the branch to try: on ${MAIN}, choose beta`);
  }
}

/** The latest beta since the latest stable, otherwise this stable. */
export function latestBeta(tags) {
  const stable = latestStable(tags);
  const betas = tags.map(parseTag).filter(tag => tag?.channel === "beta" && compareVersions(tag, stable) > 0);
  return (betas.sort(compareVersions).at(-1) ?? stable).tag;
}
