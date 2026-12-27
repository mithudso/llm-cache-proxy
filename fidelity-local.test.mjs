// Exercise the paid-test entrypoint against an authenticated local fixture only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { boot } from './test-helpers.mjs';

test('fidelity entrypoint supports authenticated proxies without paid calls', { timeout: 10000 }, async () => {
  const p = await boot({ env: { CACHE_AUTH_TOKEN: 'synthetic-fidelity-token' }, responder(req, res, raw, state) {
    state.count++;
    const body = JSON.parse(raw);
    if (body.stream) {
      res.setHeader('content-type', 'text/event-stream');
      const block = body.tools ? { type: 'tool_use', name: 'weather', input: {} } : { type: 'text', text: '' };
      const delta = body.tools ? { type: 'input_json_delta', partial_json: '{}' } : { type: 'text_delta', text: '1' };
      const frames = [
        { type: 'message_start', message: { usage: { input_tokens: 4 } } },
        { type: 'content_block_start', index: 0, content_block: block },
        { type: 'content_block_delta', index: 0, delta },
        { type: 'content_block_stop', index: 0 },
        { type: 'message_stop' },
      ];
      res.end(frames.map(frame => `event:${frame.type}\r\ndata: ${JSON.stringify(frame).replaceAll('":"', '": "')}\r\n\r\n`).join(''));
    } else {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ stop_reason: 'tool_use', content: [{ type: 'tool_use' }], usage: { input_tokens: 4, output_tokens: 2 } }));
    }
  } });
  try {
    const result = await promisify(execFile)(process.execPath, [fileURLToPath(new URL('./test-fidelity.mjs', import.meta.url))], { env: { ...process.env, CACHE_PORT: String(p.port) }, timeout: 8000 });
    assert.match(result.stdout, /ALL PASS : 23 passed, 0 failed/);
    assert.equal(p.state.count, 4);
  } finally { await p.close(); }
});

test('a failed health check stops fidelity before any Messages request', async t => {
  const { createServer } = await import('node:http');
  let posts = 0, healthy = false;
  const server = createServer((req, res) => {
    if (req.method === 'POST') posts++;
    if (healthy && req.url === '/health') return res.end('{}');
    if (healthy && req.url === '/stats') return res.end(JSON.stringify({ calls: 0, hits: 0, hit_rate_pct: 0, cache: 'off' }));
    res.writeHead(503);
    res.end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const run = () => promisify(execFile)(process.execPath, [fileURLToPath(new URL('./test-fidelity.mjs', import.meta.url))], {
    env: { CACHE_HOST: '127.0.0.1', CACHE_PORT: String(server.address().port) }, timeout: 5000,
  });
  await assert.rejects(run(), /health.*503/);
  healthy = true;
  await assert.rejects(run(), /bypass mode/);
  assert.equal(posts, 0);
});

test('the fidelity check never repeats a failed cold stream as a warm request', async t => {
  const { createServer } = await import('node:http');
  const posted = new Set();
  let duplicates = 0;
  const server = createServer((req, res) => {
    if (req.url === '/health') return res.end('{}');
    if (req.url === '/stats') return res.end(JSON.stringify({ calls: 0, hits: 0, hit_rate_pct: 0, cache: 'on' }));
    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', () => {
      if (posted.has(raw)) duplicates++;
      posted.add(raw);
      res.writeHead(200, { 'x-cache': 'MISS' });
      res.end('event: error\ndata: {"type":"error"}\n\n');
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  await assert.rejects(promisify(execFile)(process.execPath, [fileURLToPath(new URL('./test-fidelity.mjs', import.meta.url))], {
    env: { CACHE_HOST: '127.0.0.1', CACHE_PORT: String(server.address().port) }, timeout: 5000,
  }));
  assert.ok(posted.size > 0);
  assert.equal(duplicates, 0);
});
