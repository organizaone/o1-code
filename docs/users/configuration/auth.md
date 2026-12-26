# Authentication

O1-Code talks to the model provider you connect. Run `/auth` in a session and choose one of four
entries:

- **OrganizaOne**: **Sign in with your account** (O1-Code opens the OrganizaOne page in your
  browser, you approve the device there, and O1-Code is connected), or paste a key from the
  OrganizaOne console. Manage or remove your devices on your account page.
- **API key**: a built-in provider you connect with its key: Alibaba Cloud, Anthropic, DeepSeek,
  Google Gemini, Kimi (Moonshot), MiniMax, ModelScope, OpenAI, xAI or Z.AI. O1-Code fills in the
  provider's URL and offers its models.
- **Local**: a model server on this machine, such as Ollama or LM Studio. No key is needed.
- **Custom**: any endpoint given by its base URL, such as a proxy, a gateway or a provider
  without a preset, over the OpenAI, Anthropic or Gemini API.

The new connection takes effect at once. `/auth` keeps one provider for conversation at a time;
to keep several, declare them in `settings.json` as shown below.

## Set up by hand in `settings.json`

Everything `/auth` does can be written in `~/.o1-code/settings.json`:

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "deepseek-chat",
        "name": "DeepSeek Chat",
        "baseUrl": "https://api.deepseek.com/v1",
        "envKey": "DEEPSEEK_API_KEY"
      }
    ]
  },
  "security": { "auth": { "selectedType": "openai" } },
  "model": { "name": "deepseek-chat" }
}
```

| Field                        | Description                                                               |
| ---------------------------- | ------------------------------------------------------------------------- |
| `modelProviders`             | The models you can use and how to reach them, grouped by API              |
| `security.auth.selectedType` | The API to use at startup: `openai`, `anthropic`, `gemini` or `vertex-ai` |
| `model.name`                 | The model to start with; one of the `id` values above                     |

The full list of fields and more examples are in [Model Providers](./model-providers.md). Use
`/model` to switch between the models you declared, or start with `o1-code --model <id>`.

## Provide the API key

`envKey` names the environment variable that holds the key. Provide it in one of these ways,
from highest to lowest priority:

1. **Your shell**: `export DEEPSEEK_API_KEY="sk-..."` in your shell profile, or inline.
2. **A `.env` file**: `.o1-code/.env` or `.env` in the project, or `~/.o1-code/.env` or `~/.env`.
   `.o1-code/.env` is recommended, and keep it out of git.
3. **The `env` field of `settings.json`**: convenient, but the key is stored in plain text.

```bash
# ~/.o1-code/.env
DEEPSEEK_API_KEY=sk-...
```

The default variables are:

| API               | Variables                                                    |
| ----------------- | ------------------------------------------------------------ |
| OpenAI-compatible | `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`          |
| Anthropic         | `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL`, `ANTHROPIC_MODEL` |
| Google Gemini     | `GEMINI_API_KEY`, `GEMINI_MODEL`                             |
| Vertex AI         | `GOOGLE_API_KEY` or `GOOGLE_CLOUD_PROJECT`, `GOOGLE_MODEL`   |

## Local servers

**Local** detects Ollama (`http://127.0.0.1:11434`) and LM Studio (`http://127.0.0.1:1234`) when
they are running and lists their models. **Other local server** takes a port or a full URL. If
a server was not running when the dialog opened, start it and press `Ctrl+R` to look again.

## Sign out

`/logout` (or `/disconnect`) signs out of the provider the session is connected to. It shows
which account is connected and asks before removing anything. Signing out deletes the key
saved on this machine; it does not revoke the key at the provider, and an OrganizaOne device
stays on your account page until you remove it there. A key that comes from an environment
variable you set yourself is left as it is.

From the shell, `o1-code auth logout <provider-id>` forgets the saved key of one provider.

## How secrets are protected

A key entered in `/auth` is saved encrypted in `~/.o1-code/credentials/`, never in `settings.json`. The key
that protects it is kept in the system's credential store: the login keychain on macOS, the
Credential Manager on Windows and the Secret Service (GNOME Keyring, KWallet) on Linux. Where
there is no store, such as a server or a container, it stays in `~/.o1-code`.

A copy of `~/.o1-code` (a backup, a synced folder, a lost disk) opens nothing without the
system's store. A program running as your user while your session is unlocked can still reach
the store, so treat your user account as the boundary.

Secrets in the output of a command, such as known tokens, private keys, passwords in URLs and
variables like `DB_PASSWORD`, are hidden before the output reaches the model, the session history or
the saved output files. Your terminal still shows the output as it is while the command runs. A secret
that is encoded or has an unknown format can still get through. To turn this off, start O1-Code with
`O1CODE_DISABLE_SHELL_REDACTION=1`; a project cannot turn it off for you.

## Security notes

- Don't commit API keys to version control.
- Prefer `.o1-code/.env` for project-local secrets, and keep it out of git.
- Don't copy `~/.o1-code/` when you share or sync your settings.
- Treat your terminal output as sensitive if it prints credentials.
