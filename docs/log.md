# Work log

Append-only. Newest entries at the bottom.

---

## [2026-12-25] setup | docs/ wiki scaffolded

- Categories: concepts - architecture - subsystems - decisions - reference - operations - history
- Baseline commit: `fa1e72e`
- Created: `docs/{CLAUDE,index,log}.md`, `raw/`, 4 `.claude/commands/docs-*`,
  and `.claude/scripts/docs-lint.py`

- Started in grow mode with two pages: agent-client-support and releasing
- Existing documents under `docs/` were not split or moved

## [2026-12-26] maintenance | replay, controller and retrieval checks

- Recorded the new alias boundaries in [[agent-client-support]] and updated upgrade guidance.
- Updated the operating runbook and component reference. See [[code-deep-optimizer-2026-12-26]].

## [2026-12-26] verification | merged proxy and tooling changes

- Checked the merged sources at `16157ba` against the tested tree. Updated
  [[agent-client-support]] and [[code-deep-optimizer-2026-12-26]] with source
  locations, test counts and remaining verification limits.
- Corrected a race in the offline fixture exposed by the follow-up CI run.
  A waiting client's error no longer counts as an extra upstream completion.
