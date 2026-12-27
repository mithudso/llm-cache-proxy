import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildOutputs, isPublicPath } from './scripts/generate-doc-indexes.mjs';

test('retrieval excludes private workflow and secret basenames at every depth', () => {
  for (const file of ['AGENTS.md', 'docs/AGENTS.md', 'nested/CLAUDE.md', 'docs/prompts.md', 'x/memory.md', '.env', 'deep/.env.backup', '.remember/private.md', 'docs/archive/private.md', 'MCP-SERVERS-SYNC.md']) assert.equal(isPublicPath(file), false, file);
  for (const file of [
    'deep/.cdo/ledger.json', '.sweep/session.json', 'deep/docs/archive/123-memory.md',
    'deep/GEMINI.md', 'deep/copilot-instructions.md', 'nested/memory.md~', 'prompts.md.123.tmp',
    'nested/CLAUDE.md/private.mjs', 'manifest.json',
  ]) assert.equal(isPublicPath(file), false, file);
  for (const file of ['proxy-a.mjs', 'lib/controller.mjs', 'docs/TESTING.md', '.github/workflows/ci.yml']) assert.equal(isPublicPath(file), true, file);
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extractRoutes } from './scripts/generate-ops-registry-doc.mjs';

test('workflow rotation refuses any live swap before modifying either log', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lcp-rotate-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const original = '# Log\n\n## v1\n' + 'a'.repeat(210000) + '\n## v2\nlatest\n';
  fs.writeFileSync(path.join(dir, 'memory.md'), original);
  fs.writeFileSync(path.join(dir, '.prompts.md.swp'), 'editing');
  const script = fileURLToPath(new URL('./scripts/rotate-workflow-logs.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script], { cwd: dir, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.equal(fs.readFileSync(path.join(dir, 'memory.md'), 'utf8'), original);
  assert.ok(!fs.existsSync(path.join(dir, 'docs/archive')));
  fs.rmSync(path.join(dir, '.prompts.md.swp'));
  assert.equal(spawnSync(process.execPath, [script], { cwd: dir }).status, 0);
  const archives = fs.readdirSync(path.join(dir, 'docs/archive'));
  assert.equal(fs.readFileSync(path.join(dir, 'docs/archive', archives[0]), 'utf8'), original);
  assert.equal(fs.readFileSync(path.join(dir, 'memory.md'), 'utf8'), '# Log\n\n## v2\nlatest\n');
});

test('route inventory sees extra paths, changed methods and inverse POST guards', () => {
  const source = "req.method === 'GET' && pathname === '/health'; req.method !== 'POST' || pathname !== '/v1/messages'; req.method === 'DELETE' && pathname === '/extra';";
  assert.deepEqual(extractRoutes(source), ['DELETE /extra', 'GET /health', 'POST /v1/messages']);
});

test('retrieval preserves Markdown and resolves nested links from the export root', () => {
  const outputs = buildOutputs();
  const full = outputs['llms-full.txt'];
  const small = outputs['llms-small.txt'];
  assert.ok(full.includes('[installation](docs/INSTALLATION.md)'));
  assert.ok(full.includes('[reporting](.github/SECURITY.md)'));
  assert.ok(!full.includes('[reporting](../.github/SECURITY.md)'));
  assert.match(full, /^\|---\|---\|---\|$/m);
  assert.doesNotMatch(full, /^\|.*\[src:/m);
  assert.ok(small.length < full.length);
  for (const text of [full, small]) {
    assert.match(text, /^# .+\nSource: https:\/\/github\.com\/mithudso\/llm-cache-proxy\/blob\/main\/USAGE\.md$/m);
    assert.ok(text.includes('npm run validate'));
    assert.ok(text.includes('python3 bench.py'));
  }
});

test('retrieval has distinct sourced facts, described links and reproducible file budgets', () => {
  const outputs = buildOutputs();
  const facts = outputs['llms-facts.txt'];
  assert.notEqual(facts, outputs['llms-small.txt']);
  assert.match(facts, /^- \[\w+\] .*CACHE_AUTH_TOKEN.* — \.\/.*\.md#\S+/m);
  for (const line of outputs['llms.txt'].split('\n').filter(line => line.startsWith('- '))) {
    assert.match(line, /^- \[.+?\]\(\S+\): .{30,}$/);
  }
  const manifest = JSON.parse(outputs['manifest.json']);
  const files = Object.keys(outputs).filter(file => file.startsWith('llms'));
  assert.deepEqual(Object.keys(manifest.files).sort(), files.sort());
  for (const name of files) {
    assert.equal(manifest.files[name].bytes, Buffer.byteLength(outputs[name]));
    assert.equal(manifest.files[name].estimatedTokens, Math.ceil([...outputs[name]].length / 4));
  }
  assert.ok(!outputs['docs/codebase-overview.md'].includes('manifest.json'));
});

test('rotation keeps the newest maintenance section when versions are newest first', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lcp-rotate-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const current = '# Log\n\n## v2.0.10 - current\nlatest\n\n';
  const original = current + '## v2.0.9 - old\n' + 'a'.repeat(210000);
  const log = path.join(dir, 'memory.md');
  fs.writeFileSync(log, original);
  const script = fileURLToPath(new URL('./scripts/rotate-workflow-logs.mjs', import.meta.url));
  assert.equal(spawnSync(process.execPath, [script], { cwd: dir }).status, 0);
  const rotated = fs.readFileSync(log, 'utf8');
  assert.equal(rotated.length, current.length);
  assert.equal(rotated, current);
});

test('route inventory includes the agent alias and its canonical destination', () => {
  const source = fs.readFileSync(new URL('./proxy-a.mjs', import.meta.url), 'utf8');
  const routes = extractRoutes(source);
  assert.ok(routes.includes('POST /messages'));
  assert.ok(routes.includes('POST /v1/messages'));
});
