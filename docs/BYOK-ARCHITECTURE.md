# BYOK architecture

Status: code paths built; live xAI connection **not tested** because no `XAI_API_KEY` is available.

## Product rule

Codle uses customer-owned AI keys only. There is no central Codle key for customer traffic. Deterministic analysis and repair verification work without AI.

## Storage by client

| Client | Storage | Proof |
| --- | --- | --- |
| Desktop | Electron `safeStorage`, encrypted blob in the user data folder with mode `0600` | `desktop/electron/core/settings.ts` |
| CLI | `XAI_API_KEY` in the current shell only | `cli/src/index.ts` |
| Supabase | No key. Metadata only, if enabled later | `docs/SUPABASE-ARCHITECTURE.md` |

Desktop checks:

- `safeStorage.isEncryptionAvailable()` must be true.
- On Linux, a `basic_text` backend is treated as **unavailable**. Codle does not claim OS encryption when it is not present.
- If secure storage is unavailable, Codle refuses to save the key. It does not fall back to plaintext.
- The renderer never receives the key. It sends the key once to the main process over the narrow IPC channel.
- The key is never written to logs, config JSON, scan cache or the website.

CLI checks:

- The CLI reads `XAI_API_KEY` from the environment.
- `codle config set xai-key` returns an error and does not write a key.
- `codle explain` prints the deterministic explanation even when no key is set, and states that AI was not called.

## Provider contract

Implemented in `packages/codle-core/src/xai.ts`:

- Base URL: `XAI_BASE_URL` or `https://api.x.ai/v1`.
- Default model: `grok-4`.
- Key test: `GET /models` with `Authorization: Bearer <key>`, 15 s timeout.
- Explanation: `POST /chat/completions`, 60 s timeout, `temperature: 0.1`, `max_tokens: 900`.
- Errors:
  - 401/403: key rejected.
  - 429: rate limit reached.
  - 404: selected model unavailable.
  - Other HTTP: safe status message.
  - Network or timeout: safe error text.
- The raw provider response is not logged. The key is not echoed.

## Data sent to xAI

Desktop and CLI send only finding metadata:

- title
- rule identifier
- severity
- message
- explanation
- suggested fix

They do not send the whole file by default. The user starts each explanation with a button. No background AI request is made. The desktop settings state that the key goes only to `api.x.ai`.

## User lifecycle

- Add key: desktop Settings, password field, save.
- Test key: desktop `Test connection` or `GET /models`.
- Replace key: save a new value over the old encrypted blob.
- Remove key: delete the encrypted file.
- Invalid or expired key: provider error is shown; deterministic analysis still works.
- Rate limit: clear message; the user can retry later.
- Model unavailable: change the model in Settings; the selected model is stored as non-secret config.

## Known gaps

These are not claimed as complete:

- No live xAI request has been tested; `XAI_API_KEY` was absent.
- No retry or backoff policy is implemented for 429 or 5xx responses.
- No usage or billing display is implemented.
- No Supabase BYOK metadata is written.
- Desktop key storage was not exercised against a real OS keyring. The headless Electron run did not save an AI key.

## Security requirements for the next pass

1. Add a bounded retry policy for 429 and transient 5xx errors with `Retry-After`.
2. Add a unit test with a local mock provider for 401, 429, 404 and timeout.
3. Verify the desktop path in a real OS keyring.
4. Never send private repository content to xAI without explicit consent.
5. Keep the provider base URL fixed unless the user deliberately configures a self-hosted compatible endpoint; show that choice clearly.
