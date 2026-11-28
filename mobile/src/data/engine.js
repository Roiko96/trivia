// מנוע הטריוויה: ניקוד, בחירת שאלות ותארים. אותו קובץ רץ בשרת (חדר חי) ובדפדפן (מצב יחיד).
(function (root, factory) {
  const e = factory();
  if (typeof module === 'object' && module.exports) module.exports = e;
  else root.TRIVIA_ENGINE = e;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const BASE = 600; // תשובה נכונה
  const SPEED = 400; // תוספת מהירות, יורדת עד אפס בסוף הזמן
  const STREAK_FROM = 3; // מהתשובה הנכונה השלישית ברצף
  const STREAK_BONUS = 100;
  const COUNTS = [5, 10, 15, 20];
  const SECS = [10, 15, 20, 30];
  const LEVELS = ['mix', 'hard', 'easy']; // מעורב (עולה בקושי) · קשה (בלי שאלות קלות) · קל (למשפחה)
  // חבילות שאלות לפי אירוע. "all" היא התערובת הרגילה. חבילה מוגדרת לפי נושאים, ואפשר להוסיף לה שאלות בודדות.
  const PACKS = {
    all: null,
    hag: { tags: ['hag', 'pur', 'pes'], ids: ['il21', 'il34', 'il35', 'il54', 'il58', 'il59', 'il70', 'il72', 'il73', 'il74', 'fd15', 'fd23', 'hnk01', 'hnk02', 'hnk03', 'hnk05', 'hnk09', 'hnk12', 'hnk16', 'hnk19'] },
    party: { tags: ['fun', 'log', 'fd', 'mu', 'tv'], ids: [] },
    il: { tags: ['il', 'heb', 'hag'], ids: [] },
    life: { tags: ['life'], ids: [] },
    hanuka: { tags: ['hnk'], ids: ['il21', 'fd15', 'hag02', 'hag06', 'hag07', 'hag17', 'hag18', 'hag25', 'hag30'] },
    purim: { tags: ['pur'], ids: ['il35', 'il70', 'il90', 'hag03', 'hag12', 'hag19', 'hag20', 'hag21', 'hag22', 'hag24', 'hag32'] },
    pesach: { tags: ['pes'], ids: ['il33', 'il34', 'il54', 'il57', 'il69', 'hag01', 'hag08', 'hag09', 'hag10', 'hag11', 'hag28', 'hag29', 'hag34'] },
  };
  const PACK_KEYS = Object.keys(PACKS);
  function inPack(q, pack) { const p = PACKS[pack]; return !p || p.tags.indexOf(q.t) >= 0 || p.ids.indexOf(q.id) >= 0; }

  function scoreFor(ms, durMs) {
    if (!(durMs > 0)) return BASE; // בלי שעון: אין תוספת מהירות
    const f = Math.min(1, Math.max(0, ms / durMs));
    return BASE + Math.round(SPEED * (1 - f));
  }
  function streakBonus(streak) { return streak >= STREAK_FROM ? STREAK_BONUS : 0; }

  function shuffle(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // שאלה מהמאגר (התשובה הנכונה תמיד ראשונה) -> שאלה למסך עם סדר תשובות מעורבב
  // תשובות שהן מספרים (או מספר עם אותה יחידה) מוצגות מהקטן לגדול, כמו שמצפים לראות אותן.
  function numericOrder(a) {
    const parts = a.map((s) => { const m = String(s).match(/\d[\d,]*(\.\d+)?/g); return m && m.length === 1 ? { n: parseFloat(m[0].replace(/,/g, '')), rest: String(s).replace(m[0], '#') } : null; });
    if (parts.some((p) => !p) || parts.some((p) => p.rest !== parts[0].rest)) return null;
    return [0, 1, 2, 3].sort((x, y) => parts[x].n - parts[y].n);
  }
  function prepare(q, rnd) {
    const order = numericOrder(q.a) || shuffle([0, 1, 2, 3], rnd);
    return { id: q.id, text: q.q, opts: order.map((i) => q.a[i]), correct: order.indexOf(0), order, x: q.x || '', t: q.t, d: q.d, img: q.img || null };
  }

  // בוחר שאלות למשחק: בלי חזרות, עולה בקושי, ובלי אותו נושא פעמיים ברצף.
  // מגרסה 8 התערובת קשה יותר: שאלה קלה אחת לחימום, אמצע בינוני, וסוף קשה.
  function pickQuestions(bank, opt, rnd) {
    const count = opt.count;
    const usedSet = new Set(opt.used || []);
    const base = opt.level === 'easy' ? bank.filter((q) => q.d === 1) : opt.level === 'hard' ? bank.filter((q) => q.d >= 2) : bank;
    const pool = opt.pack && PACKS[opt.pack] ? base.filter((q) => inPack(q, opt.pack)) : base;
    let fresh = pool.filter((q) => !usedSet.has(q.id));
    let reset = false;
    if (fresh.length < count) { fresh = pool.slice(); reset = true; }
    // חבילה קטנה מהמשחק (למשל הרבה שחקנים על טלפון אחד): משלימים מהתערובת הכללית, כדי שלא יחסרו שאלות
    if (fresh.length < count) {
      const have = new Set(fresh.map((q) => q.id));
      const rest = shuffle(base.filter((q) => !have.has(q.id)), rnd);
      fresh = fresh.concat(rest.slice(0, count - fresh.length));
    }
    const cap = Math.max(2, Math.ceil(count / 4));
    const perTag = {};
    const out = [];
    let lastTag = null;
    for (let i = 0; i < count && fresh.length; i++) {
      const pos = count > 1 ? i / (count - 1) : 0;
      let pref;
      if (opt.level === 'easy') pref = [1];
      else if (opt.level === 'hard') pref = rnd(4) ? [3, 2] : [2, 3]; // קשה: בערך שלוש מכל ארבע שאלות הן מהרמה הגבוהה
      else if (i === 0) pref = [1, 2, 3]; // מעורב: שאלת חימום אחת, ואז עולים מהר
      else if (pos < 0.35) pref = rnd(3) ? [2, 1, 3] : [1, 2, 3];
      else if (pos < 0.7) pref = rnd(3) ? [2, 3, 1] : [3, 2, 1];
      else pref = rnd(4) ? [3, 2, 1] : [2, 3, 1];
      let chosen = null;
      for (const strict of [2, 1, 0]) { // 2: קושי, נושא ותקרה · 1: קושי ונושא · 0: כל מה שנשאר
        for (const d of pref) {
          const c = fresh.filter((q) => q.d === d && (strict < 1 || q.t !== lastTag) && (strict < 2 || (perTag[q.t] || 0) < cap));
          if (c.length) { chosen = c[rnd(c.length)]; break; }
        }
        if (chosen) break;
      }
      if (!chosen) chosen = fresh[rnd(fresh.length)];
      out.push(chosen);
      fresh.splice(fresh.indexOf(chosen), 1);
      perTag[chosen.t] = (perTag[chosen.t] || 0) + 1;
      lastTag = chosen.t;
    }
    return { list: out, reset };
  }

  // דירוג קושי לפי תשובות אמיתיות. stats: { id: { n, ok } } מהשרת. שאלה שנענתה לפחות min פעמים מקבלת קושי מדוד:
  // 80% ומעלה ענו נכון -> קלה (1), 50% עד 80% -> בינונית (2), פחות מ-50% -> קשה (3). זזים לכל היותר רמה אחת מהדירוג הכתוב,
  // כדי שמדידה חריגה לא תהפוך שאלה. מחזיר מאגר חדש (השאלות שלא השתנו נשארות אותו אובייקט) וכמה שאלות זזו.
  function calibrate(bank, stats, min) {
    let changed = 0;
    const out = bank.map((q) => {
      const s = stats && stats[q.id];
      if (!s || !(s.n >= min) || !(s.ok >= 0) || s.ok > s.n) return q;
      const rate = s.ok / s.n;
      const m = rate >= 0.8 ? 1 : rate >= 0.5 ? 2 : 3;
      const d = Math.max(q.d - 1, Math.min(q.d + 1, m));
      if (d === q.d) return q;
      changed++;
      return Object.assign({}, q, { d });
    });
    return { bank: out, changed };
  }

  // מעדכן את הנתונים של שחקן אחרי שאלה. ans: { c, ms } או null אם לא ענה. מחזיר מה קרה.
  function applyAnswer(p, ans, correct, durMs) {
    if (!ans) { p.miss = (p.miss || 0) + 1; p.streak = 0; return { c: null, ok: false, gain: 0, bonus: 0, streak: 0 }; }
    if (ans.c !== correct) { p.wrong = (p.wrong || 0) + 1; p.streak = 0; return { c: ans.c, ok: false, gain: 0, bonus: 0, streak: 0, ms: ans.ms }; }
    p.streak = (p.streak || 0) + 1;
    p.best = Math.max(p.best || 0, p.streak);
    p.ok = (p.ok || 0) + 1;
    p.tsum = (p.tsum || 0) + ans.ms;
    const bonus = streakBonus(p.streak);
    const gain = scoreFor(ans.ms, durMs) + bonus;
    p.score = (p.score || 0) + gain;
    return { c: ans.c, ok: true, gain, bonus, streak: p.streak, ms: ans.ms };
  }

  function resetStats(p) { p.score = 0; p.streak = 0; p.best = 0; p.ok = 0; p.wrong = 0; p.miss = 0; p.tsum = 0; }

  function ranked(players) {
    return players.slice().sort((a, b) => (b.score || 0) - (a.score || 0) || (b.ok || 0) - (a.ok || 0) || (a.tsum || 0) - (b.tsum || 0));
  }

  // תארים לסוף המשחק. כל שחקן מקבל לכל היותר תואר אחד. perPlayer: כמה שאלות היו לכל שחקן.
  function titles(players, perPlayer) {
    const out = [];
    const taken = new Set();
    const give = (p, key, emoji, label, text) => { if (p && !taken.has(p.id)) { taken.add(p.id); out.push({ id: p.id, key, emoji, label, text }); } };
    const avg = (p) => (p.ok ? p.tsum / p.ok : Infinity);
    const top = (list, val) => list.slice().sort((a, b) => val(b) - val(a))[0];
    const perfect = players.filter((p) => perPlayer > 0 && p.ok === perPlayer);
    perfect.forEach((p) => give(p, 'perfect', '💯', 'בלי טעות אחת', `${perPlayer} מתוך ${perPlayer}`));
    const minOk = Math.max(2, Math.ceil(perPlayer / 3));
    const quick = players.filter((p) => (p.ok || 0) >= minOk && !taken.has(p.id));
    if (quick.length && players.length > 1) {
      const p = quick.slice().sort((a, b) => avg(a) - avg(b))[0];
      give(p, 'fast', '⚡', 'אצבע מהירה', `${(avg(p) / 1000).toFixed(1)} שניות בממוצע לתשובה נכונה`);
    }
    const st = players.filter((p) => (p.best || 0) >= 3 && !taken.has(p.id));
    if (st.length) { const p = top(st, (x) => x.best); give(p, 'streak', '🔥', 'רצף חם', `${p.best} נכונות ברצף`); }
    const slow = players.filter((p) => (p.ok || 0) >= Math.ceil(perPlayer / 2) && !taken.has(p.id));
    if (slow.length && players.length > 1) { const p = top(slow, (x) => avg(x)); give(p, 'slow', '🐢', 'לאט ובטוח', 'חושבים טוב לפני שלוחצים'); }
    const brave = players.filter((p) => (p.wrong || 0) >= 3 && !taken.has(p.id));
    if (brave.length) { const p = top(brave, (x) => x.wrong); give(p, 'brave', '🎲', 'ניחוש אמיץ', `${p.wrong} ניחושים שלא יצאו`); }
    const away = players.filter((p) => (p.miss || 0) >= 2 && !taken.has(p.id));
    if (away.length) { const p = top(away, (x) => x.miss); give(p, 'away', '☁️', 'בעננים', `${p.miss} שאלות עברו בלי תשובה`); }
    return out;
  }

  return { BASE, SPEED, STREAK_FROM, STREAK_BONUS, COUNTS, SECS, LEVELS, PACKS, PACK_KEYS, inPack, scoreFor, streakBonus, shuffle, numericOrder, prepare, pickQuestions, calibrate, applyAnswer, resetStats, ranked, titles };
});
