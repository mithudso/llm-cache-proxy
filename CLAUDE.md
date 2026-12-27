# llm-cache-proxy contributor context

@AGENTS.md

## Repository shape

Single Node ESM package. Root modules implement proxy, CLI, explorer and tests.
`lib/` contains reusable configuration/controller helpers and an operations inventory.
`scripts/` maintains syntax checks and deterministic documentation. `docs/` is the
maintained reference; start at [the wiki](docs/wiki/README.md).

## Commands

`npm run validate` runs the offline checks. `npm test` runs all Node test files with
coverage. `npm run test:normalize-example` exercises the example config.
`npm run test:python` runs the offline benchmark tests. `npm run docs:generate`
and `npm run ops:doc` regenerate committed indexes before their check commands.
Runtime: `./cachectl-a.sh setup|on|off|stop|validate|status|stats|monitor|explore`.
Paid opt-ins: `npm run test:fidelity`, `python3 bench.py`.

## Runtime architecture

Client → loopback Node proxy → Anthropic on MISS. Complete responses are stored in
`~/.llm-cache-a/entries`. CLI and shell control the same owned instance. No database,
web dashboard, semantic service or MCP server is required.

## Key conventions

Keep runtime zero-dependency and Node 18 compatible. Use Node 22+ for coverage.
Treat request bodies, response snippets, cache files and credentials as sensitive.
Never publish `.env`, caches, transcripts or private workflow bodies. Test only with
temporary homes and local mock upstreams. Preserve byte fidelity and API-context key
isolation. Never retry paid calls automatically. Do not restart installed services,
activate embeddings or delete other worktrees as part of maintenance.

## Docs wiki

`docs/` is a wiki that grows as you work. Page format and update rules live in
[docs/CLAUDE.md](docs/CLAUDE.md). Start at [docs/index.md](docs/index.md).

## MCP servers

No project MCP servers. See [MCP scope](docs/MCP.md). Machine-level historical
configuration notes are not dependencies or authorization to launch integrations.

## Workflow log rule

Record nonsensitive user requests in `prompts.md`; maintain versioned status in
`memory.md`. Exclude private content and credentials. Bump the package patch version
once per delivered change set and regenerate docs. Rotate logs over 200 KB with
`node scripts/rotate-workflow-logs.mjs`; it refuses live editor swap files.
Ship task-owned changes through passing PR checks and verify the merged remote main.
Preserve unrelated work and stage only owned paths. See [AGENTS.md](AGENTS.md).

## llms routing

Start with the [retrieval index](llms.txt). Use the [quick reference](llms-small.txt)
for setup, [sourced facts](llms-facts.txt) for defaults and [full guide](llms-full.txt)
for context. The [file map](docs/codebase-overview.md) lists public modules.
Run `npm run docs:generate` to refresh these files from the checked-out references
and `npm run docs:check` to check the output and local links. No external index is required.
