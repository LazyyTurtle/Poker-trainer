(() => {
  const { SEATS, SEAT_NAMES, SESSION, ENOUGH, gid, groupName, kindIndex, grade, pickHand } = T;
  const $ = (id) => document.getElementById(id), view = $('view');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const n1 = (x) => (Math.round(x * 10) / 10).toFixed(1), bb = (x) => String(Math.round(x * 10) / 10), pc = (x) => Math.round(x * 100) + '%';
  const COLORS = ['#A9C2C0', '#8CC9E8', '#F2B84B', '#F08A3C'];
  const SUIT = {
    s: 'M12 2C9 7 3 10 3 14.5A4.500 4.500 0 0 0 10.800 17.500C10.600 19.500 9.800 21 8.500 22H15.500C14.200 21 13.400 19.500 13.200 17.500A4.500 4.500 0 0 0 21 14.500C21 10 15 7 12 2Z',
    h: 'M12 22C9 17.500 2.500 13.500 2.500 8.500A5 5 0 0 1 12 6A5 5 0 0 1 21.500 8.500C21.500 13.500 15 17.500 12 22Z',
    d: 'M12 1.500L20.500 12L12 22.500L3.500 12Z',
    c: 'M12 2A4.700 4.700 0 0 0 8.200 9.500A4.700 4.700 0 1 0 10.900 16.300C10.700 19 9.900 21 8.500 22H15.500C14.100 21 13.300 19 13.100 16.300A4.700 4.700 0 1 0 15.800 9.500A4.700 4.700 0 0 0 12 2Z',
  };
  const SUITS = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
  const card = (c) => `<div class="card${'hd'.includes(c[1]) ? ' red' : ''}" role="img" aria-label="${c[0]} of ${SUITS[c[1]]}">${c[0] === 'T' ? '10' : c[0]}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SUIT[c[1]]}"/></svg></div>`;
  const cardsOf = (t) => t.match(/../g);

  let spots = [], byId = {}, flopFiles = {}, sessions = [], cur = null, tab = 'home', focusGroup = null, store = null, storeId = null, saveState = 'local', about = {}, shown = 0, moved = '', backed = '', thanks = false, seat = null;
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const refused = new Set(); // what this device would not store
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); refused.delete(k); if (k === 'pt.sessions') refused.delete('pt.check'); } catch { refused.add(k); } };
  const blocked = () => refused.has('pt.sessions') || refused.has('pt.check');

  /* ---------- saving: this device at once, then the person's own private storage ---------- */
  let chain = Promise.resolve();
  function save(s) {
    sessions = T.merge(sessions, [s]);
    write('pt.sessions', sessions);
    if (store) push({ ...s, items: [...s.items] });
  }
  function push(s) {
    chain = chain.then(() => store.collection('data/users/' + storeId).doc(s.id).set(s)).then(() => { saveState = 'saved'; }).catch(() => { saveState = 'failed'; });
  }
  async function connect() {
    try {
      const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
      const id = db && user && (await user.id());
      if (!id) return;
      const snap = await db.collection('data/users/' + id).limit(1000).get();
      const there = snap.docs.map((d) => d.data()).filter((s) => s && Array.isArray(s.items) && s.id);
      store = db; storeId = id; saveState = 'saved';
      const have = new Map(there.map((s) => [s.id, s.items.length]));
      sessions = T.merge(sessions, there);
      write('pt.sessions', sessions);
      if (!snap.metadata?.fromCache) for (const s of sessions) if ((have.get(s.id) || 0) < s.items.length) push(s);
      if (tab !== 'practice') draw();
    } catch { saveState = store ? 'failed' : 'local'; }
  }

  /* ---------- moving results between two copies of the app ---------- */
  const pipe = async (bytes, via) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(via)).arrayBuffer());
  async function pack() {
    const z = await pipe(new TextEncoder().encode(JSON.stringify(sessions)), new CompressionStream('deflate'));
    let t = ''; for (const b of z) t += String.fromCharCode(b);
    return 'PT1.' + btoa(t);
  }
  async function unpack(text) {
    const m = /PT1\.([A-Za-z0-9+/=\s]+)/.exec(text);
    if (!m) return null;
    try {
      const z = Uint8Array.from(atob(m[1].replace(/\s/g, '')), (c) => c.charCodeAt(0));
      return T.clean(JSON.parse(new TextDecoder().decode(await pipe(z, new DecompressionStream('deflate')))));
    } catch { return null; }
  }
  async function bring(text, file) {
    const got = await unpack(text);
    if (!got || !got.length) return false;
    const n = T.answers(sessions).length;
    sessions = T.merge(sessions, got);
    write('pt.sessions', sessions);
    if (store) for (const s of got) push(sessions.find((x) => x.id === s.id));
    const more = T.answers(sessions).length - n;
    const did = more ? `${more} hand${more > 1 ? 's' : ''} added.` : 'You already have all of these hands.';
    if (file) backed = did; else moved = did;
    draw();
    return true;
  }
  function moveBox() {
    const say = (t) => ($('moved').textContent = t), box = $('code');
    $('copy').onclick = async () => {
      if (!sessions.length) return say('There are no results to copy yet.');
      const text = await pack().catch(() => '');
      if (!text) return say('This browser can’t make the code. Update iOS and try again.');
      try { await navigator.clipboard.writeText(text); box.hidden = true; say('Copied. Now tap Paste results in the other app.'); }
      catch { box.hidden = false; box.readOnly = true; box.value = text; box.focus(); box.select(); say('Copy everything in the box, then paste it in the other app.'); }
    };
    $('paste').onclick = async () => {
      let text = ''; try { text = await navigator.clipboard.readText(); } catch {}
      if (text && (await bring(text))) return;
      box.hidden = false; box.readOnly = false; box.value = ''; box.focus();
      say(text ? 'What you copied isn’t a results code. Tap Copy results in the other app first.' : 'Paste your results code in the box.');
    };
    box.oninput = async () => { if (!box.readOnly && box.value.trim() && !(await bring(box.value))) say('That isn’t a full results code. Tap Copy results in the other app first.'); };
  }

  /* ---------- backups: home screen version only, since the other copy saves to the person's account ---------- */
  const KEEP = 14; // days before the reminder
  const daysAgo = (t, now) => Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
  const ago = (d) => d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
  function backupState(now) {
    const all = T.answers(sessions), last = read('pt.backup', 0);
    const fresh = all.filter((it) => it.t > last), since = last || Math.min(...all.map((it) => it.t));
    return { any: all.length > 0, last, due: fresh.length > 0 && daysAgo(since, now) > KEEP };
  }
  const reminder = (b, now) => thanks ? '<section class="rem" role="status"><div><h2>Backup saved</h2><p class="sub">I’ll remind you again in two weeks.</p></div></section>'
    : b.due && !unsaved() ? `<section class="rem"><div><h2>Time for a backup</h2><p class="sub">${b.last ? `Your last one was ${ago(daysAgo(b.last, now))}.` : 'You haven’t saved one yet.'}</p></div><button class="big" id="remind">Save</button></section>` : '';
  const backupMenu = (b, now) => `<details id="backup"${backed ? ' open' : ''}><summary>Backup</summary><p>${b.last ? `Last saved ${ago(daysAgo(b.last, now))}. ` : ''}Your results are only on this phone. A backup keeps a copy of your hands and streak in Files or iCloud. Restoring adds to what you have and never removes anything.</p><div class="row"><button class="big" id="keepfile">Save a backup</button><button class="big line" id="restore">Restore</button></div><input type="file" id="file" accept=".txt,text/plain" aria-label="Backup file" hidden><p id="backed" role="status">${esc(backed)}</p></details>`;
  function backupBox() {
    if (!$('backup')) return;
    const say = (t) => { $('backup').open = true; $('backed').textContent = t; $('backed').scrollIntoView({ block: 'center' }); };
    if (backed) setTimeout(() => $('backed')?.scrollIntoView({ block: 'center' })); // after the redraw has gone back to the top
    // Made ahead of the tap, because the iPhone only opens its share sheet straight after one.
    let code = ''; const making = pack().then((t) => (code = t)).catch(() => {});
    const saveFile = async (fromReminder) => {
      if (!T.answers(sessions).length) return say('There are no results to back up yet.');
      if (!code) await making;
      if (!code) return say('This phone can’t make the file. Update iOS and try again.');
      const now = new Date(), day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((x) => String(x).padStart(2, '0')).join('-');
      const f = new File([code], `GTO Trainer backup ${day}.txt`, { type: 'text/plain' });
      try {
        if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] });
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); }
      } catch (e) {
        if (fromReminder && e.name === 'AbortError') return; // closed the share sheet: the reminder just stays
        return say(e.name === 'AbortError' ? 'No backup saved.' : 'That didn’t work. Try again, or use Copy results under Move your results.');
      }
      write('pt.backup', now.getTime());
      if (tab !== 'home') return;
      if (fromReminder) thanks = true; else backed = 'Backup saved.';
      draw();
    };
    $('keepfile').onclick = () => saveFile(false);
    if ($('remind')) $('remind').onclick = () => saveFile(true);
    $('restore').onclick = () => $('file').click();
    $('file').onchange = async () => {
      const f = $('file').files[0]; if (!f) return;
      const text = await f.text().catch(() => ''); $('file').value = '';
      if (!(await bring(text, true))) say('That isn’t a backup from this app. Look for a file called GTO Trainer backup.');
    };
  }

  // Results are at risk only when neither this device nor the account has them.
  const unsaved = () => blocked() && saveState !== 'saved';
  const warning = () => unsaved() ? '<section class="warn" role="alert"><h2>Your results aren’t being saved</h2><p>This phone won’t store them, so they’ll be lost when you close the app. Copy them now and paste them into Notes. Then free up some space, or turn off private browsing.</p><button class="big light" id="rescue">Copy results</button></section>' : '';
  function rescue() {
    if (!$('rescue')) return;
    $('rescue').onclick = async () => {
      if (tab !== 'home') { tab = 'home'; draw(); }
      $('code').closest('details').open = true;
      await $('copy').onclick();
      if ($('code').hidden && /^Copied/.test($('moved').textContent)) $('moved').textContent = 'Copied. Now paste it into Notes to keep it safe.';
      $('moved').scrollIntoView({ block: 'center' });
    };
  }

  /* ---------- data ---------- */
  const getJSON = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json(); };
  async function hands(spot) {
    if (spot.hands) return spot;
    const f = await (flopFiles[spot.board] ||= getJSON(`data/flop-${spot.board}.json`).catch((e) => { delete flopFiles[spot.board]; throw e; }));
    for (const n of f) byId[n.id].hands = n.hands;
    return spot;
  }

  /* ---------- words ---------- */
  const RAISE = { open: 'Raise', 'vs-open': '3-bet', 'vs-3bet': '4-bet', 'vs-4bet': '5-bet' };
  function actName(s, a) {
    if (a.kind === 'fold') return ['Fold', ''];
    if (a.kind === 'check') return ['Check', ''];
    if (a.kind === 'call') return ['Call', bb(s.board ? a.amount : a.to - s.invested[SEATS.indexOf(s.seat)]) + ' bb'];
    if (s.board) return [s.sit === 'cbet' ? 'Bet' : 'Raise', (s.sit === 'cbet' ? '' : 'to ') + bb(a.amount) + ' bb'];
    return [a.to >= 99.9 ? 'All in' : RAISE[s.sit], a.to >= 99.9 ? '100 bb' : 'to ' + bb(a.to) + ' bb'];
  }
  const label = (s, a) => actName(s, a).filter(Boolean).join(' ').replace(/ bb$/, '');
  const DONE = { Fold: 'Folding', Check: 'Checking', Call: 'Calling', Raise: 'Raising', Bet: 'Betting', '3-bet': '3-betting', '4-bet': '4-betting', '5-bet': '5-betting', 'All in': 'Going all in' };
  function suits(h, rnd) {
    if (h.length === 4) return cardsOf(h);
    const o = ['s', 'h', 'd', 'c'].sort(() => rnd() - 0.5);
    return [h[0] + o[0], h[1] + (h[2] === 's' ? o[0] : o[1])];
  }
  function situation(s) {
    const o = SEAT_NAMES[s.vs || 'BTN'];
    if (s.sit === 'open') return s.seat === 'UTG' ? 'You act first' : 'Folded to you';
    if (s.sit === 'vs-open') return `${o} raises to ${bb(s.invested[SEATS.indexOf(s.vs)])} bb`;
    if (s.sit === 'vs-3bet') return `${o} 3-bets to ${bb(s.invested[SEATS.indexOf(s.vs)])} bb`;
    if (s.sit === 'vs-4bet') return `${o} 4-bets to ${bb(s.invested[SEATS.indexOf(s.vs)])} bb`;
    return s.sit === 'cbet' ? 'Big blind checks to you' : `Button bets ${bb(s.bet)} bb`;
  }

  /* ---------- table ---------- */
  const SLOT = [[50, 90], [14, 66], [14, 27], [50, 8], [86, 27], [86, 66]];
  function table(s, cards) {
    const me = SEATS.indexOf(s.seat);
    const seats = SEATS.map((p, i) => {
      const k = (i - me + 6) % 6, [x, y] = SLOT[k];
      let cls = 'seat', t = 'Folded';
      if (s.board) {
        if (k === 0) t = s.seat === 'BB' ? 'You checked' : 'You raised before the flop';
        else if (p === 'BB' || p === 'BTN') { cls += s.sit === 'cbet' ? ' in' : ' hot'; t = s.sit === 'cbet' ? 'Checks' : 'Bets ' + bb(s.bet); }
      } else {
        const put = s.invested[i];
        if (k === 0) t = put ? (s.sit === 'open' || s.sit === 'vs-open' ? `Posted ${bb(put)} bb` : `Raised to ${bb(put)} bb`) : '100 bb';
        else if (p === s.vs) { cls += ' hot'; t = (s.sit === 'vs-open' ? 'Raise ' : s.sit === 'vs-3bet' ? '3-bet ' : '4-bet ') + bb(put); }
        else if (s.live[i]) { cls += ' in'; t = put ? `Posted ${bb(put)}` : 'To act'; }
      }
      const d = p === 'BTN' ? `<i class="dealer${k > 3 ? ' l' : k === 3 ? ' b' : ''}" role="img" aria-label="Dealer button">D</i>` : '';
      return k === 0
        ? `<div class="seat me" style="left:${x}%;top:${y}%">You, ${SEAT_NAMES[p].toLowerCase()}<small>${t}</small>${d}</div>`
        : `<div class="${cls}" style="left:${x}%;top:${y}%">${p}<small>${t}</small>${d}</div>`;
    }).join('');
    return `<div class="table"><div class="oval"></div>${seats}<div class="mid${s.board ? '' : ' low'}"><div class="pot">Pot ${bb(s.pot)} bb</div>${s.board ? `<div class="board">${cardsOf(s.board).map(card).join('')}</div>` : ''}<div class="act">${situation(s)}</div></div><div class="hole">${cards.map(card).join('')}</div></div>`;
  }

  /* ---------- sessions ---------- */
  async function begin(only, fixed) {
    if (!spots.length) return;
    const now = Date.now();
    const q = fixed || T.queue(spots, sessions, now, Math.random, only);
    cur = { id: 's' + now, start: now, kind: fixed ? 'replay' : only ? 'focus' : 'daily', q, items: [], at: 0, picked: null };
    tab = 'practice';
    await deal();
  }
  async function deal() {
    view.innerHTML = '<p class="wait">Dealing…</p>'; marks();
    const c = cur, i = cur.q[cur.at];
    try {
      const s = await hands(byId[i.s]);
      if (cur !== c) return;
      if (!i.h || !s.hands[i.h]) { const p = pickHand(s, Math.random); i.h = p.hand; i.w = p.w; }
      else i.w ||= T.easy(s.hands[i.h]) ? 5 : 1;
      i.cards ||= suits(i.h, Math.random);
      write('pt.current', cur);
      if (tab === 'practice') draw();
    } catch {
      if (tab !== 'practice') return;
      view.innerHTML = '<div class="wait stack"><p>This hand didn’t load. Check your connection.</p><button class="big light" id="retry">Try again</button></div>';
      $('retry').onclick = deal;
    }
  }
  function act(a) {
    if (!cur || cur.picked !== null || Date.now() - shown < 250) return;
    const i = cur.q[cur.at], s = byId[i.s], e = s.hands[i.h], g = grade(e, a), m = [0, 0, 0];
    s.actions.forEach((x, k) => (m[kindIndex(x.kind)] += Math.round(e[1][k] * 100)));
    cur.picked = a;
    cur.items.push({ s: i.s, g: gid(s), h: i.h, x: i.cards.join(''), k: i.k, a, c: kindIndex(s.actions[a].kind), l: g.loss, w: i.w, m, t: Date.now(), y: label(s, s.actions[a]) });
    write('pt.current', cur);
    save({ id: cur.id, start: cur.start, kind: cur.kind, items: cur.items });
    draw();
  }
  function next() {
    if (!cur || cur.picked === null || Date.now() - shown < 350) return; // a double tap must not skip the answer
    cur.at++; cur.picked = null;
    if (cur.at >= cur.q.length) { cur.over = true; write('pt.current', cur); draw(); } else deal();
  }

  /* ---------- screens ---------- */
  function marks() { for (const t of ['home', 'practice', 'leaks']) $('tab-' + t).toggleAttribute('aria-current', t === tab); view.className = tab === 'practice' && cur && !cur.over ? 'play' : ''; }
  function draw() {
    marks();
    ({ home, practice, leaks })[tab]();
    view.scrollTop = 0;
  }
  const flame = (w, on) => `<svg viewBox="0 0 24 28" width="${w}" height="${Math.round(w * 7 / 6)}" aria-hidden="true"><path d="M12.600 1c.7 4.200 6.900 7.600 8.300 13.400C22.600 21 18.200 27 12 27S1.500 21.600 2.700 15.300c.6-2.900 2.300-4.800 3.500-6.300.5 1.700 1.200 2.800 2.300 3.500C8.300 8 9.700 3.800 12.600 1z" fill="${on ? '#FF8A3D' : '#2A5054'}"/><path d="M12.300 13.500c.4 2.400 4 3.900 4 7.500a4.300 4.300 0 0 1-8.600 0c0-2 1.100-3 2-4 .5.8.9 1.200 1.500 1.500-.1-2 .2-3.500 1.100-5z" fill="${on ? '#FFD583' : '#3B666A'}"/></svg>`;
  function streakBox(now) {
    const s = T.streak(sessions, now), forgiven = s.week.includes('saved');
    const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], say = { on: 'played', saved: 'missed, streak kept', off: 'missed', today: 'not played yet', next: 'still to come' };
    const head = s.days ? `${s.days}-day streak` : 'Start a streak';
    const text = s.today ? (s.days === 1 ? 'Come back tomorrow to make it 2' : 'Done for today') : s.days ? `Finish 20 hands today to make it ${s.days + 1}` : 'Finish 20 hands today to begin';
    return `<section class="streak"><div class="now">${flame(46, s.today || s.days)}<div><h2>${head}</h2><p>${text}</p></div></div>
      <ul>${s.week.map((k, i) => `<li class="${k}${i === s.wd ? ' cur' : ''}" aria-label="${names[i]}: ${say[k]}">${flame(26, k === 'on')}<span aria-hidden="true">${names[i].slice(0, 3)}</span></li>`).join('')}</ul>${forgiven ? '<p class="kept">You missed a day this week and kept your streak. One a week is forgiven.</p>' : ''}</section>`;
  }
  function home() {
    const now = Date.now(), p = T.plan(spots, sessions, now), b = window.PWA ? backupState(now) : null, going = cur && !cur.over && cur.items.length;
    const tr = T.trend(sessions), avg = T.average(sessions), full = tr.before.n === T.WINDOW, same = full && n1(tr.last.per100) === n1(tr.before.per100);
    const max = Math.max(tr.last.per100 || 0, full ? tr.before.per100 : 0, avg.per100 || 0, 0.1);
    const bar = (name, x, color, bold) => `<li><span style="text-align:left;font-weight:${bold ? 700 : 500}">${name}</span><i><b style="width:${x.per100 ? Math.max(2, (x.per100 / max) * 100) : 0}%;border-radius:3px;background:${color}"></b></i><span>${n1(x.per100)}</span></li>`;
    const [verdict, why] = {
      wait: ['Too early to tell', `You’ve played ${avg.n} random hand${avg.n === 1 ? '' : 's'}. After ${2 * T.WINDOW} you’ll see if you’re improving.`],
      close: ['Too early to tell', `You’re losing ${same ? 'about the same as' : tr.gap > 0 ? 'more than' : 'less than'} before${!same ? ', but the gap is small enough to be luck' : ''}.`],
      better: ['You’re getting better', 'You’re losing less than before, by more than luck usually explains.'],
      worse: ['You’ve slipped a bit', 'You’re losing more than before, by more than luck usually explains.'],
    }[tr.verdict];
    const tests = p.rows.filter((r) => r.test).length;
    const li = (n, t) => `<li><b>${n}</b>${esc(t)}</li>`;
    const rows = p.baseline
      ? li(SESSION - p.random - p.reviews, 'Hands from every kind of spot') + (p.reviews ? li(p.reviews, `Hands you missed before${p.waiting > p.reviews ? `, of ${p.waiting} waiting` : ''}`) : '') + li(p.random, 'Random hands, to track progress')
      : p.rows.filter((r) => !r.test).map((r) => li(r.n, groupName(r.g))).join('') + (tests ? li(tests, 'Spots you’ve tested least') : '') + (p.reviews ? li(p.reviews, `Hands you missed before${p.waiting > p.reviews ? `, of ${p.waiting} waiting` : ''}`) : '') + li(p.random, 'Random hands, to track progress');
    view.innerHTML = `${warning()}<p class="sub">6-max cash, 0.01/0.02, 100 bb</p>${b ? reminder(b, now) : ''}${streakBox(now)}
      <section class="felt"><h1>${going ? `Hand ${cur.at + 1} of ${cur.q.length}` : '20 hands'}</h1><p>${going ? 'You have a session open.' : p.baseline ? `Finding your level: ${p.done} of ${p.need} hands played` : p.sure ? 'Picked from where you lose the most' : 'Best guess so far at where you lose the most'}</p>
      ${going ? '<div class="stack" style="margin-top:14px"><button class="big" id="resume">Carry on</button><button class="big line" id="start">Start a new one</button></div>' : `<details class="in"><summary>What’s in it</summary><ul>${rows}</ul></details><button class="big" id="start">Start</button>`}</section>
      <section><h2>Your progress</h2><p class="sub" style="margin:2px 0 14px">Big blinds lost per 100 random hands</p>
      ${avg.n ? `<p class="verdict">${verdict}</p><p class="sub" style="margin:2px 0 14px">${why}</p><ul class="bars trend">${bar(tr.last.n < T.WINDOW ? `Last ${tr.last.n} hand${tr.last.n === 1 ? '' : 's'}` : `Last ${T.WINDOW} hands`, tr.last, 'var(--gold)', true)}${full ? bar(`${T.WINDOW} before that`, tr.before, 'var(--edge)') : ''}${avg.n > T.WINDOW ? bar('All time', avg, 'var(--sky)') : ''}</ul>` : '<p class="note">Play a session and your first result shows up here.</p>'}</section>
      <details><summary>Where the answers come from</summary><p>Answers were solved with ${esc(about.solver)} for this game: ${esc(about.game)}.</p><p>Before the flop the solver estimates how each hand plays later, so treat close decisions as close. It calls opens a little less than a full solution would.</p><p>Flop hands are button against big blind on ${about.flops} boards, solved to the river with a few bet sizes. A play counts as good if it costs 0.05 bb or less, or the solver picks it at least 10% of the time.</p><p id="saved">${{ saved: 'Your results are saved privately to your account.', local: 'Your results are saved on this device.', blocked: 'Your results aren’t being saved. This phone won’t store them.', failed: 'The last save to your account failed. Your results are still on this device.' }[saveState === 'saved' ? 'saved' : blocked() ? 'blocked' : saveState]}</p></details>
      ${b ? backupMenu(b, now) : ''}
      <details${moved ? ' open' : ''}><summary>Move your results</summary><p>Use this to carry your hands and streak to another copy of the trainer. Tap Copy results in the old one, then Paste results in the new one.</p><div class="row"><button class="big line" id="copy">Copy results</button><button class="big line" id="paste">Paste results</button></div><textarea id="code" aria-label="Results code" rows="3" hidden autocapitalize="off" autocorrect="off" spellcheck="false"></textarea><p id="moved" role="status">${esc(moved)}</p></details>`;
    moved = '';
    moveBox();
    backupBox();
    backed = ''; thanks = false;
    rescue();
    if (window.PWA) { const h = PWA.hint(); if (h) view.insertAdjacentHTML('afterbegin', h); }
    $('start').onclick = () => begin();
    if (going) $('resume').onclick = () => go('practice');
  }
  // The bigger of two raises gets its own colour.
  const color = (s, k) => { const i = kindIndex(s.actions[k].kind); return COLORS[i + (i === 2 && k === s.actions.length - 1 && s.actions.filter((z) => kindIndex(z.kind) === 2).length > 1 ? 1 : 0)]; };
  // One fact from the solved range: how many hands it plays here, and whether this is one of them.
  function reason(s, e) {
    const inn = (k) => (s.sit === 'cbet' ? s.actions[k].kind !== 'check' : s.actions[k].kind !== 'fold');
    const sum = (x) => s.actions.reduce((t, a, k) => t + (inn(k) ? x(a, k) : 0), 0), all = sum((a) => a.freq), me = sum((a, k) => e[1][k]);
    const verb = s.sit === 'cbet' ? 'bets' : s.sit === 'open' ? 'plays' : 'continues with', some = s.board || s.sit === 'open' || s.sit === 'vs-open' ? 'hands' : 'its hands';
    return `The solver ${verb} ${pc(all)} of ${some} here, ${me >= 0.9 ? 'and this is one of them' : me <= 0.1 ? 'and this isn’t one of them' : `and this one ${pc(me)} of the time`}.`;
  }
  function practice() {
    if (!cur) {
      view.innerHTML = '<div class="wait stack" style="width:100%"><h1 style="color:var(--ink)">Ready for 20 hands?</h1><button class="big" id="start">Start</button></div>';
      $('start').onclick = () => begin(); return;
    }
    if (cur.over) return summary();
    const i = cur.q[cur.at], s = byId[i.s];
    if (!s?.hands || !i.cards) { deal(); return; }
    const e = s.hands[i.h], done = cur.picked !== null;
    let panel;
    if (!done) {
      panel = `<h2 class="ask">What do you do?</h2><div class="acts">${s.actions.map((a, k) => { const [x, y] = actName(s, a); return `<button type="button" class="k${kindIndex(a.kind)}" data-a="${k}">${x}${y ? `<small>${y}</small>` : ''}</button>`; }).join('')}</div>`;
    } else {
      const g = grade(e, cur.picked), a = s.actions[cur.picked], nm = actName(s, a)[0], f = e[1][cur.picked];
      const evs = [...e[2]].sort((x, y) => y - x), close = evs[0] - evs[1] <= 0.05;
      const head = g.good ? `Good ${nm === 'All in' ? 'all-in' : nm.toLowerCase()}` : g.loss < 0.15 ? `Small slip, ${g.loss.toFixed(2)} bb` : `${DONE[nm]} costs ${g.loss.toFixed(2)} bb`;
      const best = label(s, s.actions[g.best]);
      const why = g.good
        ? cur.picked === g.main ? `${close ? 'This one is close. ' : ''}${reason(s, e)}`
          : f >= 0.1 ? `The solver mixes it in ${pc(f)} of the time.` : 'The solver rarely picks it, but it costs almost nothing.'
        : `Best is ${esc(best.toLowerCase())}. ${reason(s, e)}`;
      panel = `<div role="status"><h2 class="${g.good ? '' : 'bad'}">${head}</h2><p>${why}</p></div>
        <ul class="bars costs">${s.actions.map((x, k) => [x, k]).reverse().map(([x, k]) => `<li>${esc(label(s, x))}<i><b style="width:${e[1][k] * 100}%;background:${color(s, k)}"></b></i><span>${pc(e[1][k])}</span><span class="cost">${evs[0] - e[2][k] < 0.005 ? 'Best' : `−${(evs[0] - e[2][k]).toFixed(2)} bb`}</span><em>${k === cur.picked ? 'You' : ''}</em></li>`).join('')}</ul>
        <div class="row"><button class="big line" id="see">Whole range</button><button class="big light" id="next">${cur.at + 1 === cur.q.length ? 'Finish' : 'Next hand'}</button></div>`;
    }
    shown = Date.now();
    view.innerHTML = `<div class="top"><h1>${esc(groupName(gid(s)))}</h1><p>${cur.at + 1} of ${cur.q.length}</p></div>${table(s, i.cards)}<div class="panel">${panel}</div>`;
    if (!done) view.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => act(+b.dataset.a)));
    else { $('next').onclick = next; $('next').focus({ preventScroll: true }); $('see').onclick = () => (s.board ? flopRange : range)(s, i.h); }
  }
  const past = (y) => y.replace(/^Fold/, 'Folded').replace(/^Call/, 'Called').replace(/^Check/, 'Checked').replace(/^Raise/, 'Raised').replace(/^All in/, 'Went all in');
  function mistake(it) {
    const s = byId[it.s];
    return `<div class="pair">${cardsOf(it.x).map(card).join('')}</div><div><b>${esc(past(it.y))}${s && s.sit !== 'open' ? ' against the ' + SEAT_NAMES[s.vs || (s.seat === 'BB' ? 'BTN' : 'BB')].toLowerCase().replace(/^under the gun$/, 'UTG player') : ''}</b><span>${esc(groupName(it.g))}${s?.board ? ', ' + cardsOf(s.board).join(' ') : ''}</span></div><strong class="bad">${it.l.toFixed(2)}</strong>`;
  }
  function summary() {
    const bad = cur.items.filter((x) => x.l > 0).sort((a, b) => b.l - a.l), cost = bad.reduce((s, x) => s + x.l, 0);
    view.innerHTML = `${warning()}<h1>${cur.items.length - bad.length} of ${cur.items.length} played well</h1><p style="margin:6px 0 16px;color:var(--soft)">${bad.length ? `${bad.length === 1 ? 'One mistake' : bad.length + ' mistakes'} cost you ${cost.toFixed(2)} bb.` : 'No mistakes this time.'}</p>
      ${bad.length ? `<h2 style="margin-bottom:10px">Mistakes, costliest first</h2><ul class="rows">${bad.map((x) => `<li>${mistake(x)}</li>`).join('')}</ul><p class="sub" style="margin:12px 0">These hands come back over your next sessions, up to 6 at a time.</p>` : ''}
      <div class="stack" style="margin-top:auto">${bad.length ? `<button class="big" id="again">Replay ${bad.length === 1 ? 'it' : 'these ' + bad.length} now</button>` : '<button class="big" id="more">Play 20 more</button>'}<button class="big line" id="done">Done</button></div>`;
    if (bad.length) $('again').onclick = () => begin(null, bad.map((x) => ({ s: x.s, h: x.h, k: 'v' })).filter((x) => byId[x.s]));
    else $('more').onclick = () => begin();
    rescue();
    $('done').onclick = () => { cur = null; write('pt.current', null); go('home'); };
  }
  const WORD = [['fold', 'folds'], ['call or check', 'calls or checks'], ['raise', 'raises']];
  function lean(g) {
    const { kind, you, solver } = g.lean, w = WORD[kind];
    const nm = kind === 1 ? (g.sit === 'cbet' ? ['check', 'checks'] : ['call', 'calls']) : kind === 2 ? (g.sit === 'cbet' ? ['bet', 'bets'] : w) : w;
    return Math.abs(you - solver) < 4 ? `Your mix matches the solver’s. ${g.bad} of ${g.n} were mistakes.` : `You ${nm[0]} ${you}%. The solver ${nm[1]} ${solver}% with the same hands.`;
  }
  const size = (v) => { const x = Math.round(v * 10) / 10; return x < 0.5 ? 'Small' : x < 1.5 ? 'Medium' : 'Big'; }; // judged on the number as shown
  function leaks() {
    const gs = Object.values(T.groups(spots, sessions, Date.now())), played = gs.reduce((s, g) => s + g.n, 0);
    const seats = SEATS.map((p) => { const l = gs.filter((g) => g.seat === p), n = l.reduce((s, g) => s + g.n, 0); return { p, n, cost: l.reduce((s, g) => s + g.cost, 0) }; });
    const ok = seats.filter((s) => s.n >= ENOUGH), max = Math.max(...ok.map((s) => s.cost), 0.01), total = ok.reduce((s, x) => s + x.cost, 0);
    const order = [3, 4, 5, 0, 1, 2]; // button at the bottom left, blinds beside it, as at a table
    const map = SEATS.map((p, i) => { const s = seats[i], [x, y] = SLOT[order[i] % 6], sure = s.n >= ENOUGH; const h = sure ? (s.cost < 0.05 ? 0 : Math.min(3, Math.floor((s.cost / max) * 3.99))) : -1; return `<button type="button" class="seat${sure ? ' h' + h : ''}" data-seat="${p}" aria-pressed="${seat === p}" aria-label="${SEAT_NAMES[p]}: ${sure ? n1(s.cost) + ' big blinds per 100' : `${s.n} of ${ENOUGH} hands`}" style="left:${x}%;top:${y}%">${p}<small>${sure ? n1(s.cost) : `${s.n} of ${ENOUGH}`}</small></button>`; }).join('');
    const list = gs.filter((g) => g.n && g.swl > 0 && (!seat || g.seat === seat)).sort((a, b) => b.sure - a.sure || b.cost - a.cost);
    const row = (g) => `<li><button type="button" class="go" data-g="${esc(g.id)}"><div><b>${esc(groupName(g.id))}</b><span>${lean(g)}</span>${g.sure ? '' : `<span>Early read, ${g.n} hand${g.n > 1 ? 's' : ''}</span>`}</div><strong>${n1(g.cost)}<small>${size(g.cost)}</small></strong></button></li>`;
    view.innerHTML = `<h1>Where you lose chips</h1><p class="sub">Big blinds lost per 100 hands dealt, by seat</p>
      <div class="table map"><div class="oval"></div>${map}<div class="mid"><b>${ok.length ? n1(total) : played}</b><p>${ok.length === 6 ? 'bb per 100 in total' : ok.length ? `bb per 100, from ${ok.length} seat${ok.length > 1 ? 's' : ''} so far` : `hand${played === 1 ? '' : 's'} played. A seat needs ${ENOUGH} for a result.`}</p></div></div>
      ${seat ? `<div class="top" style="margin:14px 0 6px"><h2>${SEAT_NAMES[seat]} only</h2><button class="link" id="all">Show all seats</button></div>` : ''}
      ${list.length ? `<p class="sub" style="margin-bottom:8px">Tap a spot to practise it${seat ? '' : ', or a seat to see only its spots'}. 1 bb is 2 cents, so a leak of 1.0 costs you 2 cents every 100 hands.</p><ul class="rows">${list.slice(0, 12).map(row).join('')}</ul>` : `<p class="note">${seat ? (seats[SEATS.indexOf(seat)].n ? 'No mistakes from this seat yet.' : 'You haven’t played a hand from this seat yet.') : played ? 'No mistakes yet. Keep playing to test more spots.' : 'Play your first session and your mistakes will be sorted here by what they cost.'}</p>`}
      ${list.length || seat ? '' : '<button class="big" id="start" style="margin-top:16px">Start 20 hands</button>'}`;
    const show = (p) => { const y = view.scrollTop; seat = p; leaks(); view.scrollTop = y; };
    view.querySelectorAll('[data-seat]').forEach((b) => (b.onclick = () => { const p = b.dataset.seat; show(seat === p ? null : p); view.querySelector(`[data-seat="${p}"]`).focus({ preventScroll: true }); }));
    if (seat) $('all').onclick = () => show(null);
    view.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => focus(b.dataset.g)));
    if ($('start')) $('start').onclick = () => begin();
  }
  // A spot tapped on Leaks must not quietly throw away a session that is still open.
  function focus(g) {
    if (!cur || cur.over || !cur.items.length) return begin(g);
    const d = $('ask');
    d.innerHTML = `<h2 id="ask-title">You have a session open</h2><p>You’re on hand ${cur.at + 1} of ${cur.q.length}. If you start this instead, the hands you’ve played still count, but you can’t finish that session${cur.q.length >= SESSION ? ', so it won’t count for your streak' : ''}.</p>
      <div class="stack"><button class="big" id="keep">Carry on with it</button><button class="big line" id="swap">Practise this spot instead</button><button class="link" id="cancel">Cancel</button></div>`;
    $('keep').onclick = () => { d.close(); go('practice'); };
    $('swap').onclick = () => { d.close(); begin(g); };
    $('cancel').onclick = () => d.close();
    d.showModal();
  }
  function flopRange(s, hand) {
    const d = $('range'), mine = T.handType(hand, s.board), order = s.actions.map((_, k) => k).reverse(), NAME = ['A pair or better', 'A draw', 'Nothing yet'];
    d.innerHTML = `<h2 id="range-title">${esc(groupName(gid(s)))}</h2><p class="sub">What the solver does here with each type of hand</p>
      <ul class="types">${T.flopTypes(s).map((t) => `<li${t.type === mine ? ' class="mine"' : ''}><p><b>${NAME[t.type]}</b><span>${pc(t.share)} of hands${t.type === mine ? ', including yours' : ''}</span></p><div>${order.filter((k) => t.mix[k] >= 0.005).map((k) => `<i style="width:${t.mix[k] * 100}%;background:${color(s, k)}" role="img" aria-label="${esc(label(s, s.actions[k]))} ${pc(t.mix[k])}">${t.mix[k] >= 0.11 ? pc(t.mix[k]) : ''}</i>`).join('')}</div></li>`).join('')}</ul>
      <div class="key">${order.map((k) => `<span><i style="background:${color(s, k)}"></i>${esc(label(s, s.actions[k]))}</span>`).join('')}</div><button class="big light" id="close">Close</button>`;
    $('close').onclick = () => d.close();
    d.showModal();
  }
  function range(s, hand) {
    const R = 'AKQJT98765432', d = $('range');
    const cells = [...R].flatMap((a, i) => [...R].map((b, j) => {
      const h = i === j ? a + a : i < j ? a + b + 's' : b + a + 'o', e = s.hands[h];
      if (!e) return `<div class="out">${h}</div>`;
      let x = 0; const parts = s.actions.map((_, k) => k).reverse().filter((k) => e[1][k] > 0).map((k) => { const f = x, t = (x += e[1][k] * 100); return `${COLORS[kindIndex(s.actions[k].kind)]} ${f}% ${t}%`; });
      return `<div${h === hand ? ' class="you"' : ''} style="background:linear-gradient(to right,${parts.join(',')});${e[0] < 0.5 ? 'opacity:.55' : ''}">${h}</div>`;
    })).join('');
    d.innerHTML = `<h2 id="range-title">${esc(groupName(gid(s)))}</h2><p class="sub">${esc(situation(s))}. Your hand is outlined.</p><div class="grid">${cells}</div>
      <div class="key">${s.actions.map((a) => `<span><i style="background:${COLORS[kindIndex(a.kind)]}"></i>${esc(label(s, a))} ${pc(a.freq)}</span>`).reverse().join('')}<span class="sub">Dark hands never get here. Faded ones rarely do.</span></div><button class="big light" id="close">Close</button>`;
    $('close').onclick = () => d.close();
    d.showModal();
  }
  function go(t) { tab = t; seat = null; if (t === 'practice' && cur && !cur.over && !cur.q[cur.at].cards) deal(); else draw(); }
  for (const t of ['home', 'practice', 'leaks']) $('tab-' + t).onclick = () => spots.length && go(t);
  addEventListener('keydown', (e) => {
    if (tab !== 'practice' || !cur || cur.over || $('range').open || $('ask').open || e.metaKey || e.ctrlKey || e.altKey) return;
    const s = byId[cur.q[cur.at].s], k = 'fcr'.indexOf(e.key.toLowerCase());
    if (cur.picked === null && k >= 0) { const a = s.actions.findIndex((x) => kindIndex(x.kind) === k); if (a >= 0) act(a); }
    if (cur.picked !== null && e.key.toLowerCase() === 'n') next();
  });

  async function boot() {
    try {
      const [pre, flops] = await Promise.all([getJSON('data/preflop.json'), getJSON('data/flops.json')]);
      spots = [...pre.spots, ...flops.spots];
      about = { solver: pre.solver, game: pre.game, flops: new Set(flops.spots.map((s) => s.board)).size };
      byId = Object.fromEntries(spots.map((s) => [s.id, s]));
      sessions = read('pt.sessions', []);
      write('pt.check', 1); // finds out before the first hand if nothing can be stored
      const c = read('pt.current', null);
      if (c && c.q?.every((x) => byId[x.s])) cur = c;
      draw();
      if (window.claude?.use) connect();
    } catch {
      view.innerHTML = '<div class="wait stack"><p>The hands didn’t load. Check your connection.</p><button class="big light" id="retry">Try again</button></div>';
      $('retry').onclick = boot;
    }
  }
  boot();
})();
