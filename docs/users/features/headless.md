# Headless Mode

Headless mode runs O1-Code from scripts and automation, without the interactive interface. It
takes a prompt from the command line or from standard input, prints the answer as text or JSON,
and exits with a status code your script can check.

## Basic usage

```bash
# A prompt on the command line
o1-code --prompt "What is machine learning?"

# A prompt from standard input
echo "Explain this code" | o1-code

# A file as context
cat README.md | o1-code -p "Summarize this documentation"
```

### Continue a session

Sessions are kept per project, so a script can pick one up again:

```bash
# Continue the most recent session of this project
o1-code --continue -p "Run the tests again and summarize the failures"

# Resume a specific session
o1-code --resume 123e4567-e89b-12d3-a456-426614174000 -p "Apply the follow-up refactor"
```

## Customize the prompt

```bash
# Replace the built-in system prompt for this run
o1-code -p "Review this patch" --system-prompt "You are a terse release reviewer."

# Keep the built-in prompt and add instructions
o1-code -p "Review this patch" --append-system-prompt "Focus on concrete findings."

# Choose an output style
o1-code -p "Why does the build fail on Windows?" --output-style Concise
```

Your `AGENTS.md` files are still loaded with `--system-prompt`. The two options can be
combined.

## Output formats

### Text (default)

```bash
o1-code -p "What is the capital of France?"
```

```
The capital of France is Paris.
```

### JSON

`--output-format json` prints one JSON array when the run ends: a `system` message for the
start of the session, the `assistant` messages, and a final `result` message.

```bash
o1-code -p "What is the capital of France?" --output-format json
```

```json
[
  {
    "type": "system",
    "subtype": "init",
    "session_id": "...",
    "model": "gpt-4.1"
  },
  {
    "type": "assistant",
    "session_id": "...",
    "message": {
      "role": "assistant",
      "content": [{ "type": "text", "text": "The capital of France is Paris." }]
    }
  },
  {
    "type": "result",
    "subtype": "success",
    "session_id": "...",
    "is_error": false,
    "duration_ms": 1234,
    "result": "The capital of France is Paris."
  }
]
```

The example is shortened; each message carries more fields, such as `uuid` and `usage`.

### Stream-JSON

`--output-format stream-json` prints each message as it happens, one JSON object per line. Add
`--include-partial-messages` to also receive the text as it is generated.

```bash
o1-code -p "Explain TypeScript" --output-format stream-json
```

```json
{"type":"system","subtype":"init","session_id":"..."}
{"type":"assistant","session_id":"...","message":{...}}
{"type":"result","subtype":"success","session_id":"..."}
```

### Redirect and pipe

```bash
o1-code -p "Explain Docker" > docker-explanation.txt
o1-code -p "What is Kubernetes?" --output-format json | jq -r '.[-1].result'
o1-code -p "Explain Docker" --output-format stream-json | jq '.type'
```

## Options

| Option                       | Description                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------- |
| `--prompt`, `-p`             | Run in headless mode with this prompt                                           |
| `--output-format`, `-o`      | `text`, `json` or `stream-json`                                                 |
| `--include-partial-messages` | With `stream-json`, also print the text as it is generated                      |
| `--model`, `-m`              | Model for this run                                                              |
| `--system-prompt`            | Replace the built-in system prompt                                              |
| `--append-system-prompt`     | Add instructions to the system prompt                                           |
| `--output-style`             | Output style for this run                                                       |
| `--approval-mode`            | `plan`, `default`, `auto-edit`, `auto` or `yolo`                                |
| `--yolo`, `-y`               | Approve every action                                                            |
| `--sandbox`, `-s`            | Run tools inside the sandbox                                                    |
| `--include-directories`      | Add directories to the workspace                                                |
| `--continue`                 | Continue the most recent session of this project                                |
| `--resume [sessionId]`       | Resume a specific session                                                       |
| `--max-session-turns`        | Limit the number of turns                                                       |
| `--max-wall-time`            | Limit the duration: `90` (seconds), `30s`, `5m`, `1h`                           |
| `--max-tool-calls`           | Limit the number of tool calls                                                  |
| `--safe-mode`                | Run without your customizations (context files, hooks, extensions, skills, MCP) |
| `--debug`, `-d`              | Print debug information                                                         |

All options are listed in
[Command-line arguments](../configuration/settings.md#command-line-arguments).

## Safety in unattended runs

With `--yolo`, every tool call is approved, including shell commands and file edits, and
`--yolo` does not turn on a sandbox. For runs nobody watches:

- **Set limits.** `--max-wall-time`, `--max-tool-calls` and `--max-session-turns` stop a run
  that got stuck. They are unlimited by default, and the run exits with an error when one is
  reached.
- **Isolate the run.** Use a disposable CI runner or a container, or pass `--sandbox` on a
  machine you care about.
- **Read-only tasks**: use `--approval-mode plan`.

```bash
o1-code -p "Fix the failing tests" --yolo --max-wall-time 10m --max-session-turns 30 \
  --output-format json
```

## Examples

### Code review

```bash
git diff origin/main...HEAD | o1-code -p "Review these changes for bugs and security issues" > review.txt
```

### Commit message

```bash
result=$(git diff --cached | o1-code -p "Write a concise commit message for these changes" --output-format json)
echo "$result" | jq -r '.[-1].result'
```

### Batch analysis

```bash
for file in src/*.py; do
  cat "$file" | o1-code -p "Find potential bugs and suggest improvements" \
    > "reports/$(basename "$file").analysis"
done
```

### Log analysis

```bash
grep "ERROR" /var/log/app.log | tail -20 | o1-code -p "Analyze these errors and suggest a root cause" > error-analysis.txt
```

### Release notes

```bash
git log --oneline v1.0.0..HEAD | o1-code -p "Write release notes from these commits"
```

## Persistent Retry Mode

In a pipeline, a short outage at the provider should not end a long task. With persistent retry,
O1-Code keeps retrying rate-limit (HTTP 429) and overload (HTTP 529) errors until the service
recovers, waiting longer between attempts, up to 5 minutes. Other errors still fail at once.

Turn it on explicitly; `CI=true` alone does not:

```bash
export O1CODE_UNATTENDED_RETRY=1
```

```yaml
- name: Automated code review
  env:
    O1CODE_UNATTENDED_RETRY: '1'
  run: |
    o1-code -p "Review all files in src/ for security issues" \
      --output-format json --max-wall-time 30m > review.json
```

While it waits, O1-Code prints a status line to standard error every 30 seconds, which keeps the
CI runner alive and leaves the JSON on standard output clean. Combine it with `--max-wall-time`
so a provider that never recovers cannot hold the job forever.

## See also

- [Settings](../configuration/settings.md)
- [Authentication](../configuration/auth.md)
- [Commands](./commands.md)
