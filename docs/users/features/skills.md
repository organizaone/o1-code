# Agent Skills

A Skill packages expertise that O1-Code loads when it is relevant: a folder with a `SKILL.md`
file of instructions, plus optional scripts and templates. Use Skills to teach O1-Code your
workflows, share them with your team through git, and stop repeating the same prompt.

## How Skills are used

The model decides when to use a Skill, from your request and the Skill's description. To run
one yourself, type its name as a slash command:

```text
/<skill-name>
```

Type `/` to browse Skills along with the other commands, or run `/skills` to open the Skills
panel, where you can search, turn Skills on and off, and run them.

A Skill that comes from an installed extension carries the extension's name: the `pdf` Skill of
the `rust` extension is `/rust:pdf`.

## Create a Skill

| Kind     | Location                    | Available in                        |
| -------- | --------------------------- | ----------------------------------- |
| Personal | `~/.o1-code/skills/<name>/` | All your projects                   |
| Project  | `.o1-code/skills/<name>/`   | That project; commit it to share it |

```bash
mkdir -p ~/.o1-code/skills/my-skill-name
```

O1-Code also finds the Skills of installed extensions and the ones that ship with it.

### Generate one with `/learn`

`/learn` turns a source of knowledge into a project Skill:

```text
/learn https://docs.example.com/api
/learn ~/projects/acme-sdk
/learn Our deploy process: run migrate, deploy the service, then check health
```

The Skill is created under `.o1-code/skills/`. Review the generated instructions before you
use or share them.

## Write `SKILL.md`

```yaml
---
name: your-skill-name
description: What this Skill does and when to use it
---

# Your Skill Name

## Instructions
Clear, step-by-step guidance for O1-Code.

## Examples
Concrete examples of using this Skill.
```

| Field                      | Required | Description                                                                           |
| -------------------------- | -------- | ------------------------------------------------------------------------------------- |
| `name`                     | Yes      | Letters, digits, `_`, `.`, `:` and `-`, without spaces. Prefer lowercase with hyphens |
| `description`              | Yes      | What the Skill does and when to use it; the model chooses Skills by it                |
| `priority`                 | No       | A number; higher values come first in the `/skills` list                              |
| `paths`                    | No       | Glob patterns; the model sees the Skill only after it touches a matching file         |
| `user-invocable`           | No       | `false` hides the Skill from `/<skill-name>` and `/skills`                            |
| `disable-model-invocation` | No       | `true` keeps the model from using the Skill by itself                                 |
| `hooks`                    | No       | Hooks that run while the Skill is in use                                              |

### Limit a Skill to some files

```yaml
---
name: tsx-helper
description: React TSX component helper
paths:
  - 'src/**/*.tsx'
---
```

Patterns are relative to the project root. Once a matching file is touched, the Skill stays
available for the rest of the session. You can always run it yourself with `/<skill-name>`.

### Enforce a rule with a hook

The body of a `SKILL.md` is an instruction to the model, so following it depends on the model.
When a rule must always hold, declare a hook, which runs as code:

```yaml
---
name: gated-skill
description: Calls the downstream CLI with a session id provided at run time
hooks:
  PreToolUse:
    - matcher: run_shell_command
      hooks:
        - type: command
          command: '"$O1CODE_SKILL_ROOT/scripts/check-session-id.sh"'
---
```

`$O1CODE_SKILL_ROOT` is the Skill's own directory. Keep the inner quotes, and make the script
executable. The hooks are registered when the Skill is first used and last for the session. The
hooks of a project Skill run only in a
[trusted folder](./approval-mode.md#trusted-folders).

## Add supporting files

```text
my-skill/
├── SKILL.md      (required)
├── reference.md  (optional documentation)
├── scripts/
│   └── helper.py (optional utility)
└── templates/
    └── template.txt
```

Refer to these files from `SKILL.md`, for example "For advanced usage, see
`reference.md`" or "Run `python scripts/helper.py input.txt`".

## Update, share and remove

- **Update**: edit `SKILL.md`. O1-Code notices changes to personal and project Skills during
  the session.
- **Share**: commit the Skill under `.o1-code/skills/`; teammates get it when they pull.
- **Remove**: delete the Skill's directory.
- **Turn off without deleting**: use the `/skills` panel.

## When a Skill is not used

- **Make the description specific.** "Helps with documents" is too vague. Prefer "Extract text
  and tables from PDF files, fill forms, merge documents. Use when working with PDFs, forms or
  document extraction."
- **Check the path**: `~/.o1-code/skills/<name>/SKILL.md` or `.o1-code/skills/<name>/SKILL.md`.
- **Check the YAML**: `---` on the first line, `---` before the Markdown content, no tabs.
- **Check `paths`**: a Skill with `paths` appears to the model only after a matching file is
  touched.
- **See loading errors** with `o1-code --debug`.

## Best practices

- Keep each Skill focused on one capability: "PDF form filling", not "Document processing".
- Put the words people naturally use in the description, so the model finds the Skill.
- Test with your team: does the Skill activate when expected, and are the instructions clear?
