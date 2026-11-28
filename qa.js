// בדיקת משחק על שרת חי (רצה אחרי כל התקנה או עדכון): שלושה שחקני בדיקה משחקים משחק שלם של 5 שאלות.
// הרצה: node qa.js http://127.0.0.1:8788   · חדרי בדיקה (טוקן שמתחיל ב-qa-) נמחקים לבד ולא נשמרים.
'use strict';
const B = process.argv[2] || 'http://127.0.0.1:8788';
const { BANK } = require('./public/questions.js');
const keyOf = (text, img) => String(text).trim() + (img && img.alt ? '|' + img.alt : ''); // כמה שאלות עם ציור חולקות אותו ניסוח, אז המפתח כולל גם את תיאור הציור
const BY_TEXT = new Map(BANK.map((q) => [keyOf(q.q, q.img), q]));
let pass = 0, fail = 0;
const check = (ok, name) => { if (ok) { pass++; console.log('    V ' + name); } else { fail++; console.log('    X ' + name); } return ok; };
const post = (p, b) => fetch(B + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b), signal: AbortSignal.timeout(8000) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function listen(code, token) {
  const L = { state: null, raw: '', ctl: new AbortController(), waiters: [] };
  (async () => {
    try {
      const r = await fetch(`${B}/api/events?code=${code}&token=${token}`, { signal: L.ctl.signal });
      const rd = r.body.getReader(); let buf = '';
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        buf += Buffer.from(value).toString(); let i;
        while ((i = buf.indexOf('\n\n')) >= 0) { const c = buf.slice(0, i); buf = buf.slice(i + 2); const m = c.match(/^event: state\ndata: (.+)$/m); if (m) { L.raw = m[1]; L.state = JSON.parse(m[1]); L.waiters = L.waiters.filter((w) => !w()); } }
      }
    } catch { /* closed */ }
  })();
  L.until = (pred, ms, what) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('לא קרה בזמן: ' + what)), ms);
    const test = () => { if (L.state && pred(L.state)) { clearTimeout(timer); resolve(L.state); return true; } return false; };
    if (!test()) L.waiters.push(test);
  });
  return L;
}
(async () => {
  const stamp = Date.now();
  const T = [0, 1, 2].map((i) => `qa-trivia-${i}-${stamp}`);
  let code = '', L = [];
  try {
    const h = await fetch(B + '/api/health', { signal: AbortSignal.timeout(5000) }).then((r) => r.json());
    check(h.ok === true && h.questions === BANK.length, `השרת חי ומגיש ${BANK.length} שאלות`);
    const bad = await post('/api/create', { name: 'היטלר', token: T[0] });
    check(bad.status === 400, 'כינוי פוגעני נחסם');
    const c = await post('/api/create', { name: 'בדיקה0', token: T[0] });
    code = c.body.code || '';
    if (!check(/^[A-Z]{4}$/.test(code), 'חדר נפתח עם קוד של ארבע אותיות')) throw new Error('אין חדר');
    for (let i = 1; i < 3; i++) await post('/api/join', { code, name: 'בדיקה' + i, token: T[i] });
    L = T.map((t) => listen(code, t));
    await Promise.all(L.map((l) => l.until((s) => s.players.filter((p) => p.online).length === 3, 8000, 'שלושה מחוברים')));
    check(true, 'שלושה שחקנים מחוברים בלייב');
    check((await post('/api/act', { code, token: T[0], type: 'settings', count: 5, secs: 10, level: 'hard', pack: 'life' })).status === 200, 'רמה קשה וחבילת "על החיים" מתקבלות');
    // נעילת חדר: המארח נועל, מי שחדש לא נכנס, ואחרי פתיחת הנעילה החדר חוזר לקבל מצטרפים
    const T9 = `qa-trivia-8-${stamp}`;
    const lockOn = await post('/api/act', { code, token: T[0], type: 'lock', on: true });
    const blocked = await post('/api/join', { code, name: 'בדיקה8', token: T9 });
    const lockOff = await post('/api/act', { code, token: T[0], type: 'lock', on: false });
    check(lockOn.status === 200 && blocked.status === 403 && lockOff.status === 200 && (await post('/api/act', { code, token: T[1], type: 'lock', on: true })).status === 400, 'נעילת חדר: רק המארח נועל, ומי שחדש לא נכנס לחדר נעול');
    check((await post('/api/act', { code, token: T[1], type: 'start' })).status === 400, 'רק המארח מתחיל משחק');
    await post('/api/act', { code, token: T[0], type: 'start' });
    let leak = false, sum = 0, scored = true, explained = true, hardOk = true;
    for (let qi = 0; qi < 5; qi++) {
      const s = await L[0].until((x) => x.phase === 'ask' && x.n === qi, 20000, 'שאלה ' + (qi + 1));
      await L[1].until((x) => x.phase === 'ask' && x.n === qi, 8000, 'שאלה אצל שחקן שני');
      if (/"correct"|"x":|"results"/.test(L[1].raw) || /"correct"|"x":|"results"/.test(L[0].raw)) leak = true;
      const src = BY_TEXT.get(keyOf(s.q.text, s.q.img));
      const right = src ? s.q.opts.indexOf(src.a[0]) : -1;
      if (right < 0) throw new Error('שאלה שלא מהמאגר');
      // דירוג מדוד (h.cal > 0) יכול להעלות שאלה שנכתבה כקלה בדרגה אחת, ואז היא מותרת ברמה הקשה
      if (!((src.d >= 2 || h.cal > 0) && src.t === 'life')) hardOk = false;
      await sleep(Math.max(0, s.q.startsAt - s.ts) + 60);
      await post('/api/act', { code, token: T[0], type: 'answer', choice: right });
      await post('/api/act', { code, token: T[1], type: 'answer', choice: (right + 1) % 4 });
      await post('/api/act', { code, token: T[2], type: 'answer', choice: right });
      const r = await L[0].until((x) => x.phase === 'reveal' && x.n === qi, 8000, 'חשיפה ' + (qi + 1));
      const mine = r.reveal.results[r.you];
      if (r.reveal.correct !== right || !mine.ok || mine.gain < 600) scored = false;
      if (!r.reveal.x) explained = false;
      sum += mine.gain;
      await post('/api/act', { code, token: T[0], type: 'next' });
    }
    check(hardOk, 'ברמה הקשה אין שאלות קלות, והחבילה מגישה רק שאלות שלה');
    check(!leak, 'התשובה הנכונה לא יוצאת מהשרת בזמן השאלה');
    check(scored, 'תשובה נכונה מקבלת ניקוד, וכשכולם ענו החשיפה מיידית');
    check(explained, 'לכל שאלה יש הסבר');
    const e = await L[0].until((x) => x.phase === 'end', 8000, 'סיום');
    const me = e.players.find((p) => p.id === e.you), loser = e.players.find((p) => p.name === 'בדיקה1');
    check(me.score === sum && loser.score === 0, `הטבלה הסופית נכונה (${sum} נקודות למנצח, 0 למי שטעה)`);
    check(e.final.titles.some((t) => t.key === 'perfect') && e.final.titles.some((t) => t.key === 'brave'), 'תארים מחולקים בסוף');
  } catch (err) {
    check(false, 'המשחק נעצר: ' + (err && err.message));
  } finally {
    for (const t of T.slice().reverse()) if (code) await post('/api/act', { code, token: t, type: 'leave' }).catch(() => {});
    L.forEach((l) => l.ctl.abort());
  }
  if (code) { const gone = await post('/api/join', { code, name: 'בדיקה9', token: `qa-trivia-9-${stamp}` }).catch(() => ({ status: 0 })); check(gone.status === 404, 'חדר הבדיקה נמחק'); }
  const d = await fetch(B + '/api/daily', { signal: AbortSignal.timeout(5000) }).then((r) => r.json()).catch(() => ({}));
  check(d.opts && d.opts.length === 4 && BY_TEXT.has(d.text) && BY_TEXT.get(d.text).d === 2, 'שאלת היום מוגשת, ברמה בינונית');
  check(Number.isInteger(d.n) && Number.isInteger(d.ok) && d.ok <= d.n, `שאלת היום סופרת כמה ענו נכון (היום: ${d.ok} מתוך ${d.n})`);
  console.log(`QA trivia: ${fail ? 'FAIL' : 'PASS'} ${pass}/${pass + fail}`);
  process.exit(fail ? 1 : 0);
})();
