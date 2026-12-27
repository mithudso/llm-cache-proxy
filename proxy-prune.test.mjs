// CACHE_MAX_ENTRIES=1 forces the throttled LRU prune to run.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { boot, post, uniq, waitFor } from './test-helpers.mjs';

let P;
before(async () => { P = await boot({ env: { CACHE_MAX_ENTRIES: 1 } }); });
after(() => P.close());

test('LRU prune keeps the cache at or under CACHE_MAX_ENTRIES', async () => {
  // three distinct cached misses; each write bumps the count past the cap and prunes
  for (let i = 0; i < 3; i++) {
    await post(P.port, uniq());
    await P.settled();
    await waitFor(() => P.entries().length <= 2);   // the prune runs after the store; one body + metadata pair stays
  }
  const bins = P.entries().filter((f) => f.endsWith('.bin'));
  assert.ok(bins.length <= 1, `pruned to <=1 .bin (got ${bins.length})`);
});

test('overlapping stores share one prune and leave unrelated files alone', async () => {
  const { default: fsp } = await import('node:fs/promises');
  const dir = P.dir + '/entries';
  const extra = dir + '/unrelated.bin';
  await fsp.writeFile(extra, 'keep');
  await fsp.utimes(extra, 1, 1);
  const stat = fsp.stat;
  let release;
  const blocked = new Promise(resolve => { release = resolve; });
  let scans = 0;
  const read = fsp.readdir;
  fsp.readdir = async (...args) => {
    if (args[0] === dir) scans++;
    return read(...args);
  };
  let held = false;
  fsp.stat = async (...args) => {
    if (!held && args[0].endsWith('.bin')) {
      held = true;
      await blocked;
    }
    return stat(...args);
  };
  try {
    await post(P.port, uniq());
    await waitFor(() => held);
    await Promise.all(Array.from({ length: 5 }, () => post(P.port, uniq())));
    await P.settled();
    assert.equal(scans, 1);
  } finally {
    release();
    fsp.stat = stat;
    fsp.readdir = read;
  }
  await waitFor(() => P.entries().filter(f => f.endsWith('.json')).length === 1);
  assert.equal(await fsp.readFile(extra, 'utf8'), 'keep');
  assert.equal(P.entries().filter(f => f.endsWith('.bin')).length, 2);
});
