<h1 align="center">o1-code</h1>

<p align="center">
  An AI coding agent for your terminal.<br>
  Any model provider, given by its URL.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@organizaone/o1-code"><img alt="npm version" src="https://img.shields.io/npm/v/@organizaone/o1-code"></a>
  <a href="https://nodejs.org/"><img alt="Node.js" src="https://img.shields.io/node/v/@organizaone/o1-code"></a>
  <a href="https://github.com/organizaone/o1-code/releases"><img alt="Release" src="https://img.shields.io/github/v/release/organizaone/o1-code"></a>
</p>

o1-code reads your project, edits files, runs commands and works through multi-step tasks according
to your selected approval mode. It talks to the model provider you choose: a built-in preset, a model
running on your machine, or any OpenAI-compatible or Anthropic endpoint by its base URL.

This repository hosts the releases, the installers, the [documentation](./docs/README.md), the
changelog and the place to report problems and discuss ideas. The source code is not published
here.

## Install

macOS and Linux:

```bash
curl -fsSL https://github.com/organizaone/o1-code/releases/latest/download/install.sh | bash
```

Windows (PowerShell):

```powershell
irm https://github.com/organizaone/o1-code/releases/latest/download/install.ps1 | iex
```

The installer brings its own Node.js runtime and installs for your user only: nothing to install
first, no administrator rights and no compiler. It runs on macOS (Apple silicon and Intel), Linux
x64 and arm64 with glibc 2.28 or later, and 64-bit Windows; open a new terminal afterwards. Update
with `o1-code update`; `/doctor rollback` goes back to the previous version.

For a window instead of a terminal, on Windows, install the
[desktop app](./docs/users/features/desktop-app.md).

With [Node.js](https://nodejs.org/) 22 or later you can install from npm instead, which also covers
Alpine and Windows on ARM:

```bash
npm install -g @organizaone/o1-code@latest
```

To try it without installing, run `npx @organizaone/o1-code@latest`. Every release on the
[releases page](https://github.com/organizaone/o1-code/releases) lists its archives with their
SHA-256 checksums in `SHA256SUMS`, and the npm package is published from this repository with
[provenance](https://docs.npmjs.com/generating-provenance-statements).
[Installation](./docs/users/installation.md) has the installer's options (a pinned version,
another directory, leaving `PATH` alone) and how to [uninstall](./docs/users/installation.md#uninstall).

## Get started

```bash
cd your-project
o1-code
```

On first launch you choose how to connect to a model; run `/auth` at any time to change it:

- **OrganizaOne**: sign in with your account, or use a key from the OrganizaOne console.
- **API key** for a built-in provider: Alibaba Cloud, Anthropic, DeepSeek, Google Gemini, Kimi
  (Moonshot), MiniMax, ModelScope, OpenAI, xAI and Z.AI.
- **Local** models on this machine: Ollama and LM Studio are detected on their ports; any other
  local server is given by its port or URL. No key needed.
- **Custom**: any OpenAI-compatible, Anthropic or Gemini endpoint, by base URL, key and model list.
  Use it for a proxy, a gateway, or a provider without a preset.

A key entered in `/auth` is saved encrypted in `~/.o1-code/credentials/`, never in settings. Run
`/doctor` to check the connection and the environment.

Then describe what you want in plain language:

```text
explain the structure of this project
add input validation to the signup form and write a test for it
```

o1-code shows edits and commands that require approval before running them. Press `Shift+Tab` (`Tab` on Windows) to
change the approval mode, `/help` to list the commands, `?` for the shortcuts. The
[Quickstart](./docs/users/quickstart.md) walks through a first session.

## Configure providers in settings

To keep several models at hand and switch between them with `/model`, declare them in
`~/.o1-code/settings.json` (or `.o1-code/settings.json` in a project). Each model names the
environment variable that holds its key:

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "deepseek-chat",
        "name": "DeepSeek Chat",
        "baseUrl": "https://api.deepseek.com/v1",
        "envKey": "DEEPSEEK_API_KEY"
      }
    ],
    "anthropic": [
      {
        "id": "claude-sonnet-5-5",
        "name": "Claude Sonnet 5.5",
        "baseUrl": "https://api.anthropic.com",
        "envKey": "ANTHROPIC_API_KEY"
      }
    ]
  },
  "security": { "auth": { "selectedType": "openai" } },
  "model": { "name": "deepseek-chat" }
}
```

The key under `modelProviders` is the protocol: `openai` for any OpenAI-compatible endpoint
(OpenAI, Azure OpenAI, vLLM, Ollama and other local servers), `anthropic` and `gemini`.
[Authentication](./docs/users/configuration/auth.md) and
[Model providers](./docs/users/configuration/model-providers.md) cover every field, the
environment variables, reasoning settings and local models; [Settings](./docs/users/configuration/settings.md)
lists every other option.

## Everyday commands

| Command                     | What it does                                                    |
| --------------------------- | --------------------------------------------------------------- |
| `/help`                     | List the commands.                                              |
| `/auth`, `/model`           | Change the provider, or the model of this session.              |
| `/approval-mode`, `/plan`   | Choose what runs without asking, or plan before changing files. |
| `/init`                     | Write an `AGENTS.md` with instructions for this project.        |
| `/memory`, `/remember`      | Manage what o1-code remembers between sessions.                 |
| `/resume`, `/rewind`        | Go back to an earlier conversation, or an earlier turn.         |
| `/compress`, `/context`     | Summarize the history to save tokens; show what fills it.       |
| `/diff`, `/restore`         | Review the changes; revert files to a checkpoint.               |
| `/review`                   | Review a change or a pull request with several agents.          |
| `/mcp`, `/skills`, `/hooks` | Manage MCP servers, skills and hooks.                           |
| `/doctor`                   | Check the configuration and the environment.                    |
| `@path`                     | Add a file or a folder to the prompt.                           |
| `!command`                  | Run a shell command without leaving the session.                |

Outside a session, `o1-code -p "..."` runs one prompt and prints the answer, for scripts and CI
([headless mode](./docs/users/features/headless.md)), and `o1-code serve` starts the daemon with
the browser Web Shell. [Commands](./docs/users/features/commands.md) and
[keyboard shortcuts](./docs/users/reference/keyboard-shortcuts.md) have the full lists.

## What you get

- **Any provider by URL.** Built-in presets, local servers or your own endpoint, switched at
  runtime with `/model`.
- **A full agent toolset.** File reads and edits, shell, search, web fetch and
  [MCP servers](./docs/users/features/mcp.md).
- **Control over what runs.** [Approval modes](./docs/users/features/approval-mode.md) from
  plan-only to fully autonomous, [trusted folders](./docs/users/features/approval-mode.md#trusted-folders)
  and an optional sandbox.
- **Extensible.** [Skills](./docs/users/features/skills.md), hooks, subagents, custom commands,
  output styles, themes and extensions.
- **Memory and context.** `AGENTS.md` project instructions, automatic
  [memory](./docs/users/features/memory.md), session resume and compaction.
- **In your editor.** [VS Code](./docs/users/integration-vscode.md),
  [Zed](./docs/users/integration-zed.md) and [JetBrains IDEs](./docs/users/integration-jetbrains.md).
- **Localized.** English and Brazilian Portuguese reviewed by hand, plus other locales.

Your prompts and code go only to the provider you configure. o1-code sends OrganizaOne anonymous
usage metrics and crash reports, never prompts, code or paths; `DO_NOT_TRACK=1` turns both off. See
[Terms of service and privacy](./docs/users/support/tos-privacy.md).

## Documentation and help

- [Documentation](./docs/README.md): setup, providers, configuration and everyday use.
- [Troubleshooting](./docs/users/support/troubleshooting.md): common errors and what to check.
- [What changed](./changelog.md) in each version.
- [Discussions](https://github.com/organizaone/o1-code/discussions): questions, ideas and feature
  proposals.
- [Issues](https://github.com/organizaone/o1-code/issues/new/choose): something that does not work
  as documented. Include the output of `o1-code --version` and what you ran.
- Security issues go privately through [SECURITY.md](./SECURITY.md), never in a public issue.

## License

o1-code is distributed under the O1-Code License, a proprietary license owned by S R R CHAGAS
CONSULTORIA LTDA (OrganizaOne): you may install, run and redistribute it unmodified, free of charge,
for personal or commercial work; see [LICENSE.md](./LICENSE.md). Versions 0.44.0 and earlier remain
under the GNU GPL version 3. [NOTICE](./NOTICE) holds the notices of the third-party components it
includes.
