# release-workflows

How the StarbreakersNet apps publish their versions: the number, the notes in English and French, the version PR and the GitHub release. Each project keeps its own checks and its own build, and calls these workflows at a version it chooses.

## How a version comes out

Someone runs `release` in the project (Actions tab → release → Run workflow) and picks a **channel** and a **type**. Nobody writes a number.

| Channel | Published from | Number | What happens |
|---|---|---|---|
| **beta** | `main` | `0.12.0-beta.2` | Checked, built, published at once |
| **alpha** | the branch to try | `0.12.0-alpha.1` | Same |
| **stable** | `main`, or a `fix/…` branch started from the latest stable tag | `0.12.0` | Checked, built, then a version PR is opened. **Merging it publishes the files already built, closing it publishes nothing** |

- **The number** counts from the latest stable tag. The largest type (`patch`, `minor`, `major`) of a cycle wins: after `0.11.1-beta.1`, a minor beta is `0.12.0-beta.1`.
- **The notes** are the lines that each PR adds under `## [Unreleased]` in the changelogs, which describe the difference with the latest stable. They can be edited in the version PR without building again; any other change there builds again at the merge.
- **The version PR publishes what it contains**, not `main` at the time of the merge. Running `release` again replaces it. A changelog line merged in between goes back under `Unreleased` at the next release.

## Using it in a project

The project needs, in **Settings**:

- Actions > General: **Allow GitHub Actions to create and approve pull requests**;
- General > Pull Requests: **merge commits**. The version commit is not found after a squash or a rebase.

Its tags are bare numbers (`0.12.0`, no `v`), and at least one stable tag exists.

### Settings: `.github/release.json`

```json
{
  "files": ["App-Windows.zip", "App-macOS.zip"]
}
```

| Setting | What it is | Default |
|---|---|---|
| `files` | The files to publish, found by name in the artifacts of the build. `SHA256SUMS` is added | required |
| `changelogs` | One changelog per language (`en`, `fr`). The first one is shown on the release, the others are folded below | `{ "en": "CHANGELOG.md", "fr": "CHANGELOG.fr.md" }` |
| `versionFiles` | The files that carry the number, the `Cargo.toml` with `[workspace.package]` first | `["Cargo.toml", "Cargo.lock"]` |

Changelogs follow [Keep a Changelog](https://keepachangelog.com/). A translation may start at any version: the older ones are not compared.

### `.github/workflows/release.yml`

The file must have this name: the merge only publishes files built by it.

```yaml
name: release

on:
  workflow_dispatch:
    inputs:
      channel:
        type: choice
        options: [beta, stable, alpha]
        default: beta
      type:
        description: Type of the changes since the latest stable
        type: choice
        options: [patch, minor, major]
        default: patch
      dry_run:
        description: Shows the number, the notes and what was merged, publishes nothing
        type: boolean
        default: false

permissions:
  contents: read

concurrency:
  group: release

jobs:
  plan:
    uses: StarbreakersNet/release-workflows/.github/workflows/plan.yml@v1.0.0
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
    uses: StarbreakersNet/release-workflows/.github/workflows/publish.yml@v1.0.0
    with:
      version: ${{ needs.plan.outputs.version }}
      commit: ${{ github.sha }}
    permissions:
      actions: read
      contents: write

  version-pr:
    needs: [plan, build]
    if: needs.plan.outputs.action == 'prepare'
    uses: StarbreakersNet/release-workflows/.github/workflows/version-pr.yml@v1.0.0
    with:
      version: ${{ needs.plan.outputs.version }}
    permissions:
      contents: write
      issues: write
      pull-requests: write
      statuses: write
```

### `.github/workflows/main.yml`

Every push on `main`: publishes after the merge of a version PR, runs the checks otherwise. Keep the `run-name`, which tells one from the other, and no `concurrency` group, which could cancel a publication.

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
    uses: StarbreakersNet/release-workflows/.github/workflows/merged.yml@v1.0.0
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
    uses: StarbreakersNet/release-workflows/.github/workflows/publish.yml@v1.0.0
    with:
      version: ${{ needs.arrived.outputs.version }}
      commit: ${{ needs.arrived.outputs.commit }}
      build_run: ${{ needs.arrived.outputs.build_run }}
      build_name: ${{ needs.arrived.outputs.build_name }}
    permissions:
      actions: read
      contents: write
```

`arrived` also gives `checked`, the last commit whose checks passed, for a project whose checks can look only at what changed since.

### The build and the checks

`build.yml` takes two inputs, `ref` (the commit to build, empty by default) and `has_release_plan` (`false` by default), and each job that builds starts with:

```yaml
      - uses: actions/checkout@v7
        with:
          ref: ${{ inputs.ref }}
      - if: inputs.has_release_plan
        uses: StarbreakersNet/release-workflows/apply@v1.0.0
```

`apply` writes the number and the notes in the project before it is built. The signature stays in the project's build, with its secrets: these workflows never receive any.

`checks.yml` refuses a changelog line missing in one language:

```yaml
      - uses: actions/checkout@v7
      - uses: StarbreakersNet/release-workflows/check-changelog@v1.0.0
```

### Updates

A project stays on its version until a PR changes it. With this `.github/dependabot.yml`, GitHub opens that PR by itself, for every reference at once:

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

## Development

The workflows are thin: what they decide is in `src/`, without any dependency, and `node --test` checks it. In these workflows, `$/setup` is the action of this repository at the commit being run, so the scripts always match the workflow that calls them.

To publish a version: merge, then create a GitHub release with a new `vX.Y.Z` tag on `main`. A published tag never moves: the projects rely on it (Settings > General > Releases > **Enable release immutability** enforces it). A change that asks a project to edit its files is a major version.
