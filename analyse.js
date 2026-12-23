// Reads GGPoker hand histories and works out stats and preflop leaks. Nothing here
// touches the screen, so tests/analyse.test.js can run it in Node.
const Analyse = (() => {
  const RANKS = 'AKQJT98765432';
  // the chart seat for each number of players still to act after you
  const BEHIND = { 1: 'SB', 2: 'BTN', 3: 'CO', 4: 'HJ', 5: 'UTG' };

  const num = s => Number(s.replace(/[^0-9.]/g, ''));
  const MONEY = '[$¥€]?([\\d,.]+)';
  const re = s => new RegExp(s.replace(/\$\$/g, MONEY));
  const HEAD = /^Poker Hand #(\w+): (.*) - (\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d)/;
  const SEAT = re('^Seat (\\d+): (.+?) \\($$ in chips');
  const POST = re('^(.+?): posts (?:the )?(small & big blinds|small blind|big blind|ante|straddle|missed blind|dead blind) $$');
  const DEALT = /^Dealt to (.+?)(?: \[(\w\w) (\w\w)\])?\s*$/;
  const ACT = re('^(.+?): (folds|checks|calls|bets|raises)(?: $$)?(?: to $$)?');
  const BACK = re('^Uncalled bet \\($$\\) returned to (.+?)\\s*$');
  const WON = re('^(.+?) collected $$ from ');
  const CASHOUT = re('^(.+?): (Pays Cashout Risk|Receives Cashout) \\($$\\)');

  // 'As', 'Kd' -> 'AKo'
  function handClass(x, y) {
    const [a, b] = RANKS.indexOf(x[0]) <= RANKS.indexOf(y[0]) ? [x, y] : [y, x];
    return a[0] + b[0] + (a[0] === b[0] ? '' : a[1] === b[1] ? 's' : 'o');
  }

  // Returns the hand, or a string saying why it was left out.
  function parseHand(text) {
    const lines = text.split(/\r?\n/);
    const head = HEAD.exec(lines[0]);
    if (!head) return 'unreadable';
    const [, id, game, date] = head;
    if (!/Hold'?em No ?Limit/i.test(game) || /short ?deck|6\+/i.test(game)) return 'other game';
    const type = /Tournament #/.test(game) ? 'tourney' : 'cash';
    const blinds = /\(\s*[$¥€]?([\d,.]+)\s*\/\s*[$¥€]?([\d,.]+)/.exec(game);
    const bb = blinds && num(blinds[2]);
    if (!bb) return 'unreadable';

    const seats = [], dealt = new Set(), acts = [];
    let cards = null, bbName = null, sbName = null, odd = false, street = 0;
    let put = {}, invested = 0, won = 0, flop = false;
    const folded = new Set();

    for (const line of lines.slice(1)) {
      let m;
      if (line.startsWith('*** SUMMARY')) break;
      if (line.startsWith('***')) {
        const s = /(FLOP|TURN|RIVER)/.exec(line);
        if (s) { flop = true; street = { FLOP: 1, TURN: 2, RIVER: 3 }[s[1]]; put = {}; }
      } else if ((m = SEAT.exec(line))) {
        seats.push({ n: +m[1], name: m[2], stack: num(m[3]) });
      } else if ((m = POST.exec(line))) {
        const [, name, kind, amount] = m;
        const v = num(amount);
        if (kind === 'small blind') sbName = name;
        if (kind === 'big blind' && !bbName) bbName = name;
        else if (kind !== 'small blind' && kind !== 'ante') odd = true; // straddle or extra blind
        // antes and dead blinds go to the pot without counting towards a bet
        const live = kind === 'ante' || kind === 'dead blind' ? 0 : kind === 'small & big blinds' ? bb : v;
        put[name] = (put[name] || 0) + live;
        if (name === 'Hero') invested += v;
      } else if ((m = DEALT.exec(line))) {
        dealt.add(m[1]);
        if (m[1] === 'Hero' && m[2]) cards = [m[2], m[3]];
      } else if ((m = BACK.exec(line))) {
        if (m[2] === 'Hero') invested -= num(m[1]);
      } else if ((m = WON.exec(line))) {
        if (m[1] === 'Hero') won += num(m[2]);
      } else if ((m = CASHOUT.exec(line))) {
        if (m[1] === 'Hero') won += (m[2] === 'Receives Cashout' ? 1 : -1) * num(m[3]);
      } else if ((m = ACT.exec(line))) {
        const [, name, verb, a, to] = m;
        let add = 0;
        if (verb === 'calls' || verb === 'bets') add = num(a);
        if (verb === 'raises') add = num(to) - (put[name] || 0);
        put[name] = (put[name] || 0) + add;
        if (name === 'Hero') invested += add;
        if (verb === 'folds') folded.add(name);
        acts.push({ name, verb, street });
      }
    }

    const players = (dealt.size > 1 ? seats.filter(s => dealt.has(s.name)) : seats).sort((a, b) => a.n - b.n);
    const hero = players.find(p => p.name === 'Hero');
    if (!hero || !cards) return 'no cards for you';

    // preflop order: clockwise from the player after the big blind
    const at = players.findIndex(p => p.name === bbName);
    const order = at < 0 ? null : [...players.slice(at + 1), ...players.slice(0, at + 1)];
    const behind = order && order.length - 1 - order.indexOf(hero);
    const pos = !order ? null : behind === 0 ? 'BB' : BEHIND[behind] || 'EP';

    const h = {
      id, date, type, cards: cards.join(''), hand: handClass(...cards), pos,
      net: Math.round((won - invested) / bb * 100) / 100,
      vpip: null, pfr: null, threeBet: null, foldTo3: null, cbet: null,
      sawFlop: flop && !acts.some(a => a.name === 'Hero' && a.verb === 'folds' && a.street === 0),
      showdown: false, wonShowdown: false, spot: null,
    };
    h.showdown = !folded.has('Hero') && players.length - folded.size > 1;
    h.wonShowdown = h.showdown && won > 0;

    let raises = 0, opened = false, lastRaiser = null, entered = false;
    for (const a of acts.filter(a => a.street === 0)) {
      const raise = a.verb === 'raises';
      if (a.name === 'Hero') {
        h.vpip = h.vpip || raise || a.verb === 'calls';
        h.pfr = h.pfr || raise;
        if (raises === 1 && lastRaiser !== 'Hero' && h.threeBet === null) h.threeBet = raise;
        if (raises === 2 && opened && lastRaiser !== 'Hero' && h.foldTo3 === null) h.foldTo3 = a.verb === 'folds';
        if (raise && raises === 0) opened = true;
      }
      if (raise) { raises++; lastRaiser = a.name; }
    }
    if (lastRaiser === 'Hero') {
      for (const a of acts.filter(a => a.street === 1)) {
        if (a.name === 'Hero') { h.cbet = a.verb === 'bets'; break; }
        if (a.verb === 'bets') break;
      }
    }

    // the one situation the charts cover: everyone before you folded
    for (const a of acts) {
      if (a.name === 'Hero') {
        const later = order && order.slice(order.indexOf(hero) + 1);
        const seat = BEHIND[behind];
        if (entered || !seat || odd || players.length < 3 || (seat === 'SB') !== (sbName === 'Hero') || a.verb === 'checks') break;
        const eff = Math.min(hero.stack, Math.max(...later.map(p => p.stack))) / bb;
        const deep = type === 'cash' ? eff >= 70 && eff <= 150 : eff >= 40;
        h.spot = { seat, act: a.verb === 'raises' ? 'r' : a.verb === 'calls' ? 'c' : 'f', eff: Math.round(eff), deep };
        break;
      }
      if (a.verb !== 'folds') entered = true;
    }
    return h;
  }

  // All the hands in one text file, plus a count of the ones left out and why.
  function parseText(text) {
    const hands = [], skipped = {};
    for (const block of text.replace(/^﻿/, '').split(/^(?=Poker Hand #)/m)) {
      if (!block.startsWith('Poker Hand #')) continue;
      const h = parseHand(block);
      if (typeof h === 'string') skipped[h] = (skipped[h] || 0) + 1;
      else hands.push(h);
    }
    return { hands, skipped };
  }

  // The text of every .txt file in a zip, using the browser's own decompression.
  async function* unzip(buf) {
    const v = new DataView(buf), u32 = i => v.getUint32(i, true), u16 = i => v.getUint16(i, true);
    let end = buf.byteLength - 22;
    while (end >= 0 && u32(end) !== 0x06054b50) end--;
    if (end < 0) throw new Error('not a zip file');
    let p = u32(end + 16);
    for (let n = u16(end + 10); n > 0; n--) {
      const method = u16(p + 10), size = u32(p + 20), nameLen = u16(p + 28), local = u32(p + 42);
      const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nameLen)).toLowerCase();
      p += 46 + nameLen + u16(p + 30) + u16(p + 32);
      if (!name.endsWith('.txt') && !name.endsWith('.zip')) continue;
      const start = local + 30 + u16(local + 26) + u16(local + 28);
      let data = new Blob([new Uint8Array(buf, start, size)]);
      if (method === 8) data = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      else if (method !== 0) throw new Error('unsupported zip');
      if (name.endsWith('.zip')) yield* unzip(await data.arrayBuffer());
      else yield await data.text();
    }
  }

  // Judged hands are those in a chart situation with a deep enough stack.
  const judged = h => h.spot && h.spot.deep;

  function leak(h, sets) {
    if (!judged(h)) return null;
    const { seat, act } = h.spot, open = sets[seat].has(h.hand);
    return act === 'c' ? 'limp' : act === 'r' && !open ? 'open' : act === 'f' && open ? 'fold' : null;
  }

  function stats(hands, sets) {
    const rate = (key, among = hands) => {
      const x = among.filter(h => h[key] !== null);
      return { n: x.length, yes: x.filter(h => h[key]).length };
    };
    const flops = hands.filter(h => h.sawFlop), shows = hands.filter(h => h.showdown && h.sawFlop);
    const out = {
      hands: hands.length,
      bb100: hands.length ? hands.reduce((n, h) => n + h.net, 0) / hands.length * 100 : 0,
      vpip: rate('vpip'), pfr: rate('pfr'), threeBet: rate('threeBet'), foldTo3: rate('foldTo3'), cbet: rate('cbet'),
      wtsd: rate('showdown', flops), wsd: rate('wonShowdown', shows),
      judged: 0, seats: {}, leaks: [],
    };
    for (const s in sets) out.seats[s] = { n: 0, opened: 0, chart: 0 };
    const leaks = {};
    for (const h of hands.filter(judged)) {
      const { seat, act } = h.spot, x = out.seats[seat];
      out.judged++; x.n++;
      if (act === 'r') x.opened++;
      if (sets[seat].has(h.hand)) x.chart++;
      const kind = leak(h, sets);
      if (!kind) continue;
      const key = [seat, h.hand, kind].join('_');
      (leaks[key] ||= { seat, hand: h.hand, kind, hands: [] }).hands.push(h);
    }
    out.leaks = Object.values(leaks).sort((a, b) => b.hands.length - a.hands.length);
    return out;
  }

  return { handClass, parseHand, parseText, unzip, judged, leak, stats };
})();
if (typeof module !== 'undefined') module.exports = Analyse;
