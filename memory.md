# llm-cache-proxy maintenance log

## v2.0.11 - 2026-12-26 (unreleased)

- Delta from v2.0.10 covers cache identity, response validation, usage and
  eviction, controller parity, explorer behavior and offline measurement.
- Updated installation guidance, command references and generated retrieval
  files. See [review and test map](docs/history/code-deep-optimizer-2026-12-26.md).
- PR #38 merged at `16157ba`. Its tree matched the reviewed candidate. The
  offline gate passed 163 Node, 12 example and 6 Python tests. CI passed on
  Node 18, 22 and 24. Publishing and paid runs remain separate.
- Follow-up CI exposed an early return in the test harness after a shared
  failure. Added a held-response regression, counted only upstream metrics
  for upstream completion and passed ten repeated stream-suite runs.
- The two independent reviews reached their limit. Recheck the 11 partial
  ledger entries in the next review. The fixes passed their regressions.
- Legacy partial matches may persist until expiry. Do not clear a user's cache
  during an upgrade.

## v2.0.10 - 2026-12-25 (tests and tooling only, unreleased)

- Tests: fixed sleeps replaced with `P.settled()` polling; the mock binds 127.0.0.1.
- Next steps: a few short-timer tests can still fail on a heavily overloaded machine.
- Docs wiki linter and `/docs-*` commands are now versioned.

## v2.0.9 - 2026-12-25 (docs only, unreleased)

- Completed: v2.0.8 GitHub release and Homebrew formula; growing docs wiki with two pages.
- npm: the publish job succeeded after `NPM_TOKEN` was replaced; confirm the install works.

## v2.0.8 - 2026-12-25

- User request: Optimize this repo for use with OpenClaw, Hermes and OpenCode.
- Completed: Client guide and normalization preset, opt-in text-block normalization,
  idle upstream timeout, token accepted as client API key, `/messages` alias, JSON 404.
- Verification: Real clients ran against a local mock upstream; offline gate passed.
- Next steps: Live paid checks, multi-turn tool runs and release publication stay separate.

## v2.0.7 - 2026-11-12

- User request: Run repo-bootstrapper and code-deep-optimizer.
- Completed: Runtime/controller/explorer/benchmark hardening, isolated regressions,
  zero-dependency lockfile, offline CI, maintained documentation/wiki and generators.
- Verification: All reported audit findings fixed. Bounded optimizer status remains
  BLIND-AUDIT-DISSENT after two gates; final dissent repairs have regression coverage.
- In progress: None in the implementation. The associated PR records remote delivery.
- Next steps: Keep native service/reboot tests, paid live validation and release
  publication as separate deliberate work.
