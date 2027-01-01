// Reads GGPoker hand histories and compares the preflop plays with the solved spots. No page code here, and nothing is sent anywhere.
(function (root) {
  const T = root.T;
  const RANKS = 'AKQJT98765432', BY_BEHIND = ['BB', 'SB', 'BTN', 'CO', 'HJ', 'UTG']; // seat for each number of players left to act before the flop
  const MIN_STACK = 70, MAX_STACK = 150, MIN_PLAYERS = 4, MAX_OPEN = 3.5, MAX_BIG = 5, NEAR = [0.65, 1.4]; // what still counts as the same spot as a 100 bb solution
  const MONEY = '[$¥€]?([\\d,.]+)', re = (s) => new RegExp(s.replace(/\$\$/g, MONEY)), num = (s) => Number(s.replace(/[^0-9.]/g, ''));
  const HEAD = /^Poker Hand #(\w+): (.*) - (\d{4})\/(\d\d)\/(\d\d) (\d\d):(\d\d):(\d\d)/;
  const SEAT = re('^Seat (\\d+): (.+?) \\($$ in chips'), POST = re('^(.+?): posts (?:the )?(.+?) $$'), ACT = re('^(.+?): (folds|checks|calls|bets|raises)(?: $$)?(?: to $$)?');
  const DEALT = /^Dealt to (.+?)(?: \[(\w\w) (\w\w)\])?\s*$/;

  function shape(x, y) {
    const [a, b] = RANKS.indexOf(x[0]) <= RANKS.indexOf(y[0]) ? [x, y] : [y, x];
    return a[0] + b[0] + (a[0] === b[0] ? '' : a[1] === b[1] ? 's' : 'o');
  }
  // One hand: who sat where, and every action before the flop. A string says why it can't be used.
  function parse(text) {
    const lines = text.split(/\r?\n/), head = HEAD.exec(lines[0]);
    if (!head) return 'unreadable';
    const [, id, game, ...d] = head, blinds = /\(\s*[$¥€]?([\d,.]+)\s*\/\s*[$¥€]?([\d,.]+)/.exec(game);
    if (/Tournament #/.test(game)) return 'tournament';
    if (!/Hold'?em No ?Limit/i.test(game) || /short ?deck|6\+/i.test(game)) return 'game';
    if (!blinds) return 'unreadable';
    const bb = num(blinds[2]), seats = [], dealt = new Set(), acts = [];
    let cards = null, big = null, odd = false, on = false;
    for (const l of lines.slice(1)) {
      let m;
      if (l.startsWith('***')) { if (on) break; if (/HOLE CARDS/.test(l)) on = true; }
      else if (!on && (m = SEAT.exec(l))) seats.push({ n: +m[1], name: m[2], stack: num(m[3]) / bb });
      else if ((m = POST.exec(l))) { if (m[2] === 'big blind' && !big) big = m[1]; else if (m[2] !== 'small blind') odd = true; }
      else if ((m = DEALT.exec(l))) { dealt.add(m[1]); if (m[1] === 'Hero' && m[2]) cards = [m[2], m[3]]; }
      else if (on && (m = ACT.exec(l))) acts.push({ name: m[1], kind: { folds: 'fold', checks: 'check', calls: 'call', raises: 'raise' }[m[2]], to: m[4] ? num(m[4]) / bb : 0 });
    }
    const players = seats.filter((s) => dealt.has(s.name)).sort((a, b) => a.n - b.n), at = players.findIndex((p) => p.name === big);
    if (!cards || !players.some((p) => p.name === 'Hero')) return 'unreadable';
    const order = at < 0 ? [] : [...players.slice(at + 1), ...players.slice(0, at + 1)];
    order.forEach((p, i) => (p.seat = BY_BEHIND[order.length - 1 - i]));
    return { id, t: new Date(+d[0], d[1] - 1, +d[2], +d[3], +d[4], +d[5]).getTime(), bb, cards, hand: shape(...cards), players: order, odd: odd || at < 0, acts };
  }
  function read(text) {
    const hands = [], out = {};
    for (const b of text.replace(/^\uFEFF/, '').split(/^(?=Poker Hand #)/m)) {
      if (!b.startsWith('Poker Hand #')) continue;
      const h = parse(b);
      if (typeof h === 'string') out[h] = (out[h] || 0) + 1; else hands.push(h);
    }
    return { hands, out };
  }

  // Every decision you made before the flop: either an item priced against the solver, or a reason it can't be.
  function decisions(h, byId) {
    const me = h.players.find((p) => p.name === 'Hero'), seat = Object.fromEntries(h.players.map((p) => [p.name, p])), res = [], raises = [], gone = new Set();
    let callers = 0, limped = null;
    const skip = (why) => res.push({ why });
    for (const a of h.acts) {
      const limper = !raises.length && callers === 1 && limped; // one player in for the big blind, and no raise
      if (a.name === 'Hero' && (a.kind !== 'check' || limper)) {
        const last = raises[raises.length - 1], first = raises[0];
        const live = h.players.filter((p) => p !== me && !gone.has(p.name)), eff = Math.min(me.stack, last || limper ? seat[last ? last.name : limped].stack : Math.max(...live.map((p) => p.stack)));
        const big = raises.length === 1 && last.to > 2.75 && ['-3', '-4'].map((z) => byId[`vs-big-${me.seat}-${seat[last.name].seat}${z}`]).filter(Boolean).sort((x, y) => Math.abs(x.size - last.to) - Math.abs(y.size - last.to))[0];
        const id = limper ? `vs-limp-${me.seat}-${seat[limped].seat}` : big ? big.id : !raises.length ? 'open-' + me.seat : raises.length === 1 ? `vs-open-${me.seat}-${seat[last.name].seat}` : `vs-${raises.length + 1}bet-${me.seat}-${seat[last.name].seat}`;
        const s = byId[id], mineBefore = raises.length > 1 ? raises[raises.length - 2].name === 'Hero' : true;
        if (h.odd || h.players.length < MIN_PLAYERS || h.players.length > 6) skip('table');
        else if (limped && !limper) skip('limped');
        else if (callers && !limper) skip('callers');
        else if (eff < MIN_STACK || eff > MAX_STACK) skip('stack');
        else if (!mineBefore || !s || !s.hands) skip('rare');
        else if (first && first.to > (big ? MAX_BIG : MAX_OPEN) + 0.01) skip('size');
        else {
          const solved = last ? s.invested[T.SEATS.indexOf(seat[last.name].seat)] : 0, ratio = last ? last.to / solved : 1;
          const k = s.actions.findIndex((x) => T.kindIndex(x.kind) === T.kindIndex(a.kind)), e = s.hands[h.hand];
          if (last && (ratio < NEAR[0] || ratio > NEAR[1])) skip('size');
          else if (k < 0) skip('call'); // the solution has no limp here, or no flat call
          else if (!e) skip('rare');
          else if (e[3]) skip('unsure');
          else {
            const loss = T.grade(e, k).loss, kind = T.kindIndex(a.kind);
            // Against a smaller raise than the solved one, carrying on may be right after all; against a bigger one, folding may be.
            if (loss > 0 && ((ratio < 0.95 && kind > 0) || (ratio > 1.05 && kind === 0))) skip('close');
            else res.push({ s: s.id, a: k });
          }
        }
      }
      if (a.kind === 'fold') gone.add(a.name);
      if (a.kind === 'raise') { raises.push(a); callers = 0; }
      if (a.kind === 'call') { callers++; if (!raises.length) limped = a.name; }

    }
    return res;
  }
  // What the phone keeps for a hand: when it was played, then each decision as "spot:action:cards" or a reason it was left out.
  const pack = (h, byId) => [h.t.toString(36), ...decisions(h, byId).map((d) => d.why || [d.s, d.a, h.cards.join('')].join(':'))].join(' ');
  const PACKED = /^[0-9a-z]{6,9}( ([a-z]{3,12}|[\w-]+:\d:([2-9TJQKA][shdc]){2}))*$/;
  // Adds hands to the ones already kept, by GGPoker's own hand number, so the same file twice changes nothing.
  // A kept hand is read again too (newer), since the app may have solved more spots since it was added.
  function add(kept, hands, spots) {
    const byId = index(spots), out = { ...kept };
    let n = 0, newer = 0;
    for (const h of hands) {
      const old = out[h.id];
      const now = pack(h, byId);
      if (!old) n++; else if (now !== old) newer++;
      out[h.id] = now;
    }
    return { kept: out, n, newer };
  }
  const index = (spots) => Object.fromEntries(spots.map((s) => [s.id, s]));
  const clean = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => /^\w{4,24}$/.test(k) && typeof v === 'string' && v.length < 200 && PACKED.test(v)));
  // The whole picture. Costs are big blinds per 100 hands dealt, straight from the hands themselves.
  function compare(kept, spots) {
    const byId = index(spots), items = [], skipped = {}, groups = {}, all = Object.entries(kept), miss = (w) => (skipped[w] = (skipped[w] || 0) + 1);
    let from = Infinity, to = 0;
    for (const [id, v] of all) {
      const [when, ...ds] = v.split(' '), t = parseInt(when, 36);
      from = Math.min(from, t); to = Math.max(to, t);
      for (const d of ds) {
        if (!d.includes(':')) { miss(d); continue; }
        const [sid, k, x] = d.split(':'), s = byId[sid], hand = shape(x.slice(0, 2), x.slice(2)), e = s?.hands?.[hand];
        if (!e || !s.actions[k]) { miss('rare'); continue; }
        const g = T.grade(e, +k), kind = T.kindIndex(s.actions[k].kind), it = { id, t, s: sid, g: T.gid(s), h: hand, x, a: +k, c: kind, l: g.loss, main: g.main, often: e[1][g.main] };
        const r = (groups[it.g] ||= { id: it.g, n: 0, bad: 0, loss: 0, played: 0, solver: 0 });
        items.push(it);
        r.n++; r.loss += it.l; if (it.l > 0) r.bad++; if (kind) r.played++;
        s.actions.forEach((a, i) => { if (T.kindIndex(a.kind)) r.solver += e[1][i]; });
      }
    }
    const n = all.length, list = Object.values(groups).map((g) => ({ ...g, solver: g.solver / g.n, per100: (g.loss / n) * 100 })).sort((a, b) => b.loss - a.loss || b.n - a.n);
    const loss = items.reduce((s, x) => s + x.l, 0);
    return { n, from, to, items, skipped, left: Object.values(skipped).reduce((a, b) => a + b, 0), groups: list, loss, per100: n ? (loss / n) * 100 : 0, bad: items.filter((x) => x.l > 0).sort((a, b) => b.l - a.l || b.t - a.t) };
  }
  // The text of every .txt file in a zip, with the browser's own decompression.
  async function* unzip(buf, depth = 0) {
    const v = new DataView(buf), u32 = (i) => v.getUint32(i, true), u16 = (i) => v.getUint16(i, true);
    let end = buf.byteLength - 22;
    while (end >= 0 && u32(end) !== 0x06054b50) end--;
    if (end < 0) throw new Error('not a zip');
    let p = u32(end + 16);
    for (let n = u16(end + 10); n > 0; n--) {
      const method = u16(p + 10), size = u32(p + 20), len = u16(p + 28), local = u32(p + 42), name = new TextDecoder().decode(new Uint8Array(buf, p + 46, len)).toLowerCase();
      p += 46 + len + u16(p + 30) + u16(p + 32);
      if (!/\.(txt|zip)$/.test(name)) continue;
      let data = new Blob([new Uint8Array(buf, local + 30 + u16(local + 26) + u16(local + 28), size)]);
      if (method === 8) data = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      else if (method) throw new Error('unknown zip');
      if (name.endsWith('.txt')) yield await data.text();
      else if (depth < 2) yield* unzip(await data.arrayBuffer(), depth + 1);
    }
  }
  root.H = { read, parse, decisions, add, clean, compare, unzip, shape };
})(typeof window === 'undefined' ? globalThis : window);
