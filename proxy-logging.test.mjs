// Not-quiet boot exercises the log() write path, the start() banner, and the default log file.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { boot, post, uniq, waitFor } from './test-helpers.mjs';

let P;
before(async () => { P = await boot({ quiet: false }); });   // default CACHE_LOG_FILE = <home>/.llm-cache-a/proxy.log
after(() => P.close());

test('logging runs when not quiet, and tees to the default log file', async () => {
  const body = uniq();
  assert.equal((await post(P.port, body)).xcache, 'MISS');   // MISS log line
  await P.settled();
  assert.equal((await post(P.port, body)).xcache, 'HIT');    // HIT log line
  const readLog = () => fs.readFileSync(path.join(P.dir, 'proxy.log'), 'utf8');
  await waitFor(() => /MISS/.test(readLog()) && /HIT/.test(readLog()));   // the file append is async
  const logged = readLog();
  assert.match(logged, /MISS/);
  assert.match(logged, /HIT/);
});
