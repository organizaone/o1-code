# Model Providers

O1-Code allows you to configure multiple model providers through the `modelProviders` setting in your `settings.json`. This enables you to switch between different AI models and providers using the `/model` command.

## Overview

Use `modelProviders` to declare models per provider id that the `/model` picker can switch between. Each key is a provider id and its value is **an array of model definitions** (`ModelConfig[]`). For built-in providers the key must be a valid auth type (`openai`, `anthropic`, `gemini`, `vertex-ai`); a custom provider id (e.g. `acme`) is allowed as long as you map it to a protocol via the top-level [`providerProtocol`](#custom-provider-ids-providerprotocol) setting. Each model entry requires an `id`; `envKey` is **optional and recommended** (when omitted, it falls back to the auth type's default env key, e.g. `OPENAI_API_KEY` for `openai`), with optional `name`, `description`, `baseUrl`, `credential`, and `generationConfig`. Keys are never written to settings: the runtime reads `process.env[envKey]` first, then the key saved under `credential` in `~/.o1-code/credentials/<credential>.json`, which is where `/auth` saves the keys you enter.

> [!note]
>
> Earlier previews wrapped each provider's models in a `{ "protocol": ..., "models": [...] }` object. That shape has been reverted — the current value is the bare `ModelConfig[]` array shown throughout this page. A wrapped entry in an already-migrated (`$version: 4`) settings file is silently skipped, so update any old configs to the array form.

> [!note]
>
> The `/auth` command lists four top-level entries: **OrganizaOne**, **API key** (Alibaba Cloud — with Coding Plan, Token Plan, and Standard API Key in its second list — Anthropic, DeepSeek, Google Gemini, Kimi, MiniMax, ModelScope, OpenAI, xAI, Z.AI), **Local** (Ollama and LM Studio detected on their ports, or another local server), and **Custom** (any URL). Each writes the `modelProviders` entries described on this page.

> [!note]
>
> **Model uniqueness:** Models are identified by their effective API protocol, `id`, and configured `baseUrl`. You can define the same model and URL with both `wireApi: "chat-completions"` and `wireApi: "responses"`, or use different URLs for the same model and API. If entries share all three values, the first occurrence wins and subsequent duplicates are skipped with a warning.

> [!note]
>
> **`/auth` keeps one provider for conversation.** Connecting a provider with `/auth` replaces the
> conversation models of every other provider in your user `settings.json` with the ones you just
> picked, so `/model` lists only the current provider. Image, voice and realtime routes stay, and
> so do the keys saved in `~/.o1-code/credentials/`: going back to a provider does not ask for its
> key again. To offer several providers at once, declare them here by hand and do not run `/auth`
> afterwards, or it replaces them.

> [!note]
>
> **Hot reload vs. restart:** `modelProviders` edits in `settings.json` are picked up by a running interactive session without a restart (the file watcher debounces ~300ms; reopen `/model` to see new entries, the current selection is kept). Changing the active model's `wireApi` creates a different route; select that route explicitly or restart to use it. Invalid API edits leave the prior registry usable. `providerProtocol` is read once at startup and **requires a restart**.

For an active OrganizaOne connection, open `/model` and press `E` to edit
its model list. This works with account sign-in, an API key or the pinned tunnel,
using Anthropic, OpenAI Chat Completions or OpenAI Responses. Select the models
to keep, use `Ctrl+R` to refresh the catalog, then save to return to the updated
picker. When a catalog is available, enter additional IDs in the Custom field
below the selectable models. The active model must stay selected. Editing preserves authentication
and other configured providers; tunnel addresses and temporary keys are not saved.

### Image generation routes

Set `supportsImageGeneration: true` when a route can be used by the built-in
`image_gen` tool. This capability is independent from image input support such
as `capabilities.vision` or `generationConfig.modalities.image`.

Use `imageOnly: true` when the route is dedicated to image generation and must
not appear in ordinary model selectors. For backward compatibility,
`imageOnly: true` also implies image-generation capability, so existing settings
do not need to be migrated.

A dual-role route can be selected both as the main model and through
`/model --image`:

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "omni-model",
        "envKey": "MODEL_API_KEY",
        "baseUrl": "https://gateway.example.com/model-api",
        "supportsImageGeneration": true
      }
    ]
  }
}
```

A dedicated image route sets both fields. The legacy form with only
`imageOnly: true` remains valid:

```json
{
  "id": "image-model",
  "envKey": "MODEL_API_KEY",
  "baseUrl": "https://images.example.com/api/v1",
  "supportsImageGeneration": true,
  "imageOnly": true
}
```

The selected route must declare an explicit HTTPS `baseUrl` and a non-empty
`envKey`. Image generation uses the same endpoint and credential as the route;
if chat and image generation require different endpoints or credentials,
configure two routes instead.

### Realtime-only routes

A route marked `realtimeOnly: true` speaks a speech-to-speech protocol rather
than chat. It is never offered as a chat, fast, vision, voice or image model.

## Choose a prompt profile

`capabilities.promptProfile` sets how much step-by-step guidance the system
prompt gives the model. `guided`, the default, is the full prompt. `lean` leaves
out the lines a strong model does not need: what to do after a second failed
fix, how to search for every reference on a rename, how long a command should
take, and the closing reminder. Running the build, lint and type-check stays,
as the condition for calling a change finished. The profile is read whenever
the system prompt is built.

```json
{
  "id": "claude-sonnet-5-5",
  "baseUrl": "https://api.anthropic.com",
  "envKey": "ANTHROPIC_API_KEY",
  "capabilities": { "promptProfile": "lean" }
}
```

The `O1CODE_PROMPT_PROFILE` environment variable (`lean` or `guided`) overrides
the model's profile for one run.

## Override reasoning capabilities

Set `capabilities.reasoning` on a model entry to override its reasoning format,
offered effort tiers and default. Known models inherit omitted fields from the
provider catalog at the selected endpoint; for example,
`"capabilities": { "reasoning": { "defaultEffort": "medium" } }` makes a
DashScope `qwen3.8-max` route use medium when no explicit effort is selected.
For an unknown alias, declare all three fields:

```json
{
  "id": "company-model-v2",
  "baseUrl": "https://gateway.example.com/v1",
  "envKey": "COMPANY_MODEL_API_KEY",
  "capabilities": {
    "reasoning": {
      "profile": "openai-effort",
      "efforts": ["low", "medium", "high"],
      "defaultEffort": "medium"
    }
  }
}
```

`efforts` replaces the supported subset of `low/medium/high/xhigh/max`.
An explicit default must belong to that subset. Profiles reuse existing formats:
Chat accepts `openai-effort`, `openai-reasoning`, `deepseek-openai`,
`dashscope-effort`, `dashscope-thinking` and `chat-template-thinking`;
Responses accepts `openai-reasoning`; Anthropic accepts `anthropic-manual`,
`anthropic-adaptive` and `deepseek-anthropic`; Gemini/Vertex uses `gemini`.
The two toggle-only profiles omit `efforts` and `defaultEffort`. Gemini uses
low/medium/high. An adaptive profile selects adaptive thinking even when a
legacy manual budget is configured. Existing complete capability declarations
continue to work.

Reasoning changes apply before the next user prompt. Its requests, retries and
child agents share the captured reasoning configuration. Invalid updates retain
the previous configuration and log the model/field error. Invalid declarations
in fresh sessions safely fall back to the existing model behavior. Explicit user choices
and provider-native overrides in `reasoning`, `samplingParams` and `extra_body`
retain their existing precedence; a model default is not saved as a user choice.
This mechanism does not change endpoint, credential or image-model lifecycles.

## Configuration Examples by Auth Type

Below are comprehensive configuration examples for different authentication types, showing the available parameters and their combinations.

### Supported Auth Types

Use one of the built-in provider ids below, or map a custom id with `providerProtocol`:

| Effective protocol | Description                                                                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `openai`           | OpenAI-compatible APIs. Defaults to Chat Completions; set a model's `wireApi` to `responses` for the Responses API.                             |
| `anthropic`        | Anthropic Claude API                                                                                                                            |
| `gemini`           | Google Gemini API                                                                                                                               |
| `vertex-ai`        | Google Vertex AI (uses the `gemini` protocol and the `@google/genai` SDK in Vertex AI mode; selecting it sets `GOOGLE_GENAI_USE_VERTEXAI=true`) |

> [!note]
> Vertex AI entries can authenticate with **Application Default Credentials**. Set `GOOGLE_CLOUD_PROJECT` (and optionally `GOOGLE_CLOUD_LOCATION`, which defaults to `global`) and leave `envKey` unset, along with every other key source the resolver reads: `GOOGLE_API_KEY`, a saved credential, and the CLI key flags. Any API key value that reaches a Vertex entry switches the Google SDK to Vertex Express mode, which ignores the project, the location and your ADC credentials. An entry that declares an `envKey` is never routed to ADC, so a key that fails to be injected keeps failing on that variable instead of silently authenticating as a different principal.

> [!warning]
> A provider id that is neither a built-in protocol nor mapped via `providerProtocol` (e.g. a typo like `"openai-custom"`) cannot be routed, so its whole entry is **skipped** with a warning — its models simply won't appear in the `/model` picker. Use one of the supported auth type values above for built-in providers, or add a [`providerProtocol`](#custom-provider-ids-providerprotocol) mapping for a custom id.

### Custom provider ids (`providerProtocol`)

Built-in provider ids (`openai`, `gemini`, `anthropic`, `vertex-ai`) are routed to their SDK protocol automatically. To use a **custom** provider id — for example to group several OpenAI-compatible endpoints under a friendlier name — declare it under `modelProviders` and map it to a built-in protocol with the top-level `providerProtocol` setting:

```json
{
  "modelProviders": {
    "acme": [
      {
        "id": "my-model",
        "envKey": "ACME_API_KEY",
        "baseUrl": "https://acme.example.com/v1"
      }
    ]
  },
  "providerProtocol": {
    "acme": "openai"
  }
}
```

Without a matching `providerProtocol` entry, a custom provider id is skipped (see the warning above).

### Selecting the OpenAI API

Set `wireApi` beside `id`, `envKey`, and `baseUrl` on an OpenAI-compatible model:

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "my-model",
        "wireApi": "responses",
        "envKey": "OPENAI_API_KEY",
        "baseUrl": "https://api.openai.com/v1"
      }
    ]
  },
  "security": { "auth": { "selectedType": "openai" } },
  "model": { "name": "my-model" }
}
```

The supported values are `chat-completions` and `responses`. Omitting `wireApi` uses Chat Completions for `openai`, including custom providers mapped to `openai`. Other values, or `wireApi` on an Anthropic, Gemini, or Vertex AI model, are configuration errors.

Use `openai` with per-model `wireApi` for new configurations. The `modelProviders.openai-responses` format and `providerProtocol` mappings to `openai-responses` released in v0.23.3 remain readable. Explicit provider mappings take precedence over bucket names; explicit `wireApi` takes precedence over either OpenAI protocol. Loading does not rewrite settings or change credential references. Reconfiguration writes the selected routes in the new format and removes only their matching old entries in the writable scope; entries under a provider id that contains a dot are left in place, and unrelated models, endpoints, APIs and scopes remain unchanged. `api` is not an alias for `wireApi`.

`wireApi` is local routing metadata; it does not belong in `generationConfig` or `extra_body` and is not sent in the request body. New custom setup shares one credential slot for the same OpenAI endpoint across both APIs, so rotating that key updates both routes. Manually configured models can use distinct explicit `envKey` references when independent credentials are needed. In `/auth` → Custom, select OpenAI-compatible and then the API format.

At startup, `selectedType: "openai"` can resolve a model explicitly configured with `wireApi: "responses"` when there is no matching Chat route at the selected configured endpoint. The model picker and recorded sessions retain the effective protocol (`openai` or `openai-responses`) so both routes can be selected and resumed independently. No endpoint detection or automatic fallback occurs when an API request fails.

### Transports Used for API Requests

The effective model protocol determines the transport. Both OpenAI APIs use the `openai` provider group; `wireApi` selects Chat Completions or Responses:

| Effective protocol | Transport                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `openai`           | [`openai`](https://www.npmjs.com/package/openai) - Official OpenAI Node.js SDK                                     |
| `openai-responses` | Direct HTTP/SSE calls to `/v1/responses` (no SDK); embeddings use [`openai`](https://www.npmjs.com/package/openai) |
| `anthropic`        | [`@anthropic-ai/sdk`](https://www.npmjs.com/package/@anthropic-ai/sdk) - Official Anthropic SDK                    |
| `gemini`           | [`@google/genai`](https://www.npmjs.com/package/@google/genai) - Official Google GenAI SDK                         |

This means the `baseUrl` you configure should be compatible with the corresponding transport's expected API format. For example, `wireApi: "responses"` requires a Responses-compatible endpoint.

### OpenAI-compatible providers (`openai`)

This auth type supports not only OpenAI's official API but also any OpenAI-compatible endpoint, including gateways that aggregate several providers. Connect a gateway through `/auth` → **Custom** with its base URL.

```json
{
  "env": {
    "OPENAI_API_KEY": "sk-your-actual-openai-key-here"
  },
  "modelProviders": {
    "openai": [
      {
        "id": "gpt-4o",
        "name": "GPT-4o",
        "envKey": "OPENAI_API_KEY",
        "baseUrl": "https://api.openai.com/v1",
        "generationConfig": {
          "timeout": 60000,
          "maxRetries": 3,
          "retryInitialDelayMs": 3000,
          "retryMaxDelayMs": 30000,
          "enableCacheControl": true,
          "contextWindowSize": 128000,
          "modalities": {
            "image": true
          },
          "customHeaders": {
            "X-Client-Request-ID": "req-123"
          },
          "extra_body": {
            "enable_thinking": true,
            "service_tier": "priority"
          },
          "samplingParams": {
            "temperature": 0.2,
            "top_p": 0.8,
            "max_tokens": 4096,
            "presence_penalty": 0.1,
            "frequency_penalty": 0.1
          }
        }
      },
      {
        "id": "gpt-4o-mini",
        "name": "GPT-4o Mini",
        "envKey": "OPENAI_API_KEY",
        "baseUrl": "https://api.openai.com/v1",
        "generationConfig": {
          "timeout": 30000,
          "samplingParams": {
            "temperature": 0.5,
            "max_tokens": 2048
          }
        }
      }
    ]
  }
}
```

When pointing an entry at a hosted OpenAI-compatible gateway, set `baseUrl` to the API's `/v1` root (for example, `https://gateway.example.com/v1`) rather than the full `/v1/chat/completions` path — the SDK appends the request path itself.

### OpenAI Responses API (`openai-responses`)

Use `openai` with `wireApi: "responses"` to target OpenAI's `/v1/responses` endpoint. When the endpoint returns encrypted reasoning with visible thought text, it replays prior-turn reasoning across turns and `--resume` via `reasoning.encrypted_content`. Compatible endpoints that stream `response.reasoning_text.delta` also display their reasoning, but endpoints without `encrypted_content` cannot replay the opaque reasoning state. Use `reasoning.effort` (not `extra_body.enable_thinking`, which the Chat Completions wires use) to control reasoning intensity.

```json
{
  "env": {
    "OPENAI_API_KEY": "sk-your-actual-openai-key-here"
  },
  "modelProviders": {
    "openai": [
      {
        "id": "gpt-5.1",
        "wireApi": "responses",
        "name": "GPT-5.1 (Responses API)",
        "envKey": "OPENAI_API_KEY",
        "baseUrl": "https://api.openai.com/v1",
        "generationConfig": {
          "timeout": 60000,
          "reasoning": {
            "effort": "high"
          },
          "samplingParams": {
            "temperature": 0.7,
            "max_tokens": 4096
          }
        }
      }
    ]
  }
}
```

> [!note]
> `extra_body` on this wire is fill-only: a key is written to the request body only when the generated request has no value for it, so it cannot override a field the pipeline already set (`model`, `input`, `reasoning`, `temperature`, `max_output_tokens`, ...). The legacy `enable_thinking` key is the one exception to even that — it is removed rather than forwarded (it isn't a Responses API field), and translated into `reasoning.effort: "medium"` when no explicit `reasoning` is set. Set `reasoning.effort` directly instead of `extra_body.enable_thinking` for this provider.

### Anthropic (`anthropic`)

Claude Opus 5.5, Sonnet 5.5, and Fable and Mythos from 5.1 on reject forced tool selection. For
structured side queries on these models, the request uses automatic tool selection with an explicit
instruction to answer through the tool; a raw JSON object in the response text is read as well.
Models that accept forced selection keep it.

```json
{
  "env": {
    "ANTHROPIC_API_KEY": "sk-ant-your-actual-anthropic-key-here"
  },
  "modelProviders": {
    "anthropic": [
      {
        "id": "claude-3-5-sonnet",
        "name": "Claude 3.5 Sonnet",
        "envKey": "ANTHROPIC_API_KEY",
        "baseUrl": "https://api.anthropic.com/v1",
        "generationConfig": {
          "timeout": 120000,
          "maxRetries": 3,
          "contextWindowSize": 200000,
          "samplingParams": {
            "temperature": 0.7,
            "max_tokens": 8192,
            "top_p": 0.9
          }
        }
      },
      {
        "id": "claude-3-opus",
        "name": "Claude 3 Opus",
        "envKey": "ANTHROPIC_API_KEY",
        "baseUrl": "https://api.anthropic.com/v1",
        "generationConfig": {
          "timeout": 180000,
          "samplingParams": {
            "temperature": 0.3,
            "max_tokens": 4096
          }
        }
      }
    ]
  }
}
```

### Google Gemini (`gemini`)

```json
{
  "env": {
    "GEMINI_API_KEY": "AIza-your-actual-gemini-key-here"
  },
  "modelProviders": {
    "gemini": [
      {
        "id": "gemini-2.0-flash",
        "name": "Gemini 2.0 Flash",
        "envKey": "GEMINI_API_KEY",
        "baseUrl": "https://generativelanguage.googleapis.com",
        "capabilities": {
          "vision": true
        },
        "generationConfig": {
          "timeout": 60000,
          "maxRetries": 2,
          "contextWindowSize": 1000000,
          "schemaCompliance": "auto",
          "samplingParams": {
            "temperature": 0.4,
            "top_p": 0.95,
            "max_tokens": 8192,
            "top_k": 40
          }
        }
      }
    ]
  }
}
```

For a vision model that can also follow the normal O1-Code agent policy and use tools, opt in to full-turn image routing with both capabilities:

```json
"capabilities": {
  "vision": true,
  "agent": true
}
```

When a text-only primary uses that model as its configured vision fallback, the complete image-bearing turn stays on that exact provider, model, and endpoint across tool calls and retries. The next independent turn returns to the primary, and each model request receives only media modalities supported by its target. Omit `agent` (or set it to `false`) to keep the safer Vision Bridge transcription flow.

### Local Self-Hosted Models (via OpenAI-compatible API)

Most local inference servers (vLLM, Ollama, LM Studio, etc.) provide an OpenAI-compatible API endpoint. `/auth` → **Local** has presets for **Ollama** (`http://127.0.0.1:11434/v1`), **LM Studio** (`http://127.0.0.1:1234/v1`) and **Other local server** (a port or any URL); the dialog detects the first two on their ports. They ask for no key and save the placeholder key `local`, because OpenAI clients refuse an empty one. To configure them by hand, use the `openai` auth type with a local `baseUrl`:

```json
{
  "env": {
    "OLLAMA_API_KEY": "ollama",
    "VLLM_API_KEY": "not-needed",
    "LMSTUDIO_API_KEY": "lm-studio"
  },
  "modelProviders": {
    "openai": [
      {
        "id": "qwen2.5-7b",
        "name": "Qwen2.5 7B (Ollama)",
        "envKey": "OLLAMA_API_KEY",
        "baseUrl": "http://localhost:11434/v1",
        "generationConfig": {
          "timeout": 300000,
          "streamIdleTimeoutMs": 600000,
          "maxRetries": 1,
          "contextWindowSize": 32768,
          "samplingParams": {
            "temperature": 0.7,
            "top_p": 0.9,
            "max_tokens": 4096
          }
        }
      },
      {
        "id": "llama-3.1-8b",
        "name": "Llama 3.1 8B (vLLM)",
        "envKey": "VLLM_API_KEY",
        "baseUrl": "http://localhost:8000/v1",
        "generationConfig": {
          "timeout": 120000,
          "maxRetries": 2,
          "contextWindowSize": 128000,
          "samplingParams": {
            "temperature": 0.6,
            "max_tokens": 8192
          }
        }
      },
      {
        "id": "local-model",
        "name": "Local Model (LM Studio)",
        "envKey": "LMSTUDIO_API_KEY",
        "baseUrl": "http://localhost:1234/v1",
        "generationConfig": {
          "timeout": 60000,
          "samplingParams": {
            "temperature": 0.5
          }
        }
      }
    ]
  }
}
```

For queued or slow local OpenAI-compatible servers, `streamIdleTimeoutMs`
controls how long this model may stay silent between streamed chunks. It
overrides the global `O1CODE_STREAM_IDLE_TIMEOUT_MS` value for the selected
provider entry; set it to `0` to disable the idle guard. The separate 15-minute
stream lifetime cap still applies unless `O1CODE_STREAM_MAX_LIFETIME_MS` is raised
or disabled.

For local servers that don't require authentication, you can use any placeholder value for the API key:

```bash
# For Ollama (no auth required)
export OLLAMA_API_KEY="ollama"

# For vLLM (if no auth is configured)
export VLLM_API_KEY="not-needed"
```

> [!note]
>
> The `extra_body` parameter is **only supported for OpenAI-compatible providers** (`openai`). It is ignored for Anthropic, and Gemini providers. On `openai-responses` the `enable_thinking` key is translated rather than forwarded — see the [OpenAI Responses API](#openai-responses-api-openai-responses) note.

> [!note]
>
> **About `envKey`**: The `envKey` field specifies the **name of an environment variable**, not the actual API key value. For the configuration to work, you need to ensure the corresponding environment variable is set with your real API key. There are two ways to do this:
>
> - **Option 1: Using a `.env` file** (recommended for security):
>   ```bash
>   # ~/.o1-code/.env (or project root)
>   OPENAI_API_KEY=sk-your-actual-key-here
>   ```
>   Be sure to add `.env` to your `.gitignore` to prevent accidentally committing secrets.
> - **Option 2: Using the `env` field in `settings.json`** (as shown in the examples above):
>   ```json
>   {
>     "env": {
>       "OPENAI_API_KEY": "sk-your-actual-key-here"
>     }
>   }
>   ```
>
> Each provider example includes an `env` field to illustrate how the API key should be configured.

## Alibaba Cloud Coding Plan

Alibaba Cloud Coding Plan provides a pre-configured set of models optimized for coding tasks. This feature is available for users with Alibaba Cloud Coding Plan API access and offers a simplified setup experience with automatic model configuration updates.

### Overview

When you authenticate with an Alibaba Cloud Coding Plan API key using the `/auth` command, O1-Code automatically configures the following models:

| Model ID               | Name                 | Description                                               |
| ---------------------- | -------------------- | --------------------------------------------------------- |
| `qwen3.5-plus`         | qwen3.5-plus         | Advanced model with thinking enabled                      |
| `qwen3.6-plus`         | qwen3.6-plus         | Latest model with thinking enabled (Pro subscribers only) |
| `qwen3.7-plus`         | qwen3.7-plus         | Advanced model with thinking enabled                      |
| `qwen3-coder-plus`     | qwen3-coder-plus     | Optimized for coding tasks                                |
| `qwen3-coder-next`     | qwen3-coder-next     | Experimental coding model                                 |
| `qwen3-max-2026-01-23` | qwen3-max-2026-01-23 | Latest max model with thinking enabled                    |
| `glm-5`                | glm-5                | GLM model with thinking enabled                           |
| `glm-4.7`              | glm-4.7              | GLM model with thinking enabled                           |
| `kimi-k2.5`            | kimi-k2.5            | Kimi model with thinking and vision/video support         |
| `MiniMax-M2.5`         | MiniMax-M2.5         | MiniMax model with thinking enabled                       |

The "Name" column matches the model id: the preset does not define a
separate display name, so the `/model` picker shows the raw id.

### Setup

1. Obtain an Alibaba Cloud Coding Plan API key:
   - **China**: <https://bailian.console.aliyun.com/?tab=model#/efm/coding_plan>
   - **International**: <https://modelstudio.console.alibabacloud.com/?tab=dashboard#/efm/coding_plan>
2. Run the `/auth` command in O1-Code
3. Select **API key** → **Alibaba Cloud**, then choose **Coding Plan**
4. Select your region
5. Enter your API key when prompted

The models will be automatically configured and added to your `/model` picker.

### Regions

Alibaba Cloud Coding Plan supports two regions:

| Region               | Endpoint                                        | Description             |
| -------------------- | ----------------------------------------------- | ----------------------- |
| China                | `https://coding.dashscope.aliyuncs.com/v1`      | Mainland China endpoint |
| Global/International | `https://coding-intl.dashscope.aliyuncs.com/v1` | International endpoint  |

The region is selected during authentication and stored in `settings.json` under the `modelProviders` configuration. To switch regions, re-run the `/auth` command and select a different region.

### API Key Storage

When you configure Coding Plan through the `/auth` command, the API key is saved in `~/.o1-code/credentials/coding-plan.json`, not in `settings.json`; the model entries name it with `"credential": "coding-plan"`. A `BAILIAN_CODING_PLAN_API_KEY` variable set in your shell or a `.env` file still takes priority over the saved key. To forget the saved key, run `o1-code auth logout coding-plan`.

### Automatic Updates

Coding Plan model configurations are versioned. When O1-Code detects a newer version of the model template, you will be prompted to update. Accepting the update will:

- Replace the existing Coding Plan model configurations with the latest versions
- Preserve any custom model configurations you've added manually
- Leave your selected model unchanged; if it is no longer in the updated
  configuration, use `/model` to choose a new one

The update process refreshes the model configurations and features without
changing your selected model.

### Manual Configuration (Advanced)

If you prefer to manually configure Coding Plan models, you can add them to your `settings.json` like any OpenAI-compatible provider:

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "qwen3-coder-plus",
        "name": "qwen3-coder-plus",
        "description": "Qwen3-Coder via Alibaba Cloud Coding Plan",
        "envKey": "YOUR_CUSTOM_ENV_KEY",
        "baseUrl": "https://coding.dashscope.aliyuncs.com/v1"
      }
    ]
  }
}
```

> [!note]
>
> When using manual configuration:
>
> - You can use any environment variable name for `envKey`
> - You do not need to configure `codingPlan.*`
> - **Automatic updates will not apply** to manually configured Coding Plan models

> [!warning]
>
> If you also use automatic Coding Plan configuration, automatic updates may overwrite your manual configurations if they use the same `envKey` and `baseUrl` as the automatic configuration. To avoid this, ensure your manual configuration uses a different `envKey` if possible.

## Resolution Layers and Atomicity

The effective auth/model/credential values are chosen per field using the following precedence (first present wins). You can combine `--auth-type` with `--model` to point directly at a provider entry; these CLI flags run before other layers.

| Layer (highest → lowest)   | authType                           | model                                           | apiKey                                                                 | baseUrl                                            | apiKeyEnvKey           | proxy                             |
| -------------------------- | ---------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------- | ---------------------- | --------------------------------- |
| Programmatic overrides     | `/auth`                            | `/auth` input                                   | `/auth` input                                                          | `/auth` input                                      | —                      | —                                 |
| Model provider selection   | —                                  | `modelProvider.id`                              | `env[modelProvider.envKey]`, then the saved `modelProvider.credential` | `modelProvider.baseUrl`                            | `modelProvider.envKey` | —                                 |
| CLI arguments              | `--auth-type`                      | `--model`                                       | `--openai-api-key`                                                     | `--openai-base-url`                                | —                      | —                                 |
| Environment variables      | —                                  | Provider-specific mapping (e.g. `OPENAI_MODEL`) | Provider-specific mapping (e.g. `OPENAI_API_KEY`)                      | Provider-specific mapping (e.g. `OPENAI_BASE_URL`) | —                      | —                                 |
| Settings (`settings.json`) | `security.auth.selectedType`       | `model.name`                                    | —                                                                      | —                                                  | —                      | —                                 |
| Default / computed         | Falls back to the built-in default | Built-in default model                          | —                                                                      | —                                                  | —                      | `Config.getProxy()` if configured |

\*When present, CLI auth flags override settings. Otherwise, `security.auth.selectedType` or the implicit default determine the auth type. OpenAI is the only auth type surfaced without extra configuration.

> [!note]
>
> `--openai-api-key` and `--openai-base-url` are the only credential CLI flags. They apply to the active OpenAI-compatible provider regardless of its name — there are no `--anthropic-*` / `--gemini-*` credential flags. Provider-specific credentials that aren't passed on the CLI are resolved from environment variables (see the row below).

> [!note]
>
> `settings.json` holds no key: `security.auth.apiKey` and `security.auth.baseUrl` are not read. A key comes from the entry's `envKey` variable, then from the saved credential the entry names, then from the credential saved under the id of its preset. A key read from the store is also set in the entry's unset variable for the running process, so `${VAR}` placeholders naming it (for example in `customHeaders`) keep working; it is never written to disk.

## Generation Config Layering: The Impermeable Provider Layer

The configuration resolution follows a strict layering model with one crucial rule: **the modelProvider layer is impermeable**.

### How it works

1. **When a modelProvider model IS selected** (e.g., via `/model` command choosing a provider-configured model):
   - The entire `generationConfig` from the provider is applied **atomically**
   - **The provider layer is completely impermeable** — lower layers (CLI, env, settings) do not participate in generationConfig resolution at all
   - All fields defined in `modelProviders[].generationConfig` use the provider's values
   - All fields **not defined** by the provider are set to `undefined` (not inherited from settings)
   - This ensures provider configurations act as a complete, self-contained "sealed package"

   If a model is listed in `modelProviders`, put all model-specific
   generation settings for that model in the matching provider entry. Top-level
   `model.generationConfig` values, including `contextWindowSize`,
   `modalities`, `customHeaders`, and `extra_body`, are ignored for provider
   models. Configure those fields under
   `modelProviders[authType][].generationConfig` for them to apply.

2. **When NO modelProvider model is selected** (e.g., using `--model` with a raw model ID, or using CLI/env/settings directly):
   - The resolution falls through to lower layers
   - Fields are populated from CLI → env → settings → defaults
   - This creates a **Runtime Model** (see next section)

### Per-field precedence for `generationConfig`

| Priority | Source                                        | Behavior                                                                                                 |
| -------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1        | Programmatic overrides                        | Runtime `/model`, `/auth` changes                                                                        |
| 2        | `modelProviders[authType][].generationConfig` | **Impermeable layer** - completely replaces all generationConfig fields; lower layers do not participate |
| 3        | `settings.model.generationConfig`             | Only used for **Runtime Models** (when no provider model is selected)                                    |
| 4        | Content-generator defaults                    | Provider-specific defaults (e.g., OpenAI vs Gemini) - only for Runtime Models                            |

### Dynamic values in `customHeaders`

A `customHeaders` value may contain the placeholder `${session_id}`, which is
expanded per request with the current O1-Code session ID. Use it for gateways
that require a stable per-conversation identifier — OpenCode Go, for example,
rejects requests without `x-opencode-session`:

```json
{
  "generationConfig": {
    "customHeaders": {
      "x-opencode-session": "${session_id}"
    }
  }
}
```

Because the value is resolved per request rather than baked into the SDK client,
`/new` and `/resume` rotate it without a restart.

⚠️ **Two steps are required.** The provider entry above is only half of it — a
placeholder is inert until you also switch on
[`outboundCorrelation.allowDynamicHeaderValues`](settings.md#outboundcorrelation):

```json
{
  "outboundCorrelation": {
    "allowDynamicHeaderValues": true
  }
}
```

Until you do, a value containing a placeholder is **dropped** rather than sent,
and O1-Code prints a warning at startup naming the header and this setting.
The header is never sent with a literal `${session_id}` in it.

The switch is global because it is a consent decision, separate from _where_ the
value goes: an expanded value carries live session state to whoever receives it,
and the switch controls only whether `${session_id}` may be expanded. It does not
identify which settings source supplied the header.

**Privacy note:** the session ID is a stable identifier for the life of a
conversation, so any host you send it to can group every request of that
conversation. Which hosts those are is decided by which provider entries carry
the header — there is no separate host list to keep in sync with your `baseUrl`.

### OrganizaOne gateway continuity

The OrganizaOne connection sends `x-o1gw-conversation-id` automatically for
Messages and Chat Completions, including its device-code tunnel. It uses the
session UUID and records continuity state with the existing chat recorder.
Chat recording must be enabled. Resume a session created with this support to
retain its identity and selected route; `/new` starts an empty conversation with
a new identity. Older or imported histories are supplied as authenticated input
under the current session identity; a missing local continuity record does not
erase the history or require a new conversation.

Chat Completions sends standalone runtime reminders separately from the user's
text, so the gateway can recognize the same observable history after a resume.
This changes the request projection, preserving every part and the local history.

Loading the bundled `review` skill keeps a new gateway conversation's tool contract.
When review activation is permitted, the client prepares the `workflow`
declaration before the first request. Declaring it does not enable execution:
the skill must still activate workflows, and folder trust, explicit workflow
opt-out and tool permissions continue to apply. Deferred-tool discovery uses
the same declared set for the gateway and the prompt in new conversations,
including after resume. A new conversation declares every built-in tool and
keeps MCP tools behind `tool_search` and `tool_call`, so the set neither grows
with the servers' schemas nor changes as servers connect. Conversations the
gateway already accepted retain their original tool set and prompt policy;
previously recorded tool contracts are not extended retroactively.
Changed instructions and tool schemas are sent to the gateway for validation.
The updated client-history contract can initialize a fresh native context with
that input; the client does not reuse another session's native callbacks.

The client verifies `/v1/models` through the selected connection. Account,
private-account and group routes keep the complete discovered ID as `model`;
display names do not affect routing. Advertised limits and reasoning capabilities
take precedence over guesses from a native model name. A missing route causes an
error instead of selecting another account. Reserved conversation routes do not
support Responses or embeddings.
Generation settings cannot override the selected route's `model` on the wire.

Independent title, summary, compaction and suggestion producers consult
`/v1/key` for `conversation_operations` version 1 and its supported purposes.
They use a separate operation ID and provide conversation material as source input,
not as an authenticated assistant/tool history. Other independent tasks use a
separate conversation identity. Forks receive independent identities and the
parent's material as explicit source input, without inheriting pending tool
callbacks. Existing summary, fast and automatic compaction remain available;
tool calls and results stay paired, and the resulting history becomes input to
the next gateway request.

Managed memory-agent runs also use an independent identity for each invocation,
retained across that agent's tool rounds. Prior conversation material becomes
explicit source input; the agent does not inherit the main conversation's
authenticated assistant/tool chain. Concurrent memory tasks keep separate IDs
and restore the parent agent's context when they finish.

Selecting another model or account on the same o1-gateway (installation or
your own accounts) switches immediately. Since o1-gateway 11.9.0 (conversation
contract v2), the gateway continues natively when it can and otherwise starts a
fresh context on the selected account from the conversation history. No transfer
and no permission prompt is needed. Selecting a route on another gateway
endpoint or provider still asks permission before the history is sent there;
Cancel retains the original selection. Pending tools or a generation still in
progress must finish before changing the destination; other sessions remain
independent.

Native transfer is separate: `/v1/conversations/transfer` prepares the exact
request with a short-lived, single-use token and retains its same-provider,
same-native-model and verified-completion requirements. Groups continue to
follow the server's advertised policy and confirmation request. A generic 429
never authorizes account fallback.

Continuity conflicts, timeouts and stream failures stop without replaying the
request, replacing its identity or choosing another account. A later explicit
request retains the same identity and history and reaches the gateway, which
validates continuity, ownership and any authorized account transfer. Local
`pending` or `uncertain` metadata does not permanently block that attempt.
A valid terminal response remains complete when the consumer closes before EOF;
text or a tool call alone does not prove completion. Known request refusals stay
distinct from uncertain execution. Cancellation before dispatch sends nothing;
cancellation after dispatch records the interruption without claiming remote
execution stopped. Starting a new empty conversation is a separate action.
Gateway restart recovery
with pending tools, abrupt process loss or changed Copilot credentials remains
subject to the server's documented limitations.

Server refusals retain their safe message, status and code when supplied,
including streamed refusals. HTTP 409 alone does not mean account ownership
failed. Some gateway stream adapters omit specific codes or statuses; the client
cannot reconstruct missing fields and does not invent them. These recovery,
selection and compaction behaviors require the gateway's authenticated
client-history contract, published in gateway 11.5.5; an older deployed gateway
can still refuse them.

Persistent stream-json sessions keep their recorder and writer ownership after
a failed turn. The error is reported once, and a later explicit request uses the
same conversation; process cleanup runs when the session actually closes.
If a headless turn is interrupted after tool results are finalized, those
results remain in live history as well as the recording. Missing results stay
unknown; they do not authorize repeating an operation automatically.

Use gateway 11.4.1 or newer for live Copilot model/effort changes with runtime
reminders; that version corrects verified-history replay for this transition.

### Atomic field treatment

The following fields are treated as atomic objects - provider values completely replace the entire object, no merging occurs:

- `samplingParams` - Temperature, top_p, max_tokens, etc.
- `customHeaders` - Custom HTTP headers (may contain `${session_id}`; see [Dynamic values](#dynamic-values-in-customheaders))
- `extra_body` - Extra request body parameters

### Example

```jsonc
// User settings (~/.o1-code/settings.json)
{
  "model": {
    "generationConfig": {
      "timeout": 30000,
      "samplingParams": { "temperature": 0.5, "max_tokens": 1000 }
    }
  }
}

// modelProviders configuration
{
  "modelProviders": {
    "openai": [{
      "id": "gpt-4o",
      "envKey": "OPENAI_API_KEY",
      "generationConfig": {
        "timeout": 60000,
        "samplingParams": { "temperature": 0.2 }
      }
    }]
  }
}
```

When `gpt-4o` is selected from modelProviders:

- `timeout` = 60000 (from provider, overrides settings)
- `samplingParams.temperature` = 0.2 (from provider, completely replaces settings object)
- `samplingParams.max_tokens` = **undefined** (not defined in provider, and provider layer does not inherit from settings — fields are explicitly set to undefined if not provided)

When using a raw model via `--model gpt-4` (not from modelProviders, creates a Runtime Model):

- `timeout` = 30000 (from settings)
- `samplingParams.temperature` = 0.5 (from settings)
- `samplingParams.max_tokens` = 1000 (from settings)

The merge strategy for `modelProviders` itself is REPLACE: the entire `modelProviders` from project settings will override the corresponding section in user settings, rather than merging the two.

## Reasoning / thinking configuration

The optional `reasoning` field under `generationConfig` controls how aggressively the model reasons before responding. The Anthropic and Gemini converters always honor it. The OpenAI-compatible pipeline honors it **unless** `generationConfig.samplingParams` is set. Known GPT-5 models and GPT-6 Astra are an exception: unrelated sampling keys do not suppress configured effort. See "Interaction with `samplingParams`" below.

```jsonc
{
  "modelProviders": {
    "openai": [
      {
        "id": "deepseek-v4-pro",
        "name": "DeepSeek V4 Pro",
        "baseUrl": "https://api.deepseek.com/v1",
        "envKey": "DEEPSEEK_API_KEY",
        "generationConfig": {
          // The four-tier scale:
          //   'low'    | 'medium' — server-mapped to 'high' on DeepSeek
          //   'high'   — default reasoning intensity
          //   'max'    — DeepSeek-specific extra-strong tier
          // Or set `false` to disable reasoning entirely.
          "reasoning": { "effort": "max" },
        },
      },
    ],
  },
}
```

### Per-provider behavior

| Protocol / provider                           | Wire shape                                                                               | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **OpenAI / DashScope** (`qwen3.8-max` family) | Flat `reasoning_effort: <effort>` body parameter                                         | The `/effort` tiers are passed through for any model id starting with `qwen3.8-max` (including dated snapshots and `-latest` aliases); DashScope applies any model-specific mapping. This family's ladder stops at `xhigh`, so a configured `max` is clamped to `xhigh` (logged once) rather than sent and rejected. An explicit `reasoning_effort` in `samplingParams` or `extra_body` is a verbatim override and is not clamped. When `reasoning_effort` and `thinking_budget` conflict, the normal `extra_body` > `samplingParams` > `reasoning` precedence keeps only the higher-priority field; an explicit same-layer pair keeps `reasoning_effort`, matching the provider's behavior before cross-layer resolution. If a static field wins, `/effort` reports that field instead of implying the requested tier is effective. When an effort tier wins, a conflicting `enable_thinking` is also dropped. An explicit `enable_thinking: false` in `extra_body` is honoured rather than dropped: it overrides the configured tier as `reasoning_effort: 'none'`, one of the few places `extra_body` does not win verbatim. Other Qwen models continue to map a selected effort to `enable_thinking: true`; a `reasoning_effort` override passes through there unless it conflicts with a `thinking_budget` (a pair DashScope rejects), in which case the inert `reasoning_effort` is dropped and both `enable_thinking` and `thinking_budget` survive. |
| **OpenAI / DeepSeek** (`api.deepseek.com`)    | Flat `reasoning_effort: <effort>` body parameter                                         | When `reasoning.effort` is set in the nested config shape, it's rewritten to flat `reasoning_effort` and `'low'`/`'medium'` are normalized to `'high'`, `'xhigh'` to `'max'` — mirroring DeepSeek's [server-side back-compat](https://api-docs.deepseek.com/zh-cn/api/create-chat-completion). Top-level `samplingParams.reasoning_effort` or `extra_body.reasoning_effort` overrides skip this normalization and ship verbatim. `max` is accepted only on a real DeepSeek hostname; a `deepseek`-named model on another host keeps the generic `xhigh` ceiling, matching the hostname gate on the reshape itself.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **OpenAI / Z.ai** (`z.ai`, `bigmodel.cn`)     | Flat `reasoning_effort: <effort>` body parameter                                         | GLM-5.2+ on a Z.ai host takes the full ladder, `max` included, and the nested `reasoning.effort` is rewritten to the flat field. Older GLM ids, and a `glm-*` model reached on any other host, keep the generic `xhigh` ceiling: the model name alone says nothing about what that endpoint accepts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **OpenAI** (other compatible servers)         | Known GPT-5 / GPT-6 Astra: flat `reasoning_effort`; other models: nested `reasoning`     | GPT effort is clamped in both directions to the supported subset for the known model. GPT-5.6 and GPT-6 Astra allow `max`, while earlier models have lower ceilings. Tiers below the model floor are raised: GPT-5 Pro accepts only `high`; GPT-5.2 Pro, GPT-5.4 Pro and GPT-5.5 Pro raise `low` to `medium`. OpenRouter retains nested `reasoning`. Unknown model names keep the generic `xhigh` ceiling and nested shape. Explicit reasoning values in `samplingParams` / `extra_body` bypass the configured-tier clamp.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **OpenAI Responses** (`openai-responses`)     | `reasoning: { effort, summary: "auto" }` plus `include: ["reasoning.encrypted_content"]` | Every tier passes through verbatim with no clamping. `extra_body.enable_thinking: true` is translated to `reasoning: { effort: "medium" }` when no explicit `reasoning` is set (and is never itself forwarded — it has no meaning on this wire); prefer setting `reasoning.effort` directly.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Anthropic** (real `api.anthropic.com`)      | `output_config: { effort }` plus the `effort-2025-11-24` beta header                     | Real Anthropic accepts `'low'`/`'medium'`/`'high'` only. `'max'` is **clamped to `'high'`** with a `debugLogger.warn` line (once per generator); if you want max effort, switch the baseURL to a DeepSeek-compatible endpoint that supports it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Anthropic** (`api.deepseek.com/anthropic`)  | Same `output_config: { effort }` + beta header                                           | `'max'` is passed through unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Gemini** (`@google/genai`)                  | `thinkingConfig: { includeThoughts: true, thinkingLevel }`                               | `'low'` → `LOW`, `'high'`/`'max'` → `HIGH`, others → `THINKING_LEVEL_UNSPECIFIED` (Gemini has no `MAX` tier).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

### `reasoning: false`

Setting `reasoning: false` (the literal boolean) explicitly disables thinking on models that support disabling — useful for cheap side queries that don't benefit from reasoning. This is honored at the request level too via `request.config.thinkingConfig.includeThoughts: false` for one-off calls (e.g. suggestion generation).

On a `api.deepseek.com` baseURL, the OpenAI pipeline emits the explicit `thinking: { type: 'disabled' }` field that DeepSeek V4+ requires — the server-side default is `'enabled'`, so simply omitting `reasoning_effort` would still pay thinking latency/cost. Self-hosted DeepSeek backends (sglang/vllm) and other OpenAI-compatible servers do **not** receive this field; if you need to disable thinking on those, inject `thinking: { type: 'disabled' }` (or whatever knob your inference framework exposes) via `samplingParams`/`extra_body`.

For known GPT models that allow disabling, non-OpenRouter endpoints receive `reasoning_effort: 'none'`; OpenRouter receives nested `reasoning: { enabled: false }` instead. Mandatory-thinking models reject off in model controls and omit unsupported disable values from requests, so `reasoning: false` cannot turn their thinking off. An explicit model reasoning capability takes precedence over the built-in tier list and selects the native disable field; OpenRouter keeps its provider-level disable behavior. The built-in mandatory set is `gpt-5`, `gpt-5-mini`, `gpt-5-nano`, `gpt-5-pro`, `gpt-5.1-codex`, `gpt-5.1-codex-max`, `gpt-5.2-codex`, `gpt-5.3-codex`, `gpt-5.2-pro`, `gpt-5.4-pro`, `gpt-5.5-pro`, and `gpt-6-astra`.

On an `openrouter.ai` baseURL, the OpenAI pipeline emits OpenRouter's provider-level `reasoning: { enabled: false }` field when reasoning is disabled. Mandatory-thinking models do not receive this disable field. Other OpenAI-compatible servers do not automatically receive this OpenRouter-specific field; use their native disable knob.

### Interaction with `samplingParams` (OpenAI-compatible only)

> [!warning]
>
> Except for known GPT models and models with explicit reasoning capabilities, when `generationConfig.samplingParams` is set on an OpenAI-compatible provider, the pipeline ships those keys to the wire **verbatim** and skips the separate `reasoning` injection entirely. So a config like `{ samplingParams: { temperature: 0.5 }, reasoning: { effort: 'max' } }` will silently drop the reasoning field on OpenAI/DeepSeek requests. A `reasoning` object placed inside `samplingParams` is your own value and ships unchanged while reasoning is enabled: the effort ceiling above applies only to the tier the pipeline injects from `/effort`.
>
> Known GPT-5 models and GPT-6 Astra keep configured effort alongside unrelated sampling keys. For example, `{ samplingParams: { temperature: 0.5 }, reasoning: { effort: 'max' } }` sends `temperature: 0.5` and flat `reasoning_effort: 'xhigh'` on GPT-5.4, or `'max'` on GPT-5.6 / GPT-6 Astra. On an `openrouter.ai` baseURL the same clamped tier ships as nested `reasoning: { effort }` instead. On non-OpenRouter endpoints, explicit flat reasoning overrides win; nullish or empty-string flat placeholders allow the configured tier. On OpenRouter, a sampling flat override suppresses configured nested effort unless explicit model capabilities inject it; an extra-body-only flat override does not replace the configured nested effort.
>
> DashScope first-party models are another exception: their provider reads `reasoning` directly and maps it to `reasoning_effort` or `enable_thinking`. On the qwen3.8-max family, provider-specific `samplingParams` fields still take precedence when the wire parameters conflict; on older qwen hybrids, a configured effort tier collapses to `enable_thinking: true`, which overrides a `samplingParams.enable_thinking` value.
>
> For other models, include the provider's reasoning knob directly when using `samplingParams` — for DeepSeek that is `samplingParams.reasoning_effort`. Known GPT models map configured effort automatically; only add a raw override when intentionally bypassing that mapping. Raw nested `reasoning`, including `null`, remains a whole-object override while reasoning is enabled. Disabling via `reasoning: false` or request-level `includeThoughts: false` removes the nested value, including raw overrides in either layer. Non-OpenRouter GPT requests then send `reasoning_effort: 'none'` when disabling is allowed; OpenRouter uses its nested disable field instead. Mandatory-thinking models receive neither substitute. Outside OpenRouter its meaning depends on the gateway, so model controls show the model default. Any raw override that blocks a configured tier causes an explicit tier change to fail without saving a preference. The thinking switch restores configured raw defaults after disabling only when they permit thinking. If the raw state or configured reasoning default is off, the thinking switch cannot be turned on and the saved preference is retained. This also applies when explicit capabilities omit a default tier or expose only a thinking toggle. An explicit default command still resets the preference. Remove the blocking raw override to choose a different tier.
>
> The Anthropic and Gemini converters are unaffected — they always read `reasoning.effort` directly regardless of `samplingParams`.

### `budget_tokens`

You can pin an exact thinking-token budget by including `budget_tokens` alongside `effort`:

```jsonc
"reasoning": { "effort": "high", "budget_tokens": 50000 }
```

For Anthropic this becomes `thinking.budget_tokens`. For OpenAI/DeepSeek the field is preserved but currently ignored by the server — `reasoning_effort` is the load-bearing knob.

## Provider Models vs Runtime Models

O1-Code distinguishes between two types of model configurations:

### Provider Model

- Defined in `modelProviders` configuration
- Has a complete, atomic configuration package
- When selected, its configuration is applied as an impermeable layer
- Appears in `/model` command list with full metadata (name, description, capabilities)
- Recommended for multi-model workflows and team consistency

### Runtime Model

- Created dynamically when using raw model IDs via CLI (`--model`), environment variables, or settings
- Not defined in `modelProviders`
- Configuration is built by "projecting" through resolution layers (CLI → env → settings → defaults)
- Automatically captured as a **RuntimeModelSnapshot** when a complete configuration is detected
- Allows reuse without re-entering credentials

### RuntimeModelSnapshot lifecycle

When you configure a model without using `modelProviders`, O1-Code automatically creates a RuntimeModelSnapshot to preserve your configuration:

```bash
# This creates a RuntimeModelSnapshot with ID: $runtime|openai|my-custom-model
o1-code --auth-type openai --model my-custom-model --openai-api-key $KEY --openai-base-url https://api.example.com/v1
```

The snapshot:

- Captures model ID, API key, base URL, and generation config
- Persists across sessions (stored in memory during runtime)
- Appears in the `/model` command list as a runtime option
- Can be switched to using `/model $runtime|openai|my-custom-model`

### Key differences

| Aspect                  | Provider Model                    | Runtime Model                              |
| ----------------------- | --------------------------------- | ------------------------------------------ |
| Configuration source    | `modelProviders` in settings      | CLI, env, settings layers                  |
| Configuration atomicity | Complete, impermeable package     | Layered, each field resolved independently |
| Reusability             | Always available in `/model` list | Captured as snapshot, appears if complete  |
| Team sharing            | Yes (via committed settings)      | No (user-local)                            |
| Credential storage      | Reference via `envKey` only       | May capture actual key in snapshot         |

### When to use each

- **Use Provider Models** when: You have standard models shared across a team, need consistent configurations, or want to prevent accidental overrides
- **Use Runtime Models** when: Quickly testing a new model, using temporary credentials, or working with ad-hoc endpoints

## Selection Persistence and Recommendations

> [!important]
>
> Define `modelProviders` in the user-scope `~/.o1-code/settings.json` whenever possible and avoid persisting credential overrides in any scope. Keeping the provider catalog in user settings prevents merge/override conflicts between project and user scopes and ensures `/auth` and `/model` updates always write back to a consistent scope.

- `/model` and `/auth` persist `model.name` (where applicable) and `security.auth.selectedType` to the closest writable scope that already defines `modelProviders`; otherwise they fall back to the user scope. This keeps workspace/user files in sync with the active provider catalog.
- Without `modelProviders`, the resolver mixes CLI/env/settings layers, creating Runtime Models. This is fine for single-provider setups but cumbersome when frequently switching. Define provider catalogs whenever multi-model workflows are common so that switches stay atomic, source-attributed, and debuggable.
