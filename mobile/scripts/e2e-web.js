// בדיקת קצה לקצה של האפליקציה בדפדפן אמיתי (גרסת web של אותו קוד), מול שרת המשחק האמיתי,
// כולל משחק משותף של אפליקציה ואתר באותו חדר. כלי פיתוח בלבד, לא נכנס לבנייה.
// הרצה מתוך mobile/:  npx expo export --platform web --output-dir /tmp/trivia-web
//                      PLAYWRIGHT=<path> node scripts/e2e-web.js /tmp/trivia-web [תיקיית צילומים]
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { spawn } = require('child_process');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { BANK } = require('../../public/questions.js');
const E = require('../../public/engine.js');

const DIST = process.argv[2] || '/tmp/trivia-web';
const SHOTS = process.argv[3] || '';
const API = 8931, WEB = 8932;
// גודל המסך לבדיקה ולצילומים. לצילומי חנות: אפל VW=393 VH=852 DPR=3 (1179×2556), גוגל VW=360 VH=640 DPR=3 (1080×1920)
const VW = Number(process.env.VW || 390), VH = Number(process.env.VH || 844), DPR = Number(process.env.DPR || 2), PREFIX = process.env.PREFIX || 'app';
const APP = `http://127.0.0.1:${WEB}`, SITE = `http://127.0.0.1:${API}`;
// כמה שאלות עם ציור חולקות אותו ניסוח, אז המפתח כולל גם את תיאור הציור
const keyOf = (text, alt) => String(text).trim() + (alt ? '|' + alt : '');
const BY_TEXT = new Map(BANK.map((q) => [keyOf(q.q, q.img && q.img.alt), q]));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf' };
let n = 0;
const ok = (m) => { n++; console.log('  V ' + m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer() {
  const data = fs.mkdtempSync('/tmp/trivia-app-e2e-');
  const p = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..', '..'), env: { ...process.env, PORT: String(API), HOST: '127.0.0.1', DATA_DIR: data, LEAD_MS: '900', REVEAL_MS: '2600', JOKE_MS: '400' }, stdio: 'ignore' });
  return p;
}
// מגיש את האפליקציה ומעביר את /api לשרת המשחק, כולל הזרם החי
function startProxy() {
  return http.createServer((req, res) => {
    if (req.url.startsWith('/api/')) {
      const up = http.request({ host: '127.0.0.1', port: API, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      up.on('error', () => { res.writeHead(502); res.end(); });
      res.on('close', () => up.destroy());
      return req.pipe(up);
    }
    let f = path.join(DIST, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  }).listen(WEB, '127.0.0.1');
}

(async () => {
  const srv = startServer();
  const proxy = startProxy();
  for (let i = 0; i < 50; i++) { try { const r = await fetch(SITE + '/api/health'); if (r.ok) break; } catch { /* עוד לא עלה */ } await sleep(100); }
  const browser = await chromium.launch();
  const errors = [];
  const phone = async (label) => {
    const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true, locale: 'he-IL' });
    const pg = await ctx.newPage();
    pg.on('console', (m) => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`); });
    pg.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
    return pg;
  };
  const shot = async (pg, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, name.replace(/^app/, PREFIX) + '.png') }); } };
  const id = (pg, t) => pg.getByTestId(t).first();
  const txt = async (pg, t) => (await id(pg, t).textContent()) || '';
  const srcOf = async (pg) => BY_TEXT.get(keyOf(await txt(pg, 'qtext'), (await pg.getByTestId('qimg').count()) ? await id(pg, 'qimg').getAttribute('aria-label') : ''));
  const rightIndex = async (pg) => { const q = await srcOf(pg); assert.ok(q, 'השאלה מהמאגר'); for (let i = 0; i < 4; i++) if ((await txt(pg, 'opt' + i)).includes(q.a[0])) return i; throw new Error('אין תשובה נכונה על המסך'); };
  const waitOpen = (pg) => pg.waitForFunction(() => { const e = document.querySelector('[data-testid="status"]'); return e && /בוחרים תשובה/.test(e.textContent); }, null, { timeout: 15000 });

  try {
    // ---------- בית ----------
    const a = await phone('אפליקציה-מארח');
    await a.goto(APP);
    await id(a, 'create').waitFor();
    assert.strictEqual(await a.evaluate(() => document.documentElement.dir), 'rtl');
    assert.ok((await a.textContent('body')).includes('טריוויה - אונליין'));
    await id(a, 'daily0').waitFor({ timeout: 8000 }).catch(() => {}); // שאלת היום מגיעה מהשרת רגע אחרי שהמסך עולה
    await shot(a, 'app-1-home');
    await id(a, 'create').click();
    await a.waitForFunction(() => /קודם כותבים שם/.test(document.querySelector('[data-testid="note"]').textContent));
    await id(a, 'guide').click();
    await a.getByTestId('guide-step').first().waitFor();
    assert.strictEqual(await a.getByTestId('guide-step').count(), 5);
    await shot(a, 'app-2-guide');
    await id(a, 'guide-close').click();
    await id(a, 'name').fill('רועי');
    await id(a, 'code').fill('zz9z');
    assert.strictEqual(await id(a, 'code').inputValue(), 'ZZZ', 'קוד: רק אותיות, באותיות גדולות');
    await id(a, 'join').click();
    await a.waitForFunction(() => /ארבע אותיות/.test(document.querySelector('[data-testid="note"]').textContent));
    await id(a, 'code').fill('QQQQ');
    await id(a, 'join').click();
    await a.waitForFunction(() => /לא נמצא/.test(document.querySelector('[data-testid="note"]').textContent));
    // שאלת היום: עונים פעם אחת, רואים הסבר, והתשובה נשמרת גם אחרי סגירה ופתיחה
    await id(a, 'daily0').waitFor();
    assert.ok(BY_TEXT.has(keyOf(await txt(a, 'daily-q'))), 'שאלת היום מהמאגר');
    await id(a, 'daily0').scrollIntoViewIfNeeded();
    assert.strictEqual(await a.getByTestId('promo-tod').count(), 0, 'אין באפליקציה קישור למשחק אחר');
    await shot(a, 'app-12-daily');
    await id(a, 'daily0').click();
    await id(a, 'daily-right').waitFor();
    assert.strictEqual(await a.getByTestId('daily0').count(), 0);
    assert.ok((await txt(a, 'daily-x')).length > 8);
    // התשובה נספרת בשרת בלי פרטים, והשיא האישי נשמר על הטלפון
    await a.waitForFunction(() => fetch('/api/daily', { cache: 'no-store' }).then((r) => r.json()).then((d) => d.n === 1));
    const rec = await a.evaluate(() => JSON.parse(localStorage.getItem('trivia.daily.v1')));
    assert.ok(rec.best === rec.streak && rec.total === (rec.ok ? 1 : 0), 'שיאים אישיים: ' + JSON.stringify(rec));
    assert.strictEqual(await a.getByTestId('daily-rec').count(), rec.ok ? 1 : 0);
    assert.strictEqual(await a.getByTestId('daily-stat').count(), 0, 'אחוז העונים מוצג רק מחמישה עונים');
    await a.reload();
    await id(a, 'daily-right').waitFor();
    await id(a, 'name').fill('רועי');
    ok('בית: מימין לשמאל, שם חובה, הוראות, קוד חדר נבדק, חדר שלא קיים, ושאלת היום שנשמרת ליום');

    // ---------- חדר: אפליקציה + אתר + אפליקציה ----------
    await id(a, 'code').fill('');
    await id(a, 'create').click();
    await id(a, 'room-code').waitFor();
    await id(a, 'start').waitFor();
    const code = (await txt(a, 'room-code')).trim();
    assert.ok(/^[A-Z]{4}$/.test(code), 'קוד של ארבע אותיות: ' + code);
    const w = await phone('אתר');
    await w.goto(`${SITE}/${code}`);
    await w.fill('#name', 'נועה');
    await w.click('[data-act="join-invite"]');
    await w.waitForSelector('.codecard');
    const b = await phone('אפליקציה-שחקן');
    await b.goto(APP);
    await id(b, 'name').fill('דן');
    await id(b, 'code').fill(code.toLowerCase());
    await id(b, 'join').click();
    await b.waitForFunction(() => /מחכים ש/.test(document.body.textContent));
    await a.waitForFunction(() => document.querySelectorAll('[data-testid="lobby-player"]').length === 3);
    assert.ok((await a.textContent('body')).includes('3 מתוך 12'));
    await id(a, 'set-count-5').click();
    await id(a, 'set-secs-10').click();
    await b.waitForFunction(() => /5 שאלות · 10 שניות/.test(document.body.textContent));
    await w.waitForFunction(() => /5 שאלות · 10 שניות/.test(document.body.textContent));
    await id(a, 'set-pack-hag').click();
    await b.waitForFunction(() => /חגים ומסורת/.test(document.querySelector('[data-testid="wait-hint"]')?.textContent || ''));
    await w.waitForFunction(() => /חגים ומסורת/.test(document.body.textContent));
    await id(a, 'set-pack-all').click();
    await b.waitForFunction(() => !/חגים ומסורת/.test(document.querySelector('[data-testid="wait-hint"]')?.textContent || ''));
    // קוד QR: מצויר משמאל לימין גם כשהאפליקציה מימין לשמאל (אחרת הוא לא נסרק)
    await id(a, 'room-code').scrollIntoViewIfNeeded();
    await id(a, 'qr-open').click();
    await id(a, 'qr').waitFor();
    await a.waitForTimeout(450);
    const qr = await a.evaluate(() => { const q = document.querySelector('[data-testid="qr"]').getBoundingClientRect(); const f = document.querySelector('[data-testid="qr-first"]').getBoundingClientRect(); const rows = document.querySelector('[data-testid="qr"]').children.length; return { left: f.left - q.left, top: f.top - q.top, w: q.width, cell: f.height, rows, bg: getComputedStyle(document.querySelector('[data-testid="qr-first"]')).backgroundColor }; });
    assert.ok(Math.abs(qr.left - 12) < 1.5 && Math.abs(qr.top - 12) < 1.5, 'המשבצת הראשונה של הקוד בפינה השמאלית העליונה: ' + JSON.stringify(qr));
    assert.ok(qr.rows >= 21 && qr.cell >= 5 && /0, 0, 0/.test(qr.bg), 'קוד QR בגודל קריא: ' + JSON.stringify(qr));
    await shot(a, 'app-13-qr');
    await a.getByText('סגירה').last().click();
    await a.waitForTimeout(350);
    await id(a, 'room-code').scrollIntoViewIfNeeded();
    await shot(a, 'app-3-lobby');
    // החלפת דמות
    const before = await a.getByTestId('lobby-player').first().textContent();
    await id(a, 'avatar').click();
    await id(a, 'av30').waitFor();
    await shot(a, 'app-4-avatars');
    const free = await a.evaluate(() => [...document.querySelectorAll('[data-testid^="av"]')].filter((e) => /^av\d+$/.test(e.dataset.testid) && e.getAttribute('aria-disabled') !== 'true' && e.getAttribute('aria-selected') !== 'true').map((e) => e.dataset.testid)[20]);
    assert.ok(free, 'יש דמות פנויה');
    await id(a, free).click();
    await a.waitForFunction((t) => document.querySelector('[data-testid="lobby-player"]').textContent !== t, before);
    // רשימת שחקנים: דיווח, ורק המארח מסיר
    await id(b, 'players').click();
    await id(b, 'report').waitFor();
    assert.strictEqual(await b.getByTestId('kick').count(), 0, 'שחקן רגיל לא רואה "הסרה"');
    await id(b, 'report').click();
    await b.waitForFunction(() => { const t = document.querySelector('[data-testid="toast"]'); return t && /הדיווח התקבל/.test(t.textContent); });
    // חסימה: כל שחקן מסתיר אצלו שחקן אחר, וזה לא משפיע על אף אחד אחר
    await id(b, 'players').click();
    await id(b, 'block').waitFor();
    assert.strictEqual(await b.getByTestId('block').count(), 2);
    await id(b, 'block').click();
    await b.waitForFunction(() => Array.from(document.querySelectorAll('[data-testid="lobby-player"]')).some((x) => /שחקן חסום/.test(x.textContent)));
    assert.ok(!(await a.textContent('body')).includes('שחקן חסום'), 'אצל המארח אף אחד לא מוסתר');
    await shot(b, 'app-16-blocked');
    await b.reload(); // האפליקציה נסגרה ונפתחה: חוזרים לחדר, והחסימה נשמרה
    await id(b, 'room-resume').click();
    await b.waitForFunction(() => Array.from(document.querySelectorAll('[data-testid="lobby-player"]')).some((x) => /שחקן חסום/.test(x.textContent)), null, { timeout: 15000 });
    await id(b, 'players').click();
    await b.getByText('ביטול חסימה').first().click();
    await b.waitForFunction(() => !document.body.textContent.includes('שחקן חסום'));
    await id(a, 'players').click();
    await id(a, 'kick').waitFor();
    assert.strictEqual(await a.getByTestId('kick').count(), 2);
    await a.keyboard.press('Escape').catch(() => {});
    await a.getByText('סגירה').first().click();
    ok('חדר: נפתח מהאפליקציה, מצטרפים מהאתר ומאפליקציה שנייה, הגדרות ודמות מתעדכנות אצל כולם, דיווח, חסימה והסרה');

    // ---------- משחק חי של 5 שאלות ----------
    await sleep(400);
    await id(a, 'start').click();
    for (let i = 0; i < 5; i++) {
      await a.waitForFunction((k) => document.body.textContent.includes(`שאלה ${k} מתוך 5`) && document.querySelector('[data-testid="qtext"]'), i + 1, { timeout: 15000 });
      const qa = await txt(a, 'qtext');
      // לצילומי חנות: רק שאלות בלי שמות של מותגים, תוכניות או אמנים. אחרת עוצרים ומנסים שוב
      if (process.env.NEUTRAL && (i === 0 || i === 2) && !['sci', 'geo', 'an', 'num', 'heb', 'life', 'log', 'hag', 'hnk', 'pur', 'pes'].includes((await srcOf(a)).t)) { console.log('שאלה לא מתאימה לצילום, מנסים שוב'); process.exitCode = 3; throw new Error('retry'); }
      await b.waitForFunction((t) => { const e = document.querySelector('[data-testid="qtext"]'); return e && e.textContent === t; }, qa, { timeout: 15000 });
      await w.waitForFunction((t) => { const e = document.querySelector('.qtext'); return e && e.textContent === t; }, qa, { timeout: 15000 });
      if (i === 0) { // בזמן הקריאה אי אפשר לענות
        assert.ok(/קוראים את השאלה/.test(await txt(a, 'status')));
        await id(a, 'opt0').click({ force: true }).catch(() => {});
        assert.ok(!/ננעלה/.test(await txt(a, 'status')));
      }
      await waitOpen(a);
      if (i === 0) await shot(a, 'app-5-question');
      const r = await rightIndex(a);
      await id(a, 'opt' + r).click();
      await a.waitForFunction(() => /ננעלה/.test(document.querySelector('[data-testid="status"]')?.textContent || '') || document.querySelector('[data-testid="banner"]'));
      // האתר עונה לא נכון, והאפליקציה השנייה עונה נכון רק בשאלות זוגיות ובשאר לא עונה
      await w.waitForFunction(() => !document.querySelector('.opts.wait'));
      const wrong = (r + 1) % 4;
      const wi = await w.evaluate((t) => [...document.querySelectorAll('.opt .txt')].findIndex((e) => e.textContent === t), await id(a, 'opt' + wrong).textContent().then((s) => s.slice(1)).catch(() => ''));
      await w.click(`[data-act="answer"][data-v="${wi >= 0 ? wi : 0}"]`).catch(() => {});
      if (i % 2 === 0) { await waitOpen(b).catch(() => {}); const rb = await rightIndex(b).catch(() => -1); if (rb >= 0) await id(b, 'opt' + rb).click().catch(() => {}); }
      await id(a, 'banner').waitFor({ timeout: 20000 });
      assert.ok(/\+\d/.test(await txt(a, 'banner')), 'המארח ענה נכון וקיבל נקודות');
      assert.strictEqual(await a.getByTestId('opt-right').count(), 1);
      assert.ok((await a.getByTestId('board-row').count()) === 3, 'טבלה של שלושה');
      if (i === 0) { await shot(a, 'app-6-reveal'); await id(a, 'rx-fire').click(); await w.waitForSelector('.floater'); await id(a, 'flag').click(); await a.waitForFunction(() => /נבדוק את השאלה/.test(document.body.textContent)); }
      if (i === 2) { assert.ok(await a.getByTestId('joke').count() === 1, 'הפסקת בדיחה אחרי השאלה השלישית'); assert.ok(/בונוס 100/.test(await txt(a, 'banner')), 'בונוס רצף מהתשובה השלישית'); await id(a, 'joke').scrollIntoViewIfNeeded(); await shot(a, 'app-7-joke'); }
      if (i === 1) { // רענון באמצע משחק מחזיר לאותו חדר
        await b.reload();
        await id(b, 'room-resume').waitFor();
        await id(b, 'room-resume').click();
        await b.waitForFunction(() => /שאלה \d מתוך 5/.test(document.body.textContent), null, { timeout: 15000 });
      }
      if (i === 3) await id(a, 'next').click(); // המארח יכול לדלג קדימה
    }
    await id(a, 'end-title').waitFor({ timeout: 20000 });
    assert.ok((await txt(a, 'end-title')).includes('רועי במקום הראשון'));
    assert.strictEqual(await a.getByTestId('final-row').count(), 3);
    assert.ok((await a.getByTestId('title-row').count()) >= 1, 'תארים');
    await w.waitForSelector('.winner');
    assert.ok((await w.textContent('.winner')).includes('רועי'));
    await id(b, 'end-title').waitFor();
    assert.strictEqual(await b.getByTestId('again').count(), 0, 'רק המארח פותח משחק נוסף');
    await shot(a, 'app-8-end');
    ok('משחק חי של 5 שאלות, אפליקציה ואתר באותו חדר: נעילה בזמן קריאה, ניקוד, רצף, בדיחה, תגובות, דיווח על שאלה, רענון, טבלה ותארים');

    // ---------- יציאה, הסרה וחדר שנסגר ----------
    await id(a, 'lobby').click();
    await id(a, 'start').waitFor();
    await id(a, 'players').click();
    await a.getByTestId('kick').last().waitFor();
    await a.getByLabel('הסרה של דן מהחדר').click();
    await b.waitForFunction(() => /הוסרת מהחדר|המקום שלך/.test(document.querySelector('[data-testid="note"]')?.textContent || ''), null, { timeout: 10000 });
    // אחרי הסרה החדר ננעל: מי שהוסר לא חוזר, והמארח יכול לפתוח את הנעילה ולנעול שוב
    await id(a, 'locknote').waitFor();
    await shot(a, 'app-15-locked');
    await id(b, 'code').fill(code);
    await id(b, 'join').click();
    await b.waitForFunction(() => /החדר נעול/.test(document.querySelector('[data-testid="note"]')?.textContent || ''), null, { timeout: 10000 });
    await id(a, 'unlock').click();
    await id(a, 'locknote').waitFor({ state: 'detached' });
    await id(a, 'players').click();
    await id(a, 'lock').click();
    await id(a, 'locknote').waitFor();
    await a.waitForFunction(() => /החדר ננעל/.test(document.querySelector('[data-testid="toast"]')?.textContent || ''));
    await id(a, 'leave').click();
    await id(a, 'leave-yes').waitFor();
    await id(a, 'leave-no').click();
    await sleep(350);
    await id(a, 'leave').click();
    await id(a, 'leave-yes').click();
    await id(a, 'create').waitFor();
    assert.strictEqual(await a.getByTestId('room-resume').count(), 0);
    ok('המארח מסיר שחקן והוא מקבל הודעה בבית, החדר ננעל ונפתח, ויציאה מהחדר שואלת קודם');

    // ---------- משחק יחיד ----------
    await id(a, 'solo').click();
    await id(a, 'solo-start').waitFor();
    assert.strictEqual(await id(a, 'sn0').inputValue(), 'רועי');
    await id(a, 'set-count-5').click();
    await id(a, 'set-secs-0').click();
    await shot(a, 'app-9-solo-setup');
    await id(a, 'solo-start').click();
    for (let i = 0; i < 5; i++) {
      await a.waitForFunction((k) => document.body.textContent.includes(`שאלה ${k} מתוך 5`) && document.querySelector('[data-testid="qtext"]'), i + 1);
      if (i === 1) { // האפליקציה נסגרת באמצע השאלה השנייה: במסך הבית מחכה כפתור המשך, והמשחק חוזר לאותה שאלה עם אותו ניקוד
        const cutQ = await txt(a, 'qtext');
        await a.reload();
        await id(a, 'solo-resume').waitFor();
        assert.ok(/שאלה 2 מתוך 5/.test(await txt(a, 'solo-resume-info')));
        await shot(a, 'app-17-resume');
        await id(a, 'solo-resume').click();
        await id(a, 'qtext').waitFor();
        assert.strictEqual(await txt(a, 'qtext'), cutQ, 'אותה שאלה אחרי המשך');
      }
      assert.strictEqual(await a.getByTestId('tnum').count(), 0, 'בלי שעון');
      const r = await rightIndex(a);
      await id(a, 'opt' + (i === 4 ? (r + 1) % 4 : r)).click();
      await id(a, 'banner').waitFor();
      assert.strictEqual(await a.getByTestId('board-row').count(), 0);
      await id(a, 'next').click();
    }
    await id(a, 'end-title').waitFor();
    assert.ok(/2,600 נקודות/.test(await txt(a, 'end-title')), 'ניקוד: ' + await txt(a, 'end-title'));
    assert.ok((await a.textContent('body')).includes('שיא אישי חדש'));
    await shot(a, 'app-10-solo-end');
    await id(a, 'end-exit').click();
    await id(a, 'solo-start').waitFor();
    // שני שחקנים על טלפון אחד, עם שעון
    await id(a, 'solo-add').click();
    await id(a, 'solo-start').click();
    await a.waitForFunction(() => /חסר שם לשחקן 2/.test(document.querySelector('[data-testid="solo-note"]').textContent));
    await id(a, 'sn1').fill('מיכל');
    await id(a, 'set-secs-10').click();
    await id(a, 'solo-start').click();
    await id(a, 'ready').waitFor();
    assert.ok((await a.textContent('body')).includes('התור של רועי'));
    await shot(a, 'app-11-pass');
    await id(a, 'ready').click();
    await waitOpen(a);
    await id(a, 'opt' + await rightIndex(a)).click();
    await id(a, 'banner').waitFor();
    await id(a, 'next').click();
    await id(a, 'ready').waitFor();
    assert.ok((await a.textContent('body')).includes('התור של מיכל'));
    await id(a, 'ready').click();
    await id(a, 'tnum').waitFor();
    await id(a, 'banner').waitFor({ timeout: 16000 }); // לא עונים: השעון חושף
    assert.ok(/הזמן נגמר|השעון ניצח|חשבנו יותר מדי/.test(await txt(a, 'banner')));
    await id(a, 'leave').click();
    await id(a, 'leave-yes').click();
    await id(a, 'create').waitFor();
    ok('משחק יחיד: בלי שעון, ניקוד ושיא אישי, שני שחקנים בהעברת טלפון, והשעון חושף כשלא עונים');

    // ---------- שאלות עם ציור, חבילת חגים והשתקה ----------
    // מסמנים את כל השאלות בלי ציור כ"כבר נשאלו", כך שמשחק יחיד יגיש רק דגלים
    await a.evaluate((ids) => { const k = 'trivia.solo.v1'; const j = JSON.parse(localStorage.getItem(k) || '{}'); j.seen = ids; localStorage.setItem(k, JSON.stringify(j)); }, BANK.filter((q) => !q.img).map((q) => q.id));
    await a.reload();
    await id(a, 'solo').click();
    await id(a, 'solo-del-1').click().catch(() => {});
    await id(a, 'set-count-5').click();
    await id(a, 'set-secs-0').click();
    await id(a, 'solo-start').click();
    for (let i = 0; i < 5; i++) {
      await a.waitForFunction((k) => document.body.textContent.includes(`שאלה ${k} מתוך 5`) && document.querySelector('[data-testid="qimg"]') && document.querySelector('[data-testid="qtext"]'), i + 1);
      const src = await srcOf(a);
      assert.ok(src && src.img, 'שאלת דגל מהמאגר');
      // כל צורה בדגל יושבת בדיוק במקום שלה, משמאל לימין, גם באפליקציה שכתובה מימין לשמאל
      const geo = await a.evaluate(() => { const c = document.querySelector('[data-testid="qimg"]').getBoundingClientRect(); return { w: c.width, h: c.height, shapes: [...document.querySelectorAll('[data-testid^="qimg-s"]')].map((e) => { const r = e.getBoundingClientRect(); return [r.left - c.left, r.top - c.top, r.width, r.height, getComputedStyle(e).backgroundColor]; }) }; });
      const u = (geo.w - 2) / src.img.w; // פיקסל אחד של מסגרת מכל צד
      assert.strictEqual(geo.shapes.length, src.img.s.length);
      src.img.s.forEach((x, k) => {
        const [l, t, ww, hh, bg] = geo.shapes[k];
        const want = x[0] === 'c' ? [(x[1] - x[3]) * u, (x[2] - x[3]) * u, 2 * x[3] * u, 2 * x[3] * u] : [x[1] * u, x[2] * u, x[3] * u, x[4] * u];
        [l - 1, t - 1, ww, hh].forEach((v, m) => assert.ok(Math.abs(v - want[m]) < 1.6, `${src.id}: צורה ${k} לא במקום (${[l, t, ww, hh].map((n) => n.toFixed(1))} מול ${want.map((n) => n.toFixed(1))})`));
        const hex = x[x.length - 1]; const rgb = [1, 3, 5].map((p) => parseInt(hex.slice(p, p + 2), 16)).join(', ');
        assert.ok(bg.includes(rgb), `${src.id}: צבע צורה ${k}`);
      });
      if (i === 0) { await shot(a, 'app-14-flag'); await id(a, 'mute').click(); assert.ok(/מושתקים/.test(await id(a, 'mute').getAttribute('aria-label'))); await id(a, 'mute').click(); assert.ok(/פועלים/.test(await id(a, 'mute').getAttribute('aria-label'))); }
      await id(a, 'opt' + await rightIndex(a)).click();
      await id(a, 'banner').waitFor();
      assert.ok(/\+\d/.test(await txt(a, 'banner')));
      assert.strictEqual(await a.getByTestId('qimg').count(), 1, 'הדגל נשאר במסך התשובה');
      await id(a, 'next').click();
    }
    await id(a, 'end-title').waitFor();
    await a.evaluate(() => { const k = 'trivia.solo.v1'; const j = JSON.parse(localStorage.getItem(k) || '{}'); j.seen = []; localStorage.setItem(k, JSON.stringify(j)); });
    await a.reload();
    await id(a, 'solo').click();
    await id(a, 'set-pack-hag').click();
    await id(a, 'solo-start').click();
    for (let i = 0; i < 5; i++) {
      await a.waitForFunction((k) => document.body.textContent.includes(`שאלה ${k} מתוך 5`) && document.querySelector('[data-testid="qtext"]'), i + 1);
      const src = await srcOf(a);
      assert.ok(src && E.inPack(src, 'hag'), 'שאלה מחוץ לחבילת החגים: ' + await txt(a, 'qtext'));
      await id(a, 'opt' + await rightIndex(a)).click();
      await id(a, 'banner').waitFor();
      await id(a, 'next').click();
    }
    await id(a, 'end-title').waitFor();
    await id(a, 'end-exit').click();
    await id(a, 'set-pack-all').click();
    await id(a, 'back').click();
    await id(a, 'create').waitFor();
    ok('שאלות עם ציור של דגל (כל צורה במקומה), חבילת חגים במשחק יחיד, וכפתור השתקה');

    // ---------- בלי אינטרנט ----------
    await a.context().setOffline(true);
    await id(a, 'create').click();
    await a.waitForFunction(() => /אין חיבור לשרת/.test(document.querySelector('[data-testid="note"]').textContent), null, { timeout: 15000 });
    await id(a, 'solo').click();
    await id(a, 'set-secs-0').click();
    await id(a, 'solo-start').click();
    await id(a, 'qtext').waitFor();
    await id(a, 'opt0').click();
    await id(a, 'banner').waitFor();
    await a.context().setOffline(false);
    ok('בלי אינטרנט: פתיחת חדר מציגה הודעה ברורה, ומשחק יחיד עובד');

    // הסרגל התחתון צף: התוכן נגלל מתחתיו, והפריט האחרון נעצר מעליו
    const g = await phone('glass');
    await g.goto(APP); await id(g, 'name').waitFor(); await id(g, 'name').fill('זכוכית');
    await id(g, 'solo').click(); await id(g, 'dock').waitFor(); await g.waitForTimeout(500);
    const dk = await g.evaluate(() => {
      const d = document.querySelector('[data-testid="dock"]').getBoundingClientRect();
      const sc = [...document.querySelectorAll('div')].filter((e) => e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible').sort((x, y) => y.clientHeight - x.clientHeight)[0];
      if (!sc) return null;
      sc.scrollTop = sc.scrollHeight;
      const last = Math.max(...[...sc.querySelectorAll('[data-testid]')].map((e) => e.getBoundingClientRect().bottom));
      const b = document.querySelector('[data-testid="solo-start"]').getBoundingClientRect();
      return { top: d.top, bottom: d.bottom, box: sc.getBoundingClientRect().bottom, last, vh: window.innerHeight, btnH: b.height, inside: b.top >= d.top && b.bottom <= d.bottom };
    });
    assert.ok(dk && dk.box > dk.top + 20, 'התוכן הנגלל נמשך מתחת לסרגל');
    assert.ok(dk.last <= dk.top + 1, 'הפריט האחרון נגלל אל מעל הסרגל');
    assert.ok(dk.bottom <= dk.vh && dk.inside && dk.btnH >= 44, 'הסרגל כולו במסך, והכפתור שבו בגודל נגיעה');
    await shot(g, 'app-glass-dock');
    await id(g, 'solo-start').click(); await id(g, 'opt0').waitFor();
    ok('סרגל תחתון צף: התוכן עובר מתחתיו, הפריט האחרון נעצר מעליו, והכפתור שבו עובד');
    await g.context().close();

    // בדפדפן קובצי הצליל נטענים מהרשת, ולכן במצב טיסה הם לא נטענים. באפליקציה עצמה הם ארוזים בפנים.
    const real = errors.filter((e) => !/Failed to load resource|net::ERR_INTERNET_DISCONNECTED|ERR_FAILED|no supported source was found/.test(e));
    assert.deepStrictEqual(real, [], 'שגיאות בקונסול');
    ok('אין שגיאות בקונסול');
    console.log(`app e2e: ${n} בדיקות עברו`);
  } catch (e) {
    console.error('X נכשל: ' + (e && e.stack || e));
    if (errors.length) console.error('קונסול:\n' + errors.join('\n'));
    process.exitCode = 1;
  } finally {
    await browser.close();
    proxy.close();
    srv.kill();
  }
})();
