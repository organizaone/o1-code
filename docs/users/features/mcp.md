# Connect O1-Code to tools via MCP

O1-Code connects to external tools and data sources through the
[Model Context Protocol (MCP)](https://modelcontextprotocol.io/introduction). An MCP server gives
O1-Code access to your tools, databases and APIs, so you can ask it to query a database, call an
internal service or run a repeatable task.

## Quick start

1. Add a server:

   ```bash
   o1-code mcp add --transport http my-server http://localhost:3000/mcp
   ```

2. Start O1-Code and run `/mcp` to see the server and its tools. If O1-Code was already running,
   restart it.

3. Ask the model to use the tools of that server.

Servers are stored under `mcpServers` in `settings.json`. `o1-code mcp add` writes to your user
settings (`~/.o1-code/settings.json`) by default; pass `--scope project` to write to
`.o1-code/settings.json` in the project. Editing the file by hand has the same effect.

## Configure servers

| Transport | When to use                                        | Fields                                      |
| --------- | -------------------------------------------------- | ------------------------------------------- |
| `http`    | Remote servers; the recommended choice             | `httpUrl`, optional `headers`               |
| `sse`     | Older servers that only support Server-Sent Events | `url`, optional `headers`                   |
| `stdio`   | A local process: a script, a CLI, a container      | `command`, `args`, optional `cwd` and `env` |

### Local process (stdio)

```json
{
  "mcpServers": {
    "pythonTools": {
      "command": "python",
      "args": ["-m", "my_mcp_server"],
      "cwd": "./mcp-servers/python",
      "env": {
        "DATABASE_URL": "$DB_CONNECTION_STRING"
      }
    }
  }
}
```

```bash
o1-code mcp add pythonTools -e DATABASE_URL=$DB_CONNECTION_STRING python -m my_mcp_server
```

### Remote server (HTTP)

```json
{
  "mcpServers": {
    "httpServerWithAuth": {
      "httpUrl": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer your-api-token"
      }
    }
  }
}
```

```bash
o1-code mcp add --transport http httpServerWithAuth http://localhost:3000/mcp \
  --header "Authorization: Bearer your-api-token"
```

### Remote server (SSE)

```json
{
  "mcpServers": {
    "sseServer": {
      "url": "http://localhost:8080/sse"
    }
  }
}
```

```bash
o1-code mcp add --transport sse sseServer http://localhost:8080/sse
```

### Server options

| Property             | Description                                                                        |
| -------------------- | ---------------------------------------------------------------------------------- |
| `command`            | The executable of a stdio server                                                   |
| `args`               | Arguments of the command                                                           |
| `cwd`                | Working directory of the command                                                   |
| `env`                | Environment variables of the process; values may use `$VAR` or `${VAR}`            |
| `httpUrl`            | URL of an HTTP server                                                              |
| `url`                | URL of an SSE server                                                               |
| `headers`            | HTTP headers sent to an HTTP or SSE server                                         |
| `timeout`            | Time limit of a tool call, in milliseconds (default: 10 minutes)                   |
| `discoveryTimeoutMs` | Time limit to connect and list the tools (default: 30 s for stdio, 5 s for remote) |
| `trust`              | `true` skips the confirmation of this server's tools in a trusted folder           |
| `includeTools`       | Only these tools of the server are available                                       |
| `excludeTools`       | These tools are hidden; wins over `includeTools`                                   |
| `oauth`              | OAuth settings; see [OAuth](#oauth)                                                |

## Prompts and resources

A prompt offered by a server becomes a slash command. Type `/` to see it, labeled with the
server's name:

```text
/my_prompt --arg1="value" --arg2="value"
/my_prompt help
```

A resource offered by a server can be added to your message with `@server:uri`. Type `@`, the
server name and a colon to pick from the list:

```text
summarize @myserver:file:///docs/spec.md and list the open questions
```

Run `/mcp` and select a server to browse its tools, prompts and resources.

## Safety and control

### Confirmations

O1-Code asks before it runs an MCP tool, according to the
[approval mode](./approval-mode.md). `"trust": true` skips that confirmation for one server.
Use it only for servers you control.

### Limit the tools of a server

```json
{
  "mcpServers": {
    "filteredServer": {
      "command": "python",
      "args": ["-m", "my_mcp_server"],
      "includeTools": ["safe_tool", "file_reader"]
    }
  }
}
```

### Allow or exclude servers

`mcp.allowed` and `mcp.excluded` list server names for all your projects. Both accept `*` and
`?` patterns, and `mcp.excluded` wins when a server matches both.

```json
{
  "mcp": {
    "allowed": ["my-trusted-server", "*-internal"],
    "excluded": ["experimental-server"]
  }
}
```

### OAuth

O1-Code supports OAuth 2.0 for remote servers. For most servers, adding the server is enough:
O1-Code discovers the endpoints and opens the browser when the server asks you to sign in. Run
`/mcp` to sign in or to check the state of a server.

To set the details yourself:

```json
{
  "mcpServers": {
    "oauthServer": {
      "httpUrl": "https://api.example.com/mcp",
      "oauth": {
        "enabled": true,
        "clientId": "your-client-id",
        "scopes": ["read", "write"]
      }
    }
  }
}
```

| Property           | Description                                                      |
| ------------------ | ---------------------------------------------------------------- |
| `enabled`          | Turn OAuth on for this server                                    |
| `clientId`         | Client id; optional when the server registers clients itself     |
| `clientSecret`     | Client secret; optional for public clients                       |
| `authorizationUrl` | Authorization endpoint; discovered when omitted                  |
| `tokenUrl`         | Token endpoint; discovered when omitted                          |
| `scopes`           | Scopes to request                                                |
| `redirectUri`      | Redirect URI; defaults to `http://localhost:7777/oauth/callback` |

The default redirect URI works when O1-Code and your browser are on the same machine. On a
remote machine, set `redirectUri` to a public URL ending in `/oauth/callback` and forward that
path to `http://127.0.0.1:7777/oauth/callback` on the machine that runs O1-Code.

Tokens are saved encrypted (see
[How secrets are protected](../configuration/auth.md#how-secrets-are-protected)) and refreshed
when they expire.

## Manage servers with `o1-code mcp`

```bash
o1-code mcp add [options] <name> <commandOrUrl> [args...]
o1-code mcp list
o1-code mcp remove <name>
```

| Option                  | Description                                | Default                                |
| ----------------------- | ------------------------------------------ | -------------------------------------- |
| `-s`, `--scope`         | Where to save: `user` or `project`         | `user`                                 |
| `-t`, `--transport`     | `stdio`, `sse` or `http`                   | `stdio`                                |
| `-e`, `--env`           | Environment variable, `KEY=value`          |                                        |
| `-H`, `--header`        | HTTP header for `sse` and `http`           |                                        |
| `--timeout`             | Time limit of a tool call, in milliseconds |                                        |
| `--trust`               | Skip confirmations for this server         | off                                    |
| `--description`         | Description of the server                  |                                        |
| `--include-tools`       | Comma-separated tools to make available    | all                                    |
| `--exclude-tools`       | Comma-separated tools to hide              | none                                   |
| `--oauth-client-id`     | OAuth client id                            |                                        |
| `--oauth-client-secret` | OAuth client secret                        |                                        |
| `--oauth-redirect-uri`  | OAuth redirect URI                         | `http://localhost:7777/oauth/callback` |
| `--oauth-scopes`        | Comma-separated OAuth scopes               |                                        |

The `--oauth-*` options apply to `sse` and `http` servers only.

## Troubleshooting

- **A server shows as disconnected**: check the URL or the command, then raise
  `discoveryTimeoutMs`. In a session, the header shows how many servers are offline; `/mcp` has
  the details.
- **A stdio server does not start**: use an absolute path in `command`, and check `cwd` and
  `env`.
- **Environment variables in the JSON do not resolve**: make sure they exist in the environment
  where O1-Code runs.
