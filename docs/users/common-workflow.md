# Common workflows

Everyday tasks with O1-Code, with prompts you can adapt. Start O1-Code in the root of your
project:

```bash
cd /path/to/project
o1-code
```

## Understand a new codebase

Start broad, then narrow down:

```
give me an overview of this codebase
```

```
explain the main architecture patterns used here
```

```
how is authentication handled?
```

To find the code behind a feature, and how the pieces fit:

```
find the files that handle user authentication
```

```
trace the login process from front-end to database
```

> [!tip]
>
> Use the project's own vocabulary, and ask for a glossary of its terms when you are new to it.

## Fix bugs

Share the error, ask for options, then apply one:

```
I'm seeing an error when I run npm test
```

```
suggest a few ways to fix the @ts-ignore in user.ts
```

```
update user.ts to add the null check you suggested
```

> [!tip]
>
> Give the command that reproduces the problem, the steps to get there, and whether the error
> happens every time.

## Refactor code

```
find deprecated API usage in our codebase
```

```
refactor utils.js to use ES 2024 features while maintaining the same behavior
```

```
run tests for the refactored code
```

> [!tip]
>
> Refactor in small steps you can test, and say when backward compatibility matters.

## Work with tests

```
find functions in NotificationsService.swift that are not covered by tests
```

```
add tests for the notification service, including edge conditions
```

```
run the new tests and fix any failures
```

O1-Code reads your existing tests to follow their style, framework and assertions. Say which
behavior you want verified, and ask it to point out edge cases you may have missed.

## Create pull requests

```
summarize the changes I've made to the authentication module
```

```
create a pr
```

```
add information about how these changes were tested
```

Review the pull request before you submit it, and ask O1-Code to point out risks.

## Write documentation

```
find functions without proper JSDoc comments in the auth module
```

```
add JSDoc comments to the undocumented functions in auth.js
```

```
check if the documentation follows our project standards
```

Say which documentation style you want, and ask for examples where they help.

## Use subagents

A subagent is a specialized agent with its own instructions and tools. O1-Code delegates to
one when the task fits, and you can ask for one by name:

```
use the code-reviewer subagent to check the auth module
```

Run `/subagents` to see the ones available and to create your own. For a new subagent you
give a name, when O1-Code should use it, the tools it may use and its instructions.

> [!tip]
>
> - Keep project subagents in `.o1-code/agents/` to share them with your team.
> - Give each subagent only the tools it needs.

## Reference files and directories

Use `@` to add a file or a directory to your message:

```
Explain the logic in @src/utils/auth.js
```

```
What's the structure of @src/components?
```

```
Summarize @myserver:file:///docs/spec.md
```

A file reference adds the file's content, a directory reference adds its listing, and
`@server:uri` reads a resource of a connected [MCP](./features/mcp.md) server. Paths can be
relative or absolute, and one message can have several references.

## Resume previous conversations

Conversations are saved on your machine, per project.

```bash
# Continue the most recent conversation
o1-code --continue

# Pick a conversation from a list
o1-code --resume

# Continue without the interface, for scripts
o1-code --continue -p "Run the tests again"
```

In a session, `/resume` opens the same list. A resumed conversation keeps its history, and
starts with the model and configuration it had.

## Use O1-Code in scripts

With `-p`, O1-Code runs one prompt, prints the answer and exits, so it works with pipes and in
build scripts:

```bash
cat build-error.txt | o1-code -p 'concisely explain the root cause of this build error' > output.txt
```

```json
{
  "scripts": {
    "lint:typos": "o1-code -p 'look at the changes vs. main and report typos, with file name and line number'"
  }
}
```

Choose the output with `--output-format`: `text` (the default) for the answer alone, `json` for
all the messages with metadata, and `stream-json` for each message as it happens.

```bash
cat code.py | o1-code -p 'analyze this code for bugs' --output-format json > analysis.json
```

See [Headless Mode](./features/headless.md) for all the options of unattended runs.
