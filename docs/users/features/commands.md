# Commands

O1-Code has three kinds of commands, told apart by their prefix:

| Prefix | What it does                                 | Example                     |
| ------ | -------------------------------------------- | --------------------------- |
| `/`    | Controls O1-Code itself                      | `/model`, `/help`           |
| `@`    | Adds a file or directory to the conversation | `@src/main.py explain this` |
| `!`    | Runs a shell command                         | `!git status`               |

Type `/` in the prompt to see every command available in your session, or run `/help`.

## Slash commands

### Sessions

| Command     | Description                                            | Usage                                        |
| ----------- | ------------------------------------------------------ | -------------------------------------------- |
| `/init`     | Analyze the project and create its `AGENTS.md`         | `/init`                                      |
| `/clear`    | Clear the conversation and free up context             | `/clear`, `/reset`, `/new`                   |
| `/compress` | Replace the history with a summary to save tokens      | `/compress`                                  |
| `/resume`   | Resume a previous session                              | `/resume`, `/continue`                       |
| `/rename`   | Rename the current session                             | `/rename My Feature`                         |
| `/branch`   | Fork the conversation into a new session               | `/branch`                                    |
| `/rewind`   | Go back to an earlier turn                             | `/rewind`                                    |
| `/restore`  | Put project files back as they were before a tool call | `/restore`, `/restore <ID>`                  |
| `/delete`   | Delete a previous session                              | `/delete`                                    |
| `/export`   | Export the session to a file                           | `/export md`, `/export html`, `/export json` |
| `/summary`  | Write a project summary from the conversation          | `/summary`                                   |
| `/recap`    | Show a one-line recap of where you left off            | `/recap`                                     |
| `/context`  | Show what is using the context window                  | `/context`, `/context detail`                |
| `/quit`     | End the session                                        | `/quit`, `/exit`                             |

### Model and behavior

| Command          | Description                                                                                | Usage                                               |
| ---------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| `/auth`          | Connect or change the model provider                                                       | `/auth`, `/connect`, `/login`                       |
| `/logout`        | Sign out of the connected provider                                                         | `/logout`, `/disconnect`                            |
| `/model`         | Switch the model                                                                           | `/model`, `/model <model-id>`                       |
| `/model --fast`  | Set a lighter model for prompt suggestions                                                 | `/model --fast <model-id>`                          |
| `/effort`        | Set the reasoning effort                                                                   | `/effort`, `/effort high`                           |
| `/approval-mode` | Change the [approval mode](./approval-mode.md)                                             | `/approval-mode`, `/approval-mode auto-edit`        |
| `/plan`          | Enter or leave plan mode                                                                   | `/plan`, `/plan <task>`, `/plan exit`               |
| `/import`        | Choose skills, commands, agents, instructions and hooks to bring from Claude Code or Codex | `/import`                                           |
| `/auto-continue` | After a usage limit stops a request, send it again when the limit resets                   | `/auto-continue`, `/auto-continue cancel`           |
| `/suggested`     | List the tasks the agent suggested and open one in a new session                           | `/suggested`, `/suggested 1 worktree`               |
| `/allow`         | Let the last blocked action run one time, or accept what stopped a commit                  | `/allow`                                            |
| `/permissions`   | Manage permission rules                                                                    | `/permissions`                                      |
| `/output-style`  | Choose how answers are written                                                             | `/output-style`, `/output-style Concise`            |
| `/language`      | Set the interface or the answer language                                                   | `/language ui pt-BR`, `/language output Portuguese` |

### Tools and extensions

| Command       | Description                                         | Usage                                                    |
| ------------- | --------------------------------------------------- | -------------------------------------------------------- |
| `/mcp`        | List [MCP](./mcp.md) servers and their tools        | `/mcp`, `/mcp desc`                                      |
| `/tools`      | List the available tools                            | `/tools`, `/tools desc`                                  |
| `/skills`     | Browse and run [Skills](./skills.md)                | `/skills`, `/<skill-name>`                               |
| `/memory`     | Open the [memory](./memory.md) manager              | `/memory`                                                |
| `/remember`   | Save a memory                                       | `/remember Prefer terse responses`                       |
| `/forget`     | Remove matching memories                            | `/forget <query>`                                        |
| `/subagents`  | Create and manage subagents                         | `/subagents manage`, `/subagents create`                 |
| `/hooks`      | Manage hooks                                        | `/hooks`                                                 |
| `/extensions` | Manage extensions                                   | `/extensions list`, `/extensions install <repo-or-path>` |
| `/tasks`      | List background tasks                               | `/tasks`                                                 |
| `/goal`       | Keep working until an objective is verified         | `/goal <objective>`, `/goal pause`, `/goal clear`        |
| `/loop`       | Run a prompt on a schedule                          | `/loop 5m check the build`                               |
| `/pr-ready`   | Fix a pull request until it can be merged           | `/pr-ready 128`, `/pr-ready 128 --push`                  |
| `/rc`         | Mirror the session to your OrganizaOne account page | `/rc`, `/rc off`                                         |

> [!warning]
>
> Only install extensions from sources you trust. An extension can bundle commands, skills and
> MCP servers that run with the same permissions as O1-Code.

### Built-in skills

| Command     | Description                                             | Usage                    |
| ----------- | ------------------------------------------------------- | ------------------------ |
| `/review`   | Review the current changes or a pull request            | `/review`, `/review 123` |
| `/simplify` | Review recent changes and apply safe cleanups           | `/simplify`              |
| `/commit`   | Commit changes one logical unit at a time; never pushes | `/commit`                |
| `/finish`   | Run the build, lint and tests of the change             | `/finish`                |
| `/verify`   | Run the project as a user would and show the result     | `/verify`                |

### Side question and second opinion

`/btw <question>` asks a quick question without interrupting the main task. The answer appears
above the prompt and does not become part of the conversation. Press `Esc` to dismiss it.

`/advisor` asks a model for a second opinion on the conversation so far. It cannot run tools or
change anything; it answers with a verdict, the risks, the missing evidence and a
recommendation. Set `advisorModel` in settings to use a different model for it.

### Interface

| Command           | Description                                             | Usage                    |
| ----------------- | ------------------------------------------------------- | ------------------------ |
| `/theme`          | Change the color theme                                  | `/theme`                 |
| `/vim`            | Turn Vim editing mode on or off                         | `/vim`                   |
| `/statusline`     | Set up the status line                                  | `/statusline`            |
| `/diff`           | Browse uncommitted changes and the changes of each turn | `/diff`                  |
| `/directory`      | Add directories to the workspace                        | `/dir add ./src,./tests` |
| `/cd`             | Move the session to another directory                   | `/cd ../other-project`   |
| `/editor`         | Choose the editor used to open files                    | `/editor`                |
| `/keybindings`    | List the keyboard shortcuts you can change, and where   | `/keybindings`           |
| `/terminal-setup` | Configure the terminal for multiline input              | `/terminal-setup`        |
| `/copy`           | Copy the last answer or a code block                    | `/copy`, `/copy python`  |

### Information and help

| Command     | Description                                | Usage                                    |
| ----------- | ------------------------------------------ | ---------------------------------------- |
| `/help`     | Show the available commands                | `/help`, `/?`                            |
| `/docs`     | Open this documentation in the browser     | `/docs`                                  |
| `/status`   | Show the version and session information   | `/status`, `/about`                      |
| `/stats`    | Show usage statistics                      | `/stats`, `/stats model`, `/stats daily` |
| `/settings` | Open the settings editor                   | `/settings`                              |
| `/config`   | Read or set one setting                    | `/config <key>`, `/config <key>=<value>` |
| `/doctor`   | Check the installation and the environment | `/doctor`                                |
| `/ide`      | Manage the editor integration              | `/ide status`, `/ide install`            |
| `/bug`      | Report a problem                           | `/bug Button click unresponsive`         |

## `@` commands: adding files

| Format              | Description                                    | Example                            |
| ------------------- | ---------------------------------------------- | ---------------------------------- |
| `@<file path>`      | Add the content of a file                      | `@src/main.py explain this code`   |
| `@<directory path>` | Add the text files of a directory, recursively | `@docs/ summarize these documents` |

Escape spaces in a path with a backslash: `@My\ Documents/file.txt`.

## `!` commands: running shell commands

| Format             | Description                                               | Example                  |
| ------------------ | --------------------------------------------------------- | ------------------------ |
| `!<shell command>` | Run one command                                           | `!ls -la`, `!git status` |
| `!` alone          | Toggle shell mode, where everything you type is a command | `!`, then your commands  |

## Custom commands

Save a prompt you use often as a Markdown file and it becomes a slash command.

| Location                       | Scope                                                   |
| ------------------------------ | ------------------------------------------------------- |
| `~/.o1-code/commands/`         | All your projects                                       |
| `<project>/.o1-code/commands/` | That project; wins over a user command of the same name |

The file path gives the command its name, with subdirectories as namespaces:
`~/.o1-code/commands/test.md` is `/test`, and `.o1-code/commands/git/commit.md` is `/git:commit`.

```markdown
---
description: Review code against our standards
---

Review {{args}} against these standards:

@{docs/code-standards.md}
```

| Syntax       | Effect                                                          |
| ------------ | --------------------------------------------------------------- |
| `{{args}}`   | Replaced by what you type after the command                     |
| `@{path}`    | Replaced by the content of a file inside the workspace          |
| `!{command}` | Replaced by the output of a shell command, after you confirm it |

Without `{{args}}`, what you type is appended to the end of the prompt.

````markdown
---
description: Write a commit message for the staged changes
---

Write a commit message for this diff:

```diff
!{git diff --staged}
```
````

## Shell subcommands

| Command                        | Description                                                                              | Example                                                            |
| ------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `o1-code sessions list`        | List your recent sessions                                                                | `o1-code sessions list --limit 50 --json`                          |
| `o1-code sessions ps`          | List the sessions running right now                                                      | `o1-code sessions ps`                                              |
| `o1-code sessions logs <id>`   | Show what a session has been doing                                                       | `o1-code sessions logs 1a2b3c4d --follow`                          |
| `o1-code sessions attach <id>` | Open a background session in this terminal; Ctrl+] leaves it running                     | `o1-code sessions attach 1a2b3c4d`                                 |
| `o1-code sessions stop <id>`   | Stop a session running in the background                                                 | `o1-code sessions stop 1a2b3c4d`                                   |
| `o1-code project [action]`     | Prepare, run, test or build the project with the commands of its `.o1-code/project.json` | `o1-code project`, `o1-code project setup`, `o1-code project test` |
| `o1-code update`               | Update O1-Code                                                                           | `o1-code update`                                                   |
| `o1-code auth logout`          | Forget the saved key of a provider                                                       | `o1-code auth logout <provider-id>`                                |

## Messaging another running session

Two interactive sessions of the same user on the same machine can send each other messages. A
message arrives marked as coming from another session, not from you, and the receiving session
acts on it only within its own permission settings. Messages held for review are listed and
released with `/peers`.

| Setting                        | Values                     | Effect                                              |
| ------------------------------ | -------------------------- | --------------------------------------------------- |
| `agents.crossSessionMessaging` | `true` (default), `false`  | `false` keeps the session invisible and unreachable |
| `agents.crossSessionInbound`   | `accept`, `hold`, `refuse` | What happens to incoming messages                   |
