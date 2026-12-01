# Roadmap

What is in the tree and its state, the risks, and what is out of scope. Delivered work is in
[`CHANGELOG.md`](./CHANGELOG.md); the rules are in [`AGENTS.md`](./AGENTS.md).

The backlog (what comes next, unscheduled ideas, upstream candidates and known gaps, with their
states) lives in O1 Lists, in the maintainer's `O1-Code` list, not in this file.

## Packages

All under `@organizaone/o1-code-*`, versioned together with the CLI.

| Package                                 | What it is                                                               | Status              |
| --------------------------------------- | ------------------------------------------------------------------------ | ------------------- |
| `packages/cli` (`@organizaone/o1-code`) | The `o1-code` binary, TUI, commands, `serve` daemon                      | **active**          |
| `packages/core`                         | Agent loop, tools, providers, extensions, hooks, skills, MCP             | **active**          |
| `packages/acp-bridge`                   | Agent Client Protocol core (editors)                                     | dependency          |
| `packages/web-shell`                    | Web interface for `o1-code serve`                                        | **active**          |
| `packages/web-templates`                | Embedded web templates (includes the HTML export)                        | dependency          |
| `packages/sdk-typescript`               | TypeScript SDK for programmatic use of the CLI                           | dependency          |
| `packages/node-repl`                    | MCP server with a persistent Node REPL                                   | dependency          |
| `packages/audio-capture`                | Native microphone capture (optional)                                     | optional dependency |
| `packages/vscode-ide-companion`         | VS Code extension (publisher `organizaone`)                              | to evaluate         |
| `packages/zed-extension`                | Zed editor extension                                                     | to evaluate         |
| `integrations/external-context`         | External context extension, reference for "extend without touching core" | to evaluate         |
| `integrations/external-context-mem0`    | Mem0-compatible variant                                                  | to evaluate         |

The container sandbox (`packages/cli/src/config/sandboxConfig.ts`) stays available and off by
default. The release workflow publishes the npm package and GitHub release only.

## Risks

| Risk                                                              | Probability | Impact | Mitigation                                                                                                                                                                                               |
| ----------------------------------------------------------------- | ----------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `patches/ink+7.0.3.patch` conflicts with an Ink upgrade           | medium      | medium | upgrade Ink deliberately, with the patch reviewed in the same change                                                                                                                                     |
| Node requirement rises                                            | medium      | medium | track `engines`; document the supported version; install Node per user (nvm, fnm)                                                                                                                        |
| Heavy build and test (3–4 GB heap, large monorepo) on one machine | medium      | medium | scoped tests; `--cli-only`; hosted CI for the full suites; one heavy job at a time                                                                                                                       |
| Windows: long paths, CRLF, shell scripts                          | high        | low    | `core.longpaths`, `.gitattributes`, scripts in Node                                                                                                                                                      |
| npm supply chain attacks                                          | medium      | high   | `minimumReleaseAge` cooldown, frozen lockfile, hash-pinned actions                                                                                                                                       |
| A third-party name appears as product identity                    | low         | high   | `node scripts/o1/brand-lint.mjs` as a gate; docs and README review before publishing                                                                                                                     |
| Telemetry to a third party appears in some path                   | low         | high   | product telemetry goes only to the OrganizaOne intake, with a fixed list of fields and documented switches; OpenTelemetry is opt-in and uses the configured collector; review every new network endpoint |
| Single maintainer                                                 | medium      | high   | small, scoped changes; CI gates on every pull request; this file and the changelog kept current                                                                                                          |

## Repository governance

- `main` is protected: no direct push, not even for admins; linear history; no force push or
  deletion.
- Changes come in through a pull request, using `.github/pull_request_template.md`, with
  conversations resolved before merge; no mandatory approving review, because there is a single
  maintainer.
- Two workflows: `.github/workflows/o1-ci.yml` (the fast checks, `Fast gates`, on every pull
  request to `main`, mandatory; the full suites on demand) and `release.yml` (a `vX.Y.Z` tag
  publishes to npm). Both run on GitHub-hosted runners; a fork pull request runs the same checks
  once the maintainer approves its workflow run. A few tests are skipped because they assert on
  review workflows this repository does not run.
- Upstream base: the tree last matched the upstream project's `main` in the middle of its 0.24.5
  cycle (2026-09-23). Upstream is a source of bug reports and ideas, never a merge target: a fix
  found there is read in this code first and reimplemented with its own test, and a feature gets
  an evaluation card (`CONTRIBUTING.md`). The releases up to 0.27.3 (2026-11-13) were surveyed on
  2026-11-14; the next survey starts from there.

## Out of scope

Not in the tree; they do not come back without a maintainer decision (`AGENTS.md`, rule 4):

- a desktop app and a mobile shell (remote sessions, `/rc`, are not one: the terminal stays the
  only executor and the OrganizaOne gateway mirrors it to the account page in a browser);
- a browser extension, a browser tool and its CDP tunnel;
- computer use and a native driver for it;
- messaging channels;
- Java and Python SDKs;
- a GitHub Action integration;
- a second terminal renderer: Ink is the only one;
- a second project context file: `AGENTS.md` is the only one (`context.fileName` renames it);
- signing in with a consumer subscription of any model vendor.
