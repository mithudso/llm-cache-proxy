#!/usr/bin/env node
// cache-explorer.mjs — browse and invalidate the llm-cache-proxy cache. Zero deps.
//
// Interactive TUI (a TTY):   node cache-explorer.mjs
//   ↑/↓ or j/k move · Enter view entry · d/x invalidate · r refresh · q quit
// Non-interactive (scriptable / testable):
//   node cache-explorer.mjs --list             # one row per entry
//   node cache-explorer.mjs --json             # entries as JSON
//   node cache-explorer.mjs --view <keyPrefix> # dump one entry's meta + body head
//   node cache-explorer.mjs --invalidate <keyPrefix>   # delete matching entries
//   node cache-explorer.mjs --help
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const DIR = path.join(os.homedir(), '.llm-cache-a');
const ENTRIES = path.join(DIR, 'entries');
const tokenCount = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;

// Read all cache entries (a .bin payload + its .json meta) into a sortable list.
export function listEntries() {
  let files = [];
  try { files = fs.readdirSync(ENTRIES); } catch { return []; }
  const out = [];
  for (const f of files) {
    if (!/^[a-f0-9]{64}\.bin$/.test(f)) continue;
    const key = f.slice(0, -4);
    const bin = path.join(ENTRIES, f);
    const metaPath = path.join(ENTRIES, key + '.json');
    let bytes = 0, ts = 0, meta = {};
    try { bytes = fs.statSync(bin).size; } catch { continue; }
    try { meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); if (!meta || typeof meta !== 'object') meta = {}; ts = Number(meta.ts) || 0; } catch { /* orphan bin */ }
    const u = meta.usage || {};
    out.push({ key, bytes, ts, model: meta.model || '?', contentType: meta.contentType || '?', in: tokenCount(u.input_tokens), out: tokenCount(u.output_tokens), bin, metaPath });
  }
  out.sort((a, b) => b.ts - a.ts);   // newest first
  return out;
}

// Delete an entry's payload + meta. Returns true if anything was removed.
export function invalidate(key) {
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('invalid cache key');
  let removed = false;
  for (const p of [path.join(ENTRIES, key + '.bin'), path.join(ENTRIES, key + '.json')]) {
    try { fs.unlinkSync(p); removed = true; } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return removed;
}

const matches = (entries, prefix) => entries.filter((e) => e.key.startsWith(prefix));
const ago = (ts) => { if (!ts) return '?'; const s = Math.max(0, Math.round((Date.now() - ts) / 1000)); if (s < 60) return s + 's'; if (s < 3600) return Math.round(s / 60) + 'm'; if (s < 86400) return Math.round(s / 3600) + 'h'; return Math.round(s / 86400) + 'd'; };
const kb = (b) => (b < 1024 ? b + 'B' : (b / 1024).toFixed(1) + 'K');
const terminalSafe = (text) => String(text).replace(/[\x00-\x1f\x7f-\x9f]/g, ch => `\\x${ch.charCodeAt(0).toString(16).padStart(2, '0')}`);
function row(e, width = Infinity) {
  const key = e.key.slice(0, 12);
  const totals = ` ${ago(e.ts).padStart(4)}  ${kb(e.bytes).padStart(6)}  ${e.in + e.out}tok`;
  const space = Math.max(0, Math.min(28, width - key.length - 2 - totals.length));
  const model = terminalSafe(e.model).slice(0, space).padEnd(space);
  return `${key}  ${model}${totals}`.slice(0, width);
}

// Read only the requested prefix, even for a large cached response.
function preview(file, limit) {
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(limit);
    const count = fs.readSync(fd, buf, 0, limit, 0);
    return terminalSafe(buf.toString('utf8', 0, count));
  } finally { fs.closeSync(fd); }
}

// ---- non-interactive CLI ----
function cli(argv) {
  const [flag, arg] = argv;
  if (['--view', '--invalidate', '--rm'].includes(flag) && !/^[a-f0-9]{4,64}$/.test(arg || '')) {
    process.stderr.write('provide a hexadecimal cache key prefix (4–64 characters)\n'); return 1;
  }
  if (flag === '--help' || flag === '-h') {
    process.stdout.write('cache-explorer: --list | --json | --view <key> | --invalidate <key>  (no args = TUI)\n');
    return 0;
  }
  const entries = listEntries();
  if (flag === '--json') { process.stdout.write(JSON.stringify(entries, null, 2) + '\n'); return 0; }
  if (flag === '--list' || flag === '-l') {
    process.stdout.write(`${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} in ${ENTRIES}\n`);
    for (const e of entries) process.stdout.write(row(e) + '\n');
    return 0;
  }
  if (flag === '--view') {
    const m = matches(entries, arg || '');
    if (!m.length) { process.stderr.write(`no entry matching "${arg}"\n`); return 1; }
    if (m.length !== 1) { process.stderr.write('ambiguous cache key prefix\n'); return 1; }
    const e = m[0];
    process.stdout.write(`key:   ${e.key}\nmodel: ${terminalSafe(e.model)}\nage:   ${ago(e.ts)}\nsize:  ${kb(e.bytes)}\ntokens:${e.in}+${e.out}\ntype:  ${terminalSafe(e.contentType)}\n--- body (first 600 bytes) ---\n`);
    try { process.stdout.write(preview(e.bin, 600) + '\n'); }
    catch { process.stderr.write('Entry no longer readable. Refresh the list.\n'); return 1; }
    return 0;
  }
  if (flag === '--invalidate' || flag === '--rm') {
    const m = matches(entries, arg || '\0');
    if (!m.length) { process.stderr.write(`no entry matching "${arg}"\n`); return 1; }
    let n = 0;
    for (const e of m) if (invalidate(e.key)) n++;
    process.stdout.write(`invalidated ${n} entr${n === 1 ? 'y' : 'ies'}\n`);
    return 0;
  }
  process.stderr.write(`unknown flag "${flag}" — try --help\n`);
  return 1;
}

// ---- interactive TUI ----
function tui() {
  let entries = listEntries();
  let sel = 0, mode = 'list', status = '';
  const out = (s) => process.stdout.write(s);
  const clear = () => out('\x1b[2J\x1b[H');
  function render() {
    clear();
    const columns = process.stdout.columns || 80;
    const title = `Cache explorer — ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}`;
    const location = ` in ${terminalSafe(ENTRIES)}`;
    out(title + (title.length + location.length <= columns ? location : '') + '\n');
    if (mode === 'view' && entries[sel]) {
      const e = entries[sel];
      out(`key:   ${e.key}\nmodel: ${terminalSafe(e.model)}\nage:   ${ago(e.ts)}   size: ${kb(e.bytes)}   tokens: ${e.in}+${e.out}\ntype:  ${terminalSafe(e.contentType)}\n\n--- body (first 1200 bytes) ---\n`);
      try { out(preview(e.bin, 1200) + '\n'); }
      catch { out('Entry no longer readable. Refresh the list.\n'); }
      out('\n[q quit · any other key returns to the list]\n');
      return;
    }
    out('↑↓/jk move  Enter view  d/x delete' + (columns < 55 ? '\n' : '  ') + 'r refresh  q quit\n\n');
    if (!entries.length) out('  (cache is empty)\n');
    const height = Math.max(1, (process.stdout.rows || 24) - 7);
    const first = Math.max(0, sel - height + 1);
    entries.slice(first, first + height).forEach((e, i) => out(`${i + first === sel ? '\x1b[7m>' : ' '} ${row(e, Math.max(1, columns - 2))}\x1b[0m\n`));
    if (status) out(`\n${status}\n`);
  }
  function quit() { try { process.stdin.setRawMode(false); } catch { /* ignore */ } clear(); process.exit(0); }
  process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding('utf8');
  process.stdout.on('resize', render);
  render();
  process.stdin.on('data', (k) => {
    if (k === 'q' || k === '\x03') return quit();
    if (mode === 'view') { mode = 'list'; render(); return; }
    if (k === '\x1b[A' || k === 'k') sel = Math.max(0, sel - 1);
    else if ((k === '\x1b[B' || k === 'j') && entries.length) sel = Math.min(entries.length - 1, sel + 1);
    else if (k === '\r' && entries[sel]) mode = 'view';
    else if (k === 'r' || ((k === 'd' || k === 'x') && entries[sel])) {
      const key = entries[sel]?.key;
      if (k === 'r') status = 'refreshed';
      else {
        try { status = `${invalidate(key) ? 'invalidated' : 'already removed'} ${key.slice(0, 12)}`; }
        catch { status = 'Could not remove entry. Check file permissions.'; }
      }
      entries = listEntries();
      const current = entries.findIndex(e => e.key === key);
      sel = current >= 0 ? current : Math.min(sel, Math.max(0, entries.length - 1));
    }
    render();
  });
}

let isMain = false;
try { isMain = !!process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch {}
if (isMain) {
  const args = process.argv.slice(2);
  if (args.length) process.exitCode = cli(args);
  else if (process.stdin.isTTY) tui();
  else process.exitCode = cli(['--list']);
}
