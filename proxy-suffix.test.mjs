// Suffix-key cache (HIT-SUFFIX): suffix_only:true keys on last N messages, ignoring history prefix.
// Covers: suffix selection, tier isolation, HIT-SUFFIX, suffix miss, byte-exact replay.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { boot, post, jsonResponder } from './test-helpers.mjs';

const NORM = {
  system_strip:  [],
  message_strip: [],
  suffix_only:   true,
  suffix_turns:  2,
};

let P;
before(async () => { P = await boot({ seedNormalize: NORM }); });
after(() => P.close());
beforeEach(() => { P.setResponder(jsonResponder); P.resetCount(); });

test('HIT-SUFFIX: same last 2 messages, different conversation prefix', async () => {
  const shared = [
    { role: 'user',      content: 'What is titanium?' },
    { role: 'assistant', content: 'Titanium is element 22.' },
  ];
  // body1: 3 messages — prefix A + shared suffix
  const body1 = {
    model: 'claude-haiku-test', max_tokens: 8,
    messages: [{ role: 'user', content: 'prefix-A' }, ...shared],
  };
  // body2: different prefix, same last 2 messages
  const body2 = {
    model: 'claude-haiku-test', max_tokens: 8,
    messages: [{ role: 'user', content: 'prefix-B' }, ...shared],
  };

  const a = await post(P.port, body1);
  assert.equal(a.xcache, 'MISS');
  assert.equal(P.state.count, 1);
  await P.settled();

  // Exact key differs. The suffix key matches the last two messages.
  const b = await post(P.port, body2);
  assert.equal(b.xcache, 'HIT-SUFFIX');
  assert.equal(P.state.count, 1);        // no second upstream call
  assert.ok(a.buf.equals(b.buf));        // byte-identical replay
});

test('short history needs no suffix alias, second call is a plain HIT', async () => {
  const body = {
    model: 'claude-haiku-test', max_tokens: 8,
    messages: [{ role: 'user', content: 'short-A' }, { role: 'assistant', content: 'ok' }],
  };
  const r = await post(P.port, body);
  assert.equal(r.xcache, 'MISS');
  assert.equal(P.state.count, 1);
  await P.settled();
  const r2 = await post(P.port, body);
  assert.equal(r2.xcache, 'HIT');        // plain HIT, not HIT-SUFFIX (sufKey null → no alias)
  assert.equal(P.state.count, 1);
});

test('suffix miss: unique suffix not in cache → reaches upstream', async () => {
  // last 2 messages have never been seen → all three tiers miss
  const body = {
    model: 'claude-haiku-test', max_tokens: 8,
    messages: [
      { role: 'user',      content: 'prefix-never' },
      { role: 'user',      content: 'unique-q-zz9' },
      { role: 'assistant', content: 'unique-a-zz9' },
    ],
  };
  const r = await post(P.port, body);
  assert.equal(r.xcache, 'MISS');
  assert.equal(P.state.count, 1);
});

test('no messages field creates only the exact entry', async () => {
  await P.settled();
  const count = () => P.entries().filter(f => f.endsWith('.json')).length;
  const before = count();
  const body = { model: 'claude-haiku-test', max_tokens: 8, system: 'No-msgs body.' };
  const r = await post(P.port, body);
  assert.equal(r.xcache, 'MISS');
  assert.equal(P.state.count, 1);
  await P.waitForEntry(body);
  assert.equal(count(), before + 1);
});

test('suffix hit produces byte-identical replay', async () => {
  const shared = [
    { role: 'user',      content: 'What is osmium?' },
    { role: 'assistant', content: 'Osmium is element 76.' },
  ];
  const body1 = { model: 'claude-haiku-test', max_tokens: 8, messages: [{ role: 'user', content: 'ctx-X' }, ...shared] };
  const body2 = { model: 'claude-haiku-test', max_tokens: 8, messages: [{ role: 'user', content: 'ctx-Y' }, ...shared] };
  const a = await post(P.port, body1);
  assert.equal(a.xcache, 'MISS');
  await P.settled();
  const b = await post(P.port, body2);
  assert.equal(b.xcache, 'HIT-SUFFIX');
  assert.ok(a.buf.equals(b.buf));
});

test('a suffix alias is never an exact answer, in either request order', async () => {
  P.setResponder((req, res, raw, state) => {
    state.count++;
    res.end(JSON.stringify({ turns: JSON.parse(raw).messages.length }));
  });
  for (const firstLong of [true, false]) {
    const tail = [{ role: 'user', content: 'job-' + firstLong }, { role: 'assistant', content: 'yes' }];
    const short = { model: 'example', messages: tail };
    const long = { ...short, messages: [{ role: 'user', content: 'earlier' }, ...tail] };
    for (const body of firstLong ? [long, short] : [short, long]) {
      const first = await post(P.port, body);
      assert.equal(first.xcache, 'MISS');
      assert.equal(JSON.parse(first.buf).turns, body.messages.length);
      await P.waitForEntry(body);
      const repeat = await post(P.port, body);
      assert.equal(repeat.xcache, 'HIT');
      assert.deepEqual(repeat.buf, first.buf);
    }
    const alias = await post(P.port, { ...long, messages: [{ role: 'user', content: 'different' }, ...tail] });
    assert.equal(alias.xcache, 'HIT-SUFFIX');
    assert.equal(JSON.parse(alias.buf).turns, 3);
  }
  assert.equal(P.state.count, 4);
});
