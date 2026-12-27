---
title: December proxy and tooling review
type: history
created: 2026-12-26
updated: 2026-12-26
sources:
  - ext: https://github.com/mithudso/llm-cache-proxy/commit/f589523df62805bdcd1fb93d894a48079811fb13
  - ext: https://github.com/mithudso/llm-cache-proxy/pull/38
  - code: proxy-stream-errors.test.mjs
  - code: cachectl.test.mjs
verified_at: 16157ba
---

# December proxy and tooling review

The starting revision passed 123 Node tests, 12 normalization examples and
three Python tests. Six additional local scenarios reproduced incorrect replay,
misleading offline totals, unusable startup guidance, lost setup options,
inconsistent validation and duplicate log records. The 2.0.11 changes add
regression tests for these cases. A seventh case exposed installation failure
when the shell had no `USER` variable. All seven passed on the merged tree.

## Verification

The local `npm run validate` gate passed 163 Node tests, 12 normalization
examples and six Python tests. Proxy coverage reached 98.33% of lines,
93.62% of branches and 97.50% of functions. The isolated package contained
38 files matching the reviewed source. CI passed on Node 18, 22 and 24.
The merged tree at `16157ba` matched the tested tree byte for byte.

The subsequent documentation check exposed a timing issue in the test
harness. A shared failure can complete two client calls from one upstream
request. The fixture now waits for both client records while counting only
the original request as upstream work. A regression holds the next response
open to verify that the wait cannot return early. The stream suite then
passed ten consecutive runs.

## Changes to observable behavior

| Area | What changed | Evidence to repeat |
| --- | --- | --- |
| Replay | Exact hits skip normalization. Matching aliases require a real substitution or a longer conversation. | Both request orders in `proxy-normalize.test.mjs` and `proxy-suffix.test.mjs` |
| Completion | The proxy inspects compressed responses within the size limit and retains the original bytes. Incomplete streams and provider errors stay out of the cache. | `proxy-seed.test.mjs` and `proxy-stream-errors.test.mjs` |
| Accounting | Each waiting caller counts on a shared upstream failure. Provider usage fields take precedence over lookalike names in tool arguments. | `proxy.test.mjs` and `proxy-stream-errors.test.mjs` |
| Disk and logs | Eviction recounts stores made during a scan. An identical file and stdout destination receives one copy. | `proxy-prune.test.mjs` and `proxy-logging.test.mjs` |
| Control | Both controllers preserve optional settings, check readiness and keep other processes' records intact. Explorer previews read bounded data. | `cli.test.mjs`, `cachectl.test.mjs` and `cache-explorer.test.mjs` |
| Measurement | The fidelity check parses SSE fields. The benchmark stops on errors or missing usage and uses observed cache labels. | Offline doubles in `fidelity-local.test.mjs` and `bench_test.py` |

> ⚠️ Old partial matches carry no type marker. Review the
> [upgrade guidance](../INSTALLATION.md) if you used normalized or suffix caching.
> See [[agent-client-support]] for the new key boundaries.

## Documentation and inspection limits

Two independent code reviews found eleven further issues. Regression tests
reproduced a cached HTML maintenance page (`proxy-stream-errors.test.mjs:134`)
and a false ready signal when another listener owned the port
(`cachectl.test.mjs:157`). The final fixes passed automated checks. The review
ledger keeps eleven files affected by the second review eligible for a fresh
independent check.

The generator now rebases local links, preserves Markdown tables and code
blocks, and checks facts against headings and source text. Ten fixed literal
searches of the facts file found three expected terms before the changes and
ten after them. These are local keyword checks. They give no measure of
semantic relevance, model accuracy, response latency or savings.

The review used mock upstreams, temporary homes and terminal sessions at
80×24 and 48×14. Native service activation, assistive technology, other
operating systems, real providers and vector retrieval remain unverified.
The project retains its existing gradual wiki migration. Historical records
and production command templates were reviewed without rewriting them.
