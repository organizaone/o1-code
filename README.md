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

This repository hosts the releases, the installers, the changelog and the place to report problems
and discuss ideas. The source code is not published here.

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
first, no administrator rights and no compiler. Update with `o1-code update`.

With [Node.js](https://nodejs.org/) 22 or later you can install from npm instead:

```bash
npm install -g @organizaone/o1-code@latest
```

To try it without installing, run `npx @organizaone/o1-code@latest`. Every release on the
[releases page](https://github.com/organizaone/o1-code/releases) lists its archives with their
SHA-256 checksums in `SHA256SUMS`, and the npm package is published from this repository with
[provenance](https://docs.npmjs.com/generating-provenance-statements).

## Get started

```bash
cd your-project
o1-code
```

On first launch you choose how to connect to a model; run `/auth` at any time to change it:

- **API key** for a built-in provider: Anthropic, OpenAI, Google Gemini, DeepSeek, xAI, Kimi,
  MiniMax, Z.AI and others. The key is stored in `~/.o1-code/credentials/`, never in settings.
- **Local** models on this machine: Ollama and LM Studio are detected on their ports; any other
  local server is given by its port or URL. No key needed.
- **Custom**: any OpenAI-compatible or Anthropic endpoint, by base URL, key and model list.

Then describe what you want in plain language. o1-code shows edits and commands that require
approval before running them; press `Shift+Tab` to change the approval mode, `/help` to list the
commands, `?` for the shortcuts.

## Documentation and help

- [Documentation](https://github.com/organizaone/o1-code/tree/main/docs): setup, providers,
  configuration and every feature.
- [What changed](./changelog.md) in each version.
- [Discussions](https://github.com/organizaone/o1-code/discussions): questions, ideas and feature
  proposals.
- [Issues](https://github.com/organizaone/o1-code/issues/new/choose): something that does not work
  as documented.
- Security issues go privately through [SECURITY.md](./SECURITY.md), never in a public issue.

## License

o1-code is distributed under the O1-Code License, a proprietary license owned by S R R CHAGAS
CONSULTORIA LTDA (OrganizaOne): you may install, run and redistribute it unmodified, free of charge,
for personal or commercial work; see [LICENSE.md](./LICENSE.md). Versions 0.44.0 and earlier remain
under the GNU GPL version 3. [NOTICE](./NOTICE) holds the notices of the third-party components it
includes.
