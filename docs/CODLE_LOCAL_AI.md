# Codle Local AI and Bring Your Own Key

Rules, scans and safe repairs work with no AI provider. AI findings are extra.

## Provider order

For each analyze or repair request the backend picks one provider:

1. the provider the user saved (own key, or a local model);
2. a server-side Gemini key, then a server-side OpenAI key;
3. a local OpenAI-compatible server on loopback (Ollama by default).

If none answers, the request still returns rule findings. It never reports a
fake AI success.

## Local models

Ollama serves an OpenAI-compatible API at `http://127.0.0.1:11434/v1`.

```bash
ollama serve
ollama pull llama3.2
```

Environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `CODLE_LOCAL_AI_ENABLED` | `true` | Try the local server when no key is set |
| `CODLE_LOCAL_AI_BASE_URL` | `http://127.0.0.1:11434/v1` | OpenAI-compatible endpoint |
| `CODLE_LOCAL_AI_MODEL` | first model found | Model to use |
| `CODLE_ALLOW_REMOTE_LOCAL_AI` | `false` | Allow a non-loopback base URL |

The base URL is loopback-only by default. The server fetches that URL, so a
remote value would be a request-forgery path into the private network.

## Bring your own key

Each user can save one provider in the dashboard **AI providers** card:

- provider: `gemini`, `openai` or `local`;
- model name;
- API key (Gemini or OpenAI only).

The key is encrypted with `CODLE_SECRET_KEY` before it is stored and is never
returned to the browser. `has_key` is the only key state the API exposes.
Removing the setting falls back to the server default or the local model.

## API

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/v1/ai/providers` | none | Provider list, local reachability, model names |
| GET | `/api/v1/ai/settings` | bearer | The caller's saved provider, without the key |
| PUT | `/api/v1/ai/settings` | bearer | Save or replace the provider |
| DELETE | `/api/v1/ai/settings` | bearer | Remove the saved provider |
| POST | `/api/v1/ai/test` | bearer | Send one small request and report the answer |

`POST /ai/test` accepts the form values, so a user can test a key before saving.

## Safety

- AI output is separate from rule findings. AI issues use `rule_id`
  `ai-detected`; rule findings keep their rule id.
- Repairs stay user-approved. The dashboard, CLI and editor never apply an AI
  patch without a preview and an explicit Accept.
- A failed provider call returns no AI findings. The response does not invent a
  result.

## Verified in this environment

- `backend/test_ai_backend.py` starts a real OpenAI-compatible server on
  loopback, detects its model, uses it for `/analyze` with no API key, saves and
  removes a provider, rejects a remote base URL, and keeps settings isolated
  between two users. All 16 checks pass.
- Not verified: a real Ollama install and a real paid provider key. Neither
  exists in this environment.
