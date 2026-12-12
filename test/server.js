// בדיקת שרת מקצה לקצה: מעלה שרת זמני עם שעונים קצרים ומשחק משחקים שלמים דרך ה-API.
// הרצה: node test/server.js
'use strict';
const assert = require('assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { BANK, JOKES } = require('../public/questions.js');

const PORT = 18000 + Math.floor(Math.random() * 1000);
const B = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'trivia-test-'));
const E = require('../public/engine.js');
const keyOf = (text, img) => String(text).trim() + (img && img.alt ? '|' + img.alt : ''); // כמה שאלות עם ציור חולקות אותו ניסוח, אז המפתח כולל גם את תיאור הציור
const BY_TEXT = new Map(BANK.map((q) => [keyOf(q.q, q.img), q]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = (name) => { n++; console.log('  V ' + name); };

let child = null;
function boot(env) {
  child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: DATA, LEAD_MS: '500', REVEAL_MS: '350', JOKE_MS: '100' }, env || {}),
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  return new Promise((resolve, reject) => {
    child.stdout.on('data', (d) => { if (/trivia on/.test(String(d))) resolve(); });
    child.on('exit', (c) => reject(new Error('server exited ' + c)));
  });
}
function kill() { return new Promise((r) => { if (!child) return r(); child.removeAllListeners('exit'); child.on('exit', () => r()); child.kill('SIGTERM'); child = null; }); }

const post = (p, b, headers) => fetch(B + p, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, headers || {}), body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json() }));
const actAs = (code, token, type, extra) => post('/api/act', Object.assign({ code, token, type }, extra || {}));

// מאזין חי של שחקן אחד: שומר את המצב האחרון ואת כל האירועים
function listen(code, token) {
  const L = { state: null, events: [], gone: null, ctl: new AbortController(), waiters: [] };
  L.done = (async () => {
    try {
      const r = await fetch(`${B}/api/events?code=${code}&token=${token}`, { signal: L.ctl.signal });
      const rd = r.body.getReader();
      let buf = '';
      for (;;) {
        const { value, done } = await rd.read();
        if (done) break;
        buf += Buffer.from(value).toString();
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = (chunk.match(/^event: (.+)$/m) || [])[1];
          const data = (chunk.match(/^data: (.+)$/m) || [])[1];
          if (!ev || !data) continue;
          if (ev === 'state') { L.state = JSON.parse(data); L.raw = data; }
          else if (ev === 'gone') L.gone = JSON.parse(data);
          else if (ev !== 'ping') L.events.push({ ev, data: JSON.parse(data) });
          L.waiters = L.waiters.filter((w) => !w());
        }
      }
    } catch { /* closed */ }
  })();
  L.until = (pred, ms = 4000, what = '') => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout: ' + what + ' · phase=' + (L.state && L.state.phase))), ms);
    const check = () => { if (pred(L)) { clearTimeout(timer); resolve(L.state); return true; } return false; };
    if (!check()) L.waiters.push(check);
  });
  L.close = () => L.ctl.abort();
  return L;
}
const tok = (name) => `qa-trivia-${name}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const correctOf = (s) => { const src = BY_TEXT.get(keyOf(s.q.text, s.q.img)); assert.ok(src, 'שאלה לא מהמאגר: ' + s.q.text); return s.q.opts.indexOf(src.a[0]); };

async function fullGame() {
  const T = ['a', 'b', 'c', 'd'].map(tok);
  const c = await post('/api/create', { name: 'מארח', token: T[0] });
  assert.strictEqual(c.status, 200); assert.ok(/^[A-Z]{4}$/.test(c.body.code));
  const code = c.body.code;
  for (let i = 1; i < 4; i++) assert.strictEqual((await post('/api/join', { code: code.toLowerCase(), name: 'שחקן' + i, token: T[i] })).status, 200);
  const L = T.map((t) => listen(code, t));
  await Promise.all(L.map((l) => l.until((x) => x.state && x.state.players.filter((p) => p.online).length === 4, 4000, 'כולם מחוברים')));
  ok('פתיחת חדר, הצטרפות של 4 שחקנים, וכולם מחוברים בלייב');

  assert.strictEqual(L[0].state.hostId, L[0].state.you);
  assert.strictEqual(new Set(L[0].state.players.map((p) => p.avatar)).size, 4);
  assert.strictEqual((await actAs(code, T[1], 'start')).status, 400);
  assert.strictEqual((await actAs(code, T[1], 'settings', { count: 5 })).status, 400);
  assert.strictEqual((await actAs(code, T[0], 'settings', { count: 7 })).status, 400);
  assert.strictEqual((await actAs(code, T[0], 'settings', { secs: 3 })).status, 400);
  assert.strictEqual((await actAs(code, T[0], 'settings', { level: 'x' })).status, 400);
  assert.strictEqual((await actAs(code, T[0], 'settings', { count: 5, secs: 10 })).status, 200);
  assert.strictEqual((await actAs(code, T[0], 'bogus')).status, 400);
  ok('רק המארח מתחיל ומשנה הגדרות, והגדרות לא תקינות נדחות');

  assert.strictEqual((await actAs(code, T[0], 'start')).status, 200);
  const totals = [0, 0, 0, 0];
  let jokes = 0;
  for (let qi = 0; qi < 5; qi++) {
    const s = await L[0].until((x) => x.state.phase === 'ask' && x.state.n === qi, 4000, 'שאלה ' + qi);
    assert.strictEqual(s.total, 5);
    assert.strictEqual(s.q.opts.length, 4);
    for (const l of L) { await l.until((x) => x.state.phase === 'ask' && x.state.n === qi); assert.ok(!/"correct"|"x":|"results"|"order"|"id":"[a-z]+\d\d"/.test(l.raw), 'התשובה דלפה בזמן השאלה'); }
    const right = correctOf(s);
    const wrong = (right + 1) % 4;
    let p1Early = false;
    if (qi === 0) {
      const early = await actAs(code, T[1], 'answer', { choice: right });
      p1Early = early.status === 200; // רק במכונה איטית מאוד; בדרך כלל נדחה כי התשובות עוד לא נפתחו
      if (Date.now() < s.q.startsAt - 250) assert.strictEqual(early.status, 400, 'תשובה לפני שהתשובות נפתחו');
    }
    await sleep(Math.max(0, s.q.startsAt - s.ts + 30));
    assert.strictEqual((await actAs(code, T[0], 'answer', { choice: 9 })).status, 400);
    assert.strictEqual((await actAs(code, T[0], 'answer', { choice: '1' })).status, 400);
    // מארח תמיד צודק, שחקן1 תמיד טועה, שחקן2 צודק, שחקן3 לא עונה בשאלה השנייה
    assert.strictEqual((await actAs(code, T[0], 'answer', { choice: right })).status, 200);
    assert.strictEqual((await actAs(code, T[0], 'answer', { choice: wrong })).status, 400, 'תשובה כפולה');
    if (!p1Early) await actAs(code, T[1], 'answer', { choice: wrong });
    await actAs(code, T[2], 'answer', { choice: right });
    const mid = await L[0].until((x) => x.state.phase !== 'ask' || x.state.q.answered.length >= 3);
    if (mid.phase === 'ask') assert.strictEqual(mid.q.mine, right);
    const tBefore = Date.now();
    if (qi !== 1) await actAs(code, T[3], 'answer', { choice: right });
    const r = await L[0].until((x) => x.state.phase === 'reveal' && x.state.n === qi, 12000, 'חשיפה ' + qi);
    if (qi !== 1) assert.ok(Date.now() - tBefore < 2500, 'כשכולם ענו החשיפה מיידית');
    assert.strictEqual(r.reveal.correct, right);
    assert.ok(r.reveal.x.length > 5);
    assert.strictEqual(r.reveal.counts.reduce((a, b) => a + b, 0), qi === 1 ? 3 : 4);
    const me = (i) => r.reveal.results[L[i].state.you];
    assert.strictEqual(me(0).ok, true); assert.ok(me(0).gain >= 600 && me(0).gain <= 1100);
    assert.strictEqual(me(0).bonus, qi >= 2 ? 100 : 0, 'בונוס רצף מהתשובה השלישית');
    if (!p1Early) { assert.strictEqual(me(1).ok, false); assert.strictEqual(me(1).gain, 0); } else totals[1] += me(1).gain;
    if (qi === 1) { assert.strictEqual(me(3).c, null); assert.strictEqual(me(3).gain, 0); }
    totals[0] += me(0).gain; totals[2] += me(2).gain; totals[3] += me(3).gain;
    if (r.reveal.joke) { jokes++; assert.ok(JOKES.includes(r.reveal.joke)); }
    assert.strictEqual(r.reveal.lastQ, qi === 4);
    assert.strictEqual((await actAs(code, T[1], 'next')).status, 400, 'רק המארח מדלג');
    if (qi === 2) assert.strictEqual((await actAs(code, T[0], 'next')).status, 200);
  }
  assert.strictEqual(jokes, 1, 'בדיחה אחרי השאלה השלישית');
  ok('5 שאלות: התשובה לא דולפת, ניקוד, רצף, מי שלא ענה, חשיפה מיידית כשכולם ענו, בדיחה');

  const end = await L[0].until((x) => x.state.phase === 'end', 6000, 'סיום');
  const byId = Object.fromEntries(end.players.map((p) => [p.id, p]));
  assert.strictEqual(byId[L[0].state.you].score, totals[0]);
  assert.strictEqual(byId[L[1].state.you].score, totals[1]);
  assert.strictEqual(byId[L[2].state.you].score, totals[2]);
  assert.strictEqual(byId[L[3].state.you].score, totals[3]);
  assert.strictEqual(end.final.asked, 5);
  assert.strictEqual(end.final.titles.find((t) => t.id === L[0].state.you).key, 'perfect');
  assert.strictEqual(end.final.titles.find((t) => t.id === L[1].state.you).key, 'brave');
  assert.strictEqual(end.q, null);
  ok('סיום: הניקוד בטבלה שווה לסכום הנקודות, ותארים מחולקים');

  // תגובות, דיווח, הסרה
  await actAs(code, T[2], 'react', { emoji: 'laugh' });
  await L[0].until((x) => x.events.some((e) => e.ev === 'react' && e.data.emoji === 'laugh' && e.data.name === 'שחקן2'));
  assert.strictEqual((await actAs(code, T[2], 'react', { emoji: 'nope' })).status, 400);
  assert.strictEqual((await actAs(code, T[1], 'report', { id: L[2].state.you })).status, 200);
  assert.strictEqual((await actAs(code, T[1], 'report', { id: L[1].state.you })).status, 400, 'אי אפשר לדווח על עצמך');
  const reports = JSON.parse(fs.readFileSync(path.join(DATA, 'reports.json'), 'utf8'));
  assert.ok(reports.some((r) => r.code === code && r.by === 'שחקן1' && r.name === 'שחקן2'));
  assert.strictEqual((await actAs(code, T[1], 'kick', { id: L[3].state.you })).status, 400, 'רק המארח מסיר');
  assert.strictEqual((await actAs(code, T[0], 'kick', { id: L[3].state.you })).status, 200);
  await L[3].until((x) => x.gone && x.gone.reason === 'removed', 3000, 'מוסר מקבל הודעה');
  await L[0].until((x) => x.state.players.length === 3);
  // הסרה נועלת את החדר: מי שהוסר (או כל אחד חדש) לא נכנס, מי שבפנים חוזר כרגיל, והמארח פותח ונועל
  await L[0].until((x) => x.state.settings.locked === true, 3000, 'החדר ננעל אחרי הסרה');
  const back = await post('/api/join', { code, name: 'חוזר', token: 'tok-back-' + 'x'.repeat(16) });
  assert.strictEqual(back.status, 403); assert.ok(/נעול/.test(back.body.error));
  assert.strictEqual((await post('/api/join', { code, name: 'שחקן1', token: T[1] })).status, 200, 'מי שכבר בחדר חוזר גם כשהוא נעול');
  assert.strictEqual((await actAs(code, T[1], 'lock', { on: false })).status, 400, 'רק המארח פותח');
  assert.strictEqual((await actAs(code, T[0], 'lock', { on: false })).status, 200);
  await L[0].until((x) => x.state.settings.locked === false);
  const back2 = await post('/api/join', { code, name: 'חוזר', token: 'tok-back-' + 'x'.repeat(16) });
  assert.strictEqual(back2.status, 200);
  assert.strictEqual((await actAs(code, 'tok-back-' + 'x'.repeat(16), 'leave')).status, 200);
  assert.strictEqual((await actAs(code, T[0], 'lock', { on: true })).status, 200);
  assert.strictEqual((await post('/api/join', { code, name: 'עוד', token: 'tok-more-' + 'x'.repeat(16) })).status, 403);
  assert.strictEqual((await actAs(code, T[0], 'lock', { on: false })).status, 200);
  await L[0].until((x) => x.state.settings.locked === false && x.state.players.length === 3);
  ok('תגובות עם שם המגיב, דיווח על שחקן נרשם, המארח מסיר שחקן, והחדר ננעל ונפתח');

  // משחק נוסף באותו חדר: שאלות חדשות, ניקוד מתאפס
  const firstIds = new Set();
  assert.strictEqual((await actAs(code, T[0], 'lobby')).status, 200);
  const lob = await L[0].until((x) => x.state.phase === 'lobby');
  assert.ok(lob.players.every((p) => p.score === 0));
  assert.strictEqual((await actAs(code, T[0], 'settings', { count: 20, level: 'easy', secs: 30 })).status, 200);
  await actAs(code, T[0], 'start');
  const s2 = await L[0].until((x) => x.state.phase === 'ask');
  assert.strictEqual(s2.total, 20);
  assert.strictEqual(BY_TEXT.get(keyOf(s2.q.text, s2.q.img)).d, 1, 'רמה קלה');
  firstIds.add(s2.q.text);
  assert.strictEqual((await actAs(code, T[0], 'stop')).status, 200);
  const e2 = await L[0].until((x) => x.state.phase === 'end');
  assert.strictEqual(e2.final.asked, 0);
  // רמה קשה (מגרסה 8): בלי שאלות קלות. רמה שלא קיימת נדחית.
  assert.strictEqual((await actAs(code, T[0], 'lobby')).status, 200);
  await L[0].until((x) => x.state.phase === 'lobby');
  assert.strictEqual((await actAs(code, T[0], 'settings', { level: 'nope' })).status, 400);
  assert.strictEqual((await actAs(code, T[0], 'settings', { count: 5, level: 'hard', pack: 'life' })).status, 200);
  await actAs(code, T[0], 'start');
  const s3 = await L[0].until((x) => x.state.phase === 'ask' && x.state.settings.level === 'hard');
  const q3 = BY_TEXT.get(keyOf(s3.q.text, s3.q.img));
  assert.ok(q3.d >= 2, 'רמה קשה');
  assert.strictEqual(q3.t, 'life', 'חבילת "על החיים"');
  assert.strictEqual((await actAs(code, T[0], 'stop')).status, 200);
  await L[0].until((x) => x.state.phase === 'end');
  ok('משחק נוסף באותו חדר: ניקוד מתאפס, רמה קלה, רמה קשה עם חבילה, והמארח יכול לעצור באמצע');

  // יציאה: המארח יוצא, הבעלות עוברת, החדר נמחק כשמתרוקן
  await actAs(code, T[0], 'leave');
  const after = await L[1].until((x) => x.state.players.length === 2);
  assert.ok(after.players.some((p) => p.id === after.hostId));
  await actAs(code, T[1], 'leave'); await actAs(code, T[2], 'leave');
  assert.strictEqual((await post('/api/join', { code, name: 'מאחר', token: tok('late') })).status, 404);
  L.forEach((l) => l.close());
  ok('יציאה: הבעלות עוברת לשחקן אחר, וחדר ריק נמחק');
}

async function timeoutAndRestart() {
  // אף אחד לא עונה: השעון חושף לבד. ואז הפעלה מחדש באמצע משחק: החדר והניקוד נשמרים.
  const T = [tok('x'), tok('y')].map((t) => t.replace(/^qa-/, 'pp-')); // לא חדר בדיקה, כדי שיישמר בהפעלה מחדש
  const { body } = await post('/api/create', { name: 'אלף', token: T[0] });
  const code = body.code;
  await post('/api/join', { code, name: 'בית', token: T[1] });
  let L = T.map((t) => listen(code, t));
  await L[0].until((x) => x.state && x.state.players.filter((p) => p.online).length === 2);
  await actAs(code, T[0], 'settings', { count: 5, secs: 10 });
  await actAs(code, T[0], 'start');
  let s = await L[0].until((x) => x.state.phase === 'ask');
  await sleep(Math.max(0, s.q.startsAt - s.ts + 30));
  await actAs(code, T[0], 'answer', { choice: correctOf(s) });
  // שחקן ב׳ מתנתק בלי לענות: לא מעכב את החדר
  L[1].close();
  const r = await L[0].until((x) => x.state.phase === 'reveal', 3000, 'מי שהתנתק לא מעכב');
  const score = r.players.find((p) => p.id === r.you).score;
  assert.ok(score >= 600);
  ok('שחקן שהתנתק באמצע שאלה לא מעכב את כולם');
  s = await L[0].until((x) => x.state.phase === 'ask' && x.state.n === 1, 4000);
  L[0].close();
  await sleep(1700); // שמירה לקובץ
  await kill();
  assert.ok(fs.existsSync(path.join(DATA, 'rooms.json')));
  await boot({ REVEAL_MS: '300' });
  L = [listen(code, T[0])];
  const back = await L[0].until((x) => x.state && (x.state.phase === 'ask' || x.state.phase === 'reveal'), 4000, 'חזרה אחרי הפעלה מחדש');
  assert.strictEqual(back.players.find((p) => p.id === back.you).score, score);
  assert.ok(back.n >= 1);
  for (;;) { // ממשיכים לענות עד הסוף
    const cur = await L[0].until((x) => x.state.phase === 'end' || (x.state.phase === 'ask' && x.state.q.mine == null), 15000, 'שאלה אחרי הפעלה מחדש');
    if (cur.phase === 'end') break;
    await sleep(Math.max(0, cur.q.startsAt - Date.now() + 40));
    await actAs(code, T[0], 'answer', { choice: correctOf(cur) });
    await L[0].until((x) => x.state.phase !== 'ask' || x.state.q.mine != null, 15000);
  }
  const endS = L[0].state;
  assert.strictEqual(endS.final.asked, 5);
  await actAs(code, T[0], 'leave'); await actAs(code, T[1], 'leave');
  L[0].close();
  ok('הפעלה מחדש באמצע משחק: החדר, הניקוד והשעון ממשיכים');

  // סטטיסטיקה לשאלות: נספרת רק בחדרים אמיתיים, בלי שום פרט על השחקנים, ושורדת הפעלה מחדש
  await sleep(1800);
  const raw = fs.readFileSync(path.join(DATA, 'stats.json'), 'utf8');
  const st = JSON.parse(raw);
  const ids = Object.keys(st);
  assert.ok(ids.length >= 4 && ids.length <= 5, 'סטטיסטיקה לכל שאלה שנשאלה: ' + ids.length);
  ids.forEach((id) => { const s = st[id]; assert.ok(BANK.some((q) => q.id === id)); assert.ok(s.n >= 1 && s.ok + s.miss <= s.n && s.pick.reduce((a, b) => a + b, 0) + s.miss === s.n, JSON.stringify(s)); assert.strictEqual(s.pick[0], s.ok, 'התשובה הנכונה נספרת לפי הסדר במאגר'); });
  assert.ok(!/אלף|בית|pp-|token/.test(raw), 'אין שמות או טוקנים בסטטיסטיקה');
  ok('סטטיסטיקה אנונימית לשאלות נשמרת, כולל אחרי הפעלה מחדש');
  assert.strictEqual((await post('/api/qreport', { id: ids[0], token: T[0] })).status, 200);
  assert.strictEqual((await post('/api/qreport', { id: ids[0], token: 'qa-x-0000000000000000' })).status, 200);
  assert.strictEqual((await post('/api/qreport', { id: 'nope99' })).status, 400);
  const qr = JSON.parse(fs.readFileSync(path.join(DATA, 'qreports.json'), 'utf8'));
  assert.deepStrictEqual(qr.map((r) => r.id), [ids[0]], 'דיווח אמיתי נרשם, דיווח של בדיקה לא');
  assert.deepStrictEqual(Object.keys(qr[0]).sort(), ['id', 't']);
  let limited = false;
  for (let i = 0; i < 35; i++) if ((await post('/api/qreport', { id: ids[0], token: 'qa-x-0000000000000000' }, { 'x-forwarded-for': '203.0.113.50' })).status === 429) { limited = true; break; }
  assert.ok(limited, 'הצפת דיווחים נחסמת');
  ok('דיווח על טעות בשאלה נרשם בלי פרטים מזהים, ומוגבל בקצב');
}

async function edges() {
  assert.deepStrictEqual((await fetch(B + '/api/health').then((r) => r.json())).questions, BANK.length);
  assert.strictEqual((await post('/api/create', { name: '', token: tok('n') })).status, 400);
  assert.strictEqual((await post('/api/create', { name: 'היטלר', token: tok('n') })).status, 400);
  assert.strictEqual((await post('/api/create', { name: 'f.u.c.k', token: tok('n') })).status, 400);
  assert.strictEqual((await post('/api/create', { name: 'רועי', token: 'short' })).status, 400);
  assert.strictEqual((await post('/api/join', { code: 'ZZZZ', name: 'רועי', token: tok('n') })).status, 404);
  assert.strictEqual((await post('/api/act', { code: 'ZZZZ', token: tok('n'), type: 'start' })).status, 404);
  const big = await fetch(B + '/api/create', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'x'.repeat(20000), token: tok('n') }) }).then((r) => r.status).catch(() => 'closed');
  assert.ok(big === 'closed' || big >= 400, 'גוף גדול מדי נדחה');
  ok('שם ריק, כינוי פוגעני, טוקן קצר, חדר שלא קיים וגוף ענק נדחים');

  // עד 12 משתתפים בחדר
  const full = await post('/api/create', { name: 'מארח', token: tok('f0') });
  for (let i = 1; i < 12; i++) assert.strictEqual((await post('/api/join', { code: full.body.code, name: 'ש' + i, token: tok('f' + i) })).status, 200, 'שחקן ' + (i + 1));
  const over = await post('/api/join', { code: full.body.code, name: 'שלוש עשרה', token: tok('f13') });
  assert.strictEqual(over.status, 403); assert.ok(/12/.test(over.body.error));
  ok('חדר מקבל 12 משתתפים, והשלושה עשר מקבל הודעה ברורה');

  const c = await post('/api/create', { name: '<b>רועי</b>', token: tok('h') });
  const l = listen(c.body.code, 'not-a-member-token-000000');
  await l.until((x) => x.gone && x.gone.reason === 'not-member', 3000);
  const cTok = tok('h2');
  const c2 = await post('/api/create', { name: 'שם ארוך מאוד מאוד מאוד מאוד', token: cTok });
  const l2 = listen(c2.body.code, cTok);
  const st = await l2.until((x) => x.state);
  assert.ok(st.players[0].name.length <= 16);
  assert.ok(!/token/.test(l2.raw), 'טוקנים לא יוצאים מהשרת');
  assert.strictEqual((await actAs(c2.body.code, cTok, 'avatar', { avatar: '🦊' })).status, 200);
  assert.strictEqual((await actAs(c2.body.code, cTok, 'avatar', { avatar: '<script>' })).status, 400);
  await actAs(c2.body.code, cTok, 'leave'); l.close(); l2.close();
  ok('מי שלא בחדר לא מקבל עדכונים, שמות מנוקים ומקוצרים, טוקנים לא דולפים');

  // הגנה מניחוש קודים: רק לפניות שמגיעות דרך nginx (עם X-Forwarded-For)
  let limited = false;
  for (let i = 0; i < 45; i++) { const r = await post('/api/join', { code: 'QQQQ', name: 'נחש', token: tok('g') }, { 'x-forwarded-for': '203.0.113.9' }); if (r.status === 429) { limited = true; break; } }
  assert.ok(limited, 'אחרי 40 ניחושים שגויים הכתובת נחסמת');
  ok('ניחוש קודים נחסם אחרי 40 ניסיונות');

  const idx = await fetch(B + '/');
  assert.strictEqual(idx.status, 200); assert.ok(/default-src 'self'/.test(idx.headers.get('content-security-policy') || ''));
  const html = await idx.text();
  assert.ok(/<html lang="he" dir="rtl">/.test(html));
  assert.strictEqual(await fetch(B + '/ABCD').then((r) => r.text()), html, 'קישור לחדר מגיש את העמוד הראשי');
  assert.ok(!/"order"/.test(JSON.stringify(html)));
  for (const f of ['/app.js', '/app.css', '/engine.js', '/questions.js', '/qrcode.js', '/sw.js', '/manifest.webmanifest', '/privacy.html', '/terms.html', '/accessibility.html', '/sheelot-trivia.html', '/sheelot-trivia-israel.html', '/sheelot-trivia-pesach.html', '/sitemap.xml', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png', '/icons/og.jpg']) {
    const r = await fetch(B + f); const body = Buffer.from(await r.arrayBuffer());
    assert.ok(r.status === 200 && body.length > 200 && !body.toString('utf8', 0, 60).includes('<!doctype html>') === !/\.html$/.test(f), 'קובץ חסר או שגוי: ' + f);
  }
  const rb = await fetch(B + '/robots.txt'), sm = await fetch(B + '/sitemap.xml'), smt = await sm.text();
  assert.ok(rb.status === 200 && /text\/plain/.test(rb.headers.get('content-type')) && /Sitemap: https:\/\/trivia\.roikodev\.com\/sitemap\.xml/.test(await rb.text()), 'robots.txt מוגש ומפנה למפת האתר');
  assert.ok(/application\/xml/.test(sm.headers.get('content-type')) && (smt.match(/<loc>/g) || []).length === 18, 'מפת האתר מוגשת כ-XML עם 18 כתובות');
  const trav = await fetch(B + '/..%2f..%2fserver.js').then((r) => r.text());
  assert.ok(!/createServer/.test(trav), 'אין יציאה מתיקיית public');
  assert.strictEqual((await fetch(B + '/api/nothing')).status, 404);
  assert.strictEqual((await fetch(B + '/', { method: 'DELETE' })).status, 405);
  ok('קבצים סטטיים, קישור לחדר, CSP, ואין גישה לקבצי השרת');

  const d1 = await fetch(B + '/api/daily').then((r) => r.json());
  const d2 = await fetch(B + '/api/daily').then((r) => r.json());
  assert.deepStrictEqual(d1, d2);
  assert.strictEqual(d1.opts[d1.correct], BY_TEXT.get(d1.text).a[0]);
  assert.strictEqual(BY_TEXT.get(d1.text).d, 2, 'שאלת היום ברמה בינונית');
  // כמה ענו נכון היום: ספירה בלבד, רק לתאריך של היום, ובלי שום פרט על מי שענה
  assert.strictEqual(d1.n, 0); assert.strictEqual(d1.ok, 0); assert.ok(!('promo' in d1));
  const wrong = (d1.correct + 1) % 4;
  assert.deepStrictEqual((await post('/api/daily/answer', { date: d1.date, pick: d1.correct })).body, { date: d1.date, n: 1, ok: 1 });
  assert.deepStrictEqual((await post('/api/daily/answer', { date: d1.date, pick: wrong })).body, { date: d1.date, n: 2, ok: 1 });
  assert.strictEqual((await post('/api/daily/answer', { date: '2020-01-01', pick: d1.correct })).body.n, 2, 'תאריך ישן לא נספר');
  assert.strictEqual((await post('/api/daily/answer', { date: d1.date, pick: 7 })).body.n, 2, 'בחירה לא חוקית לא נספרת');
  assert.strictEqual((await post('/api/daily/answer', { date: d1.date, pick: d1.correct, token: 'qa-x' })).body.n, 2, 'בדיקות לא נספרות');
  const d3 = await fetch(B + '/api/daily').then((r) => r.json());
  assert.strictEqual(d3.n, 2); assert.strictEqual(d3.ok, 1);
  await sleep(1800);
  const saved = fs.readFileSync(path.join(DATA, 'daily.json'), 'utf8');
  assert.deepStrictEqual(JSON.parse(saved), { date: d1.date, n: 2, ok: 1 });
  ok('שאלת היום: אותה שאלה לכולם, עם תשובה נכונה מסומנת, וספירה אנונימית של כמה ענו נכון');
}

async function packsAndPictures() {
  // חבילת שאלות נבחרת בלובי ומגישה רק שאלות מהחבילה, ושאלה עם ציור מגיעה עם הציור שלה
  const T = [tok('k1'), tok('k2')];
  const c = await post('/api/create', { name: 'א', token: T[0] });
  await post('/api/join', { code: c.body.code, name: 'ב', token: T[1] });
  const L = listen(c.body.code, T[0]);
  await L.until((x) => x.state);
  assert.strictEqual(L.state.settings.pack, 'all');
  assert.strictEqual((await actAs(c.body.code, T[1], 'settings', { pack: 'hag' })).status, 400, 'רק המארח בוחר חבילה');
  assert.strictEqual((await actAs(c.body.code, T[0], 'settings', { pack: 'nope' })).status, 400);
  assert.strictEqual((await actAs(c.body.code, T[0], 'settings', { pack: 'hag', count: 5 })).status, 200);
  await L.until((x) => x.state.settings.pack === 'hag');
  await actAs(c.body.code, T[0], 'start');
  for (let i = 0; i < 5; i++) {
    await L.until((x) => x.state.phase === 'ask' && x.state.n === i);
    const src = BY_TEXT.get(keyOf(L.state.q.text, L.state.q.img));
    assert.ok(src && E.inPack(src, 'hag'), 'שאלה מחוץ לחבילת החגים: ' + L.state.q.text);
    assert.ok('img' in L.state.q);
    await new Promise((r) => setTimeout(r, Math.max(0, L.state.q.startsAt - Date.now()) + 40));
    for (const t of T) await actAs(c.body.code, t, 'answer', { choice: 0 });
    await L.until((x) => x.state.phase === 'reveal' && x.state.n === i, 15000);
    await actAs(c.body.code, T[0], 'next');
  }
  await L.until((x) => x.state.phase === 'end');
  L.close();
  // קישורים שנפתחים באפליקציה
  const aasa = await fetch(B + '/.well-known/apple-app-site-association');
  assert.strictEqual(aasa.status, 200); assert.ok(/application\/json/.test(aasa.headers.get('content-type')));
  const j = await aasa.json();
  assert.strictEqual(j.applinks.details[0].appIDs[0], '22UJU5D3F4.com.roikodev.trivia');
  assert.deepStrictEqual(j.applinks.details[0].paths, ['/????']);
  assert.deepStrictEqual(await fetch(B + '/.well-known/assetlinks.json').then((r) => r.json()), [], 'עד שיש טביעת מפתח, הרשימה ריקה');
  ok('חבילת שאלות נבחרת רק על ידי המארח ומגישה רק את הנושאים שלה, וקובצי הקישור לאפליקציה מוגשים');
}

async function loadGuard() {
  // וסת העומס: מעל התקרה, חיבור חי נוסף נדחה בנימוס וחדרים חדשים מחכים. מי שכבר משחק לא מושפע.
  await kill();
  await boot({ MAX_CONNS: '2' });
  const T = [tok('g1'), tok('g2'), tok('g3')];
  const c = await post('/api/create', { name: 'א', token: T[0] });
  await post('/api/join', { code: c.body.code, name: 'ב', token: T[1] });
  await post('/api/join', { code: c.body.code, name: 'ג', token: T[2] });
  const L1 = listen(c.body.code, T[0]), L2 = listen(c.body.code, T[1]);
  await L1.until((x) => x.state && x.state.players.filter((p) => p.online).length === 2);
  assert.strictEqual((await fetch(B + '/api/health').then((r) => r.json())).live, 2);
  const L3 = listen(c.body.code, T[2]);
  await L3.until((x) => x.gone && x.gone.reason === 'server-busy', 3000, 'חיבור מעל התקרה נדחה');
  const busy = await post('/api/create', { name: 'ד', token: tok('g4') });
  assert.strictEqual(busy.status, 503); assert.ok(/עמוס/.test(busy.body.error));
  const late = await post('/api/join', { code: c.body.code, name: 'ה', token: tok('g5') });
  assert.strictEqual(late.status, 503, 'שחקן חדש לא נכנס כשאין קו פנוי');
  const h = await fetch(B + '/api/health').then((r) => r.json());
  assert.strictEqual(h.cap, 2); assert.ok(typeof h.lag === 'number' && h.lag >= 0 && h.lag < 250);
  assert.strictEqual((await actAs(c.body.code, T[0], 'start')).status, 200, 'מי שכבר בפנים ממשיך לשחק');
  await L1.until((x) => x.state.phase === 'ask');
  L2.close();
  await L1.until((x) => x.state.players.filter((p) => p.online).length === 1);
  const L4 = listen(c.body.code, T[2]);
  await L4.until((x) => x.state && x.state.phase === 'ask', 3000, 'כשמתפנה מקום אפשר להתחבר');
  [L1, L3, L4].forEach((l) => l.close());
  ok('וסת עומס: מעל התקרה חיבורים חדשים מחכים, מי שמשחק לא מושפע, וכשמתפנה מקום נכנסים');
}

async function measured() {
  // דירוג קושי מדוד: שאלות "קלות" שרוב האנשים טועים בהן עולות דרגה ויוצאות מרמת "קל"
  await kill();
  const d1 = BANK.filter((q) => q.d === 1);
  const keep = new Set(d1.slice(0, 70).map((q) => q.id));
  const st = {};
  d1.forEach((q) => { if (!keep.has(q.id)) st[q.id] = { n: 50, ok: 5, miss: 0, pick: [5, 45, 0, 0] }; });
  st[d1[0].id] = { n: 39, ok: 0, miss: 0, pick: [0, 39, 0, 0] }; // פחות מדי תשובות: לא נוגעים
  fs.writeFileSync(path.join(DATA, 'stats.json'), JSON.stringify(st));
  await boot({ CAL_MIN: '40' });
  const h = await fetch(B + '/api/health').then((r) => r.json());
  assert.strictEqual(h.cal, d1.length - 70, 'כמה דירוגים תוקנו: ' + h.cal);
  const T = [tok('m1'), tok('m2')];
  const c = await post('/api/create', { name: 'א', token: T[0] });
  await post('/api/join', { code: c.body.code, name: 'ב', token: T[1] });
  const L = listen(c.body.code, T[0]);
  await L.until((x) => x.state);
  assert.strictEqual((await actAs(c.body.code, T[0], 'settings', { level: 'easy', count: 5 })).status, 200);
  await actAs(c.body.code, T[0], 'start');
  for (let i = 0; i < 5; i++) {
    await L.until((x) => x.state.phase === 'ask' && x.state.n === i);
    const src = BY_TEXT.get(keyOf(L.state.q.text, L.state.q.img));
    assert.ok(src && keep.has(src.id), 'ברמת קל הופיעה שאלה שנמדדה כקשה: ' + L.state.q.text);
    await new Promise((r) => setTimeout(r, Math.max(0, L.state.q.startsAt - Date.now()) + 40));
    for (const t of T) await actAs(c.body.code, t, 'answer', { choice: 0 });
    await L.until((x) => x.state.phase === 'reveal' && x.state.n === i, 15000);
    await actAs(c.body.code, T[0], 'next');
  }
  await L.until((x) => x.state.phase === 'end');
  L.close();
  // אם המדידה משאירה פחות מדי שאלות קלות, חוזרים לדירוג הכתוב
  await kill();
  const all = {};
  d1.forEach((q) => { all[q.id] = { n: 50, ok: 5, miss: 0, pick: [5, 45, 0, 0] }; });
  fs.writeFileSync(path.join(DATA, 'stats.json'), JSON.stringify(all));
  await boot({ CAL_MIN: '40' });
  assert.strictEqual((await fetch(B + '/api/health').then((r) => r.json())).cal, 0);
  ok('דירוג קושי מדוד: שאלה שרוב העונים טעו בה יוצאת מרמת קל, ויש חזרה בטוחה לדירוג הכתוב');
}

(async () => {
  try {
    await boot();
    await fullGame();
    await edges();
    await timeoutAndRestart();
    await packsAndPictures();
    await loadGuard();
    await measured();
    console.log(`server: ${n} בדיקות עברו`);
  } catch (e) {
    console.error('X ' + (e && e.stack || e));
    process.exitCode = 1;
  } finally {
    await kill();
    fs.rmSync(DATA, { recursive: true, force: true });
  }
})();
