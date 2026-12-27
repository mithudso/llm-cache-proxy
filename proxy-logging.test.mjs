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
  assert.ok(logged.includes('http://127.0.0.1:' + P.port));
  assert.match(logged, /MISS/);
  assert.match(logged, /HIT/);
});

test('redirected stdout and the file sink write each log line only once', async t => {
  const { spawnSync } = await import('node:child_process');
  const home = fs.mkdtempSync(path.join(P.home, 'redirected-'));
  const dir = path.join(home, '.llm-cache-a');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'prices.json'), '{} invalid');
  const log = path.join(dir, 'proxy.log');
  const fd = fs.openSync(log, 'a', 0o600);
  t.after(() => fs.closeSync(fd));
  const result = spawnSync(process.execPath, ['--input-type=module', '-e',
    "await import('./proxy-a.mjs')"], {
    cwd: new URL('.', import.meta.url), env: { HOME: home }, timeout: 3000, stdio: ['ignore', fd, 'pipe'],
  });
  assert.equal(result.status, 0, result.stderr?.toString());
  assert.equal(fs.readFileSync(log, 'utf8').match(/CONFIG_INVALID/g)?.length, 1);
});
