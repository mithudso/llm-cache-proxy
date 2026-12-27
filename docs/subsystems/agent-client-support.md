---
title: Agent client support
type: subsystem
created: 2026-12-25
updated: 2026-12-26
sources:
  - code: proxy-a.mjs
  - code: lib/proxy-validation.mjs
  - code: normalize.agents.json.example
  - code: proxy-agents.test.mjs
  - code: proxy-auth.test.mjs
  - code: proxy-suffix.test.mjs
  - code: proxy-normalize.test.mjs
verified_at: 16157ba
---

# Agent client support

How the proxy serves OpenCode, OpenClaw and Hermes Agent. Client configuration lives in
the [setup guide](../AGENT-CLIENTS.md); this page covers the implementation.

## Normalized keys

Agent clients send `system` and message content as arrays of blocks. With
`text_blocks: true`, `normalizeText` (`proxy-a.mjs:94`) applies the strip patterns to
`text` blocks as well as strings. Tool, thinking and media blocks are never changed,
because their content decides the model's next action.

> ⚠️ Keep `text_blocks` off by default (`lib/proxy-validation.mjs:46`). Existing
> `normalize.json` files were written when blocks were exempt. Turning it on for them
> would silently merge requests that used to be distinct.

> ⚠️ The preset patterns match prompt text that each client can change in any release.
> When `HIT-NORM` stops appearing, capture two fresh sessions against a local mock and
> diff the bodies before editing `normalize.agents.json.example`.

> ⚠️ Never set `suffix_only: true` in the agent preset. It drops earlier turns from the
> key, so a tool call from one task can replay in another.

The proxy checks the exact key first (`proxy-a.mjs:338`). After a miss, it
tries a normalized key only if a pattern changed some text, and a suffix key
only if the conversation exceeds the configured window (`proxy-a.mjs:113`).

> ⚠️ Keep the tier prefixes in `proxy-a.mjs:290`. A literal `<NORM>` or a
> conversation containing only the final turns is a distinct request.
> `proxy-suffix.test.mjs:103` checks both request orders and upstream call counts.

## Authentication

`hasToken` (`proxy-a.mjs:558`) accepts the proxy token from `x-cache-auth`, `x-api-key`
or `Authorization: Bearer`.

> ⚠️ Do not reduce this to `x-cache-auth` alone. Hermes 0.19.0 ignores configured extra
> headers on its Anthropic transport, so the API key is the only place it can send a token.

> ⚠️ Any header that can carry the token must be replaced or deleted before forwarding
> (`proxy-a.mjs:403`). Otherwise the proxy token leaks to the upstream.

## Upstream timeout

The timer starts at `proxy-a.mjs:435` and restarts on every chunk (`proxy-a.mjs:449`), so
it measures silence rather than total time.

> ⚠️ Keep the `!settled` check before `deadline.refresh()`. Refreshing a timer that has
> already fired or been cleared can start it again.

## Routes

`POST /messages` is rewritten to `/v1/messages` (`proxy-a.mjs:564`) for clients whose base
URL lacks `/v1`.

> ⚠️ The rewrite must run before the cache key is computed. `cacheKey` (`proxy-a.mjs:286`)
> includes the URL, so a later rewrite would split the cache in two.

Releases of this code are covered in [[releasing]].
