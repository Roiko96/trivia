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

t('בחירת שאלות: רמה קשה בלי שאלות קלות, והתערובת קשה יותר מבעבר', () => {
  let hardSum = 0, hardN = 0, mixSum = 0, mixN = 0, first = 0;
  for (let g = 0; g < 200; g++) {
    const hard = E.pickQuestions(BANK, { count: 10, level: 'hard', used: [] }, rnd).list;
    assert.strictEqual(hard.length, 10);
    assert.ok(hard.every((q) => q.d >= 2), 'ברמה הקשה אין שאלות קלות');
    for (let i = 1; i < hard.length; i++) assert.notStrictEqual(hard[i].t, hard[i - 1].t, 'אותו נושא פעמיים ברצף');
    hard.forEach((q) => { hardSum += q.d; hardN++; });
    const mix = E.pickQuestions(BANK, { count: 10, level: 'mix', used: [] }, rnd).list;
    mix.forEach((q) => { mixSum += q.d; mixN++; });
    first += mix[0].d;
  }
  assert.ok(hardSum / hardN >= 2.6, 'רמה קשה: ממוצע קושי ' + (hardSum / hardN).toFixed(2));
  assert.ok(mixSum / mixN >= 2.1 && mixSum / mixN < hardSum / hardN, 'תערובת: ממוצע קושי ' + (mixSum / mixN).toFixed(2));
  assert.strictEqual(first, 200, 'השאלה הראשונה בתערובת היא שאלת חימום קלה');
  // רמה קשה עם חבילה קטנה: משלימים רק משאלות לא קלות
  assert.ok(E.pickQuestions(BANK, { count: 20, level: 'hard', pack: 'hag', used: [] }, rnd).list.every((q) => q.d >= 2));
  assert.deepStrictEqual(E.LEVELS, ['mix', 'hard', 'easy']);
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

t('דירוג קושי מדוד: זז רק עם מספיק תשובות, לכל היותר רמה אחת, ולא משנה את המאגר המקורי', () => {
  const pick = (d) => BANK.find((q) => q.d === d && !q.img);
  const e = pick(1), m = pick(2), h = pick(3), m2 = BANK.filter((q) => q.d === 2)[5], e2 = BANK.filter((q) => q.d === 1)[7];
  const stats = {
    [e.id]: { n: 100, ok: 20 }, // קלה שרק 20% ענו עליה נכון: עולה רמה אחת בלבד, לבינונית
    [m.id]: { n: 100, ok: 95 }, // בינונית שכמעט כולם יודעים: יורדת לקלה
    [h.id]: { n: 100, ok: 60 }, // קשה ש-60% יודעים: יורדת לבינונית
    [m2.id]: { n: 39, ok: 0 }, // פחות מדי תשובות: לא זזה
    [e2.id]: { n: 100, ok: 90 }, // המדידה מסכימה עם הדירוג: לא זזה
    nope: { n: 500, ok: 1 }, // שאלה שלא קיימת: מתעלמים
  };
  const { bank, changed } = E.calibrate(BANK, stats, 40);
  const d = (q) => bank.find((x) => x.id === q.id).d;
  assert.strictEqual(changed, 3);
  assert.deepStrictEqual([d(e), d(m), d(h), d(m2), d(e2)], [2, 1, 2, 2, 1]);
  assert.deepStrictEqual([e.d, m.d, h.d], [1, 2, 3], 'המאגר המקורי לא השתנה');
  assert.strictEqual(bank.length, BANK.length);
  assert.strictEqual(bank.find((x) => x.id === e2.id), e2, 'שאלה שלא זזה נשארת אותו אובייקט');
  assert.strictEqual(E.calibrate(BANK, {}, 40).changed, 0);
  assert.strictEqual(E.calibrate(BANK, null, 40).changed, 0);
  assert.strictEqual(E.calibrate(BANK, { [e.id]: { n: 100, ok: 500 } }, 40).changed, 0, 'נתון לא הגיוני לא משפיע');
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
    const key = q.q + (q.img ? '|' + q.img.alt : ''); // שאלות עם ציור יכולות לחלוק ניסוח, אבל לא ציור
    assert.ok(!texts.has(key), 'שאלה כפולה: ' + key); texts.add(key);
    if (q.img) {
      assert.ok(q.img.w > 0 && q.img.h > 0 && q.img.alt && q.img.alt.length >= 8, 'ציור: ' + q.id);
      assert.ok(Array.isArray(q.img.s) && q.img.s.length >= 1 && q.img.s.length <= 12, 'צורות: ' + q.id);
      for (const sh of q.img.s) {
        assert.ok((sh[0] === 'r' && sh.length === 6) || (sh[0] === 'c' && sh.length === 5), 'צורה לא מוכרת: ' + q.id);
        assert.ok(/^#[0-9A-F]{6}$/i.test(sh[sh.length - 1]), 'צבע: ' + q.id);
        sh.slice(1, -1).forEach((v) => assert.ok(typeof v === 'number' && v >= 0 && v <= 30, 'מידה: ' + q.id));
      }
      assert.ok(!q.a.some((a) => q.img.alt.includes(a)), 'תיאור הציור מגלה את התשובה: ' + q.id);
    }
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

t('חבילות שאלות: כל חבילה מגישה רק את הנושאים שלה, וחבילה קטנה מדי מושלמת מהתערובת בלי חזרות', () => {
  assert.deepStrictEqual(E.PACK_KEYS, ['all', 'hag', 'party', 'il', 'life', 'hanuka', 'purim', 'pesach']);
  for (const pack of ['hag', 'party', 'il', 'life', 'hanuka', 'purim', 'pesach']) {
    const size = BANK.filter((q) => E.inPack(q, pack)).length;
    assert.ok(size >= (['hanuka', 'purim', 'pesach'].includes(pack) ? 30 : 40), `חבילה ${pack}: רק ${size} שאלות`);
    const got = E.pickQuestions(BANK, { count: 20, level: 'mix', pack, used: [] }, rnd).list;
    assert.strictEqual(got.length, 20);
    assert.ok(got.every((q) => E.inPack(q, pack)), 'שאלה מחוץ לחבילה ' + pack);
    assert.strictEqual(new Set(got.map((q) => q.id)).size, 20);
  }
  BANK.filter((q) => q.t === 'hag').forEach((q) => assert.ok(E.inPack(q, 'hag') && E.inPack(q, 'il')));
  E.PACKS.hag.ids.forEach((id) => assert.ok(BANK.some((q) => q.id === id), 'שאלה שלא קיימת בחבילת החגים: ' + id));
  // 6 שחקנים על טלפון אחד, 10 שאלות לכל אחד, רמה קלה, חבילת חגים: אין מספיק קלות בחבילה, אז משלימים
  const big = E.pickQuestions(BANK, { count: 60, level: 'easy', pack: 'hag', used: [] }, rnd).list;
  assert.strictEqual(big.length, 60);
  assert.strictEqual(new Set(big.map((q) => q.id)).size, 60);
  assert.ok(big.every((q) => q.d === 1));
  assert.ok(big.filter((q) => E.inPack(q, 'hag')).length >= 15);
  // חבילה לא מוכרת או "all": התערובת הרגילה
  assert.strictEqual(E.pickQuestions(BANK, { count: 10, level: 'mix', pack: 'nope', used: [] }, rnd).list.length, 10);
  // שאלה עם ציור עוברת עם הציור שלה
  const f = BANK.find((q) => q.img);
  assert.deepStrictEqual(E.prepare(f, rnd).img, f.img);
  assert.strictEqual(E.prepare(BANK[0], rnd).img, null);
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
