// בדיקות מנוע ומאגר שאלות. הרצה: node test/unit.js
'use strict';
const assert = require('assert');
const E = require('../public/engine.js');
const { BANK, JOKES, FACTS } = require('../public/questions.js');

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('  V ' + name); };
let seed = 12345;
const rnd = (k) => { seed = (seed + 0x6D2B79F5) >>> 0; let x = seed; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * k); };

t('ניקוד: 1000 על תשובה מיידית, 600 בסוף הזמן, 600 בלי שעון', () => {
  assert.strictEqual(E.scoreFor(0, 15000), 1000);
  assert.strictEqual(E.scoreFor(15000, 15000), 600);
  assert.strictEqual(E.scoreFor(7500, 15000), 800);
  assert.strictEqual(E.scoreFor(99999, 15000), 600);
  assert.strictEqual(E.scoreFor(-5, 15000), 1000);
  assert.strictEqual(E.scoreFor(3000, 0), 600);
});

t('רצף: בונוס מהתשובה השלישית, ונשבר בטעות או בלי תשובה', () => {
  const p = { id: 'a' }; E.resetStats(p);
  assert.strictEqual(E.applyAnswer(p, { c: 1, ms: 0 }, 1, 10000).gain, 1000);
  assert.strictEqual(E.applyAnswer(p, { c: 1, ms: 0 }, 1, 10000).gain, 1000);
  const r3 = E.applyAnswer(p, { c: 1, ms: 0 }, 1, 10000);
  assert.strictEqual(r3.gain, 1100); assert.strictEqual(r3.bonus, 100); assert.strictEqual(p.streak, 3);
  assert.strictEqual(E.applyAnswer(p, { c: 0, ms: 0 }, 1, 10000).gain, 0);
  assert.strictEqual(p.streak, 0); assert.strictEqual(p.best, 3); assert.strictEqual(p.wrong, 1);
  assert.strictEqual(E.applyAnswer(p, null, 1, 10000).gain, 0);
  assert.strictEqual(p.miss, 1); assert.strictEqual(p.score, 3100); assert.strictEqual(p.ok, 3);
});

t('ערבוב תשובות: התשובה הנכונה נשארת מסומנת נכון', () => {
  for (let i = 0; i < 300; i++) {
    const q = BANK[rnd(BANK.length)];
    const pq = E.prepare(q, rnd);
    assert.strictEqual(pq.opts[pq.correct], q.a[0]);
    assert.deepStrictEqual(pq.opts.slice().sort(), q.a.slice().sort());
  }
  const words = BANK.find((q) => q.id === 'geo01');
  const pos = [0, 0, 0, 0];
  for (let i = 0; i < 2000; i++) pos[E.prepare(words, rnd).correct]++;
  pos.forEach((c) => assert.ok(c > 350 && c < 650, 'התשובה הנכונה צריכה להתפזר בין ארבעת המקומות: ' + pos));
});

t('תשובות מספריות מוצגות מהקטן לגדול, גם עם יחידה, ותשובות מעורבות מתערבבות', () => {
  const by = (id) => BANK.find((q) => q.id === id);
  assert.deepStrictEqual(E.prepare(by('sci01'), rnd).opts, ['6', '8', '10', '12']);
  assert.deepStrictEqual(E.prepare(by('num01'), rnd).opts, ['1,240', '1,440', '1,640', '2,400']);
  assert.deepStrictEqual(E.prepare(by('il01'), rnd).opts, ['1948', '1949', '1956', '1967']);
  assert.deepStrictEqual(E.prepare(by('sp06'), rnd).opts, ['21 ק"מ', '36 ק"מ', '42 ק"מ', '50 ק"מ']);
  assert.deepStrictEqual(E.prepare(by('num06'), rnd).opts, ['1.61', '2.71', '3.14', '4.13']);
  assert.strictEqual(E.numericOrder(by('an11').a), null);
  assert.strictEqual(E.numericOrder(by('sci25').a), null);
  assert.strictEqual(E.numericOrder(by('sci04').a), null);
  // בשאלות מספריות התשובה הנכונה לא תמיד באותו מקום במאגר
  const spots = [0, 0, 0, 0];
  const numeric = BANK.filter((q) => E.numericOrder(q.a));
  numeric.forEach((q) => spots[E.prepare(q, rnd).correct]++);
  spots.forEach((c) => assert.ok(c >= numeric.length * 0.2, 'פיזור התשובה הנכונה בשאלות מספריות: ' + spots));
});

t('בחירת שאלות: בלי חזרות, בלי אותו נושא ברצף, עולה בקושי', () => {
  for (const count of E.COUNTS) {
    let early = 0, late = 0;
    for (let g = 0; g < 200; g++) {
      const { list } = E.pickQuestions(BANK, { count, level: 'mix', used: [] }, rnd);
      assert.strictEqual(list.length, count);
      assert.strictEqual(new Set(list.map((q) => q.id)).size, count);
      for (let i = 1; i < list.length; i++) assert.notStrictEqual(list[i].t, list[i - 1].t, 'אותו נושא פעמיים ברצף');
      early += list[0].d; late += list[count - 1].d;
    }
    assert.ok(late > early, 'השאלה האחרונה צריכה להיות קשה יותר מהראשונה בממוצע');
  }
});

t('בחירת שאלות: רמה קלה מחזירה רק קלות, ומשחקים רצופים לא חוזרים על שאלות', () => {
  const easy = E.pickQuestions(BANK, { count: 20, level: 'easy', used: [] }, rnd).list;
  assert.ok(easy.every((q) => q.d === 1));
  let used = [];
  const seen = new Set();
  for (let g = 0; g < Math.floor(BANK.length / 10); g++) {
    const r = E.pickQuestions(BANK, { count: 10, level: 'mix', used }, rnd);
    assert.strictEqual(r.reset, false);
    r.list.forEach((q) => { assert.ok(!seen.has(q.id), 'שאלה חזרה: ' + q.id); seen.add(q.id); });
    used = used.concat(r.list.map((q) => q.id));
  }
  const again = E.pickQuestions(BANK, { count: 10, level: 'mix', used: BANK.map((q) => q.id) }, rnd);
  assert.strictEqual(again.reset, true); assert.strictEqual(again.list.length, 10);
});

t('תארים: תואר אחד לכל שחקן לכל היותר, והמושלם מקבל "בלי טעות אחת"', () => {
  const mk = (id, o) => Object.assign({ id, name: id, score: 0, streak: 0, best: 0, ok: 0, wrong: 0, miss: 0, tsum: 0 }, o);
  const ps = [mk('a', { ok: 10, best: 10, tsum: 30000, score: 9000 }), mk('b', { ok: 6, best: 4, wrong: 4, tsum: 60000 }), mk('c', { ok: 1, wrong: 7, miss: 2, tsum: 9000 }), mk('d', { miss: 10 })];
  const ts = E.titles(ps, 10);
  assert.strictEqual(new Set(ts.map((x) => x.id)).size, ts.length);
  assert.strictEqual(ts.find((x) => x.id === 'a').key, 'perfect');
  assert.strictEqual(ts.find((x) => x.id === 'c').key, 'brave');
  assert.strictEqual(ts.find((x) => x.id === 'd').key, 'away');
  assert.deepStrictEqual(E.titles([mk('solo', { ok: 2, wrong: 3 })], 5).map((x) => x.key), ['brave']);
  assert.deepStrictEqual(E.ranked(ps).map((p) => p.id)[0], 'a');
});

t(`מאגר: ${BANK.length} שאלות תקינות`, () => {
  const ids = new Set(), texts = new Set();
  const BAD = /בירות|(^|[^א-ת])ה?יין([^א-ת]|$)|וודקה|ויסקי|שיכור|אלכוהול|סיגרי|(^|[^א-ת])סקס([^א-ת]|$)|קזינו|הימור/;
  for (const q of BANK) {
    assert.ok(/^[a-z]+\d\d$/.test(q.id), 'id: ' + q.id);
    assert.ok(!ids.has(q.id), 'id כפול: ' + q.id); ids.add(q.id);
    assert.ok(!texts.has(q.q), 'שאלה כפולה: ' + q.q); texts.add(q.q);
    assert.ok([1, 2, 3].includes(q.d), 'קושי: ' + q.id);
    assert.ok(q.q.length >= 8 && q.q.length <= 90, 'אורך שאלה: ' + q.id + ' ' + q.q.length);
    assert.ok(/[?.]$/.test(q.q), 'שאלה בלי סימן שאלה: ' + q.id);
    assert.strictEqual(q.a.length, 4, 'ארבע תשובות: ' + q.id);
    assert.strictEqual(new Set(q.a).size, 4, 'תשובות כפולות: ' + q.id);
    q.a.forEach((a) => assert.ok(a.length >= 1 && a.length <= 26, 'אורך תשובה: ' + q.id + ' ' + a));
    assert.ok(q.x && q.x.length >= 8 && q.x.length <= 110, 'הסבר: ' + q.id + ' ' + (q.x || '').length);
    assert.ok(!BAD.test(q.q + q.a.join(' ') + q.x), 'תוכן לא מתאים לכל הגילים: ' + q.id);
  }
  assert.ok(BANK.filter((q) => q.d === 1).length >= 60, 'צריך לפחות 60 קלות לרמה הקלה');
});

t(`בדיחות: ${JOKES.length} קצרות וייחודיות`, () => {
  assert.strictEqual(new Set(JOKES).size, JOKES.length);
  JOKES.forEach((j) => assert.ok(j.length >= 12 && j.length <= 90, 'אורך בדיחה: ' + j));
});

t('רשימת הדמויות זהה בשרת ובדפדפן', () => {
  const fs = require('fs'), path = require('path');
  const grab = (f) => JSON.stringify(eval((fs.readFileSync(path.join(__dirname, '..', f), 'utf8').match(/const AVATARS = (\[[^\]]+\]);/) || [])[1]));
  assert.ok(grab('server.js').length > 100);
  assert.strictEqual(grab('server.js'), grab('public/app.js'));
});

t(`"הידעת?": ${FACTS.length} עובדות קצרות וייחודיות`, () => {
  assert.strictEqual(new Set(FACTS).size, FACTS.length);
  assert.ok(FACTS.length >= 20);
  FACTS.forEach((f) => assert.ok(f.length >= 12 && f.length <= 90, 'אורך עובדה: ' + f));
  FACTS.forEach((f) => assert.ok(!JOKES.includes(f)));
});

console.log(`unit: ${n} בדיקות עברו`);
