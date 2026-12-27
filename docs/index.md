# llm-cache-proxy -- documentation

A local, zero-dependency replay cache for the Anthropic Messages API.
Established references that predate this wiki are listed in [wiki/README.md](wiki/README.md).

This directory is a wiki maintained by an LLM: linked markdown pages, nothing outside the
repository. The rules are in [`CLAUDE.md`](CLAUDE.md).

## Start here

1. [Architecture](ARCHITECTURE.md): request flow, cache identity and storage
2. [[agent-client-support]]: how agent clients are served, with the traps
3. [[releasing]]: how a version reaches npm and Homebrew

---

## concepts

No pages yet.

## architecture

No pages yet.

## subsystems

- [[agent-client-support]] -- normalization, token auth, idle timeout and route alias

## decisions

No pages yet.

## reference

No pages yet.

## operations

- [[releasing]] -- npm and Homebrew release steps and failure modes

## history

- [[code-deep-optimizer-2026-12-26]] — replay, controller and retrieval checks

---

## Using this wiki

```
/docs-sync     right after a deploy or release -- reads only what changed since verified_at
/docs-lint     integrity check (orphans, broken links, broken sources, stale, unverified)
/docs-query    ask the docs. If it is not there, the answer says so
/docs-status   commits not yet reflected, stale pages, recent work
```

Every page carries `verified_at`, the commit it was checked against. Change code, run
`/docs-sync`.
