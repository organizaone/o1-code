# Troubleshooting

Solutions to common problems. Start with `/doctor`, which checks the installation, the
connection to the provider and the environment.

## Authentication and connection

- **`401 Unauthorized` or `Invalid API key` right after connecting a provider**
  - **Cause:** the API key is wrong or expired, or it belongs to a different endpoint than the
    base URL you configured.
  - **Solution:** run `/auth` again and enter the key, or check the environment variable named
    by `envKey` in your `modelProviders` entry. Make sure the base URL is the one of the
    provider that issued the key.

- **`UNABLE_TO_GET_ISSUER_CERT_LOCALLY`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE` or
  `unable to get local issuer certificate`**
  - **Cause:** a corporate network that inspects TLS traffic and needs its own root certificate
    to be trusted.
  - **Solution:** set `NODE_EXTRA_CA_CERTS` to the absolute path of your corporate root CA
    certificate: `export NODE_EXTRA_CA_CERTS=/path/to/your/corporate-ca.crt`.

- **`Connection error. (cause: fetch failed)` against a self-hosted endpoint**
  - **Cause:** the server's TLS certificate is self-signed.
  - **Solution:** trust the certificate with `NODE_EXTRA_CA_CERTS`, as above. In a private
    network you fully trust, you can skip the verification with `--insecure` (or
    `O1CODE_TLS_INSECURE=1`), for example
    `o1-code --insecure --openai-base-url https://192.168.1.10:8080`. This removes the
    protection against someone intercepting the connection.

- **The interface does not appear after an authentication failure**
  - **Solution:** remove `security.auth.selectedType` from `~/.o1-code/settings.json` (or from
    the project's `.o1-code/settings.json`) and start O1-Code again; it asks you to connect.

## Installation and updates

- **How do I update?** O1-Code checks for a new version at startup and offers to update when
  the session is idle. Run `/update` in a session, or `o1-code update` in the shell, to update
  now. Set `general.enableAutoUpdate` to `false` to turn the automatic check off.

- **`o1-code`: command not found**
  - Installed with the installer: open a new terminal and check that the launcher's directory
    is in your `PATH` (`~/.local/bin` on macOS and Linux, `%LOCALAPPDATA%\o1-code\bin` on
    Windows). Running the installer again repairs it; see [Installation](../installation.md).
  - Installed with npm: check that npm's global binary directory (`npm prefix -g`, plus `/bin`
    on macOS and Linux) is in your `PATH`, and restart your terminal.

- **`MODULE_NOT_FOUND` or import errors, or an update that left the old version running**
  - **Solution:** run the installer again, or reinstall the npm package with
    `npm install -g @organizaone/o1-code@latest`. If you use a Node version manager, make sure
    the `o1-code` found first in your `PATH` is the installation you updated. With the
    installer, `/doctor rollback` goes back to the previous version.

## Frequently asked questions

- **Where are the settings stored?** In `~/.o1-code/settings.json` for you and
  `.o1-code/settings.json` for a project. See [Settings](../configuration/settings.md).

- **Why are there no cached token counts in `/stats`?** They appear only when the provider
  supports prompt caching and cached tokens were used.

- **A customization seems to break O1-Code. How do I isolate it?** Start with
  `o1-code --safe-mode` (or `O1CODE_SAFE_MODE=true`), which turns off context files, hooks,
  extensions, skills, MCP servers and custom subagents for that session. If the problem goes
  away, turn your customizations back on one at a time.

- **`DEBUG=true` in the project's `.env` has no effect.** `DEBUG` and `DEBUG_MODE` are ignored
  in a project `.env` file. Put them in `.o1-code/.env` instead.

- **O1-Code does not start in interactive mode.** It runs without the interface when `CI`,
  `CONTINUOUS_INTEGRATION` or a variable starting with `CI_` is set. Unset it for the command,
  for example `env -u CI_TOKEN o1-code`.

## Terminal and display

- **Lines appear duplicated or out of place while an answer streams.** Set
  `ui.incrementalRendering` to `false` in `settings.json`, or start one session with
  `O1CODE_INCREMENTAL_RENDERING=0` to confirm that it helps.

- **Symbols render incorrectly on Windows.** Set `ui.glyphs` to `"compat"` in your user
  settings and restart.

- **Right-click does nothing, links do not open, or text cannot be selected.** O1-Code handles
  the mouse itself by default: a click opens a link, and a right-click opens its own menu. To
  give the mouse back to the terminal, set `ui.mouseTracking` to `false` and restart; scroll
  the conversation with `Shift+↑/↓` and `PgUp/PgDn` from then on.

- **The agent uses the wrong shell on Windows.** Open `/settings`, find **Agent Shell**, choose
  the shell and restart. By default O1-Code uses Git Bash when it is installed, then Command
  Prompt.

## Tools

- **`EADDRINUSE` when an MCP server starts.** Another process is using the server's port. Stop
  it, or configure the server to use another port.

- **"Operation not permitted" or "Permission denied".** With the sandbox on, an operation
  outside the project directory may be blocked. Allow it in your sandbox configuration, or run
  that task without the sandbox.

- **A shell command fails.** Check that the same command works in your own shell first.

## Editor companion not connecting

- Make sure VS Code has a single workspace folder open.
- Restart the integrated terminal after installing the extension.
- Reinstall the companion with `/ide install`, and check its state with `/ide status`.

## Exit codes

| Exit code | Meaning                                                   |
| --------- | --------------------------------------------------------- |
| 41        | Authentication failed                                     |
| 42        | Invalid or missing input (headless mode)                  |
| 44        | The sandbox could not start                               |
| 52        | A `settings.json` file is invalid                         |
| 53        | The turn limit of the session was reached (headless mode) |
| 55        | A time or tool-call limit was reached (headless mode)     |

## Report a problem

If your problem is not covered here, search the
[issue tracker](https://github.com/organizaone/o1-code/issues). If there is no similar issue,
open one with a description of the problem, the steps to reproduce it, your operating system
and the output of `o1-code --version`. Remove keys and private information from logs and
screenshots.
