// טריוויה - אונליין · הלקוח. חדר חי מול השרת, ומצב יחיד שרץ כולו בדפדפן עם אותו מנוע.
(() => {
  'use strict';
  const E = window.TRIVIA_ENGINE;
  const BANK = window.TRIVIA_BANK;
  const JOKES = window.TRIVIA_JOKES;
  const FACTS = window.TRIVIA_FACTS || [];

  // ---------- utils ----------
  const $ = (s, r = document) => r.querySelector(s);
  const app = $('#app');
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
    json(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } },
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const randToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const rnd = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  const vibrate = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch { /* ignore */ } };
  const num = (n) => Number(n || 0).toLocaleString('he-IL');
  const KEYS = ['א', 'ב', 'ג', 'ד'];
  const AVATARS = ['🦊', '🐼', '🦁', '🐸', '🐙', '🦄', '🐯', '🐨', '🐵', '🐧', '🦉', '🐲', '🦖', '🐳', '🦋', '🐝', '🦩', '🐢', '🦔', '🐺', '🐰', '🐱', '🐶', '🦒', '🐘', '🦜', '🐬', '🦀', '🐞', '🦥', '🦦', '🐿️', '🦚', '🐮', '🐷', '🐔', '🦈', '🐊', '🦓', '🐹'];
  const COLORS = ['#0B63CE', '#C2255C', '#17753A', '#A84B00', '#7B3FC4', '#0A7285'];
  const RX = { laugh: ['😂', 'צחוק'], fire: ['🔥', 'אש'], shock: ['😱', 'הלם'], clap: ['👏', 'כפיים'], brain: ['🤯', 'מוח מתפוצץ'], skull: ['💀', 'גולגולת'] };
  const COUNT_OPTS = E.COUNTS.map((v) => [v, String(v)]);
  const SECS_OPTS = E.SECS.map((v) => [v, String(v)]);
  const LEVEL_OPTS = [['mix', 'מעורב'], ['hard', 'קשה'], ['easy', 'קל, למשפחה']];
  const PACK_OPTS = [['all', 'הכול'], ['hanuka', 'חנוכה'], ['purim', 'פורים'], ['pesach', 'פסח'], ['life', 'על החיים'], ['party', 'מסיבה'], ['il', 'ישראל'], ['hag', 'חגים ומסורת']];
  const packName = (p) => (PACK_OPTS.find((x) => x[0] === p) || PACK_OPTS[0])[1];
  const SITE = 'טריוויה - אונליין';
  const OK_WORDS = ['נכון!', 'בול!', 'יש!', 'מדויק!', 'יפה מאוד!', 'איזה ראש!', 'פגיעה בול!'];
  const BAD_WORDS = ['לא הפעם', 'אופס', 'כמעט', 'זה לא זה', 'פספוס קטן', 'ניחוש אמיץ', 'בפעם הבאה'];
  const MISS_WORDS = ['הזמן נגמר', 'השעון ניצח הפעם', 'חשבנו יותר מדי'];
  // שורה קטנה ומחויכת במסך הסיום, לפי אחוז התשובות הנכונות
  const endQuip = (ok, asked) => { const p = asked ? ok / asked : 0; return p === 1 ? 'מושלם. אין לנו מה ללמד אותך.' : p >= 0.8 ? 'כמעט מושלם. עוד סיבוב אחד וזה שם.' : p >= 0.5 ? 'לא רע בכלל. המוח התחמם.' : p >= 0.2 ? 'היו רגעים יפים. בעיקר בין השאלות.' : 'העיקר הבריאות. ועוד סיבוב.'; };

  const S = {
    view: 'home', // home | solo-setup | game
    room: null, // מצב המשחק כפי שמציירים אותו: מהשרת (חדר חי) או מהמנוע המקומי (מצב יחיד)
    local: false,
    code: '',
    pending: '', // קוד חדר שהגיע מהקישור
    offset: 0, // שעון השרת פחות השעון המקומי
    es: null,
    picked: null,
    key: '',
    painted: false,
    name: LS.get('trv_name', ''),
    token: LS.get('trv_token', ''),
    solo: Object.assign({ names: [''], count: 10, secs: 15, level: 'mix', pack: 'all' }, LS.json('trv_solo', {})),
    daily: null, // שאלת היום, אם הצלחנו להביא אותה מהשרת
    busy: false,
  };
  if (S.token.length < 16) { S.token = randToken(); LS.set('trv_token', S.token); }
  // הגדרות שמורות של מצב יחיד: מנקים כל ערך שלא מוכר
  if (!Array.isArray(S.solo.names) || !S.solo.names.length) S.solo.names = [''];
  S.solo.names = S.solo.names.slice(0, 6).map((n) => String(n ?? '').slice(0, 16));
  if (!E.COUNTS.includes(S.solo.count)) S.solo.count = 10;
  if (S.solo.secs !== 0 && !E.SECS.includes(S.solo.secs)) S.solo.secs = 15;
  if (!E.LEVELS.includes(S.solo.level)) S.solo.level = 'mix';
  if (!E.PACK_KEYS.includes(S.solo.pack)) S.solo.pack = 'all';

  // ---------- צלילים: סינתזה קצרה בדפדפן, בלי קבצים. אפשר להשתיק, וההעדפה נשמרת ----------
  const Snd = {
    ctx: null,
    on: LS.get('trv_mute', '0') !== '1',
    unlock() { // דפדפנים מתירים צליל רק אחרי נגיעה ראשונה
      if (!this.on) return;
      try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; if (!this.ctx) this.ctx = new AC(); if (this.ctx.state === 'suspended') this.ctx.resume(); } catch { this.ctx = null; }
    },
    tone(f, at, dur, type, vol) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol || 0.14, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); g.connect(c.destination); o.start(at); o.stop(at + dur + 0.03);
    },
    play(name) {
      if (!this.on || !this.ctx || this.ctx.state !== 'running') return;
      try {
        const t = this.ctx.currentTime + 0.01;
        if (name === 'ok') { this.tone(660, t, 0.13); this.tone(990, t + 0.12, 0.22); }
        else if (name === 'bad') { this.tone(220, t, 0.16, 'triangle'); this.tone(165, t + 0.14, 0.26, 'triangle'); }
        else if (name === 'tick') this.tone(1100, t, 0.05, 'square', 0.05);
        else if (name === 'go') this.tone(520, t, 0.09, 'sine', 0.1);
        else if (name === 'win') [523, 659, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.14, i === 3 ? 0.45 : 0.16));
      } catch { /* בלי צליל */ }
    },
  };
  document.addEventListener('pointerdown', () => Snd.unlock(), { capture: true });
  document.addEventListener('keydown', () => Snd.unlock(), { capture: true });

  // ---------- small ui ----------
  let toastTimer = null;
  function toast(msg, ms = 2600) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }
  function announce(msg) { const l = $('#live'); l.textContent = ''; setTimeout(() => { l.textContent = msg; }, 60); }

  let sheetOpener = null;
  function openSheet(title, body) {
    const w = $('#sheet');
    if (w.hidden) sheetOpener = document.activeElement;
    w.hidden = false;
    w.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-t"><div class="grab" aria-hidden="true"></div>
      <div class="sh"><h2 id="sheet-t">${esc(title)}</h2><button class="link" data-act="close">סגירה</button></div>
      <div class="sheet-body">${body}</div></div>`;
    const c = w.querySelector('[data-act="close"]'); if (c) c.focus({ preventScroll: true });
  }
  function closeSheet() {
    const w = $('#sheet');
    if (w.hidden) return;
    w.hidden = true; w.innerHTML = '';
    const o = sheetOpener; sheetOpener = null;
    if (o && document.contains(o) && o.focus) o.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', (e) => {
    const w = $('#sheet');
    if (w.hidden) return;
    if (e.key === 'Escape') return closeSheet();
    if (e.key === 'Tab') { // המיקוד נשאר בתוך החלון
      const f = [...w.querySelectorAll('button:not([disabled]), a[href], input')];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });

  // חסימת שחקן: השם, הדמות והתגובות שלו מוסתרים אצלך בלבד, בחדר הזה. נשמר על המכשיר עד שיוצאים מהחדר
  const BLK = new Set();
  const mask = (d) => (d && !d.local && BLK.size ? Object.assign({}, d, { players: d.players.map((p) => (BLK.has(p.id) ? Object.assign({}, p, { name: 'שחקן חסום', avatar: '🚫' }) : p)) }) : d);
  function loadBlocked(code) { BLK.clear(); const j = LS.json('trv_blk', null); if (j && j.code === code && Array.isArray(j.ids)) j.ids.slice(0, 20).forEach((id) => BLK.add(String(id))); }
  function floater(d) {
    const rx = RX[d.emoji]; if (!rx || BLK.has(d.from)) return;
    const el = document.createElement('div');
    el.className = 'floater';
    el.style.insetInlineStart = 8 + rnd(72) + '%';
    el.innerHTML = `<span class="fe">${rx[0]}</span><span class="fn">${esc(d.name)}</span>`;
    $('#floaters').appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  // מצייר מסך. מסך חדש: מחליף הכול ומעביר מיקוד לכותרת. אותו מסך: מעדכן ושומר על המיקוד.
  function paint(key, html) {
    if (S.key === key) {
      if (app._h === html) return;
      const a = document.activeElement;
      const fid = a && app.contains(a) ? a.getAttribute('data-fid') : null;
      const val = a && a.tagName === 'INPUT' ? [a.value, a.selectionStart] : null;
      app.innerHTML = html; app._h = html;
      if (fid) { const n = app.querySelector(`[data-fid="${fid}"]`); if (n) { n.focus({ preventScroll: true }); if (val && n.tagName === 'INPUT') { n.value = val[0]; try { n.setSelectionRange(val[1], val[1]); } catch { /* not text */ } } } }
      return;
    }
    S.key = key;
    app.innerHTML = html; app._h = html;
    window.scrollTo(0, 0);
    if (S.painted) { const h = app.querySelector('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
    S.painted = true;
  }

  // ---------- api ----------
  async function api(path, body) {
    let r;
    try { r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
    catch { throw new Error('אין חיבור לשרת. בודקים את האינטרנט ומנסים שוב'); }
    let d = {};
    try { d = await r.json(); } catch { /* not json */ }
    if (!r.ok) throw new Error(d.error || 'משהו השתבש, מנסים שוב');
    return d;
  }
  function act(type, extra) {
    if (S.local) { Solo.act(type, extra || {}); return Promise.resolve(); }
    return api('/api/act', Object.assign({ code: S.code, token: S.token, type }, extra || {})).catch((e) => { toast(e.message); throw e; });
  }

  function disconnect() { if (S.es) { S.es.close(); S.es = null; } $('#net').hidden = true; }
  function connect(code) {
    disconnect();
    const es = new EventSource(`/api/events?code=${encodeURIComponent(code)}&token=${encodeURIComponent(S.token)}`);
    S.es = es;
    es.addEventListener('state', (e) => { const d = JSON.parse(e.data); S.offset = d.ts - Date.now(); onState(d); });
    es.addEventListener('react', (e) => floater(JSON.parse(e.data)));
    es.addEventListener('gone', (e) => {
      const why = (JSON.parse(e.data) || {}).reason;
      goHome(why === 'removed' ? 'הוסרת מהחדר' : why === 'busy' ? 'החדר עמוס כרגע, מנסים שוב עוד רגע' : why === 'server-busy' ? 'השרת עמוס כרגע. מנסים שוב בעוד דקה' : 'החדר נסגר');
    });
    es.onopen = () => { $('#net').hidden = true; };
    es.onerror = () => { if (S.es === es) $('#net').hidden = false; };
  }

  function goHome(msg) {
    disconnect();
    Solo.stop();
    closeSheet();
    releaseWake();
    S.room = null; S.raw = null; S.local = false; S.code = ''; S.picked = null; S.view = 'home';
    BLK.clear(); LS.del('trv_blk');
    LS.del('trv_room');
    if (location.pathname !== '/') history.replaceState(null, '', '/');
    render();
    if (msg) toast(msg, 3500);
  }

  async function enterRoom(code, create) {
    const name = (S.name || '').trim();
    if (!name) { toast('קודם כותבים שם'); const i = $('#name'); if (i) i.focus(); return; }
    if (S.busy) return;
    S.busy = true;
    try {
      let c = code;
      if (create) c = (await api('/api/create', { name, token: S.token })).code;
      else await api('/api/join', { code, name, token: S.token });
      S.code = c; S.local = false; S.room = null; S.view = 'game'; S.pending = '';
      LS.set('trv_room', c);
      loadBlocked(c);
      history.replaceState(null, '', '/' + c);
      guardBack();
      render();
      connect(c);
      keepAwake();
    } catch (e) {
      toast(e.message, 3500);
      if (!create && /לא נמצא/.test(e.message)) { LS.del('trv_room'); S.pending = ''; history.replaceState(null, '', '/'); render(); }
    } finally { S.busy = false; }
  }

  function onState(d) {
    const prev = S.room;
    S.raw = d;
    d = mask(d);
    S.room = d;
    if (!prev || prev.n !== d.n || prev.phase !== d.phase) {
      if (d.phase === 'ask') { S.picked = null; S.wasPre = true; }
      if (d.phase === 'reveal' && d.reveal) {
        S.revStart = Date.now() + S.offset;
        const res = d.reveal.results[d.you] || {};
        const right = d.q ? d.q.opts[d.reveal.correct] : '';
        vibrate(res.ok ? 30 : [50, 40, 50]);
        Snd.play(res.ok ? 'ok' : 'bad');
        announce(res.ok ? `נכון! ${res.gain} נקודות. ${d.reveal.x}` : `${res.c == null ? 'הזמן נגמר' : 'לא נכון'}. התשובה הנכונה: ${right}. ${d.reveal.x}`);
      }
      if (d.phase === 'end' && (!prev || prev.phase !== 'end')) { closeSheet(); if (prev) Snd.play('win'); }
    }
    render();
  }

  // ---------- מסך ער בזמן משחק ----------
  let wake = null;
  async function keepAwake() { try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch { wake = null; } }
  function releaseWake() { try { if (wake) wake.release(); } catch { /* ignore */ } wake = null; }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.view === 'game') keepAwake(); });

  // ---------- מצב יחיד: אותו מנוע, רץ כולו בדפדפן ----------
  const Solo = {
    g: null, timer: null,
    stop() { clearTimeout(this.timer); this.timer = null; this.g = null; },
    // משחק שנקטע (רענון, סגירת הדף): נשמר על המכשיר אחרי כל שלב, ואפשר להמשיך אותו מהעמוד הראשי עד שבוע
    saved() {
      const j = LS.json('trv_game', null);
      if (!j || !j.g || !(Date.now() - j.at < 7 * 864e5)) return null;
      const g = j.g, list = Array.isArray(g.list) ? g.list.map((id) => BANK.find((q) => q.id === id)) : [];
      if (!list.length || list.some((q) => !q) || !Array.isArray(g.players) || !g.players.length || list.length !== g.total || !(g.n >= 0 && g.n < g.total) || !['pass', 'ask', 'reveal'].includes(g.phase) || !g.q) return null;
      return Object.assign({}, g, { list });
    },
    resume() {
      const g = this.saved(); if (!g) return false;
      this.stop();
      this.g = g;
      if (g.phase === 'ask') { g.q.mine = null; this.open(); } else this.push(); // שאלה שנקטעה באמצע נפתחת מחדש, עם שעון מלא
      return true;
    },
    start(cfg) {
      this.stop();
      const first = rnd(AVATARS.length);
      const players = cfg.names.map((name, i) => { const p = { id: 'p' + i, name, avatar: AVATARS[(first + i * 7) % AVATARS.length], color: COLORS[i % COLORS.length], online: true }; E.resetStats(p); return p; });
      const total = cfg.count * players.length;
      const seen = LS.json('trv_seen', []);
      const picked = E.pickQuestions(BANK, { count: total, level: cfg.level, pack: cfg.pack, used: seen }, rnd);
      const ids = picked.list.map((q) => q.id);
      LS.set('trv_seen', JSON.stringify((picked.reset ? [] : seen).concat(ids).slice(-BANK.length)));
      this.g = { players, cfg, list: picked.list, n: 0, total, per: cfg.count, phase: 'lobby', q: null, last: null, final: null, jokes: E.shuffle(JOKES.map((_, i) => i), rnd), facts: E.shuffle(FACTS.map((_, i) => i), rnd), breaks: 0 };
      this.ask();
    },
    cur() { return this.g.players[this.g.n % this.g.players.length]; },
    ask() {
      const g = this.g;
      g.q = Object.assign(E.prepare(g.list[g.n], rnd), { mine: null, startsAt: 0, endsAt: 0 });
      g.last = null;
      if (g.players.length > 1) { g.phase = 'pass'; this.push(); } else this.open();
    },
    open() {
      const g = this.g, secs = g.cfg.secs;
      g.q.startsAt = Date.now() + (secs ? 1500 : 0);
      g.q.endsAt = secs ? g.q.startsAt + secs * 1000 : 0;
      g.phase = 'ask';
      clearTimeout(this.timer);
      if (secs) this.timer = setTimeout(() => this.reveal(null), g.q.endsAt - Date.now());
      this.push();
    },
    reveal(ans) {
      const g = this.g, q = g.q, p = this.cur();
      clearTimeout(this.timer);
      const counts = [0, 0, 0, 0];
      if (ans) counts[ans.c]++;
      const res = E.applyAnswer(p, ans, q.correct, q.endsAt ? q.endsAt - q.startsAt : 0);
      const lastQ = g.n + 1 >= g.total;
      let joke = null, jk = null;
      if (!lastQ && (g.n + 1) % 3 === 0) {
        g.breaks++;
        if (g.breaks % 2 === 0 && g.facts.length) { joke = FACTS[g.facts.pop()]; jk = 'fact'; } else if (g.jokes.length) { joke = JOKES[g.jokes.pop()]; jk = 'joke'; }
      }
      g.last = { n: g.n, id: q.id, correct: q.correct, x: q.x, counts, results: { [p.id]: res }, joke, jk, nextAt: 0, lastQ };
      g.phase = 'reveal';
      this.push();
    },
    act(type, b) {
      const g = this.g; if (!g) return;
      if (type === 'ready' && g.phase === 'pass') return this.open();
      if (type === 'answer' && g.phase === 'ask' && g.q.mine == null) { g.q.mine = b.choice; return this.reveal({ c: b.choice, ms: g.q.endsAt ? Math.min(g.q.endsAt - g.q.startsAt, Math.max(0, Date.now() - g.q.startsAt)) : 0 }); }
      if (type === 'next' && g.phase === 'reveal') {
        if (g.n + 1 >= g.total) return this.end();
        g.n++; return this.ask();
      }
      if (type === 'start' && g.phase === 'end') return this.start(g.cfg);
    },
    end() {
      const g = this.g;
      g.phase = 'end'; g.q = null; g.last = null;
      g.final = { asked: g.per, titles: E.titles(g.players, g.per) };
      if (g.players.length === 1) {
        const k = `trv_best_${g.cfg.count}_${g.cfg.secs}_${g.cfg.level}${g.cfg.pack && g.cfg.pack !== 'all' ? '_' + g.cfg.pack : ''}`;
        const best = Number(LS.get(k, 0)) || 0;
        g.final.best = best; g.final.record = g.players[0].score > best && g.players[0].score > 0;
        if (g.final.record) LS.set(k, String(g.players[0].score));
      }
      this.push();
    },
    push() {
      const g = this.g, cur = this.cur();
      const showQ = g.q && (g.phase === 'ask' || g.phase === 'reveal');
      if (g.phase === 'end') LS.del('trv_game'); else LS.set('trv_game', JSON.stringify({ at: Date.now(), g: Object.assign({}, g, { list: g.list.map((q) => q.id) }) }));
      S.offset = 0;
      onState({
        local: true, code: '', phase: g.phase, settings: g.cfg, hostId: cur.id, you: cur.id,
        players: g.players.map((p) => Object.assign({}, p)), n: g.n, total: g.total,
        q: showQ ? { text: g.q.text, opts: g.q.opts, img: g.q.img, startsAt: g.q.startsAt, endsAt: g.q.endsAt, answered: [], mine: g.q.mine } : null,
        reveal: g.phase === 'reveal' ? g.last : null, final: g.phase === 'end' ? g.final : null, ts: Date.now(),
      });
    },
  };

  // ---------- views ----------
  const legal = () => `<footer class="legal"><p><a href="/sheelot-trivia.html">שאלות טריוויה עם תשובות</a></p><p><a href="/privacy.html">מדיניות פרטיות</a> · <a href="/terms.html">תנאי שימוש</a> · <a href="/accessibility.html">הצהרת נגישות</a></p><p>פיתוח - <a href="https://roikodev.com" rel="noopener">roikodev.com</a></p></footer>`;
  const top = (mid, end = '') => `<div class="top"><div class="start"><button class="tbtn" data-act="leave" data-fid="leave" aria-label="יציאה מהמשחק"><span aria-hidden="true">✕</span></button><button class="tbtn" data-act="mute" data-fid="mute" aria-pressed="${Snd.on}" aria-label="צלילים"><span aria-hidden="true">${Snd.on ? '🔊' : '🔇'}</span></button></div><div class="mid">${mid}</div><div class="end">${end}</div></div>`;
  const ava = (p, cls = '') => `<span class="ava ${cls}" style="--c:${esc(p.color)}" aria-hidden="true">${esc(p.avatar)}</span>`;
  function pills(label, k, opts, cur, extra = '') {
    return `<div class="set" role="group" aria-label="${label}"><div class="set-l">${label}</div><div class="pills">${opts.map(([v, t]) => `<button class="pill${v === cur ? ' on' : ''}" data-act="set" data-k="${k}" data-v="${v}" data-fid="set-${k}-${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>${extra}</div>`;
  }
  const levelName = (l) => (l === 'easy' ? 'קל' : l === 'hard' ? 'קשה' : 'מעורב');
  // קישור למשחק השני שלנו. נפתח בלשונית חדשה, כדי שמי שנמצא בחדר לא יאבד אותו.
  // הורדת האפליקציה: התגים הרשמיים של אפל ושל גוגל, בלי שום שינוי בקבצים (שמורים אצלנו, בלי טעינה מאתרים אחרים).
  // באייפון ובאייפד רק App Store, באנדרואיד רק Google Play, ובמחשב שניהם. לפי הכללים של אפל, App Store ראשון בשורה.
  const STORE_IOS = 'https://apps.apple.com/il/app/id6840268200';
  const STORE_ANDROID = 'https://play.google.com/store/apps/details?id=com.roikodev.trivia';
  const PLAT = (() => {
    const ua = navigator.userAgent || '';
    if (/android/i.test(ua)) return 'android';
    if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
    return '';
  })();
  const stores = () => `<section class="stores" aria-labelledby="stores-h"><h2 id="stores-h" class="stores-h">גם באפליקציה</h2><div class="stores-row">${PLAT === 'android' ? '' : `<a class="store" href="${STORE_IOS}" target="_blank" rel="noopener" data-fid="store-ios"><img src="/icons/badge-app-store-he.svg" alt="להורדה ב-App Store" width="139" height="48"><span class="sr"> (נפתח בלשונית חדשה)</span></a>`}${PLAT === 'ios' ? '' : `<a class="store" href="${STORE_ANDROID}" target="_blank" rel="noopener" data-fid="store-android"><img class="gp" src="/icons/badge-google-play-he.png" alt="כעת ב-Google Play" width="185" height="71"><span class="sr"> (נפתח בלשונית חדשה)</span></a>`}</div></section>`;
  const promo = () => `<a class="promo" href="https://tod.roikodev.com/" target="_blank" rel="noopener" data-fid="promo-tod"><span class="promo-ic" aria-hidden="true">🎭</span><span class="promo-t"><small>עוד משחק מאיתנו</small><b>אמת או חובה - אונליין</b><span>משחק חברתי לערב עם חברים, למשפחה ולזוגות</span><span class="sr"> (נפתח בלשונית חדשה)</span></span><span class="promo-go" aria-hidden="true">‹</span></a>`;
  // ציור לשאלה (דגלים): מלבנים ועיגולים בלבד, מצוירים כאן בלי קובצי תמונה
  const qimg = (g) => (g && Array.isArray(g.s) ? `<div class="qimg" role="img" aria-label="${esc(g.alt)}"><svg viewBox="0 0 ${Number(g.w)} ${Number(g.h)}" style="aspect-ratio:${Number(g.w)}/${Number(g.h)}" aria-hidden="true" focusable="false">${g.s.map((x) => (x[0] === 'c' ? `<circle cx="${Number(x[1])}" cy="${Number(x[2])}" r="${Number(x[3])}" fill="${esc(x[4])}"/>` : `<rect x="${Number(x[1])}" y="${Number(x[2])}" width="${Number(x[3])}" height="${Number(x[4])}" fill="${esc(x[5])}"/>`)).join('')}</svg></div>` : '');

  function vHome() {
    const saved = LS.get('trv_room', '');
    const invited = S.pending;
    const cut = Solo.saved();
    return `<header class="hero">
        <div class="logo" aria-hidden="true"><span>?</span><i class="d0"></i><i class="d1"></i><i class="d2"></i><i class="d3"></i></div>
        <h1>${SITE}</h1>
        <p class="tag">המשחק החברתי: כולם עונים ביחד, כל אחד מהטלפון שלו</p>
        <div class="livehint"><i aria-hidden="true"></i>בלייב מכל טלפון או מחשב</div>
      </header>
      <section class="card form" aria-label="${invited ? 'הצטרפות לחדר' : 'כניסה למשחק'}">
        ${invited ? `<p class="invite">הוזמנת לחדר <b dir="ltr">${esc(invited)}</b> 🎉</p>` : ''}
        <label for="name">איך קוראים לך?</label>
        <input id="name" data-fid="name" type="text" maxlength="16" autocomplete="nickname" enterkeyhint="done" placeholder="שם או כינוי" value="${esc(S.name)}">
        ${invited ? `<button class="btn primary" data-act="join-invite" data-fid="join-invite">מצטרפים לחדר</button>
          <button class="link center" data-act="no-invite" data-fid="no-invite">לא עכשיו, לעמוד הראשי</button>`
    : `<button class="btn primary" data-act="create" data-fid="create">פותחים חדר 🎉</button>
        <div class="or" aria-hidden="true"><span>או מצטרפים לחדר קיים</span></div>
        <label for="code">קוד החדר, ארבע אותיות באנגלית</label>
        <div class="joinrow">
          <input id="code" data-fid="code" type="text" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="ABCD" dir="ltr">
          <button class="btn dark" data-act="join" data-fid="join">מצטרפים</button>
        </div>`}
      </section>
      ${invited ? '' : `${saved ? `<button class="btn gray" data-act="rejoin" data-fid="rejoin">חזרה לחדר <span dir="ltr">${esc(saved)}</span></button>` : ''}
      ${cut ? `<button class="btn gray" data-act="resume" data-fid="resume">ממשיכים את המשחק היחיד שנקטע (שאלה ${cut.n + 1} מתוך ${cut.total})</button>` : ''}
      <button class="btn glass" data-act="solo" data-fid="solo"><span aria-hidden="true">📱</span> משחק יחיד, על הטלפון הזה</button>
      <div class="btn-row">
        <button class="btn gray small" data-act="howto" data-fid="howto"><span aria-hidden="true">📖</span> הוראות</button>
        <button class="btn gray small" data-act="share-site" data-fid="share-site"><span aria-hidden="true">📲</span> שיתוף</button>
      </div>`}
      ${invited ? '' : vDaily()}
      ${invited ? '' : stores()}
      ${invited ? '' : promo()}
      <p class="consent">בכניסה למשחק מסכימים ל<a href="/terms.html">תנאי השימוש</a> ול<a href="/privacy.html">מדיניות הפרטיות</a>.</p>
      ${legal()}`;
  }

  // שאלת היום: אותה שאלה לכולם, פעם ביום. התשובה נשמרת בדפדפן, יחד עם רצף הימים
  function vDaily() {
    const d = S.daily; if (!d) return '';
    const st = LS.json('trv_daily', {});
    const mine = st.date === d.date ? st.pick : null;
    const streak = st.date === d.date ? st.streak || 0 : 0;
    return `<section class="card daily" aria-label="שאלת היום">
      <div class="sec-h"><h2><span aria-hidden="true">📅</span> שאלת היום</h2>${streak > 1 ? `<span class="tagc me">רצף של ${streak} ימים 🔥</span>` : ''}</div>
      <p class="dq">${esc(d.text)}</p>
      <div class="dopts" role="group" aria-label="תשובות לשאלת היום">${d.opts.map((o, i) => (mine == null
    ? `<button class="dopt" data-act="daily" data-v="${i}" data-fid="daily${i}">${esc(o)}</button>`
    : `<div class="dopt${i === d.correct ? ' right' : i === mine ? ' wrong' : ' dim'}">${i === d.correct ? '<span aria-hidden="true">✓ </span>' : i === mine ? '<span aria-hidden="true">✗ </span>' : ''}${esc(o)}${i === d.correct ? '<span class="sr"> · התשובה הנכונה</span>' : ''}${i === mine ? '<span class="sr"> · התשובה שלך</span>' : ''}</div>`)).join('')}</div>
      ${mine == null ? '' : `<p class="dx">${mine === d.correct ? 'נכון! ' : ''}${esc(d.x)}</p>
      ${d.n >= 5 ? `<p class="dstat" data-fid="dstat"><b>${Math.round((d.ok / d.n) * 100)}%</b> ענו נכון היום (${d.n} עונים)</p>` : ''}
      ${st.total > 0 ? `<p class="dstat" data-fid="drec">השיא שלך: רצף של ${st.best || 1} ${(st.best || 1) === 1 ? 'יום' : 'ימים'} · ${st.total} תשובות נכונות עד היום</p>` : ''}
      <p class="hint">מחר מחכה כאן שאלה חדשה.</p>`}
    </section>`;
  }

  function vSoloSetup() {
    const c = S.solo;
    const many = c.names.length > 1;
    if (many && c.count > 10) c.count = 10;
    return `${top('משחק יחיד')}
      <h1 class="title">משחק יחיד <span aria-hidden="true">📱</span></h1>
      <p class="sub">משחקים על הטלפון הזה, גם בלי אינטרנט. לבד, או מעבירים את הטלפון בין כמה שחקנים.</p>
      <section class="card form" aria-label="שחקנים">
        ${c.names.map((n, i) => `<label for="sn${i}">${many ? `שחקן ${i + 1}` : 'איך קוראים לך?'}</label>
          <div class="joinrow"><input id="sn${i}" data-fid="sn${i}" data-solo-name="${i}" type="text" maxlength="16" autocomplete="off" placeholder="שם או כינוי" value="${esc(n)}">
          ${many ? `<button class="btn gray icon" data-act="solo-del" data-v="${i}" data-fid="solo-del-${i}" aria-label="הסרת שחקן ${i + 1}"><span aria-hidden="true">✕</span></button>` : ''}</div>`).join('')}
        ${c.names.length < 6 ? `<button class="link" data-act="solo-add" data-fid="solo-add">+ עוד שחקן על אותו טלפון</button>` : ''}
      </section>
      <section class="card" aria-label="הגדרות המשחק">
        ${pills(many ? 'שאלות לכל שחקן' : 'מספר שאלות', 'count', COUNT_OPTS.filter(([v]) => !many || v <= 10), c.count)}
        ${pills('שניות לשאלה', 'secs', SECS_OPTS.concat([[0, 'בלי שעון']]), c.secs)}
        ${pills('רמה', 'level', LEVEL_OPTS, c.level)}
        ${pills('חבילת שאלות', 'pack', PACK_OPTS, c.pack)}
      </section>
      <button class="btn primary" data-act="solo-start" data-fid="solo-start">מתחילים ▶</button>`;
  }

  function vLobby(r) {
    const host = r.hostId === r.you;
    const hostP = r.players.find((p) => p.id === r.hostId);
    const s = r.settings;
    return `${top(`חדר <b dir="ltr">${esc(r.code)}</b>`, `<button class="tbtn wide" data-act="players" data-fid="players" aria-label="שחקנים בחדר: ${r.players.length}"><span aria-hidden="true">👥</span> ${r.players.length}</button>`)}
      <h1 class="sr">חדר ${esc(r.code.split('').join(' '))}, ממתינים לשחקנים</h1>
      <section class="card codecard" aria-label="הזמנת חברים">
        <div class="code-l">קוד החדר</div>
        <div class="code" dir="ltr" aria-label="${esc(r.code.split('').join(' '))}">${esc(r.code)}</div>
        <div class="livehint"><i aria-hidden="true"></i>שולחים את הקישור, וכל מי שנכנס משחק בלייב</div>
        <div class="btn-row">
          <button class="btn wa small" data-act="wa" data-fid="wa"><span aria-hidden="true">💬</span> וואטסאפ</button>
          <button class="btn gray small" data-act="${navigator.share ? 'share-room' : 'copy'}" data-fid="share">${navigator.share ? '<span aria-hidden="true">📲</span> שיתוף' : '<span aria-hidden="true">🔗</span> קישור'}</button>
          <button class="btn gray small" data-act="qr" data-fid="qr" aria-label="קוד QR להצטרפות"><span aria-hidden="true">▦</span> QR</button>
        </div>
        ${r.settings.locked ? `<p class="locknote"><span aria-hidden="true">🔒</span> החדר נעול: אף אחד חדש לא יכול להצטרף.${r.hostId === r.you ? ' <button class="link" data-act="lock" data-v="0" data-fid="unlock">פתיחת הנעילה</button>' : ''}</p>` : ''}
      </section>
      <section class="card" aria-label="שחקנים בחדר">
        <div class="sec-h"><h2>בחדר עכשיו (${r.players.length} מתוך ${r.max || 12})</h2><button class="link" data-act="avatar" data-fid="avatar">החלפת דמות</button></div>
        <ul class="plist">${r.players.map((p) => `<li class="${p.online ? '' : 'off'}">${ava(p)}<span class="pn">${esc(p.name)}</span>${p.id === r.hostId ? '<span class="tagc">מארח</span>' : ''}${p.id === r.you ? '<span class="tagc me">את/ה</span>' : ''}${p.online ? '' : '<span class="sr">, לא מחובר כרגע</span>'}</li>`).join('')}</ul>
      </section>
      ${host ? `<section class="card" aria-label="הגדרות המשחק">
        ${pills('מספר שאלות', 'count', COUNT_OPTS, s.count)}
        ${pills('שניות לשאלה', 'secs', SECS_OPTS, s.secs)}
        ${pills('רמה', 'level', LEVEL_OPTS, s.level)}
        ${pills('חבילת שאלות', 'pack', PACK_OPTS, s.pack || 'all')}
      </section>
      <button class="btn primary" data-act="start" data-fid="start">מתחילים ▶</button>
      ${r.players.length < 2 ? '<p class="hint">אפשר להתחיל גם לבד, אבל עם חברים זה יותר כיף.</p>' : ''}`
    : `<div class="card waitcard"><div class="dots" aria-hidden="true"><i></i><i></i><i></i></div><p>מחכים ש<b>${esc(hostP ? hostP.name : 'המארח')}</b> יתחיל את המשחק</p><p class="hint">${s.count} שאלות · ${s.secs} שניות לשאלה · ${levelName(s.level)}${s.pack && s.pack !== 'all' ? ' · ' + packName(s.pack) : ''}</p></div>`}`;
  }

  function vPass(r) {
    const me = r.players.find((p) => p.id === r.you);
    return `${top(`שאלה ${r.n + 1} מתוך ${r.total}`)}
      <div class="pass">
        ${ava(me, 'xl')}
        <h1>התור של ${esc(me.name)}</h1>
        <p class="sub">מעבירים את הטלפון, ורק אז לוחצים.</p>
        <button class="btn primary" data-act="ready" data-fid="ready">הטלפון אצלי, מתחילים ▶</button>
      </div>`;
  }

  function vAsk(r) {
    const q = r.q;
    const me = r.players.find((p) => p.id === r.you) || {};
    const picked = q.mine != null ? q.mine : S.picked;
    return `${top(`שאלה ${r.n + 1} מתוך ${r.total}`, `<span class="chip" aria-label="הניקוד שלך: ${num(me.score)}">${num(me.score)}</span>`)}
      ${r.local && r.players.length > 1 ? `<div class="turn">${ava(me)} התור של <b>${esc(me.name)}</b></div>` : ''}
      <div class="timer" id="timer"${q.endsAt ? '' : ' hidden'}><div class="bar" aria-hidden="true"><i id="tbar"></i></div><div class="tnum" id="tnum" role="timer" aria-label="שניות שנשארו"></div></div>
      ${qimg(q.img)}
      <h1 class="qtext">${esc(q.text)}</h1>
      <div class="opts" role="group" aria-label="תשובות">${q.opts.map((o, i) => `<button class="opt o${i}${picked === i ? ' picked' : ''}${picked != null && picked !== i ? ' dim' : ''}" data-act="answer" data-v="${i}" data-fid="opt${i}" aria-pressed="${picked === i}"><span class="key" aria-hidden="true">${KEYS[i]}</span><span class="txt">${esc(o)}</span></button>`).join('')}</div>
      <p class="status" id="status"></p>`;
  }

  function board(r, limit) {
    const rank = E.ranked(r.players);
    const res = (r.reveal && r.reveal.results) || {};
    let rows = rank.slice(0, limit);
    const mine = rank.findIndex((p) => p.id === r.you);
    if (!r.local && mine >= limit) rows = rows.slice(0, limit - 1).concat([rank[mine]]);
    return `<ol class="board">${rows.map((p) => {
      const g = res[p.id] && res[p.id].gain;
      return `<li class="${p.id === r.you && !r.local ? 'me' : ''}"><span class="rk">${rank.indexOf(p) + 1}</span>${ava(p, 'sm')}<span class="pn">${esc(p.name)}</span>${g ? `<span class="gain">+${num(g)}</span>` : ''}<span class="sc">${num(p.score)}</span></li>`;
    }).join('')}</ol>`;
  }

  function vReveal(r) {
    const q = r.q, v = r.reveal;
    const res = v.results[r.you] || { c: null, ok: false, gain: 0 };
    const me = r.players.find((p) => p.id === r.you) || {};
    const multi = r.players.length > 1;
    const host = r.hostId === r.you;
    const quip = (list) => list[(String(v.id || '').split('').reduce((s, c) => s + c.charCodeAt(0), 0) + r.n) % list.length];
    const banner = res.ok
      ? `<div class="banner good"><span class="big" aria-hidden="true">✅</span><div><b>${quip(OK_WORDS)} +${num(res.gain)}</b>${res.bonus ? `<span class="bonus">🔥 רצף של ${res.streak}, בונוס ${res.bonus}</span>` : ''}</div></div>`
      : res.c == null ? `<div class="banner miss"><span class="big" aria-hidden="true">⏰</span><div><b>${quip(MISS_WORDS)}</b></div></div>`
        : `<div class="banner bad"><span class="big" aria-hidden="true">❌</span><div><b>${quip(BAD_WORDS)}</b></div></div>`;
    return `${top(`שאלה ${r.n + 1} מתוך ${r.total}`, `<span class="chip" aria-label="הניקוד שלך: ${num(me.score)}">${num(me.score)}</span>`)}
      ${r.local && multi ? `<div class="turn">${ava(me)} <b>${esc(me.name)}</b></div>` : ''}
      <h1 class="sr">התשובה לשאלה ${r.n + 1}</h1>
      ${banner}
      ${qimg(q.img)}
      <p class="qsmall">${esc(q.text)}</p>
      <ul class="opts done">${q.opts.map((o, i) => {
    const right = i === v.correct, mine = res.c === i;
    return `<li class="opt o${i}${right ? ' right' : ''}${mine && !right ? ' wrong' : ''}${!right && !mine ? ' dim' : ''}"><span class="key" aria-hidden="true">${right ? '✓' : mine ? '✗' : KEYS[i]}</span><span class="txt">${esc(o)}${right ? '<span class="sr"> · התשובה הנכונה</span>' : ''}${mine ? '<span class="sr"> · התשובה שלך</span>' : ''}</span>${!r.local && multi ? `<span class="cnt"><span class="sr">ענו כך: </span>${v.counts[i]}<span aria-hidden="true"> 👤</span></span>` : ''}</li>`;
  }).join('')}</ul>
      ${v.x ? `<div class="fact"><span aria-hidden="true">💡</span><p>${esc(v.x)}</p></div>` : ''}
      ${v.id ? (S.flagged === v.id ? '<p class="flagged">תודה, נבדוק את השאלה הזאת.</p>' : `<button class="link flag" data-act="flag" data-fid="flag">יש טעות בשאלה? דווחו לנו</button>`) : ''}
      ${v.joke ? `<div class="joke${v.jk === 'fact' ? ' fct' : ''}"><span class="jl"><span aria-hidden="true">${v.jk === 'fact' ? '🤓' : '😄'}</span> ${v.jk === 'fact' ? 'הידעת?' : 'הפסקת בדיחה'}</span><p>${esc(v.joke)}</p></div>` : ''}
      ${multi ? `<section aria-label="טבלה"><h2 class="sec-t">טבלה</h2>${board(r, 5)}</section>` : ''}
      ${r.local ? '' : `<div class="rxbar" role="group" aria-label="תגובות">${Object.keys(RX).map((k) => `<button class="rxb" data-act="react" data-v="${k}" data-fid="rx-${k}" aria-label="${RX[k][1]}"><span aria-hidden="true">${RX[k][0]}</span></button>`).join('')}</div>`}
      <div class="nextbar">
        ${r.local ? `<button class="btn primary" data-act="next" data-fid="next">${v.lastQ ? 'לתוצאות 🏁' : 'השאלה הבאה ›'}</button>`
    : `<div class="nb" aria-hidden="true"><i id="nbar"></i></div>${host ? `<button class="btn dark small" data-act="next" data-fid="next">${v.lastQ ? 'לתוצאות 🏁' : 'ממשיכים ›'}</button>` : `<p class="hint">${v.lastQ ? 'עוד רגע התוצאות…' : 'עוד רגע השאלה הבאה…'}</p>`}`}
      </div>`;
  }

  function vEnd(r) {
    const rank = E.ranked(r.players);
    const win = rank[0] || {};
    const f = r.final || { asked: 0, titles: [] };
    const single = r.players.length === 1;
    const host = r.hostId === r.you;
    const medals = ['🥇', '🥈', '🥉'];
    const nameOf = (id) => (r.players.find((p) => p.id === id) || {}).name || '';
    const head = single
      ? `<div class="winner">${ava(win, 'xl')}<h1>${num(win.score)} נקודות</h1><p class="sub">${win.ok || 0} נכונות מתוך ${f.asked}${f.record ? ' · <b>שיא אישי חדש! 🎉</b>' : f.best ? ` · השיא שלך: ${num(f.best)}` : ''}</p><p class="quip">${endQuip(win.ok || 0, f.asked)}</p></div>`
      : `<div class="winner"><div class="crown" aria-hidden="true">👑</div>${ava(win, 'xl')}<h1>${esc(win.name)} במקום הראשון!</h1><p class="sub">${num(win.score)} נקודות · ${win.ok || 0} נכונות מתוך ${f.asked}</p>${rank[1] && win.score - rank[1].score <= 300 && win.score > 0 ? '<p class="quip">איזה צמוד! זה דורש משחק חוזר.</p>' : ''}</div>`;
    return `${top(r.local ? 'משחק יחיד' : `חדר <b dir="ltr">${esc(r.code)}</b>`)}
      ${head}
      ${single ? '' : `<section class="card" aria-label="טבלה סופית"><h2 class="sec-t in">הטבלה הסופית</h2>
        <ol class="board final">${rank.map((p, i) => `<li class="${p.id === r.you && !r.local ? 'me' : ''}"><span class="rk">${medals[i] ? `<span aria-hidden="true">${medals[i]}</span><span class="sr">${i + 1}</span>` : i + 1}</span>${ava(p, 'sm')}<span class="pn">${esc(p.name)}</span><span class="okc">${p.ok || 0}/${f.asked}</span><span class="sc">${num(p.score)}</span></li>`).join('')}</ol></section>`}
      ${f.titles.length ? `<section class="card" aria-label="תארים"><h2 class="sec-t in">תארים</h2><ul class="titles">${f.titles.map((t) => `<li><span class="te" aria-hidden="true">${t.emoji}</span><div><b>${esc(t.label)}</b>${single ? '' : ` · ${esc(nameOf(t.id))}`}<span class="tt">${esc(t.text)}</span></div></li>`).join('')}</ul></section>` : ''}
      ${r.local ? '' : `<div class="rxbar" role="group" aria-label="תגובות">${Object.keys(RX).map((k) => `<button class="rxb" data-act="react" data-v="${k}" data-fid="rx-${k}" aria-label="${RX[k][1]}"><span aria-hidden="true">${RX[k][0]}</span></button>`).join('')}</div>`}
      ${host || r.local ? `<button class="btn primary" data-act="start" data-fid="start">משחק נוסף 🔁</button>` : '<p class="hint center">מחכים שהמארח יפתח משחק נוסף</p>'}
      ${host && !r.local ? `<button class="btn gray" data-act="lobby" data-fid="lobby">חזרה ללובי ושינוי הגדרות</button>` : ''}
      <div class="btn-row">
        <button class="btn gray small" data-act="share-result" data-fid="share-result"><span aria-hidden="true">📲</span> שיתוף התוצאה</button>
        <button class="btn gray small" data-act="${r.local ? 'solo' : 'leave'}" data-fid="end-exit">${r.local ? 'שינוי הגדרות' : 'יציאה'}</button>
      </div>
      ${promo()}`;
  }

  function render() {
    if (S.view === 'home') return paint('home' + (S.pending ? ':inv' : ''), vHome());
    if (S.view === 'solo-setup') return paint('solo-setup', vSoloSetup());
    const r = S.room;
    if (!r) return paint('load', '<div class="loading"><div class="spinner" aria-hidden="true"></div><h1>מתחברים לחדר…</h1></div>');
    if (r.phase === 'lobby') paint('lobby', vLobby(r));
    else if (r.phase === 'pass') paint('pass:' + r.n, vPass(r));
    else if (r.phase === 'ask') paint('ask:' + r.n, vAsk(r));
    else if (r.phase === 'reveal') paint('rev:' + r.n, vReveal(r));
    else if (r.phase === 'end') paint('end', vEnd(r));
    tick();
  }

  // ---------- שעון: מעדכן רק את מה שזז, בלי לצייר את המסך מחדש ----------
  function tick() {
    const r = S.room;
    if (!r || S.view !== 'game') return;
    const now = Date.now() + S.offset;
    if (r.phase === 'ask' && r.q) {
      const q = r.q, opts = $('.opts'), st = $('#status');
      if (!opts || !st) return;
      const pre = now < q.startsAt;
      opts.classList.toggle('wait', pre);
      const picked = q.mine != null ? q.mine : S.picked;
      const online = r.players.filter((p) => p.online).length;
      const count = r.local ? '' : ` · ענו ${q.answered.length} מתוך ${online}`;
      const msg = pre ? `קוראים את השאלה… ${Math.max(1, Math.ceil((q.startsAt - now) / 1000))}` : picked != null ? `התשובה ננעלה 🔒${count}` : r.local ? 'בוחרים תשובה' : `בוחרים תשובה${count}`;
      if (st.textContent !== msg) st.textContent = msg;
      if (q.endsAt) {
        const dur = q.endsAt - q.startsAt;
        const left = pre ? dur : Math.max(0, q.endsAt - now);
        const bar = $('#tbar'), tn = $('#tnum');
        if (bar) bar.style.transform = `scaleX(${left / dur})`;
        const secs = String(Math.ceil(left / 1000));
        if (tn && tn.textContent !== secs) { tn.textContent = secs; if (!pre && picked == null && left > 0 && left <= 3000) Snd.play('tick'); }
        $('#timer').classList.toggle('hurry', !pre && left <= 5000);
      }
      if (S.wasPre && !pre && picked == null) { announce('אפשר לענות'); Snd.play('go'); }
      S.wasPre = pre;
    } else if (r.phase === 'reveal' && r.reveal && r.reveal.nextAt) {
      const bar = $('#nbar');
      if (bar) { const total = Math.max(1, r.reveal.nextAt - (S.revStart || now)); bar.style.transform = `scaleX(${Math.min(1, Math.max(0, (r.reveal.nextAt - now) / total))})`; }
    }
  }
  setInterval(tick, 100);

  // ---------- share ----------
  const roomUrl = () => `${location.origin}/${S.code}`;
  const roomText = () => `בואו לשחק ${SITE} 🧠\nנכנסים, כותבים שם ועונים ביחד בלייב:\n${roomUrl()}`;
  async function copy(text, done) {
    try { await navigator.clipboard.writeText(text); toast(done); } catch {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('aria-hidden', 'true'); document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast(done); } catch { toast(text, 6000); }
      ta.remove();
    }
  }
  function share(title, text, url) {
    if (navigator.share) return navigator.share({ title, text, url }).catch(() => {});
    return copy(`${text}\n${url}`, 'הועתק ✅');
  }
  function qrSvg(text) {
    try { const qr = window.qrcode(0, 'M'); qr.addData(text); qr.make(); return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch { return ''; }
  }

  // ---------- sheets ----------
  function sheetPlayers() {
    const r = S.room; if (!r) return;
    const host = r.hostId === r.you;
    openSheet(`שחקנים בחדר (${r.players.length})`, `<ul class="plist rows">${r.players.map((p) => `<li>${ava(p)}<span class="pn">${esc(p.name)}${p.id === r.hostId ? ' <span class="tagc">מארח</span>' : ''}</span>
      ${p.id === r.you ? '<span class="tagc me">את/ה</span>' : `${host ? `<button class="btn gray tiny" data-act="kick" data-v="${esc(p.id)}" aria-label="הסרה של ${esc(p.name)} מהחדר">הסרה</button>` : ''}<button class="btn gray tiny" data-act="report" data-v="${esc(p.id)}" aria-label="דיווח על ${esc(p.name)}">דיווח</button><button class="btn gray tiny" data-act="block" data-v="${esc(p.id)}" aria-pressed="${BLK.has(p.id)}" aria-label="${BLK.has(p.id) ? 'ביטול החסימה' : `חסימה של ${esc(p.name)}`}">${BLK.has(p.id) ? 'ביטול חסימה' : 'חסימה'}</button>`}</li>`).join('')}</ul>
      ${host ? `<button class="btn gray" data-act="lock" data-v="${r.settings.locked ? '0' : '1'}" data-fid="lock">${r.settings.locked ? '<span aria-hidden="true">🔓</span> פתיחת החדר למצטרפים חדשים' : '<span aria-hidden="true">🔒</span> נעילת החדר: בלי מצטרפים חדשים'}</button>` : ''}
      <p class="hint">דיווח נשלח אלינו עם קוד החדר ושני הכינויים. חסימה מסתירה אצלך את השם, הדמות והתגובות של שחקן. מארח החדר יכול להסיר שחקן. הסרה גם נועלת את החדר, כדי שמי שהוסר לא יחזור עם הקוד.</p>`);
  }
  function sheetAvatar() {
    const r = S.room; if (!r) return;
    const taken = new Set(r.players.filter((p) => p.id !== r.you).map((p) => p.avatar));
    const mine = (r.players.find((p) => p.id === r.you) || {}).avatar;
    openSheet('בוחרים דמות', `<div class="avgrid">${AVATARS.map((a, i) => `<button class="avb${a === mine ? ' on' : ''}" data-act="pick-avatar" data-v="${i}" aria-label="דמות ${i + 1}${a === mine ? ', הדמות שלך' : ''}${taken.has(a) ? ', תפוסה' : ''}" aria-pressed="${a === mine}"${taken.has(a) ? ' disabled' : ''}><span aria-hidden="true">${a}</span></button>`).join('')}</div>`);
  }
  function sheetHowto() {
    openSheet('איך משחקים?', `<ol class="howto">
      <li><b>פותחים חדר</b> ושולחים לחברים את הקוד או את הקישור. עד 12 משתתפים בחדר.</li>
      <li><b>כולם רואים את אותה שאלה</b>, וכל אחד עונה מהטלפון שלו.</li>
      <li><b>תשובה נכונה שווה נקודות.</b> מי שעונה מהר יותר מקבל יותר.</li>
      <li><b>שלוש נכונות ברצף?</b> בונוס על כל תשובה נכונה, עד שהרצף נשבר.</li>
      <li><b>בסוף:</b> טבלה, מקום ראשון ותארים.</li>
    </ol>
    <p class="hint"><b>שלוש רמות:</b> "מעורב" מתחיל בשאלת חימום ועולה בקושי, "קשה" בלי שאלות קלות בכלל, ו"קל" לכל המשפחה.</p>
    <p class="hint">אין חברים בסביבה? יש משחק יחיד על הטלפון הזה, לבד או בהעברת הטלפון מיד ליד. אפשר לבחור יותר זמן לשאלה, ובמשחק יחיד גם לשחק בלי שעון.</p>
    <button class="btn primary" data-act="close">הבנתי, משחקים</button>`);
  }
  function sheetLeave() {
    openSheet('לצאת מהמשחק?', `<p class="hint">${S.local ? 'המשחק הנוכחי לא יישמר.' : 'אפשר לחזור לחדר עם אותו קוד כל עוד הוא פתוח.'}</p>
      <button class="btn danger" data-act="leave-yes">יוצאים</button>
      <button class="btn gray" data-act="close">נשארים</button>`);
  }

  // ---------- actions ----------
  function readSoloNames() { app.querySelectorAll('[data-solo-name]').forEach((i) => { S.solo.names[Number(i.dataset.soloName)] = i.value; }); }
  function saveSolo() { LS.set('trv_solo', JSON.stringify(S.solo)); }
  function answer(i) {
    const r = S.room;
    if (!r || r.phase !== 'ask' || !r.q) return;
    if (Date.now() + S.offset < r.q.startsAt) return;
    if (r.q.mine != null || S.picked != null) return;
    S.picked = i;
    vibrate(15);
    render();
    if (S.local) return Solo.act('answer', { choice: i });
    api('/api/act', { code: S.code, token: S.token, type: 'answer', choice: i }).catch((e) => {
      if (S.room && S.room.phase === 'ask' && S.room.q.mine == null) { S.picked = null; render(); }
      toast(e.message);
    });
  }

  const ACTS = {
    close: () => closeSheet(),
    daily: (v) => {
      const d = S.daily; if (!d) return;
      const st = LS.json('trv_daily', {});
      if (st.date === d.date) return;
      const pick = Number(v), ok = pick === d.correct;
      // רצף: עוד יום ברצף רק אם ענינו נכון גם אתמול
      const y = new Date(new Date(d.date + 'T12:00:00Z').getTime() - 864e5).toISOString().slice(0, 10);
      const streak = ok ? (st.date === y && st.ok ? (st.streak || 0) + 1 : 1) : 0;
      // שיאים אישיים (נשמרים רק כאן): הרצף הארוך ביותר, וכמה תשובות נכונות עד היום
      LS.set('trv_daily', JSON.stringify({ date: d.date, pick, ok, streak, best: Math.max(Number(st.best) || 0, streak), total: (Number(st.total) || 0) + (ok ? 1 : 0) }));
      // לשרת נשלחת רק הבחירה, בלי שם ובלי מזהה, כדי להציג כמה ענו נכון היום
      api('/api/daily/answer', { date: d.date, pick }).then((j) => { if (S.daily === d && j && j.date === d.date) { d.n = j.n; d.ok = j.ok; if (S.view === 'home') render(); } }).catch(() => {});
      vibrate(ok ? 30 : [50, 40, 50]); Snd.play(ok ? 'ok' : 'bad');
      announce(ok ? `נכון! ${d.x}` : `לא נכון. התשובה הנכונה: ${d.opts[d.correct]}. ${d.x}`);
      render();
    },
    create: () => enterRoom('', true),
    join: () => {
      const code = ($('#code').value || '').trim().toUpperCase();
      if (!/^[A-Z]{4}$/.test(code)) { toast('קוד החדר הוא ארבע אותיות באנגלית'); $('#code').focus(); return; }
      enterRoom(code, false);
    },
    'join-invite': () => enterRoom(S.pending, false),
    'no-invite': () => { S.pending = ''; history.replaceState(null, '', '/'); render(); },
    rejoin: () => enterRoom(LS.get('trv_room', ''), false),
    howto: sheetHowto,
    'share-site': () => share(SITE, `${SITE}: פותחים חדר, שולחים קוד, וכולם עונים ביחד בלייב מהטלפון`, location.origin),
    resume: () => {
      if (!Solo.saved()) { LS.del('trv_game'); return render(); }
      disconnect(); S.room = null; S.local = true; S.code = ''; S.view = 'game';
      keepAwake(); guardBack();
      Solo.resume();
    },
    solo: () => { if (S.local) LS.del('trv_game'); Solo.stop(); S.room = null; S.local = false; if (!S.solo.names[0]) S.solo.names[0] = S.name; if (S.view === 'home') guardBack(); S.view = 'solo-setup'; render(); },
    'solo-add': () => { readSoloNames(); if (S.solo.names.length < 6) S.solo.names.push(''); if (S.solo.count > 10) S.solo.count = 10; render(); const i = $(`#sn${S.solo.names.length - 1}`); if (i) i.focus(); },
    'solo-del': (v) => { readSoloNames(); S.solo.names.splice(Number(v), 1); render(); },
    'solo-start': () => {
      readSoloNames();
      const names = S.solo.names.map((n) => n.trim().slice(0, 16));
      const many = names.length > 1;
      for (let i = 0; i < names.length; i++) if (!names[i]) { if (many) { toast('חסר שם לשחקן ' + (i + 1)); $(`#sn${i}`).focus(); return; } names[i] = 'אני'; }
      S.solo.names = names; saveSolo();
      if (!many && names[0] !== 'אני') { S.name = names[0]; LS.set('trv_name', S.name); }
      S.local = true; S.code = ''; S.view = 'game';
      keepAwake();
      Solo.start({ names, count: S.solo.count, secs: S.solo.secs, level: S.solo.level, pack: S.solo.pack });
    },
    set: (v, el) => {
      const k = el.dataset.k;
      const val = k === 'level' || k === 'pack' ? v : Number(v);
      if (S.view === 'solo-setup') { readSoloNames(); S.solo[k] = val; saveSolo(); return render(); }
      act('settings', { [k]: val }).catch(() => {});
    },
    mute: () => { Snd.on = !Snd.on; LS.set('trv_mute', Snd.on ? '0' : '1'); if (Snd.on) { Snd.unlock(); setTimeout(() => Snd.play('go'), 60); } toast(Snd.on ? 'הצלילים פועלים 🔊' : 'הצלילים מושתקים 🔇', 1400); render(); },
    start: () => act('start').catch(() => {}),
    lobby: () => act('lobby').catch(() => {}),
    next: () => act('next').catch(() => {}),
    ready: () => act('ready'),
    answer: (v) => answer(Number(v)),
    react: (v) => { vibrate(10); api('/api/act', { code: S.code, token: S.token, type: 'react', emoji: v }).catch(() => {}); },
    flag: () => {
      const id = S.room && S.room.reveal && S.room.reveal.id;
      if (!id || S.flagged === id) return;
      S.flagged = id;
      render();
      api('/api/qreport', { id, token: S.token }).then(() => toast('הדיווח התקבל, תודה')).catch((e) => { S.flagged = null; render(); toast(e.message); });
    },
    players: sheetPlayers,
    avatar: sheetAvatar,
    'pick-avatar': (v) => { closeSheet(); act('avatar', { avatar: AVATARS[Number(v)] }).catch(() => {}); },
    kick: (v) => { closeSheet(); act('kick', { id: v }).then(() => toast('השחקן הוסר, והחדר ננעל למצטרפים חדשים')).catch(() => {}); },
    lock: (v) => { closeSheet(); act('lock', { on: v === '1' }).then(() => toast(v === '1' ? 'החדר ננעל: אף אחד חדש לא מצטרף' : 'החדר נפתח למצטרפים חדשים')).catch(() => {}); },
    report: (v) => { closeSheet(); act('report', { id: v }).then(() => toast('הדיווח התקבל, תודה')).catch(() => {}); },
    block: (v) => {
      closeSheet();
      const on = !BLK.has(v);
      if (on) BLK.add(v); else BLK.delete(v);
      LS.set('trv_blk', JSON.stringify({ code: S.code, ids: Array.from(BLK) }));
      if (S.raw) { onState(S.raw); render(); }
      toast(on ? 'השחקן נחסם: השם והתגובות שלו מוסתרים אצלך' : 'החסימה בוטלה');
    },
    wa: () => window.open(`https://wa.me/?text=${encodeURIComponent(roomText())}`, '_blank', 'noopener'),
    'share-room': () => share(SITE, roomText().replace(/\n[^\n]*$/, ''), roomUrl()),
    copy: () => copy(roomUrl(), 'הקישור הועתק ✅'),
    qr: () => openSheet('סורקים ומצטרפים', `<div class="qr">${qrSvg(roomUrl())}</div><p class="hint center" dir="ltr">${esc(roomUrl().replace(/^https?:\/\//, ''))}</p>`),
    'share-result': () => {
      const r = S.room; if (!r) return;
      const rank = E.ranked(r.players), f = r.final || { asked: 0 };
      const me = r.local ? rank[0] : r.players.find((p) => p.id === r.you) || rank[0];
      const place = rank.indexOf(me) + 1;
      const text = r.players.length === 1 ? `עשיתי ${num(me.score)} נקודות ב${SITE} (${me.ok || 0} מתוך ${f.asked}). מי עוקף אותי?` : r.local ? `${rank[0].name} במקום הראשון ב${SITE} עם ${num(rank[0].score)} נקודות!` : `סיימתי במקום ${place} ב${SITE} עם ${num(me.score)} נקודות. מי בא לסיבוב?`;
      share(SITE, text, location.origin);
    },
    leave: () => { if (S.view === 'solo-setup') return goHome(); if (S.room && S.room.phase === 'lobby' && S.room.players.length === 1) return ACTS['leave-yes'](); sheetLeave(); },
    'leave-yes': () => {
      closeSheet();
      if (S.local) LS.del('trv_game');
      if (S.local || !S.code) return goHome();
      const code = S.code;
      api('/api/act', { code, token: S.token, type: 'leave' }).catch(() => {});
      goHome();
    },
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = ACTS[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el.dataset.v, el); }
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'name') { S.name = t.value.slice(0, 16); LS.set('trv_name', S.name.trim()); }
    else if (t.id === 'code') { const v = t.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); if (v !== t.value) t.value = v; }
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (e.key === 'Enter' && t.tagName === 'INPUT') {
      e.preventDefault();
      if (t.id === 'code') return ACTS.join();
      if (t.id === 'name') return S.pending ? ACTS['join-invite']() : ACTS.create();
      if (t.dataset.soloName != null) return ACTS['solo-start']();
    }
    // מקשי 1 עד 4 בוחרים תשובה
    if (!$('#sheet').hidden || t.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (S.view === 'game' && S.room && S.room.phase === 'ask' && /^[1-4]$/.test(e.key)) answer(Number(e.key) - 1);
  });

  // כפתור "אחורה" של הטלפון או הדפדפן: סוגר חלון פתוח, ובאמצע משחק שואל לפני שיוצאים
  function guardBack() { try { history.pushState({ trv: 1 }, '', location.href); } catch { /* ignore */ } }
  window.addEventListener('popstate', () => {
    if (!$('#sheet').hidden) { closeSheet(); if (S.view !== 'home') guardBack(); return; }
    if (S.view === 'solo-setup') return goHome();
    if (S.view === 'game') { guardBack(); return ACTS.leave(); }
    if (location.pathname !== '/' && !S.pending) history.replaceState(null, '', '/');
  });

  // ---------- boot ----------
  const m = location.pathname.match(/^\/([A-Za-z]{4})\/?$/);
  if (m) {
    const code = m[1].toUpperCase();
    if (S.name.trim()) { S.pending = code; render(); enterRoom(code, false); } else { S.pending = code; render(); }
  } else render();
  fetch('/api/daily').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.date && Array.isArray(d.opts) && d.opts.length === 4) { S.daily = d; if (S.view === 'home') render(); } }).catch(() => { /* בלי אינטרנט אין שאלת היום */ });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
