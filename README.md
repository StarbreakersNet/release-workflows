# release-workflows

How the StarbreakersNet apps and sites publish their versions: the number, the notes in English and French, the version PR and the GitHub release. Each project keeps its own checks and its own build, and calls these workflows at a version it chooses.

- [Who does what](#who-does-what)
- [How a version comes out](#how-a-version-comes-out)
- [Adopting it in a project](#adopting-it-in-a-project)
- [Adopting it in a deployed site](#adopting-it-in-a-deployed-site)
- [What the app has to do](#what-the-app-has-to-do)
- [Day to day](#day-to-day)
- [When something goes wrong](#when-something-goes-wrong)
- [Development](#development)

## Who does what

| This repository | Each project |
|---|---|
| Computes the number from the tags | Chooses the channel and the type when it runs `release` |
| Refuses what must not be published: wrong branch, no notes, a language missing | Writes its changelog lines, in each PR |
| Writes the number and the notes in the project before the build (`apply`) | **Checks** its code: `checks.yml` |
| Opens the version PR of a stable, and replaces the previous one | **Builds and signs** its files, with its own secrets: `build.yml` |
| Finds the files already built when that PR is merged | Merges the version PR, which is what publishes |
| Publishes the GitHub release, its notes and `SHA256SUMS` | Lets its **app** find, verify and install the update |

A project therefore holds four workflows, two of them only calls to this repository, one settings file and its changelogs:

```
.github/release.json              the files to publish
.github/dependabot.yml            optional: proposes the new versions of this repository
.github/workflows/release.yml     run by hand: calls plan, publish and version-pr
.github/workflows/main.yml        every push on main: calls merged and publish
.github/workflows/checks.yml      the project's own checks
.github/workflows/build.yml       the project's own build and signature
CHANGELOG.md, CHANGELOG.fr.md     the notes
```

These workflows never receive a secret of the project: `secrets: inherit` only goes to its own `build.yml`.

## How a version comes out

Someone runs `release` in the project (Actions tab → release → Run workflow) and picks a **channel** and a **version bump**. Nobody writes a number.

| Channel | Published from | Number | What happens |
|---|---|---|---|
| **beta** | `main` | `0.12.0-beta.2` | Checked, built, published at once |
| **alpha** | the branch to try | `0.12.0-alpha.1` | Same |
| **stable** | `main`, or a `fix/…` branch started from the latest stable tag | `0.12.0` | Checked, built, then a version PR is opened. **Merging it publishes the files already built, closing it publishes nothing** |

- **The number** counts from the latest stable tag. The largest type (`patch`, `minor`, `major`) of a cycle wins: after `0.11.1-beta.1`, a minor beta is `0.12.0-beta.1`.
- **The notes** are the lines that each PR adds under `## [Unreleased]` in the changelogs, which describe the difference with the latest stable. They can be edited in the version PR without building again; any other change there builds again at the merge.
- **A group can approve every version** before it is published, betas and alphas included: see [step 9](#9-optional-a-group-approves-every-version).
- **The version PR publishes what it contains**, not `main` at the time of the merge. Running `release` again replaces it. A changelog line merged in between goes back under `Unreleased` at the next release.
- **Until the version is published, do not merge a PR that changes `.github/workflows`**, Dependabot's included. GitHub does not let a workflow create a branch or a tag on a commit whose workflows are no longer those of any branch or tag, so the release would fail. This includes the time a version waits for an approval.

## Adopting it in a project

This section is written for an app, which publishes files. For a site put online by its host, read [Adopting it in a deployed site](#adopting-it-in-a-deployed-site) next to it.

What the project needs before starting:

- **A version in a Cargo workspace or in a `package.json`.** The number is written in `Cargo.toml`, `Cargo.lock` and `package.json`, and in no other file.
- **A default branch named `main`.**
- **To be public**, if its app looks for its updates on GitHub without signing in.

Steps 2 to 6 go together in one PR.

### 1. GitHub settings

**Let GitHub Actions open pull requests.** In Settings > Actions > General, under "Workflow permissions", check "Allow GitHub Actions to create and approve pull requests". `release` opens the version PR of a stable itself: without this box, it fails at that step.

**Merge with merge commits only.** In Settings > General, under "Pull Requests", keep "Allow merge commits" and uncheck squash and rebase merging. After a merge, `main.yml` looks for the version commit that `release` made. Squash and rebase replace this commit with another one, and the version may not be published.

**Does `main` only accept PRs whose checks passed?** This is the "Require status checks to pass" rule, in Settings > Rules or Settings > Branches. Without this rule, there is nothing to do: the version PR can be merged at once, even if GitHub shows a banner about workflows waiting for approval.

With this rule, each stable needs one more click:

- When a workflow opens a PR, GitHub prepares the checks of this PR but [waits for someone to approve them](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow#triggering-a-workflow-from-a-workflow). This is the case of the version PR. The PRs that people open start their checks by themselves as usual, and betas and alphas have no PR.
- On the version PR, the merge button is therefore blocked, and a banner next to it says that workflows are waiting for approval.
- Click **Approve workflows to run** in this banner, wait for the checks to pass, then merge.

The checks already passed before `release` opened the PR: this second run is only there to satisfy the rule.

### 2. The version, in one place

The number lives in `Cargo.toml`, and nobody writes it anymore. An existing project leaves the number it has, a new one starts with `0.0.0`:

```toml
[workspace.package]
version = "0.0.0"
```

- In the `Cargo.toml` of each crate, write `version.workspace = true` instead of a number.
- Commit `Cargo.lock`.
- In a Tauri app, remove `version` from `tauri.conf.json`: Tauri then uses the one of `Cargo.toml`.

A project without Rust keeps it at the top level of its `package.json` instead, and sets `"versionFiles": ["package.json"]` in step 4. An npm `package-lock.json` repeats this number and is not updated: `yarn.lock` and `pnpm-lock.yaml` do not have it.

### 3. The changelogs

`CHANGELOG.md`, in English:

```markdown
# Changelog

## [Unreleased]

### Added

- First version
```

`CHANGELOG.fr.md`, the same lines at the same places:

```markdown
# Journal des modifications

## [Unreleased]

### Nouveautés

- Première version
```

They follow [Keep a Changelog](https://keepachangelog.com/). The French titles are the only ones accepted:

| Added | Changed | Deprecated | Removed | Fixed | Security |
|---|---|---|---|---|---|
| Nouveautés | Changements | Déprécié | Retiré | Corrections | Sécurité |

A project that already has an English changelog keeps it as it is, and its translation can start now: the versions older than the oldest translated one are not compared.

### 4. The settings: `.github/release.json`

```json
{
  "files": ["App-Windows.zip", "App-macOS.zip"]
}
```

| Setting | What it is | Default |
|---|---|---|
| `files` | The files to publish, with the exact names that the app downloads. `SHA256SUMS` is added. `[]` for a project that publishes none | required |
| `changelogs` | One changelog per language (`en`, `fr`). The first one is shown on the release, the others are folded below | `{ "en": "CHANGELOG.md", "fr": "CHANGELOG.fr.md" }` |
| `versionFiles` | The files that carry the number: `Cargo.toml`, `Cargo.lock` or `package.json`. The first one is read to know the current number: the `Cargo.toml` with `[workspace.package]`, or a `package.json`. In a subfolder: `["src-tauri/Cargo.toml", "src-tauri/Cargo.lock"]` | `["Cargo.toml", "Cargo.lock"]` |

The names are the same for every version: a number in them is not supported.

### 5. The project's own workflows

Both must accept `workflow_call`, since `release.yml` and `main.yml` call them.

#### `.github/workflows/checks.yml`

Whatever the project checks, plus the changelogs:

```yaml
name: checks

on:
  pull_request:
  workflow_call:

permissions:
  contents: read

jobs:
  changelog:
    name: Changelog
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: StarbreakersNet/release-workflows/check-changelog@v1.1.0

  # The project's jobs: format, lint, tests…
```

To cancel the checks of a PR when a new commit arrives, add this group as it is:

```yaml
concurrency:
  group: checks-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true
```

**Keep `github.workflow` in it.** When `release.yml` or `main.yml` calls this file, it is their name, so each one has its own group. With `checks-${{ github.ref }}` alone, a PR merged during a release would cancel the checks of this release, and stop it.

#### `.github/workflows/build.yml`

```yaml
name: build

on:
  workflow_dispatch:
  workflow_call:
    inputs:
      ref:
        description: The commit to build, the run's by default
        type: string
        default: ""
      has_release_plan:
        description: The run has a number and notes to write in the project before building
        type: boolean
        default: false

permissions:
  contents: read

jobs:
  windows:
    name: Windows
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v7
        with:
          ref: ${{ inputs.ref }}
      - if: inputs.has_release_plan
        uses: StarbreakersNet/release-workflows/apply@v1.1.0

      # Here, the project builds, signs with its secrets, and makes App-Windows.zip

      - uses: actions/upload-artifact@v7
        with:
          name: App-Windows
          path: App-Windows.zip
          if-no-files-found: error

  # One job per system, with the same first two steps
```

Three things to respect:

- **Keep `apply` right after the checkout.** It writes the new number in the project: anything built before it would carry the old one.
- **Upload each file of `release.json` once**, under the exact name written there. The artifact can have any name, except one that starts with `release-`: those belong to these workflows.
- **Leave `concurrency` out of `build.yml`.** With it, a build started by hand could cancel the one of a version about to be published.

#### An app with the Tauri updater

The [Tauri updater](https://v2.tauri.app/plugin/updater/) reads a `latest.json` with the version, the address of each file and its signature. `build.yml` can write it in a last job, and nothing else changes: it is one more file to publish.

In `release.json`, list it with the files that the updater downloads:

```json
{
  "files": ["App-Windows.exe", "App-macOS.app.tar.gz", "latest.json"]
}
```

In `build.yml`, each system uploads its file and the `.sig` that Tauri made next to it in the same artifact, here `App-Windows` and `App-macOS`. Then:

```yaml
  latest-json:
    name: latest.json
    needs: [windows, macos]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          ref: ${{ inputs.ref }}
      - if: inputs.has_release_plan
        uses: StarbreakersNet/release-workflows/apply@v1.1.0
      - uses: actions/download-artifact@v8
        with:
          pattern: App-*
          path: built
          merge-multiple: true
      - run: |
          version=$(cargo metadata --no-deps --format-version 1 | jq -r '.packages[0].version')
          jq -n --arg version "$version" \
            --arg url "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/releases/download/$version" \
            --rawfile windows built/App-Windows.exe.sig \
            --rawfile macos built/App-macOS.app.tar.gz.sig \
            '{
              version: $version,
              platforms: {
                "windows-x86_64": { url: "\($url)/App-Windows.exe", signature: $windows },
                "darwin-aarch64": { url: "\($url)/App-macOS.app.tar.gz", signature: $macos }
              }
            }' > latest.json
      - uses: actions/upload-artifact@v7
        with:
          name: latest-json
          path: latest.json
          if-no-files-found: error
```

- **Stable channel**: the app reads `https://github.com/<owner>/<repo>/releases/latest/download/latest.json`. GitHub never counts a beta or an alpha as the latest release.
- **Beta and alpha channels**: each release has its own `latest.json`. The app finds the release to install ([What the app has to do](#what-the-app-has-to-do)), then gives the address of its `latest.json` to the updater.
- **The notes** are left out of the file on purpose: they can still change in the version PR, after the build.

### 6. The two workflows that call this repository

#### `.github/workflows/release.yml`

The file must have this name: a merge only publishes files built by it.

In the "Run workflow" form, GitHub shows the `description` of a field as its title, and nothing else. Keep it to a few words, here and in the project's other workflows run by hand: the details go in the project's README.

```yaml
name: release

on:
  workflow_dispatch:
    inputs:
      channel:
        description: Channel
        type: choice
        options: [beta, stable, alpha]
        default: beta
      type:
        description: Version bump
        type: choice
        options: [patch, minor, major]
        default: patch
      dry_run:
        description: Dry run (publishes nothing)
        type: boolean
        default: false

permissions:
  contents: read

concurrency:
  group: release

jobs:
  plan:
    uses: StarbreakersNet/release-workflows/.github/workflows/plan.yml@v1.1.0
    with:
      channel: ${{ inputs.channel }}
      type: ${{ inputs.type }}
      dry_run: ${{ inputs.dry_run }}

  checks:
    needs: plan
    if: needs.plan.outputs.action != ''
    uses: ./.github/workflows/checks.yml

  build:
    needs: checks
    uses: ./.github/workflows/build.yml
    with:
      has_release_plan: true
    secrets: inherit

  publish:
    needs: [plan, build]
    if: needs.plan.outputs.action == 'publish'
    uses: StarbreakersNet/release-workflows/.github/workflows/publish.yml@v1.1.0
    with:
      version: ${{ needs.plan.outputs.version }}
      commit: ${{ github.sha }}
    permissions:
      actions: read
      contents: write

  version-pr:
    needs: [plan, build]
    if: needs.plan.outputs.action == 'prepare'
    uses: StarbreakersNet/release-workflows/.github/workflows/version-pr.yml@v1.1.0
    with:
      version: ${{ needs.plan.outputs.version }}
    permissions:
      contents: write
      issues: write
      pull-requests: write
      statuses: write
```

#### `.github/workflows/main.yml`

It runs at every push on `main`, usually a merged PR. If this was a version PR, it publishes the version. Otherwise, it runs the checks.

- Copy the `run-name` line as it is. It names the run "Release" when a version is published, and the next runs use this name to find the last commit that was really checked.
- Do not add a `concurrency` group: GitHub could then cancel a publication when another PR is merged.

```yaml
name: main
run-name: "${{ contains(join(github.event.commits.*.message, ' '), 'chore(release): version ') && 'Release' || '' }}"

on:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  arrived:
    uses: StarbreakersNet/release-workflows/.github/workflows/merged.yml@v1.1.0
    permissions:
      actions: read
      contents: read
      pull-requests: read

  checks:
    needs: arrived
    if: needs.arrived.outputs.action != 'publish'
    uses: ./.github/workflows/checks.yml

  # Only when the version PR changed since its build, other than its notes, or when these files have expired
  build:
    needs: arrived
    if: needs.arrived.outputs.action == 'publish' && needs.arrived.outputs.build_run == ''
    uses: ./.github/workflows/build.yml
    with:
      ref: ${{ needs.arrived.outputs.commit }}
    secrets: inherit

  publish:
    needs: [arrived, build]
    if: >-
      ${{ !cancelled() && needs.arrived.outputs.action == 'publish'
      && (needs.arrived.outputs.build_run != '' || needs.build.result == 'success') }}
    uses: StarbreakersNet/release-workflows/.github/workflows/publish.yml@v1.1.0
    with:
      version: ${{ needs.arrived.outputs.version }}
      commit: ${{ needs.arrived.outputs.commit }}
      build_run: ${{ needs.arrived.outputs.build_run }}
      build_name: ${{ needs.arrived.outputs.build_name }}
    permissions:
      actions: read
      contents: write
```

To save time, a project can check only what changed: `needs.arrived.outputs.checked` is the last commit of `main` whose checks passed, empty if there is none.

#### `.github/dependabot.yml`, optional

A project stays on its version of this repository until a PR changes it. With this file, GitHub opens that PR by itself, for every reference at once:

```yaml
version: 2
updates:
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
    allow:
      - dependency-name: "StarbreakersNet/release-workflows*"
    groups:
      release:
        patterns: ["StarbreakersNet/release-workflows*"]
    commit-message:
      prefix: ci
```

### 7. The starting point: a stable tag

The number is counted from the latest stable tag, so there must be one, **without a `v`**: `0.12.0`, not `v0.12.0`.

- **New project**: once the PR is merged, [create a release](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository#creating-a-release) with a new `0.0.0` tag on `main`, then delete that release: its tag stays, and that is all that matters. The first `minor` version is then `0.1.0`, and the first `major` one is `1.0.0`.
- **Tags with a `v`**: add a second tag without the `v` on the commit of the latest stable, only for this one: `git tag 0.12.0 'v0.12.0^{}' && git push origin 0.12.0`. The next versions have no `v` either, so check first that the app people have installed can read such a tag.
- **Tags without a `v`**: nothing to do, even if the latest stable had no changelog yet.

### 8. Try it

`release` only shows in the Actions tab once its file is on `main`. Then:

1. Run it with **dry run** checked: it shows the number, the notes and what was merged, and publishes nothing.
2. Publish a **beta**: it goes through the build and the publication, and only reaches those who chose this channel.
3. Publish the **stable**: read its version PR, then merge it.

### 9. Optional: a group approves every version

By default, anyone with write access to the project can publish. With this step, GitHub notifies a team when a version is ready, and nothing comes out before one of its members approves. To change who approves, change the members of the team.

The team comes first: the rule of `main` only offers the teams to which the project was added.

1. **The team.** In the organization, Teams > **New team**: name it `release-approvers`, make it visible, and add its members. Then, in the team > Repositories, add the project with the **Write** role. Do it for each new project: a role that covers every repository of the organization is not enough for the rule of step 3.
2. **Betas and alphas.** In the project, Settings > Environments > **New environment**, named `prerelease-approval`. Check **Required reviewers**, choose the team, and leave **Prevent self-review** unchecked if a member must be able to approve a version they started. Click **Save protection rules**. Check the name twice: GitHub creates a missing environment by itself, without reviewers, and betas would come out without an approval.
3. **Stables.** In Settings > Rules, open the rule that requires a pull request before merging on `main`, and check **Require review from specific teams**. Add the team, set **Approvals** to 1 (with 0, its approval is optional), and enter this file:

   ```
   .github/release-version
   ```

   `release` writes it in every version PR and nothing else changes it, so GitHub asks the team for a review on these PRs only, and they cannot be merged without it. The first stable creates the file. People in the bypass list of the rule can still merge without an approval.

A beta or an alpha then stops after its build. A member of the team opens the run, clicks **Review deployments**, then **Approve and deploy**, and the version is published. **Reject** publishes nothing. Until someone answers, the next `release` waits for its turn. For a stable, approving and merging the version PR is enough.

What it does not do:

- **It prevents mistakes, not a member with write access who wants to go around it**: an alpha runs the workflows of its own branch, where the approval can be removed, and write access also allows creating a release by hand.
- **It does not run custom protection rules**, the ones that a GitHub App adds to an environment: with one of them on `prerelease-approval`, betas and alphas fail. An approval is not a deployment, so none is recorded on the page of the project, and these rules need one.
- **In a private repository**, the approval of betas and alphas needs GitHub Enterprise, and the one of stables a paid plan.

## Adopting it in a deployed site

A site versioned in `package.json` and put online by its host has nothing to attach to a release. The version PR, its notes and its approval work the same way: merging it creates the tag, and the host deploys production from this tag. Follow the steps [above](#adopting-it-in-a-project), with these differences.

### Before starting: the host

- **It must deploy production on a tag.** The workflows create the tag with the token that GitHub gives them. [This token does not start other workflows](https://docs.github.com/en/actions/concepts/security/github_token), but this limit is about workflows only: the webhooks that tell a host about a new tag are still sent. Check it with the first version. If production is deployed by a GitHub workflow instead, do not start it from the tag: call it in `main.yml`, in a job with `needs: publish`.
- **Look at which commit it deploys.** The tag is on the content of the version PR. Some hosts only use the tag as a signal, and deploy the latest commit of `main`: with one of these, merge nothing between the launch of `release` and the deployment.
- **Offer the stable channel only.** A beta and an alpha create a tag too, such as `4.1.0-beta.1`: a host that deploys production on any tag would put them in production. To let people try `main` before a stable, have the host deploy it on a test address at each push.

### What changes in the steps

- **Step 2, the version**: it lives in `package.json`, where an existing site leaves the number it has.
- **Step 4, `release.json`**: an empty list says that there is no file to publish. Without `files`, a release stops: an app that forgets them must not come out empty.

  ```json
  {
    "files": [],
    "versionFiles": ["package.json"]
  }
  ```

- **Step 5, the project's own workflows**: only `checks.yml`, there is no `build.yml`. Make the site there too, so that a version that cannot be built never gets its PR. The checks of `main` are started by `main.yml`: remove `push` from the triggers of `checks.yml`.
- **Step 6, the two workflows**: the ones below, shorter.
- **Step 8, the trial**: a dry run, then a first `patch` stable.
- **Step 9, the approval**: items 1 and 3 only, the environment is for betas and alphas.

#### `.github/workflows/release.yml` of a site

```yaml
name: release

on:
  workflow_dispatch:
    inputs:
      type:
        description: Version bump
        type: choice
        options: [patch, minor, major]
        default: patch
      dry_run:
        description: Dry run (publishes nothing)
        type: boolean
        default: false

permissions:
  contents: read

concurrency:
  group: release

jobs:
  plan:
    uses: StarbreakersNet/release-workflows/.github/workflows/plan.yml@v1.1.0
    with:
      channel: stable
      type: ${{ inputs.type }}
      dry_run: ${{ inputs.dry_run }}

  checks:
    needs: plan
    if: needs.plan.outputs.action != ''
    uses: ./.github/workflows/checks.yml

  version-pr:
    needs: [plan, checks]
    if: needs.plan.outputs.action == 'prepare'
    uses: StarbreakersNet/release-workflows/.github/workflows/version-pr.yml@v1.1.0
    with:
      version: ${{ needs.plan.outputs.version }}
    permissions:
      contents: write
      issues: write
      pull-requests: write
      statuses: write
```

#### `.github/workflows/main.yml` of a site

```yaml
name: main
run-name: "${{ contains(join(github.event.commits.*.message, ' '), 'chore(release): version ') && 'Release' || '' }}"

on:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  arrived:
    uses: StarbreakersNet/release-workflows/.github/workflows/merged.yml@v1.1.0
    permissions:
      actions: read
      contents: read
      pull-requests: read

  checks:
    needs: arrived
    if: needs.arrived.outputs.action != 'publish'
    uses: ./.github/workflows/checks.yml

  publish:
    needs: arrived
    if: needs.arrived.outputs.action == 'publish'
    uses: StarbreakersNet/release-workflows/.github/workflows/publish.yml@v1.1.0
    with:
      version: ${{ needs.arrived.outputs.version }}
      commit: ${{ needs.arrived.outputs.commit }}
    permissions:
      actions: read
      contents: write
```

In the version PR, only the changelogs can be edited without a risk. Any other change is published too: wait for the checks of the PR before merging it.

## What the app has to do

Publishing is not enough: the app looks for its updates itself, and that code is in the project. In Miroar, the [`update` crate](https://github.com/StarbreakersNet/miroar/tree/main/update) does it and [`changelog.ts`](https://github.com/StarbreakersNet/miroar/blob/main/app/src/utils/changelog.ts) reads the notes: use them as a model.

An app that reads `releases/latest` from the GitHub API gets the stables and never sees a beta or an alpha, which are published as pre-releases. That is enough to start with. To offer the channels, it must:

- **Read the list of releases** (`GET /repos/{owner}/{repo}/releases`), and keep the highest version that its channel accepts: only stables on stable, stables and betas on beta, everything on alpha.
- **Compare whole versions**, suffix included, in [SemVer](https://semver.org/) order: `0.12.0-alpha.1` < `0.12.0-beta.1` < `0.12.0-beta.2` < `0.12.0`. Ignoring the suffix leaves people on `0.12.0-beta.2` when `0.12.0` comes out.
- **Let the person choose the channel**, stable by default, and decide what leaving a beta does: wait for the next stable, or go back to the current one.

In every case:

- **Check `SHA256SUMS`** before installing: one `<sha256>  <file>` line per published file.
- **Show the notes from the body of the release**, not from the changelog inside the app: they may have been edited in the version PR, after the build. The French ones are between `<summary>Français</summary>` and `</details>`.

## Day to day

- **Every PR that the user can notice** adds its line under `## [Unreleased]`, in each language. Tooling and CI changes are not listed.
- **No PR touches the version.**
- `Unreleased` is the difference with the latest stable: a PR that changes something only published in beta edits its line, or deletes it, and a bug that only existed in a beta has none.
- **An urgent fix**, while `main` holds changes that are not ready: start a `fix/…` branch from the latest stable tag, with the fix and its changelog lines, open its PR, then run `release` on this branch with the `stable` channel. The version commit joins this PR, whose merge publishes the fix without the rest of `main`. If it conflicts in the changelogs, keep both: the lines of `main` under `Unreleased`, then the new dated section.

## When something goes wrong

| What happens | What to do |
|---|---|
| The checks or the build fail in `release` | Nothing is published and no PR is opened. Fix, then run `release` again: the number is still free |
| "the version PR could not be opened" | Step 1, first setting, then "Re-run failed jobs" |
| "Resource not accessible by integration (HTTP 403)" before the version PR is opened, or on a beta or an alpha | A PR that changes `.github/workflows` was merged during the run. Run `release` again: "Re-run failed jobs" would fail the same way |
| The same error after the merge of the version PR | Same cause, and the branch of the version PR is gone. Click **Restore branch** on this PR, then "Re-run failed jobs" |
| Publishing fails after the merge | Open the run (Actions > main, named "Release") and choose "Re-run failed jobs": same files, same number. If the code has to be fixed, merge the fix and run `release` again: the new version PR takes the same number and all its notes |
| A published beta is bad | Delete its release and **keep its tag**, so that its number is never used again. Then publish the next one |
| The version PR is out of date | Run `release` again: a new PR replaces it |
| The version is no longer wanted | Close its PR: nothing is published |
| "no stable tag to count from" | Step 7 |
| "App.zip is in no artifact of the build" | The name in `release.json` is not the one that `build.yml` uploads |

## Development

The workflows are thin: what they decide is in `src/`, without any dependency, and `node --test` checks it. In these workflows, `$/setup` is the action of this repository at the commit being run, so the scripts always match the workflow that calls them.

To publish a version: merge, then create a GitHub release with a new `vX.Y.Z` tag on `main`. A published tag never moves: the projects rely on it (Settings > General > Releases > **Enable release immutability** enforces it). A change that asks a project to edit its files is a major version.
