# llm-cache-proxy maintenance log

## v2.0.11 - 2026-12-26 (unreleased)

- Delta from v2.0.10 covers cache identity, response validation, usage and
  eviction, controller parity, explorer behavior and offline measurement.
- Updated installation guidance, command references and generated retrieval
  files. See [review and test map](docs/history/code-deep-optimizer-2026-12-26.md).
- Resume with `npm run validate` in a disposable home, check the final PR and
  verify the merged content on main. Publishing and paid runs remain separate.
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
