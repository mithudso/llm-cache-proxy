# llm-cache-proxy maintenance log

## v2.0.9 - 2026-12-25 (docs only, unreleased)

- Completed: v2.0.8 GitHub release and Homebrew formula; growing docs wiki with two pages.
- Blocked: npm publish of 2.0.8 needs a new `NPM_TOKEN`; then rerun the failed tag job.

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
