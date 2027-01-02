# Approval Mode

The approval mode decides what O1-Code may do without asking you first. There are five modes,
from the most careful to the most autonomous.

| Mode                | Setting value | File edits       | Shell commands   | Best for                                       |
| ------------------- | ------------- | ---------------- | ---------------- | ---------------------------------------------- |
| **Plan**            | `plan`        | Not made         | Not run          | Exploring code and planning a change           |
| **Ask Permissions** | `default`     | Ask every time   | Ask every time   | Unfamiliar code, critical systems, learning    |
| **Auto-Edit**       | `auto-edit`   | Approved         | Ask every time   | Everyday development                           |
| **Auto**            | `auto`        | Checked for risk | Checked for risk | Long sessions with few interruptions           |
| **YOLO**            | `yolo`        | Approved         | Approved         | Trusted automation in a controlled environment |

A new installation starts in **Auto**.

## Switching modes

- Press **Shift+Tab** (**Tab** on Windows) to cycle through the modes:
  Plan → Ask Permissions → Auto-Edit → Auto → YOLO → Plan. The status bar shows the current mode.
- Run `/approval-mode` to pick one, or `/approval-mode auto-edit` to switch directly.
- Start a session in a mode with `o1-code --approval-mode plan`.
- Set the default in `settings.json`:

```json
{
  "tools": {
    "approvalMode": "default"
  }
}
```

## Plan

In Plan mode O1-Code only reads: it studies the code and writes a plan, and changes nothing.
Use it before a change that touches many files, or to explore a codebase safely.

```bash
/plan                          # enter Plan mode
/plan refactor the auth module # enter Plan mode and start planning
/plan exit                     # leave Plan mode and restore the previous mode
```

Refine the plan with follow-up questions. When it is ready, O1-Code asks you to approve it, and
you choose how the edits are approved from there or keep planning.

## Ask Permissions

O1-Code asks before every file change and every shell command. You review each proposed change
and approve or reject it. Use it when you are new to a codebase, when you work on production
code or sensitive data, or when you want to follow each step.

### Create rules for what you keep allowing

Open `/permissions` and go to the **Suggestions** tab. It lists what you allowed by hand three times or
more in the last 30 days in this project. Press Space on the ones O1-Code may run without asking and Enter
to create the rules, in the project settings. Nothing is created by itself.

A pattern that would allow too much, such as any `node` command, is not offered: you get a rule for the exact
command instead. Commands that delete files or discard work, and those that seem to hold a password are never
listed. The list stays on your computer, outside the project.

## Auto-Edit

File edits are applied without asking; shell commands still ask. A typical flow: you ask for a
refactor, the edits are applied, and O1-Code asks before running `npm test`.

## Auto

Auto sits between Auto-Edit and YOLO. Each shell command, network call and edit outside the
workspace is checked for risk by a model: the ones judged safe run, and risky ones are blocked.
Read-only operations and edits inside the workspace run without the check.

- **Usually approved**: read-only commands (`ls`, `cat`, `git status`), builds and tests,
  installing packages in the project, edits inside the workspace.
- **Blocked**: irreversible destruction (`rm -rf /`), running code fetched from the network
  (`curl | sh`), sending credentials elsewhere, changes that persist outside the project
  (shell profile, crontab), weakening security, force-pushing to the main branch.

When in doubt, the check blocks. A `permissions.deny` rule always wins, and when the check is
unavailable or keeps blocking, O1-Code falls back to asking you.

If a blocked action is one you want, type `/allow`. O1-Code shows the whole action and the reason,
and after you confirm, that exact action runs once. The next time it is checked again. Commands that
destroy work, such as `git reset --hard`, have no shortcut: ask for them in your own words.

You can guide the check with hints in plain language:

```json
{
  "tools": { "approvalMode": "auto" },
  "permissions": {
    "autoMode": {
      "hints": {
        "allow": ["Running pytest, mypy and ruff on this repository"],
        "deny": ["Any network call to intranet.example.com"]
      }
    }
  }
}
```

## YOLO

Every tool call is approved, including file edits and shell commands. Use it for scripts, CI
and batch jobs in an environment you control.

> [!warning]
>
> In YOLO mode O1-Code can run any command with your permissions, and it does not turn on a
> sandbox by itself. Use it only where you trust the code, and keep your work committed.

```bash
o1-code --yolo --prompt "Run the test suite and fix the failing tests"
```

## Permission rules

Rules in `permissions.allow`, `permissions.ask` and `permissions.deny` apply in every mode:
they approve, ask about or block specific tool calls, such as `Bash(git *)`. See
[Tools and permissions](../configuration/settings.md#tools-and-permissions), or manage them
with `/permissions`.

In Plan mode, a rule that allows edits does not let O1-Code change files.

A shell command that runs in a directory outside the workspace always asks first, unless a
rule allows it or you are in YOLO mode.

## Trusted folders

Folder trust lets you decide which projects may load their own configuration. It is off by
default; turn it on in your user settings:

```json
{
  "security": {
    "folderTrust": { "enabled": true }
  }
}
```

The first time you start O1-Code in a folder, it asks whether to trust the folder, trust its
parent folder, or not trust it. In a folder you do not trust:

- the project's `.o1-code/settings.json` and `.env` files are not loaded;
- extensions cannot be installed, updated or removed;
- every tool call asks for approval, whatever the mode.

Run `/trust` to change the trust of the current folder.
