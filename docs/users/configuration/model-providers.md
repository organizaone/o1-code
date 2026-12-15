# Model Providers

O1-Code works with any model provider you give it by URL, over the OpenAI-compatible, Anthropic
or Gemini APIs. The `/auth` dialog sets a provider up for you; this page shows how to declare
providers and models by hand in `settings.json`, so `/model` can switch between them.

## Overview

`modelProviders` maps a provider id to a list of models. The built-in provider ids are:

| Provider id | API                                                                                 |
| ----------- | ----------------------------------------------------------------------------------- |
| `openai`    | OpenAI-compatible APIs: Chat Completions by default, or the Responses API per model |
| `anthropic` | Anthropic Messages API                                                              |
| `gemini`    | Google Gemini API                                                                   |
| `vertex-ai` | Google Vertex AI                                                                    |

Each model entry takes these fields:

| Field              | Required | Description                                                                   |
| ------------------ | -------- | ----------------------------------------------------------------------------- |
| `id`               | Yes      | Model id sent to the provider                                                 |
| `name`             | No       | Name shown in `/model`                                                        |
| `baseUrl`          | No       | Provider endpoint; defaults to the provider's own                             |
| `envKey`           | No       | Name of the environment variable that holds the API key (recommended)         |
| `wireApi`          | No       | For `openai` only: `chat-completions` (default) or `responses`                |
| `generationConfig` | No       | Request options for this model; see [Generation options](#generation-options) |
| `capabilities`     | No       | What the model supports, such as `vision`                                     |

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "gpt-4o",
        "name": "GPT-4o",
        "envKey": "OPENAI_API_KEY",
        "baseUrl": "https://api.openai.com/v1"
      }
    ],
    "anthropic": [
      {
        "id": "claude-sonnet-5-5",
        "name": "Claude Sonnet 5.5",
        "envKey": "ANTHROPIC_API_KEY",
        "baseUrl": "https://api.anthropic.com"
      }
    ]
  }
}
```

Edits to `modelProviders` are picked up by a running session: reopen `/model` to see them.

> [!note]
>
> `/auth` keeps one provider for conversation: connecting a provider with it replaces the
> conversation models of the others in your user `settings.json`. To offer several providers at
> once, declare them here by hand and do not run `/auth` afterwards. Saved keys are kept either
> way.

## API keys

`envKey` is the **name** of an environment variable, not the key itself. Set the variable in
your shell or in a `.env` file:

```bash
# ~/.o1-code/.env
OPENAI_API_KEY=sk-your-key-here
```

A key entered in `/auth` is saved encrypted outside `settings.json` and is used when the
variable is not set. See [Authentication](./auth.md).

## Examples

### OpenAI-compatible

Any OpenAI-compatible endpoint works, including gateways that aggregate several providers. Set
`baseUrl` to the API's `/v1` root, not the full `/v1/chat/completions` path.

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "deepseek-chat",
        "name": "DeepSeek Chat",
        "envKey": "DEEPSEEK_API_KEY",
        "baseUrl": "https://api.deepseek.com/v1",
        "generationConfig": {
          "timeout": 60000,
          "contextWindowSize": 128000,
          "samplingParams": { "temperature": 0.2, "max_tokens": 4096 }
        }
      }
    ]
  }
}
```

### OpenAI Responses API

Set `wireApi` to `responses` on the model:

```json
{
  "id": "gpt-5.1",
  "wireApi": "responses",
  "envKey": "OPENAI_API_KEY",
  "baseUrl": "https://api.openai.com/v1",
  "generationConfig": { "reasoning": { "effort": "high" } }
}
```

### Anthropic

```json
{
  "modelProviders": {
    "anthropic": [
      {
        "id": "claude-sonnet-5-5",
        "name": "Claude Sonnet 5.5",
        "envKey": "ANTHROPIC_API_KEY",
        "baseUrl": "https://api.anthropic.com",
        "generationConfig": {
          "contextWindowSize": 200000,
          "samplingParams": { "max_tokens": 8192 }
        }
      }
    ]
  }
}
```

### Google Gemini

```json
{
  "modelProviders": {
    "gemini": [
      {
        "id": "gemini-2.0-flash",
        "name": "Gemini 2.0 Flash",
        "envKey": "GEMINI_API_KEY",
        "baseUrl": "https://generativelanguage.googleapis.com",
        "capabilities": { "vision": true }
      }
    ]
  }
}
```

Vertex AI entries (`vertex-ai`) can use Application Default Credentials: set
`GOOGLE_CLOUD_PROJECT`, optionally `GOOGLE_CLOUD_LOCATION`, and leave `envKey` unset.

### Local models

Local servers such as Ollama, LM Studio and vLLM expose an OpenAI-compatible API. `/auth` →
**Local** detects Ollama and LM Studio on their default ports. By hand:

```json
{
  "modelProviders": {
    "openai": [
      {
        "id": "qwen2.5-7b",
        "name": "Qwen2.5 7B (Ollama)",
        "envKey": "OLLAMA_API_KEY",
        "baseUrl": "http://localhost:11434/v1",
        "generationConfig": { "timeout": 300000, "contextWindowSize": 32768 }
      }
    ]
  }
}
```

A local server that needs no key still needs a placeholder value, for example
`OLLAMA_API_KEY=ollama`.

### Custom provider ids

To group models under your own provider id, map the id to a built-in API with `providerProtocol`:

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
  "providerProtocol": { "acme": "openai" }
}
```

A provider id that is neither built in nor mapped is skipped with a warning. `providerProtocol`
is read at startup.

## Generation options

`generationConfig` holds the request options of one model:

| Option                | Description                                                                 |
| --------------------- | --------------------------------------------------------------------------- |
| `timeout`             | Request timeout in milliseconds; `0` disables it                            |
| `maxRetries`          | Retries after a failed request                                              |
| `contextWindowSize`   | Context window to assume when the built-in value is wrong for your endpoint |
| `samplingParams`      | `temperature`, `top_p`, `max_tokens` and other sampling parameters          |
| `reasoning`           | Reasoning effort; see [Reasoning](#reasoning)                               |
| `modalities`          | Input types the model accepts: `image`, `pdf`, `audio`, `video`             |
| `customHeaders`       | Extra HTTP headers sent with each request                                   |
| `extra_body`          | Extra request body fields, for OpenAI-compatible providers only             |
| `streamIdleTimeoutMs` | How long a streamed response may stay silent before it is retried           |

The `generationConfig` of a model listed in `modelProviders` replaces `model.generationConfig`
from settings as a whole; the two are never merged. `model.generationConfig` only applies to a
model that is not listed, such as one chosen with `--model`.

## Reasoning

`reasoning` sets how hard a reasoning model thinks. Use `/effort` during a session, or set a
default per model:

```json
"generationConfig": { "reasoning": { "effort": "high" } }
```

The tiers are `low`, `medium`, `high`, `xhigh` and `max`; a tier the model does not offer is
adjusted to the nearest one it does. `"reasoning": false` turns thinking off on models that
allow it. For Anthropic, `"budget_tokens"` beside `effort` sets an exact thinking budget.

On OpenAI-compatible providers, a reasoning field you put in `samplingParams` or `extra_body`
is sent as you wrote it and takes the place of this setting.

## Precedence

When the same value comes from more than one place, the first of these wins:

1. A choice made in the session with `/auth` or `/model`.
2. The selected model's entry in `modelProviders`.
3. Command-line arguments: `--model`, `--openai-api-key`, `--openai-base-url`.
4. Environment variables, such as `OPENAI_API_KEY` and `OPENAI_BASE_URL`.
5. `settings.json`: `model.name` and `security.auth.selectedType`.
6. Built-in defaults.

`/model` and `/auth` save your choice in the settings file that already defines
`modelProviders`, or in your user settings. Keep `modelProviders` in the user file
(`~/.o1-code/settings.json`) to avoid conflicts between project and user settings.
