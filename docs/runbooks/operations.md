# Local operations runbook

## Diagnose without spending tokens

Use the installation and configuration that own the process. The operator can
complete these checks without submitting a prompt.

1. Run `./cachectl-a.sh validate` from source or `llm-cache-proxy validate` for a
   package. Resolve any config errors before starting or restarting.
2. Check `/health` for local liveness. A stopped proxy skips runtime checks. A 401
   from `/stats` or `/metrics` means the controller needs the configured token.
3. From source, check `./cachectl-a.sh status` and `./cachectl-a.sh stats`.
   Confirm whether the output shows live session counters or only ledger totals.
4. If another checkout owns the PID or boot service, use that checkout to manage it.
   Leave unrelated processes and their service definitions intact.

## Configuration or upstream failure

Review config locally without printing credentials. Correct types/ranges and run
validate before deliberate restart. For an upstream auth error, rotate the provider
key and update config; do not repeatedly rerun paid requests. For timeouts, inspect
connectivity and logs. Escalate unresolved ownership/auth issues to the operator.

## Cache recovery

1. Preserve needed responses and accounting data privately. Invalidation deletes
   local files and the next request may incur an upstream charge.
2. Run `node cache-explorer.mjs --list` and inspect one unambiguous match with
   `node cache-explorer.mjs --view <prefix>`. Check the full key and model.
3. Use `node cache-explorer.mjs --invalidate <full-key>` for that entry only.
   A shorter prefix deletes every match. Repeat the listing to verify removal.

## Roll back a delivered change

Use a new revert PR for the merged commit, run the offline gate and verify the
remote merge. Do not rewrite main. A source rollback does not restart an installed
service or publish an older npm release; handle deployment separately and deliberately.
