#!/usr/bin/env node
// Fidelity + concurrency proof for the cache proxy. Zero deps.
// Drives REAL /v1/messages calls through the proxy (needs it running + a real key
// in .env) and asserts:
//   1. streaming SSE      — cold MISS then warm HIT, byte-identical replay
//   2. tool_use (JSON)    — cold MISS then warm HIT, byte-identical, tool_use block intact
//   3. streaming tool_use — the hard case: byte-identical SSE replay with tool_use events
//   4. coalescing         — a burst of N identical calls makes exactly ONE upstream call
//
// Run:  node test-fidelity.mjs              (uses cheap haiku; ~6 real calls)
//       node test-fidelity.mjs --model claude-sonnet-4-6
import http from 'node:http';
import { inspectResponse } from './lib/proxy-validation.mjs';
import { readControllerConfig, requestLocal, probeSummary } from './lib/controller.mjs';

const CONFIG = readControllerConfig();
const PORT = CONFIG.port;
const MODEL = (() => { const i = process.argv.indexOf('--model'); return i > -1 ? process.argv[i + 1] : 'claude-haiku-4-5-20251001'; })();
const NONCE = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;  // unique per run -> guarantees a cold first call
const TOOLS = [{ name: 'get_weather', description: 'Get the weather for a city', input_schema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] } }];

let pass = 0, fail = 0;
// ok() writes into a per-scenario sink so concurrent scenarios print as clean, grouped blocks
const makeOk = (sink) => (cond, msg) => { (cond ? pass++ : fail++); sink.push(`  ${cond ? 'PASS' : 'FAIL'}  ${msg}`); };

function post(body) {
  return new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify(body));
    const req = http.request({
      host: CONFIG.requestHost, port: PORT, path: '/v1/messages', method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': 'test-client', 'anthropic-version': '2023-06-01', 'content-length': data.length, ...(CONFIG.token ? { 'x-cache-auth': CONFIG.token } : {}) },
    }, (r) => { const parts = []; r.on('error', reject); r.on('data', (c) => parts.push(c)); r.on('end', () => resolve({ status: r.statusCode, xcache: r.headers['x-cache'], buf: Buffer.concat(parts) })); });
    const timer = setTimeout(() => req.destroy(new Error('fidelity request deadline exceeded')), 125000);
    req.once('close', () => clearTimeout(timer));
    req.on('error', reject); req.write(data); req.end();
  });
}

// Verify the selected proxy and cache mode before sending any billable POST.
async function preflight() {
  for (const route of ['/health', '/stats']) {
    const { status, body } = await requestLocal(route, CONFIG);
    if (status !== 200) throw new Error(route + ' returned HTTP ' + status);
    if (route === '/stats') {
      probeSummary(route, body);
      if (JSON.parse(body).cache !== 'on') throw new Error('Cannot verify replay in bypass mode');
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Buffer output per scenario. Do not repeat a failed request as a warm run.
async function coldWarm(name, body, checks) {
  const lines = [`\n# ${name}`];
  const ok = makeOk(lines);
  const a = await post(body);
  if (a.status !== 200 || a.xcache !== 'MISS') {
    throw new Error(name + ': expected a cold MISS, got HTTP ' + a.status + ' (' + a.xcache + ')');
  }
  const text = a.buf.toString('utf8');
  const events = [];
  const result = inspectResponse(text, body.stream, (event, data) => events.push({ event, data }));
  if (!result.complete) throw new Error(name + ': incomplete cold result');
  const failures = fail;
  checks(body.stream ? events : result.parsed, ok);
  if (fail !== failures) throw new Error(lines.join('\n'));
  await sleep(150);                                 // let the cold call's disk write + inflight cleanup settle
  const b = await post(body);                       // identical -> must be served from cache, no upstream
  ok(a.status === 200, `cold status 200 (got ${a.status})`);
  ok(a.xcache === 'MISS', `cold is a MISS (got ${a.xcache})`);
  ok(b.status === 200 && (b.xcache === 'HIT' || b.xcache === 'HIT-COALESCED'), `warm 200 served from cache (got HTTP ${b.status}, ${b.xcache})`);
  ok(a.buf.equals(b.buf), `replay is BYTE-IDENTICAL (${a.buf.length} vs ${b.buf.length} bytes)`);
  return lines;
}

async function main() {
  await preflight();

  // 1–3 are independent (distinct cache keys) -> run concurrently; real-call latency dominates, so
  // overlapping them collapses ~3x scenario latency into ~1x. Logs are buffered per scenario and
  // flushed in order below so output stays grouped and deterministic.
  const blocks = await Promise.all([
    // 1. streaming text
    coldWarm('1. streaming SSE', {
      model: MODEL, max_tokens: 64, stream: true,
      messages: [{ role: 'user', content: `Count from 1 to 5. nonce=${NONCE}` }],
    }, (events, ok) => {
      ok(events.some(e => e.event === 'message_start'), 'SSE has message_start');
      ok(events.some(e => e.event === 'content_block_delta' && e.data.delta?.type === 'text_delta'), 'SSE has a text delta');
      ok(events.at(-1)?.event === 'message_stop', 'SSE ends with message_stop');
    }),

    // 2. tool_use (non-streaming JSON)
    coldWarm('2. tool_use (JSON)', {
      model: MODEL, max_tokens: 256, tools: TOOLS, tool_choice: { type: 'any' },
      messages: [{ role: 'user', content: `What is the weather in Paris? nonce=${NONCE}` }],
    }, (j, ok) => {
      ok(j.stop_reason === 'tool_use', `stop_reason is tool_use (got ${j.stop_reason})`);
      ok(Array.isArray(j.content) && j.content.some((b) => b.type === 'tool_use'), 'response has a tool_use content block');
    }),

    // 3. streaming + tool_use (the hard case)
    coldWarm('3. streaming + tool_use', {
      model: MODEL, max_tokens: 256, stream: true, tools: TOOLS, tool_choice: { type: 'any' },
      messages: [{ role: 'user', content: `Weather in Tokyo? nonce=${NONCE}` }],
    }, (events, ok) => {
      ok(events.some(e => e.event === 'content_block_start' && e.data.content_block?.type === 'tool_use'), 'SSE contains a tool_use content block');
      ok(events.some(e => e.event === 'content_block_delta' && e.data.delta?.type === 'input_json_delta'), 'SSE streams tool input via input_json_delta');
      ok(events.at(-1)?.event === 'message_stop', 'SSE ends with message_stop');
    }),
  ]);
  blocks.forEach((b) => console.log(b.join('\n')));
  if (fail) throw new Error('Replay checks failed, skipping the concurrency burst');

  // 4. coalescing: a burst of identical calls -> exactly ONE upstream MISS. Kept sequential after
  // 1–3 so its single-MISS assertion reasons over its own key with no cross-scenario traffic.
  const lines4 = ['\n# 4. coalescing under a burst (6 identical, parallel)'];
  const ok = makeOk(lines4);
  const burstBody = { model: MODEL, max_tokens: 32, messages: [{ role: 'user', content: `Say hi. burst=${NONCE}` }] };
  const N = 6;
  const results = await Promise.all(Array.from({ length: N }, () => post(burstBody)));
  const misses = results.filter((r) => r.xcache === 'MISS').length;
  const served = results.filter((r) => r.xcache === 'HIT' || r.xcache === 'HIT-COALESCED').length;
  ok(misses === 1, `exactly 1 upstream call for ${N} identical concurrent requests (got ${misses} MISS)`);
  ok(served === N - 1, `${N - 1} requests coalesced/served from cache (got ${served})`);
  ok(results.every((r) => r.status === 200 && r.buf.equals(results[0].buf)) &&
    inspectResponse(results[0].buf.toString('utf8')).complete, 'all burst responses successful and byte-identical');
  console.log(lines4.join('\n'));

  console.log(`\n==== ${fail === 0 ? 'ALL PASS' : 'FAILURES'} : ${pass} passed, ${fail} failed ====`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(2); });
