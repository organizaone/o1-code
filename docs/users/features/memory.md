# Memory

Every O1-Code session starts with a fresh context window. Two mechanisms carry knowledge across sessions so you don't have to re-explain yourself every time:

- **AGENTS.md** — instructions _you_ write once and O1-Code reads every session
- **Auto-memory** — notes O1-Code writes itself based on what it learns from you

---

## AGENTS.md: your instructions to O1-Code

AGENTS.md is a plain text file where you write things O1-Code should always know about your project or your preferences. Think of it as a permanent briefing that loads at the start of every conversation. It is a shared convention: other coding agents read the same file.

### What to put in AGENTS.md

Add things you'd otherwise have to repeat every session:

- Build and test commands (`npm run test`, `make build`)
- Coding conventions your team follows ("all new files must have JSDoc comments")
- Architectural decisions ("we use the repository pattern, never call the database directly from controllers")
- Personal preferences ("always use pnpm, not npm")

Don't include things O1-Code can figure out by reading your code. AGENTS.md works best when it's short and specific — the longer it gets, the less reliably O1-Code follows it.

### Where to create AGENTS.md

| File                            | Who it applies to                             |
| ------------------------------- | --------------------------------------------- |
| `~/.o1-code/AGENTS.md`          | You, across all your projects                 |
| `AGENTS.md` in the project root | Your whole team (commit it to source control) |

O1-Code also loads `AGENTS.md` from the directories between the current one and the project root, and from any directory you add with [`context.includeDirectories`](../configuration/settings.md#context-and-files). The `context.fileName` setting points at a different file name instead.

### Generate one automatically with `/init`

Run `/init` and O1-Code analyzes your codebase to create a starter `AGENTS.md` with the build commands, test instructions and conventions it finds. It never replaces an `AGENTS.md` that already has content; it offers to add a section to it instead.

### Reference other files

You can point AGENTS.md at other files so O1-Code reads them too:

```markdown
See @README.md for project overview.

# Conventions

- Git workflow: @docs/git-workflow.md
```

Use `@path/to/file` anywhere in AGENTS.md. Relative paths resolve from the AGENTS.md file itself.

---

## Auto-memory: what O1-Code learns about you

Auto-memory runs in the background. As you talk, O1-Code saves useful things it learned, such as your preferences, the feedback you gave and project context, so it can use them in future sessions. When you ask O1-Code to remember something, it saves it right away.

This is different from AGENTS.md: you don't write it, O1-Code does.

### What O1-Code saves

O1-Code looks for four kinds of things worth remembering:

| What                    | Examples                                                 |
| ----------------------- | -------------------------------------------------------- |
| **About you**           | Your role, background, how you like to work              |
| **Your feedback**       | Corrections you made, approaches you confirmed           |
| **Project context**     | Ongoing work, decisions, goals not obvious from the code |
| **External references** | Dashboards, ticket trackers, docs links you mentioned    |

O1-Code doesn't save everything — only things that would actually be useful next time.

### Where it's stored

Auto-memory files live at `~/.o1-code/projects/<project>/memory/`. Everything saved is plain Markdown: you can open, edit or delete any file at any time.

O1-Code refuses to save anything that looks like a credential, and treats memory as information, not instructions: a memory that asks it to run a command, open a URL or send data is ignored and reported to you.

### Periodic cleanup

O1-Code periodically goes through its saved memories to remove duplicates and outdated entries. This runs in the background, and your session continues normally. Memories it merges or finds stale move to `memory-trash/`, next to the memory folder, and moving a file back restores it. Run `/dream` to do it now in the conversation; it deletes files directly.

### Turning it on or off

Auto-memory is on by default. To toggle it, open `/memory` and use the switches at the top. You can turn off just the automatic saving, just the periodic cleanup, or both.

You can also set them in `~/.o1-code/settings.json` (applies to all projects) or `.o1-code/settings.json` (this project only):

```json
{
  "memory": {
    "enableManagedAutoMemory": true,
    "enableManagedAutoDream": true
  }
}
```

### Team memory (shared with collaborators)

By default, auto-memory is **private to you** — it lives under your home directory and is never shared. Team memory is an opt-in tier that the whole team shares **through git**.

When enabled, O1-Code keeps a shared memory directory at `.o1-code/team-memory/` inside the repository. Because it is committed, it reaches every collaborator the normal way: `git pull` to receive, commit and push to share. Project-wide knowledge goes here, such as conventions and links to trackers and dashboards, while personal notes stay private.

Enable it per project (or globally) in `settings.json`:

```json
{
  "memory": {
    "enableTeamMemory": true
  }
}
```

It is **off by default**. Keep these caveats in mind:

- **It is source-controlled and visible to everyone with repo access.** Treat a team memory like committing to the repo.
- **Secrets are blocked.** O1-Code refuses to write anything that looks like a credential, but don't put sensitive data there.
- **Changes are reviewable.** Team memory changes show in `git status` and in the pull request like any other file.
- **The directory must be tracked by git.** If your `.gitignore` excludes `.o1-code/*`, re-include it:

  ```gitignore
  !.o1-code/team-memory/
  !.o1-code/team-memory/**
  ```

To have O1-Code pull and push team memory for you at the start of each session, also set `"enableTeamMemorySync": true`. The pull fast-forwards your whole current branch, so enable it only where that is fine.

---

## Commands

### `/memory`

Opens the Memory panel. From here you can:

- Turn auto-memory saving on or off
- Turn periodic cleanup (dream) on or off
- Open your personal AGENTS.md (`~/.o1-code/AGENTS.md`)
- Open the project AGENTS.md
- Browse the auto-memory folder

### `/init`

Generates a starter `AGENTS.md` for your project. If one already exists, it offers to add a section to it instead of replacing it.

### `/remember <text>`

Immediately saves something to auto-memory without waiting for O1-Code to pick it up automatically:

```
/remember always use snake_case for Python variable names
/remember the staging environment is at staging.example.com
```

### `/forget <text>`

Removes auto-memory entries that match your description:

```
/forget old workaround for the login bug
```

### `/dream`

Runs the memory cleanup now instead of waiting for the automatic schedule:

```
/dream
```

---

## Troubleshooting

### O1-Code isn't following my AGENTS.md

Open `/memory` to see which files are loaded. If your file isn't listed, O1-Code can't see it — make sure it's in the project root or `~/.o1-code/`.

Instructions work better when they're specific:

- ✓ `Use 2-space indentation for TypeScript files`
- ✗ `Format code nicely`

If you have multiple AGENTS.md files with conflicting instructions, O1-Code may behave inconsistently. Review them and remove any contradictions.

### I want to see what O1-Code has saved

Run `/memory` and select **Open auto-memory folder**. All saved memories are readable markdown files you can browse, edit, or delete.

### O1-Code keeps forgetting things

If auto-memory is on but O1-Code doesn't seem to remember things across sessions, try running `/dream` to force a cleanup pass. Also check `/memory` to confirm both toggles are enabled.

For things you always want O1-Code to remember, add them to AGENTS.md instead — auto-memory is best-effort, AGENTS.md is guaranteed.
