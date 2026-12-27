# Usage guide

## Controllers

The installed `llm-cache-proxy` command (`cli.mjs`) supports `on`, `off`, `restart`,
`stop`, `stats`, `setup` and `validate`. With no command it prints help.

The source `./cachectl-a.sh` supports those commands plus `status`, `monitor`,
`explore`, `run`, `install`, `uninstall` and `--help`.
`off` starts bypass mode: requests still go upstream and incur cost.
`stop` stops the owned instance. Stop the proxy before installing the boot service.
Installation refuses to replace a live instance. Both controllers check runtime
limits and token requirements before stopping a proxy for restart.
Both controllers verify PID identity before signaling a process. If another checkout
owns the instance, use that checkout to stop it. Repeating setup preserves unrelated
settings in the configuration file. Review the prompted host, port and limits again.

Use `127.0.0.1` for the default IPv4 bind. For an IPv6 bind, use `[::1]` in URLs.
Source config comes from `<repo>/.env`; installed config comes from
`~/.llm-cache-a/.env`, with `./.env` as fallback. Config is parsed as data.
Already exported values take precedence for the installed CLI. The source controller
loads its own saved `CACHE_*` settings and upstream key over the shell environment.
Both treat shell code and command substitutions as literal text.

## HTTP endpoints

| Method | Path | Result |
|---|---|---|
| POST | `/v1/messages` | MISS forwards; HIT replays bytes |
| GET | `/health` | Open liveness probe |
| GET | `/stats` | All-time counters and nested `.session` counters |
| GET | `/metrics` | Prometheus text |
| GET | `/monitor` | Live SSE events; may contain response snippets |

When configured, send `x-cache-auth: <token>` to every endpoint except `/health`.
The token also works as the client API key (`x-api-key` or `Authorization: Bearer`).
`POST /messages` is an alias for `/v1/messages`.
`x-cache-bypass: 1` disables caching for a request. `x-cache` identifies `MISS`,
`HIT`, `HIT-NORM`, `HIT-SUFFIX`, `HIT-COALESCED`, `MISS-COALESCED` or `ERROR`.
A successful liveness probe does not prove an API key works upstream.
`validate` also checks the stats fields and Prometheus counter when the proxy is
running. If the connection is refused, source `stats` can show all-time totals from
the local ledger. It reports HTTP and authentication failures instead of falling back.

## Cache inspection

```bash
node cache-explorer.mjs --list
node cache-explorer.mjs --json
node cache-explorer.mjs --view abcd
node cache-explorer.mjs --invalidate abcd
```

Use a hexadecimal prefix of 4–64 characters. Viewing requires one match;
invalidation deletes all matches. The interactive TUI supports arrows or j/k,
Enter, d/x to invalidate, r to refresh, and q/Ctrl-C to exit. Human displays escape
terminal controls; JSON output remains machine-readable. Cache bodies can contain
private response text. Keep exported JSON and inspected bodies private.

## Partial matching

Copy `normalize.json.example` to `~/.llm-cache-a/normalize.json`, review the patterns,
run `./cachectl-a.sh validate`, then restart deliberately.
`system_strip` and `message_strip` are arrays of JavaScript regex strings applied
to string system/message content. Matches become `<NORM>`. Set `text_blocks: true` to
include `text` blocks; other structured blocks are always preserved.
`normalize.agents.json.example` is a preset for [agent clients](docs/AGENT-CLIENTS.md). `suffix_only` defaults false; `suffix_turns` defaults to 3 and must
be a positive integer. Suffix matching ignores earlier messages and may serve an
answer from a different conversation. A suffix alias requires more messages than
`suffix_turns`. A normalized alias requires an actual text substitution. Both use
keys distinct from exact requests. Patterns can still merge semantically distinct
requests. Use only when your workload justifies these equivalences.

## Configuration and paths

[Development](docs/DEVELOPMENT.md) lists every environment variable.
[Architecture](docs/ARCHITECTURE.md) explains storage and key identity.
[Installation](docs/INSTALLATION.md) covers services, upgrades and removal.
[Runbooks](docs/runbooks/operations.md) cover diagnosis and recovery.
