# Settings

O1-Code is configured with settings files, environment variables and command-line arguments. This
page lists the settings most people need. Provider setup and API keys are in
[Authentication](./auth.md) and [Model Providers](./model-providers.md).

The quickest way to change a setting is `/settings` inside a session, which edits the file for
you.

## Where settings live

| File             | Location                                                                                                                    | Applies to                                    |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| User settings    | `~/.o1-code/settings.json`                                                                                                  | All your sessions                             |
| Project settings | `.o1-code/settings.json` in the project root                                                                                | Sessions started in that project              |
| System settings  | `/etc/o1-code/settings.json`, `C:\ProgramData\o1-code\settings.json` or `/Library/Application Support/O1Code/settings.json` | Every user on the machine; overrides the rest |
| System defaults  | `system-defaults.json` in the same directory as the system settings                                                         | Every user on the machine; lowest precedence  |

From lowest to highest precedence: built-in defaults, system defaults, user settings, project
settings, system settings, environment variables, command-line arguments.

A string value can read an environment variable with `$VAR_NAME` or `${VAR_NAME}`.

## Common settings

### General

| Setting                      | Type    | Description                                                                          | Default  |
| ---------------------------- | ------- | ------------------------------------------------------------------------------------ | -------- |
| `general.language`           | string  | Interface language: `"auto"` or a language code such as `"pt-BR"`                    | `"auto"` |
| `general.outputLanguage`     | string  | Language the model answers in: `"auto"` or a language name                           | `"auto"` |
| `general.preferredEditor`    | string  | Editor used to open files                                                            | unset    |
| `general.vimMode`            | boolean | Vim keybindings in the prompt                                                        | `false`  |
| `general.enableAutoUpdate`   | boolean | Check for updates at startup and prepare them in the background                      | `true`   |
| `general.outputStyle`        | string  | How answers are written: `Concise`, `Proactive`, `Explanatory`, `Learning` or custom | unset    |
| `general.terminalBell`       | boolean | Ring the terminal bell when a response completes or needs approval                   | `true`   |
| `general.preventSystemSleep` | boolean | Keep the machine awake while the model is working                                    | `true`   |
| `general.chatRecording`      | boolean | Save conversations to disk; `--continue` and `--resume` need it                      | `true`   |
| `general.cleanupPeriodDays`  | number  | Days to keep session backups and debug logs                                          | `30`     |
| `general.gitCoAuthor.commit` | boolean | Add a co-author trailer to commits the agent makes                                   | `true`   |
| `general.gitCoAuthor.pr`     | boolean | Add an attribution line to pull requests the agent opens                             | `true`   |
| `general.showSessionRecap`   | boolean | Show a one-line recap when you return to the terminal                                | `false`  |

### Interface

| Setting                                 | Type    | Description                                                    | Default    |
| --------------------------------------- | ------- | -------------------------------------------------------------- | ---------- |
| `ui.theme`                              | string  | Color theme; pick one with `/theme`                            | `"auto"`   |
| `ui.customThemes`                       | object  | Your own theme definitions                                     | `{}`       |
| `ui.statusLine`                         | object  | Custom status line; set it up with `/statusline`               | unset      |
| `ui.hideTips`                           | boolean | Hide the tips shown at startup and after responses             | `false`    |
| `ui.showLineNumbers`                    | boolean | Line numbers in code blocks                                    | `true`     |
| `ui.renderMode`                         | string  | Markdown display: `"render"` or `"raw"`                        | `"render"` |
| `ui.showToolCallDetails`                | boolean | Show tool arguments and results inline                         | `true`     |
| `ui.shellOutputMaxLines`                | number  | Shell output lines shown inline; `0` shows everything          | `5`        |
| `ui.enableFollowupSuggestions`          | boolean | Suggest what to type next after a response                     | `true`     |
| `ui.showSessionSummary`                 | boolean | Show session statistics when you quit                          | `true`     |
| `ui.showStatusInTitle`                  | boolean | Show the session name and status in the terminal title         | `true`     |
| `ui.useTerminalBuffer`                  | boolean | Scroll the conversation inside O1-Code instead of the terminal | `true`     |
| `ui.mouseTracking`                      | boolean | Mouse selection, clicks and wheel scrolling inside O1-Code     | `true`     |
| `ui.accessibility.screenReader`         | boolean | Screen reader mode                                             | `false`    |
| `ui.accessibility.enableLoadingPhrases` | boolean | Loading phrases while the model works                          | `true`     |

### Model

| Setting                   | Type    | Description                                                                               | Default |
| ------------------------- | ------- | ----------------------------------------------------------------------------------------- | ------- |
| `model.name`              | string  | Model used for conversations; set it with `/model`                                        | unset   |
| `model.reasoningEffort`   | string  | How hard reasoning models think; set it with `/effort`                                    | unset   |
| `model.maxSessionTurns`   | integer | Maximum turns in a session; `-1` is unlimited                                             | `-1`    |
| `model.sessionTokenLimit` | number  | Maximum prompt tokens before the next message is refused; `-1` is unlimited               | unset   |
| `model.generationConfig`  | object  | Request options such as `timeout`, `contextWindowSize`, `samplingParams`, `customHeaders` | unset   |
| `fastModel`               | string  | Smaller model for suggestions and other background calls                                  | `""`    |
| `visionModel`             | string  | Image-capable model used when the main model is text-only                                 | `""`    |
| `modelFallbacks`          | string  | Up to three comma-separated models to try when the main one is over capacity              | `""`    |
| `advisorModel`            | string  | Model used by `/advisor`                                                                  | `""`    |
| `modelProviders`          | object  | Your provider and model catalog; see [Model Providers](./model-providers.md)              | unset   |
| `proxy`                   | string  | Proxy URL for outbound requests                                                           | unset   |

For a model listed in `modelProviders`, put `generationConfig` in that model's entry, not in
`model.generationConfig`.

```json
{
  "model": {
    "generationConfig": {
      "timeout": 60000,
      "contextWindowSize": 128000,
      "samplingParams": { "temperature": 0.2, "max_tokens": 1024 }
    }
  }
}
```

### Context and files

| Setting                                           | Type            | Description                                                           | Default     |
| ------------------------------------------------- | --------------- | --------------------------------------------------------------------- | ----------- |
| `context.fileName`                                | string or array | Name of the project instructions file                                 | `AGENTS.md` |
| `context.includeDirectories`                      | array           | Extra directories to include in the workspace                         | `[]`        |
| `context.autoCompactThreshold`                    | number          | Fraction of the context window at which the conversation is compacted | `0.85`      |
| `context.fileFiltering.respectGitIgnore`          | boolean         | Skip files ignored by `.gitignore`                                    | `true`      |
| `context.fileFiltering.respectO1CodeIgnore`       | boolean         | Skip files ignored by `.o1-codeignore`                                | `true`      |
| `context.fileFiltering.enableRecursiveFileSearch` | boolean         | Search the whole tree when completing `@` paths                       | `true`      |
| `context.fileFiltering.enableFuzzySearch`         | boolean         | Fuzzy matching for file search; turn off in very large projects       | `true`      |

#### Ignoring files

Create a `.o1-codeignore` file in the project root to hide files from the agent's read and
search tools. It follows `.gitignore` conventions: `#` starts a comment, `*`, `?` and `[]` are
globs, a trailing `/` matches directories only, a leading `/` anchors to the file's directory
and `!` negates a pattern.

```
# .o1-codeignore
/archive/
*.pem
apikeys.txt
```

Restart the session after changing the file.

### Tools and permissions

| Setting                             | Type              | Description                                                                                             | Default |
| ----------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------- | ------- |
| `tools.approvalMode`                | string            | Default [approval mode](../features/approval-mode.md): `plan`, `default`, `auto-edit`, `auto` or `yolo` | `auto`  |
| `tools.sandbox`                     | boolean or string | Run tools in a sandbox: `true`, `docker`, `podman` or a command                                         | unset   |
| `tools.shell.type`                  | string            | Shell the agent uses on Windows: `auto`, `git-bash`, `powershell`, `cmd`                                | `auto`  |
| `tools.shell.defaultTimeoutMs`      | number            | Default timeout for shell commands                                                                      | unset   |
| `tools.disabled`                    | array             | Tools the model never sees                                                                              | unset   |
| `tools.truncateToolOutputThreshold` | number            | Characters of tool output kept before truncating                                                        | `25000` |
| `permissions.allow`                 | array             | Tool calls approved without asking                                                                      | unset   |
| `permissions.ask`                   | array             | Tool calls that always ask                                                                              | unset   |
| `permissions.deny`                  | array             | Tool calls that are blocked                                                                             | unset   |
| `security.folderTrust.enabled`      | boolean           | Ask before trusting a project folder                                                                    | `false` |

The first matching rule wins, in the order `deny`, `ask`, `allow`. A rule is a tool name,
optionally with a specifier:

| Rule                          | Meaning                                             |
| ----------------------------- | --------------------------------------------------- |
| `"Bash"`                      | All shell commands                                  |
| `"Bash(git *)"`               | Shell commands starting with `git`                  |
| `"Read"`                      | All file reads and searches                         |
| `"Read(./secrets/**)"`        | Reading anything under `./secrets/`                 |
| `"Edit(/src/**/*.ts)"`        | Editing TypeScript files under the project's `src/` |
| `"WebFetch(api.example.com)"` | Fetching from that host and its subdomains          |
| `"mcp__github"`               | All tools of the `github` MCP server                |

In a path, `/` starts at the project root, `./` at the current directory, `~/` at your home
directory and `//` at the filesystem root. `Read`, `Edit` and `WebFetch` rules also apply to
shell commands that do the same thing, such as `cat` or `curl`.

```json
{
  "permissions": {
    "allow": ["Bash(git *)", "Bash(npm run *)"],
    "ask": ["Bash(git push *)"],
    "deny": ["Bash(rm -rf *)", "Read(.env)"]
  }
}
```

Use `/permissions` to manage rules without editing the file.

### Memory, skills and MCP

| Setting                          | Type    | Description                                              | Default |
| -------------------------------- | ------- | -------------------------------------------------------- | ------- |
| `memory.enableManagedAutoMemory` | boolean | Save useful facts from conversations automatically       | `true`  |
| `memory.enableManagedAutoDream`  | boolean | Tidy saved memories in the background                    | `true`  |
| `memory.enableAutoSkill`         | boolean | Suggest reusable skills after tool-heavy sessions        | `false` |
| `skills.disabled`                | array   | Skills that are never offered to the model               | unset   |
| `mcpServers`                     | object  | MCP servers to connect to; see [MCP](../features/mcp.md) | unset   |
| `mcp.allowed` / `mcp.excluded`   | array   | Allowlist and denylist of MCP server names               | unset   |
| `slashCommands.disabled`         | array   | Slash commands to hide and refuse                        | unset   |

### Privacy

| Setting                          | Type    | Description                                          | Default |
| -------------------------------- | ------- | ---------------------------------------------------- | ------- |
| `privacy.usageStatisticsEnabled` | boolean | Send anonymous usage metrics to OrganizaOne          | `true`  |
| `privacy.errorReportsEnabled`    | boolean | Send reports of O1-Code's own crashes to OrganizaOne | `true`  |

## Example `settings.json`

```json
{
  "general": { "vimMode": true, "preferredEditor": "code" },
  "ui": { "theme": "GitHub" },
  "model": { "name": "gpt-4.1" },
  "tools": { "approvalMode": "default" },
  "permissions": { "allow": ["Bash(git *)"] },
  "mcpServers": {
    "docs": { "command": "node", "args": ["mcp_server.js"] }
  }
}
```

## Environment variables

O1-Code loads `.env` files from the project (`.o1-code/.env` is the recommended place) and from
your home directory (`~/.o1-code/.env`, then `~/.env`). A variable already set in your shell is
never overwritten. Provider key variables are
listed in [Authentication](./auth.md).

| Variable                             | Description                                                               |
| ------------------------------------ | ------------------------------------------------------------------------- |
| `O1CODE_HOME`                        | Configuration directory; defaults to `~/.o1-code`                         |
| `O1CODE_SANDBOX`                     | Same as `tools.sandbox`: `true`, `false`, `docker`, `podman` or a command |
| `O1CODE_MAX_OUTPUT_TOKENS`           | Maximum output tokens per response                                        |
| `O1CODE_API_TIMEOUT_MS`              | Request timeout in milliseconds; `0` disables it                          |
| `O1CODE_UNATTENDED_RETRY`            | `true` keeps retrying capacity errors in unattended runs                  |
| `O1CODE_USAGE_STATISTICS_ENABLED`    | `false` turns usage metrics off                                           |
| `O1CODE_ERROR_REPORTS_ENABLED`       | `false` turns error reports off                                           |
| `O1CODE_DISABLE_SHELL_REDACTION`     | `1` stops hiding secrets in command output; ignored in a project's `.env` |
| `O1CODE_DISABLE_COMMIT_SECRET_CHECK` | `1` lets the agent commit a credential; ignored in a project's `.env`     |
| `DO_NOT_TRACK`                       | Any value other than empty or `0` turns both off                          |
| `NO_COLOR`                           | Any value disables color output                                           |
| `DEBUG`                              | `1` enables verbose debug logging                                         |

## Secrets in a commit

Before a `git commit` of the agent runs, O1-Code looks at the lines it would add. If one has a token with a
known format, such as those of GitHub, AWS, npm or Stripe, or a private key, the command does not run. You and
the agent see the file, the line and the last four characters, and the agent takes the value out of the code.
The check runs on your computer, without the model.

If the value is not a secret, such as one made for a test, type `/allow` in the terminal. It shows what was
found, and after you confirm, that value does not stop a commit in this project again. Only a hash of it is kept,
outside the project.

Passwords without a known format are not found. Neither is a commit made inside a script, or one that runs in the
shell sandbox. Commits you make yourself are not checked. To turn it off, start O1-Code with
`O1CODE_DISABLE_COMMIT_SECRET_CHECK=1`.

## Command-line arguments

| Argument                 | Alias | Description                                                           |
| ------------------------ | ----- | --------------------------------------------------------------------- |
| `--model`                | `-m`  | Model for this session                                                |
| `--prompt`               | `-p`  | Run one prompt and exit; see [Headless Mode](../features/headless.md) |
| `--prompt-interactive`   | `-i`  | Start an interactive session with this prompt                         |
| `--continue`, `--resume` |       | Continue the last session, or pick one to resume                      |
| `--approval-mode`        |       | `plan`, `default`, `auto-edit`, `auto` or `yolo`                      |
| `--yolo`                 |       | Approve every tool call                                               |
| `--allowed-tools`        |       | Comma-separated tools approved without asking                         |
| `--sandbox`              | `-s`  | Run tools in a sandbox                                                |
| `--output-format`        | `-o`  | `text`, `json` or `stream-json`                                       |
| `--system-prompt`        |       | Replace the built-in system prompt for this run                       |
| `--append-system-prompt` |       | Add instructions to the system prompt for this run                    |
| `--output-style`         |       | Output style for this run                                             |
| `--include-directories`  |       | Extra directories to include in the workspace                         |
| `--extensions`           | `-e`  | Extensions to load; `none` disables all                               |
| `--disable-mcp-server`   |       | MCP servers to leave out of this run                                  |
| `--proxy`                |       | Proxy URL                                                             |
| `--acp`                  |       | Agent Client Protocol mode, used by editor integrations               |
| `--screen-reader`        |       | Screen reader mode                                                    |
| `--debug`                | `-d`  | Verbose output                                                        |
| `--version`, `--help`    |       | Show the version or the help                                          |

## Sandbox

O1-Code can run shell commands and file changes inside a sandbox. It is off by default; turn it
on with `--sandbox`, `O1CODE_SANDBOX` or `tools.sandbox`. `--yolo` does not turn it on.

Docker and Podman need an image of your own with O1-Code installed: name it in `tools.sandboxImage`,
`O1CODE_SANDBOX_IMAGE` or `--sandbox-image`.

## Usage metrics and error reports

O1-Code sends anonymous usage metrics and reports of its own crashes to OrganizaOne. Both are on by
default and never include prompts, answers, code, file contents or paths.

- `privacy.usageStatisticsEnabled` or `O1CODE_USAGE_STATISTICS_ENABLED=false` turns usage metrics off.
- `privacy.errorReportsEnabled` or `O1CODE_ERROR_REPORTS_ENABLED=false` turns error reports off.
- `DO_NOT_TRACK=1` turns both off.

Neither affects what your model provider receives. What is sent, and when, is listed in the
[Terms of Service and Privacy Notice](../support/tos-privacy.md#usage-metrics-and-error-reports).
