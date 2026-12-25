---
title: Releasing
type: operation
created: 2026-12-25
updated: 2026-12-25
sources:
  - code: .github/workflows/ci.yml
  - code: .github/workflows/homebrew.yml
  - code: .github/workflows/token-expiry-check.yml
verified_at: fa1e72e
---

# Releasing

| Channel | Trigger | Workflow | Secret |
|---|---|---|---|
| npm | Push tag `vX.Y.Z` | `.github/workflows/ci.yml` | `NPM_TOKEN` |
| Homebrew tap | Publish a GitHub Release for the tag | `.github/workflows/homebrew.yml` | `HOMEBREW_TAP_TOKEN` |

1. Merge the version bump and wait for `main` CI.
2. Tag the merge commit and push the tag. The tag must equal the `package.json` version.
3. Confirm `npm view llm-cache-proxy version`.
4. Run `gh release create vX.Y.Z --verify-tag`.
5. Compare the formula's `sha256` with the tag tarball.

> ⚠️ `npm error 404 Not Found - PUT https://registry.npmjs.org/llm-cache-proxy` in the
> publish job most likely means `NPM_TOKEN` is expired or revoked, not that the package is
> missing. Replace the secret and rerun the failed job. Do not move the tag.

> ⚠️ A green publish job does not mean the version is installable. npm can process a new
> version for several minutes, and `latest` can change before the tarball is served. Test a
> real `npm install` of the version before announcing it.

> ⚠️ `token-expiry-check` can be off. GitHub disabled it for repository inactivity, so an
> expired token went unnoticed until the 2.0.8 release. Check with `gh workflow list --all`.

What 2.0.8 changed is described in [[agent-client-support]].
