const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const A = require('../analyse.js');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const { SET } = new Function(html.split('/*CORE*/')[1].split('/*END*/')[0] + ';return{SET}')();

// A made-up six-player hand. Seat 1 is the button, so seats 4, 5, 6 are UTG, HJ, CO.
let next = 0;
function hand({ hero = 4, cards = 'Ah Kd', actions, stacks = {}, game = "Hold'em No Limit ($0.01/$0.02)", sb = '$0.01', bb = '$0.02', extra = [] }) {
  const name = n => (n === hero ? 'Hero' : 'p' + n);
  const seats = [1, 2, 3, 4, 5, 6];
  return [
    `Poker Hand #T${++next}: ${game} - 2026/01/02 03:04:05`,
    "Table 'Test' 6-max Seat #1 is the button",
    ...seats.map(n => `Seat ${n}: ${name(n)} (${stacks[n] || '$2'} in chips)`),
    `${name(2)}: posts small blind ${sb}`,
    `${name(3)}: posts big blind ${bb}`,
    ...extra,
    '*** HOLE CARDS ***',
    ...seats.map(n => `Dealt to ${name(n)} ${n === hero ? `[${cards}]` : ''}`),
    ...actions.map(a => a.replace(/^(\d):/, (_, n) => name(+n) + ':').replace(/\bto(\d)\b/, (_, n) => name(+n))),
    '*** SUMMARY ***',
    'Seat 1: ignored collected ($9)',
    '', '',
  ].join('\n');
}
const one = o => A.parseText(hand(o)).hands[0];
const steal = ['4: raises $0.04 to $0.06', '5: folds', '6: folds', '1: folds', '2: folds', '3: folds',
  'Uncalled bet ($0.04) returned to to4', '*** SHOWDOWN ***', 'Hero collected $0.05 from pot'];

test('hand classes', () => {
  assert.equal(A.handClass('Kd', 'Ah'), 'AKo');
  assert.equal(A.handClass('6h', '7h'), '76s');
  assert.equal(A.handClass('2c', '2d'), '22');
});

test('an open that takes the blinds', () => {
  const h = one({ actions: steal });
  assert.deepEqual(h.spot, { seat: 'UTG', act: 'r', eff: 100, deep: true });
  assert.equal(h.net, 1.5);
  assert.equal(h.vpip, true);
  assert.equal(h.showdown, false);
  assert.equal(A.leak(h, SET), null);
});

test('seats follow the order of play, and the big blind is not judged', () => {
  const folds = ['4: folds', '5: folds', '6: folds', '1: folds', '2: folds'];
  for (const [hero, pos] of [[4, 'UTG'], [5, 'HJ'], [6, 'CO'], [1, 'BTN'], [2, 'SB']]) {
    const h = one({ hero, actions: folds });
    assert.equal(h.pos, pos);
    assert.equal(h.spot.seat, pos);
  }
  const walk = one({ hero: 3, actions: folds });
  assert.equal(walk.pos, 'BB');
  assert.equal(walk.spot, null);
  assert.equal(walk.vpip, null);
});

test('the three kinds of leak', () => {
  const open = one({ cards: '7h 2d', actions: steal });
  const fold = one({ actions: ['4: folds'] });
  const limp = one({ actions: ['4: calls $0.02', '5: folds'] });
  assert.deepEqual([open, fold, limp].map(h => A.leak(h, SET)), ['open', 'fold', 'limp']);
  assert.equal(limp.net, -1);
});

test('spots the charts do not cover', () => {
  assert.equal(one({ hero: 5, actions: ['4: calls $0.02', '5: folds'] }).spot, null);
  assert.equal(one({ actions: ['4: folds'], extra: ['p5: posts straddle $0.04'] }).spot, null);
  assert.equal(A.judged(one({ actions: ['4: folds'], stacks: { 4: '$1' } })), false);
  // a big stack only counts up to the biggest stack still to act
  assert.equal(A.judged(one({ actions: ['4: folds'], stacks: { 4: '$5' } })), true);
  const deep = { 1: '$5', 4: '$5' };
  assert.equal(A.judged(one({ actions: ['4: folds'], stacks: deep })), false);
});

test('tournament chips, antes and levels', () => {
  const h = one({
    game: "Tournament #99, Daily Hold'em No Limit - Level5(100/200(25))",
    sb: '100', bb: '200', stacks: { 1: '9,000', 2: '9,000', 3: '9,000', 4: '12,000', 5: '9,000', 6: '9,000' },
    extra: [1, 2, 3, 5, 6].map(n => `p${n}: posts the ante 25`).concat('Hero: posts the ante 25'),
    actions: ['4: raises 200 to 400', '5: folds', '6: folds', '1: folds', '2: folds', '3: folds',
      'Uncalled bet (200) returned to to4', 'Hero collected 650 from pot'],
  });
  assert.equal(h.type, 'tourney');
  assert.equal(h.spot.eff, 45);
  assert.equal(h.spot.deep, true);
  assert.equal(h.net, 2.13); // 650 won, less 200 bet and 25 ante, is 2.125 big blinds
});

test('3-bet, fold to 3-bet, c-bet and showdown', () => {
  const threeBet = one({ hero: 5, actions: ['4: raises $0.04 to $0.06', '5: raises $0.12 to $0.18', '4: folds'] });
  assert.equal(threeBet.threeBet, true);

  const folded = one({ actions: ['4: raises $0.04 to $0.06', '5: raises $0.12 to $0.18', '4: folds'] });
  assert.equal(folded.foldTo3, true);
  assert.equal(folded.net, -3);

  const seen = one({ actions: ['4: raises $0.04 to $0.06', '5: folds', '6: folds', '1: folds', '2: folds',
    '3: calls $0.04', '*** FLOP *** [2c 3c 4c]', '3: checks', '4: bets $0.05', '3: calls $0.05',
    '*** TURN *** [2c 3c 4c] [5c]', '3: checks', '4: checks',
    '*** RIVER *** [2c 3c 4c 5c] [6c]', '3: checks', '4: checks', '*** SHOWDOWN ***', 'Hero collected $0.23 from pot'] });
  assert.deepEqual([seen.cbet, seen.sawFlop, seen.showdown, seen.wonShowdown], [true, true, true, true]);
  assert.equal(seen.net, 6);
});

test('other games are left out and counted', () => {
  const r = A.parseText(hand({ game: 'Omaha Pot Limit ($0.01/$0.02)', actions: [] }) + hand({ actions: steal }));
  assert.equal(r.hands.length, 1);
  assert.deepEqual(r.skipped, { 'other game': 1 });
});

test('stats add up by seat', () => {
  const s = A.stats([one({ actions: steal }), one({ actions: ['4: folds'] }), one({ cards: '7h 2d', actions: ['4: folds'] })], SET);
  assert.deepEqual(s.seats.UTG, { n: 3, opened: 1, chart: 2 });
  assert.deepEqual(s.vpip, { n: 3, yes: 1 });
  assert.equal(s.leaks.length, 1);
  assert.equal(s.judged, 3);
});

test('reads stored and compressed files from a zip', async () => {
  const entries = [['a.txt', 'first hand', 0], ['b.txt', 'second '.repeat(50), 8], ['notes.pdf', 'no', 0]];
  const local = [], central = [];
  let offset = 0;
  for (const [name, text, method] of entries) {
    const data = method ? zlib.deflateRawSync(text) : Buffer.from(text);
    const l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(method, 10); c.writeUInt32LE(data.length, 20);
    c.writeUInt16LE(name.length, 28); c.writeUInt32LE(offset, 42);
    local.push(l, Buffer.from(name), data);
    central.push(c, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(offset, 16);
  const zip = Buffer.concat([...local, ...central, end]);
  const out = [];
  for await (const t of A.unzip(zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.length))) out.push(t);
  assert.deepEqual(out, [entries[0][1], entries[1][1]]);
});
