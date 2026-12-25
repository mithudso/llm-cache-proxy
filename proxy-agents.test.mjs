// Agent clients (OpenCode, OpenClaw, Hermes) send system and content as block arrays.
// Request shapes below follow captures of each client against a local mock upstream.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { boot, post, request, jsonResponder, waitFor } from './test-helpers.mjs';
import { validateNormalization } from './lib/proxy-validation.mjs';

const PRESET = JSON.parse(fs.readFileSync(new URL('./normalize.agents.json.example', import.meta.url), 'utf8'));
const TIMEOUT_MS = 300;
let P;
before(async () => { P = await boot({ seedNormalize: PRESET, env: { CACHE_UPSTREAM_TIMEOUT_MS: TIMEOUT_MS } }); });
after(() => P.close());
beforeEach(() => { P.setResponder(jsonResponder); P.resetCount(); });

const text = value => ({ type: 'text', text: value });
const agentBody = (system, content) => ({ model: 'claude-sonnet-test', max_tokens: 8, system: [text('Agent.'), { ...text(system), cache_control: { type: 'ephemeral' } }], messages: [{ role: 'user', content }] });
// An entry is reusable once its metadata and its normalized alias are both published.
async function second(first, next) {
  const published = () => P.entries().filter(f => f.endsWith('.json')).length;
  const stored = published();
  assert.equal((await post(P.port, first)).xcache, 'MISS');
  await waitFor(() => published() >= stored + 2);
  const { xcache } = await post(P.port, next);
  if (xcache === 'MISS') await waitFor(() => published() >= stored + 4);
  return xcache;
}

for (const [client, one, two, stampOne = '', stampTwo = ''] of [
  ['OpenCode', "Workspace: /w\n  Today's date: Fri Dec 25 2026", "Workspace: /w\n  Today's date: Sat Dec 26 2026"],
  ['Hermes', 'Host: macOS\n\nConversation started: Friday, December 25, 2026', 'Host: macOS\n\nConversation started: Saturday, December 26, 2026'],
  ['OpenClaw', 'Current date: 2026-12-25\nRuntime: agent=main | session=agent:main:explicit:s1 | host=h', 'Current date: 2026-12-26\nRuntime: agent=main | session=agent:main:explicit:s2 | host=h', '[Fri 2026-12-25 15:46 EST] ', '[Sat 2026-12-26 09:01 EST] '],
]) {
  test(`${client}: a new session on another day replays through the agent preset`, async () => {
    const xcache = await second(agentBody(one, [text(`${stampOne}${client} ping`)]), agentBody(two, [text(`${stampTwo}${client} ping`)]));
    assert.equal(xcache, 'HIT-NORM');
    assert.equal(P.state.count, 1);
  });
}

test('changed prompts, workspaces and tool data never share a normalized entry', async () => {
  const day = d => `Workspace: /safe\nCurrent date: ${d}`;
  const tool = value => [{ type: 'tool_result', tool_use_id: 't1', content: value }];
  const stamp = '[Fri 2026-12-25 15:46 EST] ';
  assert.equal(await second(agentBody(day('1'), [text('one')]), agentBody(day('2'), [text('two')])), 'MISS');
  assert.equal(await second(agentBody(day('1'), [text('three')]), agentBody('Workspace: /other\nCurrent date: 1', [text('three')])), 'MISS');
  assert.equal(await second(agentBody(day('1'), tool(stamp + 'a')), agentBody(day('2'), tool('[Sat 2026-12-26 09:01 EST] a'))), 'MISS');
});

test('text_blocks is validated and defaults to off', () => {
  assert.equal(validateNormalization({}).text_blocks, false);
  assert.equal(validateNormalization(PRESET).text_blocks, true);
  assert.throws(() => validateNormalization({ text_blocks: 'yes' }), /text_blocks/);
});

test('an active stream may outlast the upstream timeout; a stalled one may not', async () => {
  P.setResponder((req, res, body, state) => {
    state.count++; res.writeHead(200, { 'content-type': 'text/event-stream' });
    let pings = 0;
    const timer = setInterval(() => {
      if (++pings < 10) return res.write('event: ping\ndata: {}\n\n');
      clearInterval(timer); res.end('event: message_stop\ndata: {}\n\n');
    }, TIMEOUT_MS / 5);
  });
  const active = await post(P.port, { ...agentBody('x', [text('long')]), stream: true });
  assert.match(active.buf.toString(), /message_stop/);
  P.setResponder((req, res, body, state) => { state.count++; res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('event: ping\ndata: {}\n\n'); });
  await assert.rejects(post(P.port, { ...agentBody('x', [text('stall')]), stream: true }));
  await P.settled();
  assert.match(fs.readFileSync(path.join(P.dir, 'metrics.jsonl'), 'utf8'), /UPSTREAM_TIMEOUT/);
});

test('a base URL without /v1 shares the /v1/messages cache and upstream path', async () => {
  const body = JSON.stringify(agentBody('static', [text('alias')]));
  let upstreamPath;
  P.setResponder((req, res, raw, state) => { upstreamPath = req.url; jsonResponder(req, res, raw, state); });
  const xcache = await new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: P.port, path: '/messages', method: 'POST', headers: { 'content-type': 'application/json' } }, res => { res.resume(); res.on('end', () => resolve(res.headers['x-cache'])); });
    req.on('error', reject); req.end(body);
  });
  assert.equal(xcache, 'MISS');
  assert.equal(upstreamPath, '/v1/messages');
  await P.waitForEntry(body);
  assert.equal((await post(P.port, body)).xcache, 'HIT');
});

test('unsupported routes return an Anthropic-shaped 404 without an upstream call', async () => {
  for (const [method, route] of [['GET', '/v1/models'], ['POST', '/v1/chat/completions'], ['GET', '/messages']]) {
    const res = await request(P.port, method, route);
    assert.equal(res.status, 404);
    const parsed = JSON.parse(res.buf);
    assert.equal(parsed.error.type, 'not_found_error');
    assert.match(parsed.error.message, /POST \/v1\/messages/);
  }
  assert.equal(P.state.count, 0);
});
