const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const { pick, misses, HANDS, SEATS } = new Function(html.split('/*CORE*/')[1].split('/*END*/')[0] + ';return{pick,misses,HANDS,SEATS}')();

// a record is [times seen, times right, right in a row]
const rec = { UTG_A9s: [5, 1, 0], BTN_K7o: [2, 1, 1], CO_AA: [3, 3, 3], HJ_QJo: [4, 2, 2], OLD_AA: [1, 0, 0] };

function deal(seat, rec, n = 4000) {
  const seen = {};
  let last = null;
  for (let i = 0; i < n; i++) {
    const key = pick(seat, 'miss', rec, last).join('_');
    assert.notEqual(key, last, 'the same hand twice running');
    seen[key] = (seen[key] || 0) + 1;
    last = key;
  }
  return seen;
}

test('hands to fix are the missed ones not yet right twice in a row, most missed first', () => {
  assert.deepEqual(misses('all', rec), ['UTG_A9s', 'BTN_K7o']);
  assert.deepEqual(misses('BTN', rec), ['BTN_K7o']);
});

test('nothing to deal when nothing is left to fix', () => {
  assert.equal(pick('all', 'miss', {}, null), null);
  assert.equal(pick('CO', 'miss', rec, null), null);
});

test('mostly missed hands, with some others mixed in', () => {
  const many = Object.fromEntries(['A9s', 'KTo', 'Q8s', 'J7s', '76s', 'A5o', 'T8s', '55'].map(h => ['UTG_' + h, [3, 1, 0]]));
  const seen = deal('all', many);
  const due = Object.keys(many).reduce((n, k) => n + (seen[k] || 0), 0) / 4000;
  assert.ok(due > 0.7 && due < 0.8, `share of missed hands was ${due}`);
});

test('the most missed hand comes up most', () => {
  const seen = deal('all', { UTG_A9s: [9, 1, 0], HJ_KTo: [2, 1, 0], CO_Q8s: [2, 1, 0], BTN_J7s: [2, 1, 0] });
  for (const k of ['HJ_KTo', 'CO_Q8s', 'BTN_J7s']) assert.ok(seen.UTG_A9s > seen[k]);
});

test('one hand left still alternates with its neighbours, in the same seat', () => {
  const seen = deal('all', { BTN_K7o: [2, 1, 1] });
  assert.ok(seen.BTN_K7o > 1000);
  assert.ok(Object.keys(seen).every(k => k.startsWith('BTN_')));
});

test('works even when every hand is missed', () => {
  deal('all', Object.fromEntries(SEATS.flatMap(s => HANDS.map(h => [s + '_' + h, [1, 0, 0]]))), 500);
});

const { pack, unpack, merge } = new Function(html.split('/*CORE*/')[1].split('/*END*/')[0] + ';return{pack,unpack,merge}')();

test('progress survives being copied and pasted', () => {
  const mine = { UTG_A9s: [5, 1, 0], CO_AA: [3, 3, 3] };
  assert.deepEqual(unpack(pack(mine)), mine);
  assert.deepEqual(unpack(`  ${pack(mine)}\n`), mine);
});

test('text that is not progress is refused, and bad records are dropped', () => {
  for (const t of ['', 'hello', 'preflop-progress:', 'preflop-progress:null', '{"UTG_AA":[1,1,1]}']) assert.equal(unpack(t), null);
  assert.deepEqual(unpack('preflop-progress:{"UTG_AA":[1,2,0],"XX_AA":[1,1,1],"CO_AA":"<b>","HJ_AA":[1,1,1]}'), { HJ_AA: [1, 1, 1] });
});

test('pasting keeps the fuller record and is safe to repeat', () => {
  const a = { UTG_A9s: [5, 1, 0], CO_AA: [1, 1, 1] }, b = { UTG_A9s: [2, 2, 2], CO_AA: [4, 3, 1], BTN_K7o: [1, 0, 0] };
  const both = { UTG_A9s: [5, 1, 0], CO_AA: [4, 3, 1], BTN_K7o: [1, 0, 0] };
  assert.deepEqual(merge(a, b), both);
  assert.deepEqual(merge(both, b), both);
});
