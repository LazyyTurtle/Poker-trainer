// Rules of the trainer: which hands to deal, how to price an answer, what the leaks are. No page code here.
(function (root) {
  const SEATS = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
  const SEAT_NAMES = { UTG: 'Under the gun', HJ: 'Hijack', CO: 'Cutoff', BTN: 'Button', SB: 'Small blind', BB: 'Big blind', UTG1: 'UTG+1', LJ: 'Lojack' };
  const SEATS8 = ['UTG', 'UTG1', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']; // tournaments: eight players
  const seatsOf = (s) => (s.stack ? SEATS8 : SEATS);
  const SITS = {
    open: 'opening', 'vs-open': 'against an open', 'vs-big': 'against a bigger raise', 'vs-limp': 'against a limp', 'vs-3bet': 'against a 3-bet', 'vs-4bet': 'against a 4-bet',
    cbet: 'on the flop after a check', 'vs-cbet': 'on the flop against a bet',
    barrel: 'on the turn after a check', 'vs-barrel': 'on the turn against a bet', probe: 'first to act on the turn',
    mopen: 'opening', 'mvs-open': 'against a raise', 'mvs-jam': 'against an all-in', 'mvs-rejam': 'raising, then facing an all-in',
  };
  const SESSION = 20, RANDOM = 4, REVIEWS = 6, ENOUGH = 30, BASELINE = 120, DAY = 864e5, RECENT = 60, SLIP = 0.15, WINDOW = 100, TEST = 2; // leaks are judged on this many days
  const GOOD = 0.05;          // bb: closer than this is as good as the best play
  const MIXED = 0.1;          // an action the solver takes this often is a right answer
  const EASY_KEEP = 0.2;      // obvious hands are dealt this often, and count 1/this in averages

  const gid = (s) => (s.stack ? 'm' : '') + s.sit + '-' + s.seat; // only tournament spots have a stack
  // A session is all cash or all tournament, so their results never mix.
  const isTour = (session) => /^m\d/.test(session.items[0]?.s || '');
  const groupName = (g) => { const i = g.lastIndexOf('-'); return SEAT_NAMES[g.slice(i + 1)] + ' ' + SITS[g.slice(0, i)]; };
  const kindIndex = (k) => (k === 'fold' ? 0 : k === 'call' || k === 'check' ? 1 : 2);
  const combosOf = (h) => (h.length === 4 ? 1 : h.length === 2 ? 6 : h[2] === 's' ? 4 : 12);

  function grade(entry, a) {
    const [, mix, evs] = entry;
    const best = Math.max(...evs), raw = best - evs[a];
    const good = mix[a] >= MIXED || raw <= GOOD;
    return { good, loss: good ? 0 : Math.round(raw * 1000) / 1000, best: evs.indexOf(best), main: mix.indexOf(Math.max(...mix)) };
  }
  function easy(entry) {
    const [, mix, evs] = entry, m = Math.max(...mix);
    if (m < 0.98) return false;
    const s = [...evs].sort((x, y) => y - x);
    return s[0] - s[1] > 0.25;
  }
  function pickHand(spot, rnd) {
    const list = Object.entries(spot.hands).filter(([, e]) => !e[3]).map(([h, e]) => [h, e[0] * combosOf(h) * (easy(e) ? EASY_KEEP : 1), e]);
    let x = rnd() * list.reduce((s, l) => s + l[1], 0);
    for (const l of list) { x -= l[1]; if (x <= 0) return { hand: l[0], w: easy(l[2]) ? 1 / EASY_KEEP : 1 }; }
    const l = list[list.length - 1];
    return { hand: l[0], w: easy(l[2]) ? 1 / EASY_KEEP : 1 };
  }
  function weighted(list, weight, rnd) {
    let x = rnd() * list.reduce((s, l) => s + weight(l), 0);
    for (const l of list) { x -= weight(l); if (x <= 0) return l; }
    return list[list.length - 1];
  }
  const answers = (sessions) => sessions.flatMap((s) => s.items).sort((a, b) => a.t - b.t);

  // Per group: how often it comes up, what it costs, and which way the mistakes lean.
  // Hands dealt again because they were missed (k 'v') are left out: they aren't a fair sample of how someone plays.
  // Only recent hands count, reaching further back when a spot has fewer than ENOUGH of them.
  function groups(spots, sessions, now) {
    const out = {};
    for (const s of spots) {
      const g = (out[gid(s)] ||= { id: gid(s), sit: s.sit, seat: s.seat, per100: 0, n: 0, sw: 0, swl: 0, you: [0, 0, 0], solver: [0, 0, 0], bad: 0 });
      g.per100 += (s.prob / seatsOf(s).length) * 100;
    }
    for (const it of answers(sessions).reverse()) {
      const g = out[it.g];
      if (!g || it.k === 'v' || (it.t < now - RECENT * DAY && g.n >= ENOUGH)) continue;
      g.n++; g.sw += it.w; g.swl += it.w * it.l; g.you[it.c]++; if (it.l > 0) g.bad++;
      it.m.forEach((p, i) => (g.solver[i] += p / 100));
    }
    for (const g of Object.values(out)) {
      g.avg = g.sw ? g.swl / g.sw : 0;
      g.cost = g.avg * g.per100;
      g.sure = g.n >= ENOUGH;
      g.score = ((g.swl + 0.4) / (g.sw + 10)) * Math.sqrt(g.per100);
      if (g.n) {
        const d = g.you.map((y, i) => (y - g.solver[i]) / g.n);
        const i = d.reduce((b, x, k) => (Math.abs(x) > Math.abs(d[b]) ? k : b), 0);
        g.lean = { kind: i, you: Math.round((g.you[i] / g.n) * 100), solver: Math.round((g.solver[i] / g.n) * 100) };
      }
    }
    return out;
  }
  // What a hand has on the flop: 0 a pair or better, 1 a draw (four to a flush, or one card short of a straight), 2 nothing yet.
  // Pairs, flushes and draws that lie wholly on the board don't count, since everyone has those.
  function handType(h, board) {
    const cut = (x) => x.match(/../g), rank = (c) => '23456789TJQKA'.indexOf(c[0]), H = cut(h), B = cut(board), hr = H.map(rank), br = B.map(rank), all = [...H, ...B];
    if (hr[0] === hr[1] || hr.some((x) => br.includes(x))) return 0;
    let draw = false;
    for (const s of 'shdc') {
      const n = all.filter((c) => c[1] === s).length;
      if (n === 5) return 0;
      if (n === 4) draw = true;
    }
    const low = (x) => (x === 12 ? [12, -1] : [x]), have = new Set(all.flatMap((c) => low(rank(c)))), mine = new Set(hr.flatMap(low)); // an ace is also low
    for (let from = -1; from <= 8; from++) {
      const w = [0, 1, 2, 3, 4].map((i) => from + i), n = w.filter((x) => have.has(x)).length;
      if (n === 5) return 0;
      if (n === 4 && w.some((x) => mine.has(x))) draw = true;
    }
    return draw ? 1 : 2;
  }
  // How often the solver takes each action with each of those types, weighted by how often the hands get here.
  function flopTypes(spot) {
    const out = [0, 1, 2].map((type) => ({ type, w: 0, mix: spot.actions.map(() => 0) }));
    for (const [h, e] of Object.entries(spot.hands)) { const o = out[handType(h, spot.board)]; o.w += e[0]; e[1].forEach((p, i) => (o.mix[i] += p * e[0])); }
    const all = out.reduce((t, o) => t + o.w, 0);
    return out.filter((o) => o.w / all >= 0.005).map((o) => ({ type: o.type, share: o.w / all, mix: o.mix.map((x) => x / o.w) }));
  }
  // Hands that were missed, waiting to be dealt again. A hand is due at once, then 1, 3 and 7 days after each good answer.
  // Only an answer given when the hand was due counts, so drilling it on the same day can't clear it. Small slips leave sooner.
  function reviews(sessions, now) {
    const m = new Map();
    for (const it of answers(sessions)) {
      const k = it.s + '|' + it.h, r = m.get(k);
      if (it.l > 0) m.set(k, { s: it.s, h: it.h, l: it.l, step: 0, due: it.t });
      else if (r && it.t >= r.due) {
        r.step++;
        if (r.step >= (r.l < SLIP ? 2 : 4)) m.delete(k); else r.due = it.t + [1, 3, 7][r.step - 1] * DAY;
      }
    }
    // Take turns between the costliest and the longest waiting, so cheap mistakes get their go too.
    const due = [...m.values()].filter((r) => r.due <= now), out = new Set();
    const cost = [...due].sort((a, b) => b.l - a.l), wait = [...due].sort((a, b) => a.due - b.due);
    for (let i = 0; i < due.length; i++) out.add(cost[i]).add(wait[i]);
    return [...out];
  }
  // What today's session is made of. The same history always gives the same plan.
  function plan(spots, sessions, now) {
    const gs = Object.values(groups(spots, sessions, now)), n = answers(sessions).length;
    const rows = [], waiting = reviews(sessions, now).length, due = Math.min(REVIEWS, waiting);
    let left = SESSION - RANDOM - due;
    if (n < BASELINE) {
      return { baseline: true, done: n, need: BASELINE, reviews: due, waiting, random: RANDOM, rows: [...gs].sort((a, b) => a.n - b.n || b.per100 - a.per100).slice(0, left).map((g) => ({ g: g.id, n: 1 })) };
    }
    const top = [...gs].sort((a, b) => b.score - a.score).slice(0, 3), share = [0.5, 0.3];
    // A couple of hands always go to the least-tested spots, so a leak there can't stay hidden.
    const thin = gs.filter((g) => !g.sure && !top.includes(g)).sort((a, b) => a.n - b.n || b.per100 - a.per100).slice(0, TEST);
    left -= thin.length;
    const pool = left;
    top.forEach((g, i) => { const k = i < 2 ? Math.round(pool * share[i]) : left; rows.push({ g: g.id, n: k }); left -= k; });
    for (const g of thin) rows.push({ g: g.id, n: 1, test: true });
    return { baseline: false, sure: top.every((g) => g.sure), reviews: due, waiting, random: RANDOM, rows };
  }
  // How likely a spot is as a random check hand. Flops share the weight the first 25 boards (button against big blind) had,
  // however many boards there are, and turns, limps and bigger raises are left out, so the progress bars keep measuring the same mix of hands.
  function checkWeight(spots) {
    const root = (l) => l.reduce((t, s) => t + Math.sqrt(s.prob), 0), flop = spots.filter((s) => s.board && !s.turn);
    const f = flop.length ? root(flop.filter((s) => s.vs === 'BTN' || s.seat === 'BTN')) / root(flop) : 1;
    return (s) => (s.turn || s.more ? 0 : Math.sqrt(s.prob) * (s.board ? f : 1));
  }
  // A queue of {spot, k}: k is r (random check hand), w (chosen spot) or v (a hand you missed, with its hand).
  function queue(spots, sessions, now, rnd, only) {
    const by = (g) => spots.filter((s) => gid(s) === g), q = [];
    const from = (g) => weighted(by(g), (s) => s.prob + 0.002, rnd);
    if (only === 'flop') {
      // Flop and turn hands only: missed ones first, then every such situation, leaning towards the ones that cost the most.
      const flop = spots.filter((s) => s.board), ids = new Set(flop.map((s) => s.id)), gs = Object.values(groups(flop, sessions, now));
      for (const r of reviews(sessions, now).filter((r) => ids.has(r.s)).slice(0, REVIEWS)) q.push({ s: r.s, k: 'v', h: r.h });
      for (const g of gs) q.push({ s: from(g.id).id, k: 'w' });
      while (q.length < SESSION) q.push({ s: from(weighted(gs, (g) => g.score, rnd).id).id, k: 'w' });
    } else if (only) for (let i = 0; i < SESSION; i++) q.push({ s: from(only).id, k: 'w' });
    else {
      const p = plan(spots, sessions, now), ids = new Set(spots.map((s) => s.id));
      for (const r of reviews(sessions, now).filter((r) => ids.has(r.s)).slice(0, p.reviews)) q.push({ s: r.s, k: 'v', h: r.h });
      for (const r of p.rows) for (let i = 0; i < r.n; i++) q.push({ s: from(r.g).id, k: 'w' });
      const w = checkWeight(spots);
      while (q.length < SESSION) q.push({ s: weighted(spots, w, rnd).id, k: 'r' });
    }
    for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
    return q;
  }
  // Random check hands only, so practising hard spots never looks like getting worse.
  // The newest 100 against the 100 before. It only says better or worse when the gap is over twice what luck usually makes.
  function trend(sessions) {
    const r = answers(sessions).filter((it) => it.k === 'r').sort((a, b) => b.t - a.t).map((it) => it.l);
    const sum = (x) => { const m = x.reduce((s, l) => s + l, 0) / x.length; return { n: x.length, per100: x.length ? m * 100 : null, v: x.length > 1 ? x.reduce((s, l) => s + (l - m) ** 2, 0) / (x.length - 1) / x.length : 0 }; };
    const last = sum(r.slice(0, WINDOW)), before = sum(r.slice(WINDOW, 2 * WINDOW)), gap = last.per100 - before.per100, luck = 200 * Math.sqrt(last.v + before.v);
    const verdict = before.n < WINDOW ? 'wait' : Math.abs(gap) <= luck ? 'close' : gap < 0 ? 'better' : 'worse';
    return { last: { n: last.n, per100: last.per100 }, before: { n: before.n, per100: before.per100 }, gap, verdict };
  }
  // The same measure over every random check hand ever played.
  function average(sessions) {
    const r = answers(sessions).filter((it) => it.k === 'r');
    return { n: r.length, per100: r.length ? (r.reduce((s, it) => s + it.l, 0) / r.length) * 100 : null };
  }
  function merge(a, b) {
    const m = new Map(a.map((s) => [s.id, s]));
    for (const s of b) { const o = m.get(s.id); if (!o || s.items.length > o.items.length) m.set(s.id, s); }
    return [...m.values()].sort((x, y) => x.start - y.start);
  }
  // Days in a row with a finished 20-hand session, on the local calendar. One missed day per Monday-to-Sunday week is forgiven.
  function streak(sessions, now) {
    const at = (t, back) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back); };
    const key = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    const done = new Set(sessions.filter((s) => s.items.length >= SESSION).map((s) => key(at(s.items[SESSION - 1].t, 0))));
    const first = Math.min(...done), wd = (at(now, 0).getDay() + 6) % 7, today = done.has(key(at(now, 0)));
    const saved = new Set(), weeks = new Set();
    let days = today ? 1 : 0, pending = [];
    for (let i = 1; ; i++) {
      const d = at(now, i), k = key(d);
      if (!(k >= first)) break;
      if (done.has(k)) { days++; pending.forEach((x) => saved.add(x)); pending = []; continue; }
      const monday = key(at(d.getTime(), (d.getDay() + 6) % 7));
      if (weeks.has(monday)) break;
      weeks.add(monday); pending.push(k); // kept only if the streak goes on past it
    }
    const week = [0, 1, 2, 3, 4, 5, 6].map((i) => { const k = key(at(now, wd - i)); return done.has(k) ? 'on' : i === wd ? 'today' : i > wd ? 'next' : saved.has(k) ? 'saved' : 'off'; });
    return { days, today, week, wd };
  }
  // Results that came from a pasted code: keep only what has the right shape.
  function clean(list) {
    const num = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0, str = (x, re) => typeof x === 'string' && x.length < 60 && re.test(x);
    const ok = (i) => i && str(i.s, /^[\w-]+$/) && str(i.g, /^[\w-]+$/) && str(i.h, /^[2-9TJQKAshdco]+$/) && str(i.x, /^([2-9TJQKA][shdc]){2}$/) && str(i.k, /^[rwv]$/) && str(i.y, /^[\w\s.-]+$/)
      && [i.a, i.l, i.w, i.t].every(num) && [0, 1, 2].includes(i.c) && Array.isArray(i.m) && i.m.length === 3 && i.m.every(num);
    if (!Array.isArray(list)) return [];
    return list.filter((s) => s && str(s.id, /^s\d+$/) && num(s.start) && Array.isArray(s.items) && s.items.length && s.items.length <= SESSION && s.items.every(ok))
      .map((s) => ({ id: s.id, start: s.start, kind: ['daily', 'focus', 'replay'].includes(s.kind) ? s.kind : 'daily', items: s.items.map(({ s: a, g, h, x, k, a: act, c, l, w, m, t, y }) => ({ s: a, g, h, x, k, a: act, c, l, w, m, t, y })) }));
  }
  root.T = { seatsOf, isTour, WINDOW, checkWeight, handType, flopTypes, average, clean, streak, SEATS, SEAT_NAMES, SITS, SESSION, ENOUGH, gid, groupName, kindIndex, grade, easy, pickHand, groups, reviews, plan, queue, trend, merge, answers };
})(typeof window === 'undefined' ? globalThis : window);
