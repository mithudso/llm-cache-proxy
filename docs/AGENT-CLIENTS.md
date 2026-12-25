# Agent clients

Setup for OpenCode, OpenClaw and Hermes Agent. All three speak the Anthropic Messages
API, so each needs only a base URL. Start the proxy first; see [installation](INSTALLATION.md).
Merge these blocks into your existing config rather than replacing the file.

The proxy replaces the client's API key with its own. `unused` below is a placeholder.
If you set `CACHE_AUTH_TOKEN`, use that token as the client API key instead.
Only Claude models work through this proxy; other providers keep their own settings.

## OpenCode

File: `~/.config/opencode/opencode.json`. The base URL ends in `/v1`.

```json
{
  "$schema": "https://opencode.ai/config.json",
  "provider": {
    "anthropic": {
      "options": { "baseURL": "http://127.0.0.1:4000/v1", "apiKey": "unused" }
    }
  },
  "model": "anthropic/claude-sonnet-5-6",
  "small_model": "anthropic/claude-haiku-5-5"
}
```

Set `small_model`. Without it, OpenCode picks the title model from a catalog that can
change between runs, and a different model is a different cache entry.

## OpenClaw

File: `~/.openclaw/openclaw.json`. The base URL has no `/v1`; OpenClaw adds it.

```json
{
  "models": {
    "mode": "merge",
    "providers": {
      "llm-cache": {
        "baseUrl": "http://127.0.0.1:4000",
        "apiKey": "unused",
        "api": "anthropic-messages",
        "models": [
          {
            "id": "claude-sonnet-5-6",
            "name": "Claude Sonnet 5.6 (cached)",
            "reasoning": true,
            "input": ["text", "image"],
            "contextWindow": 200000,
            "maxTokens": 64000
          }
        ]
      }
    }
  },
  "agents": { "defaults": { "model": { "primary": "llm-cache/claude-sonnet-5-6" } } }
}
```

`contextWindow` and `maxTokens` are client-side limits; adjust them for your model.

## Hermes Agent

File: `~/.hermes/config.yaml`. The base URL has no `/v1`.

```yaml
model:
  provider: llm-cache
  default: claude-sonnet-5-6
providers:
  llm-cache:
    api: http://127.0.0.1:4000
    api_key: unused
    transport: anthropic_messages
```

Keep `transport`; Hermes otherwise assumes an OpenAI-style endpoint. At startup it
probes model-list routes. The proxy answers 404 and Hermes continues.
Hermes ignores API keys shorter than four characters, so use a longer proxy token.

## Which requests repeat

| Client | Same prompt, new session, same day | What changes the request |
|---|---|---|
| OpenCode | HIT | Date in the system prompt |
| Hermes | HIT | Date in the system prompt |
| OpenClaw | MISS | Session name in the system prompt, date, and a minute timestamp on the message |

The working directory, client version, tools, skills and memory files are also part
of the request. Changing any of them is correctly a MISS.

## Replay across days and sessions

The optional agent preset ignores only the dates, session name and timestamp above:

```bash
cp -n normalize.agents.json.example ~/.llm-cache-a/normalize.json
./cachectl-a.sh validate
./cachectl-a.sh on       # restarts the proxy with the preset
```

`cp -n` keeps an existing `normalize.json`; merge the patterns by hand in that case.
Installed packages ship the preset in the package directory. A replay through the
preset reports `x-cache: HIT-NORM`.

The preset weakens cache identity on purpose:

- An answer that depends on today's date can be up to `CACHE_TTL_SEC` old.
- A replayed OpenClaw tool call can name the session that first produced it.
- Never enable `suffix_only` for agents. It ignores earlier turns, so it can replay a
  tool call from a different task.

A replay repeats the model's tool calls, and the client runs them again. This suits
evaluations and scripted reruns in a reset workspace. For work that needs a fresh answer, use
`./cachectl-a.sh off` or send `x-cache-bypass: 1`.

## Troubleshooting

| Symptom | Cause |
|---|---|
| 404 `serves only POST /v1/messages` | The client uses an OpenAI-style transport, or `/v1` appears twice in the URL |
| 401 `unauthorized` | `CACHE_AUTH_TOKEN` is set; use it as the client API key |
| Always MISS | Compare the "Which requests repeat" table; check `./cachectl-a.sh monitor` |
| 504 or a cut stream | The upstream sent nothing for `CACHE_UPSTREAM_TIMEOUT_MS` |

Checked on 2026-12-25 with OpenCode 1.18.34, OpenClaw 2026.12.21 and Hermes Agent
0.19.0 on macOS, single-turn runs against a local mock upstream. Multi-turn tool use
and the live API were not part of that check. Client prompts change between releases;
if the preset stops matching, update its patterns.
