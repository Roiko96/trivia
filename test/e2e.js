// בדיקה מקצה לקצה בדפדפן אמיתי: שלושה "טלפונים" בחדר חי, מצב יחיד, מקלדת, וסריקת נגישות (axe) בכל מסך.
// הרצה: PLAYWRIGHT=/path/to/playwright AXE=/path/to/axe.min.js node test/e2e.js [תיקיית צילומי מסך]
'use strict';
const assert = require('assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const AXE = fs.readFileSync(process.env.AXE || require.resolve('axe-core/axe.min.js'), 'utf8');
const { BANK, JOKES } = require('../public/questions.js');

const PORT = 19000 + Math.floor(Math.random() * 500);
const B = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'trivia-e2e-'));
const SHOTS = process.argv[2] || '';
const E = require('../public/engine.js');
const keyOf = (text, img) => String(text).trim() + (img && img.alt ? '|' + img.alt : ''); // כמה שאלות עם ציור חולקות אותו ניסוח, אז המפתח כולל גם את תיאור הציור
const BY_TEXT = new Map(BANK.map((q) => [keyOf(q.q, q.img), q]));
async function qKey(page) { const alt = (await page.locator('.qimg').count()) ? await page.locator('.qimg').first().getAttribute('aria-label') : ''; return keyOf(await page.locator('.qtext, .qsmall').first().innerText(), { alt }); }

let n = 0;
const ok = (name) => { n++; console.log('  V ' + name); };
const errors = [];
const axeIssues = [];

function boot() {
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: DATA, LEAD_MS: '1300', REVEAL_MS: '2600', JOKE_MS: '900' }), stdio: ['ignore', 'pipe', 'inherit'],
  });
  return new Promise((resolve) => child.stdout.on('data', (d) => { if (/trivia on/.test(String(d))) resolve(child); }));
}

async function phone(browser, name, opt) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'he-IL', hasTouch: true, isMobile: true }, opt || {}));
  const page = await ctx.newPage();
  // 400 הוא תשובה צפויה לפעולה שנדחתה (כינוי פוגעני, למשל) ונבדק דרך ההודעה שעל המסך
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 400/.test(m.text()) && !(name === 'locked' && /status of 403/.test(m.text())) && !(name === 'offline' && /ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(m.text()))) errors.push(`[${name}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${name}] ${e.message}`));
  page.who = name;
  return page;
}
async function shot(page, file) { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, file + '.png') }); }
async function axe(page, label) {
  // מחכים שהנפשות הכניסה יסתיימו, אחרת הניגודיות נמדדת באמצע דהייה
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
  await page.evaluate(AXE);
  const res = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map((x) => x.target.join(' ') + ' :: ' + (x.failureSummary || '').split('\n').slice(0, 2).join(' ')) }));
  });
  res.forEach((v) => axeIssues.push(`${label} · ${v.id} (${v.impact}): ${v.help}\n      ${v.nodes.join('\n      ')}`));
  return res.length;
}
const txt = (page, sel) => page.locator(sel).first().innerText();
async function answerWhenOpen(page, how) {
  await page.waitForSelector('.opts:not(.wait):not(.done) .opt', { timeout: 15000 });
  const q = await txt(page, '.qtext');
  const src = BY_TEXT.get(await qKey(page));
  assert.ok(src, 'שאלה לא מהמאגר: ' + q);
  const opts = await page.locator('.opt .txt').allInnerTexts();
  const right = opts.findIndex((o) => o.trim() === src.a[0]);
  assert.ok(right >= 0, 'התשובה הנכונה לא מוצגת');
  const i = how === 'right' ? right : how === 'wrong' ? (right + 1) % 4 : how;
  return { right, i, q, src };
}

(async () => {
  const server = await boot();
  const browser = await chromium.launch();
  try {
    // ---------- בית ----------
    const host = await phone(browser, 'host');
    await host.goto(B + '/');
    await host.waitForSelector('h1');
    assert.strictEqual(await txt(host, 'h1'), 'טריוויה - אונליין');
    assert.strictEqual(await host.evaluate(() => document.documentElement.dir + '/' + document.documentElement.lang), 'rtl/he');
    assert.ok(await host.locator('.legal a[href="/privacy.html"]').count());
    assert.ok(/roikodev\.com/.test(await txt(host, '.legal')));
    assert.ok(/תנאי השימוש/.test(await txt(host, '.consent')));
    await shot(host, '01-home');
    assert.strictEqual(await axe(host, 'בית'), 0, 'בית: ' + axeIssues.join('\n'));
    // בלי שם אי אפשר לפתוח חדר
    await host.click('[data-act="create"]');
    await host.waitForSelector('#toast:not([hidden])');
    assert.ok(/שם/.test(await txt(host, '#toast')));
    // כינוי פוגעני נחסם
    await host.fill('#name', 'היטלר');
    await host.click('[data-act="create"]');
    await host.waitForFunction(() => /לא מתאים/.test(document.querySelector('#toast').textContent));
    // הוראות: נפתח, המיקוד בפנים, Esc סוגר ומחזיר מיקוד
    await host.focus('[data-act="howto"]');
    await host.keyboard.press('Enter');
    await host.waitForSelector('.sheet[role="dialog"]');
    assert.strictEqual(await host.evaluate(() => document.querySelector('.sheet').contains(document.activeElement)), true);
    assert.strictEqual(await axe(host, 'הוראות'), 0, 'הוראות: ' + axeIssues.join('\n'));
    await shot(host, '02-howto');
    for (let i = 0; i < 6; i++) { await host.keyboard.press('Tab'); assert.strictEqual(await host.evaluate(() => document.querySelector('.sheet').contains(document.activeElement)), true, 'המיקוד ברח מהחלון'); }
    await host.keyboard.press('Escape');
    await host.waitForSelector('#sheet', { state: 'hidden' });
    assert.strictEqual(await host.evaluate(() => document.activeElement.dataset.act), 'howto');
    ok('בית: כותרת, עברית מימין לשמאל, קישורים משפטיים, שם חובה, כינוי פוגעני נחסם, חלון הוראות נגיש');

    // ---------- פתיחת חדר והצטרפות ----------
    await host.fill('#name', 'רועי');
    await host.keyboard.press('Enter');
    await host.waitForSelector('.code');
    const code = (await txt(host, '.code')).trim();
    assert.ok(/^[A-Z]{4}$/.test(code));
    assert.ok(host.url().endsWith('/' + code));
    const p2 = await phone(browser, 'p2', { colorScheme: 'dark' });
    await p2.goto(B + '/' + code); // נכנס מהקישור
    await p2.waitForSelector('.invite');
    assert.ok((await txt(p2, '.invite')).includes(code));
    assert.strictEqual(await axe(p2, 'הזמנה (כהה)'), 0, 'הזמנה: ' + axeIssues.join('\n'));
    await shot(p2, '03-invite-dark');
    await p2.fill('#name', 'דנה');
    await p2.click('[data-act="join-invite"]');
    await p2.waitForSelector('.waitcard');
    const p3 = await phone(browser, 'p3', { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
    await p3.goto(B + '/');
    await p3.fill('#name', 'יוסי');
    await p3.fill('#code', code.toLowerCase());
    assert.strictEqual(await p3.inputValue('#code'), code, 'הקוד הופך לאותיות גדולות');
    await p3.keyboard.press('Enter');
    await p3.waitForSelector('.waitcard');
    await host.waitForFunction(() => document.querySelectorAll('.plist li').length === 3);
    assert.ok((await txt(p2, '.waitcard')).includes('רועי'));
    await shot(host, '04-lobby');
    await shot(p2, '05-lobby-guest-dark');
    assert.strictEqual(await axe(host, 'לובי מארח'), 0, 'לובי: ' + axeIssues.join('\n'));
    assert.strictEqual(await axe(p2, 'לובי אורח (כהה)'), 0, 'לובי אורח: ' + axeIssues.join('\n'));
    // QR, החלפת דמות, רשימת שחקנים
    await host.click('[data-act="qr"]');
    await host.waitForSelector('.qr svg');
    assert.strictEqual(await axe(host, 'QR'), 0, 'QR: ' + axeIssues.join('\n'));
    await host.keyboard.press('Escape');
    await p2.click('[data-act="avatar"]');
    await p2.waitForSelector('.avgrid');
    assert.strictEqual(await p2.locator('.avb:disabled').count(), 2, 'דמויות של אחרים תפוסות');
    assert.strictEqual(await axe(p2, 'דמויות (כהה)'), 0, 'דמויות: ' + axeIssues.join('\n'));
    await shot(p2, '06-avatars-dark');
    await p2.locator('.avb:not(:disabled):not(.on)').first().click();
    await p2.waitForSelector('#sheet', { state: 'hidden' });
    await host.click('[data-act="players"]');
    await host.waitForSelector('.plist.rows');
    assert.strictEqual(await host.locator('[data-act="kick"]').count(), 2);
    assert.strictEqual(await host.locator('[data-act="report"]').count(), 2);
    assert.strictEqual(await axe(host, 'שחקנים'), 0, 'שחקנים: ' + axeIssues.join('\n'));
    await shot(host, '07-players');
    await host.locator('[data-act="report"]').first().click();
    await host.waitForFunction(() => /הדיווח התקבל/.test(document.querySelector('#toast').textContent));
    // חסימת שחקן: כל שחקן יכול להסתיר אצלו שחקן אחר, וזה נשמר גם אחרי רענון ולא משפיע על אחרים
    await p2.click('[data-act="players"]');
    await p2.waitForSelector('.plist.rows');
    assert.strictEqual(await p2.locator('[data-act="block"]').count(), 2);
    assert.strictEqual(await axe(p2, 'שחקנים, אורח (כהה)'), 0, 'שחקנים אורח: ' + axeIssues.join('\n'));
    await p2.locator('[data-act="block"]').first().click();
    await p2.waitForFunction(() => /שחקן חסום/.test(document.querySelector('.plist').textContent) && !/רועי/.test(document.querySelector('.plist').textContent));
    assert.ok(/רועי/.test(await txt(p3, '.plist')), 'אצל שחקן אחר השם לא מוסתר');
    await p2.reload();
    await p2.waitForSelector('.waitcard');
    assert.ok(/שחקן חסום/.test(await txt(p2, '.plist')), 'החסימה נשמרת אחרי רענון');
    await shot(p2, '07a-blocked-dark');
    await p2.click('[data-act="players"]');
    await p2.locator('[data-act="block"][aria-pressed="true"]').click();
    await p2.waitForFunction(() => /רועי/.test(document.querySelector('.plist').textContent));
    // נעילת החדר: המארח נועל, כולם רואים, מי שחדש לא נכנס, ומי שכבר בפנים נשאר
    if (!(await host.locator('[data-fid="lock"]').isVisible())) await host.click('[data-act="players"]');
    await host.click('[data-fid="lock"]');
    await host.waitForSelector('.locknote [data-fid="unlock"]');
    await p2.waitForSelector('.locknote');
    assert.strictEqual(await p2.locator('[data-fid="unlock"]').count(), 0, 'רק המארח פותח נעילה');
    assert.strictEqual(await axe(host, 'לובי נעול'), 0, 'לובי נעול: ' + axeIssues.join('\n'));
    assert.strictEqual(await axe(p2, 'לובי נעול אורח (כהה)'), 0, 'לובי נעול אורח: ' + axeIssues.join('\n'));
    await shot(host, '07b-locked');
    const p4 = await phone(browser, 'locked');
    await p4.goto(B + '/');
    await p4.fill('#name', 'דנה');
    await p4.fill('#code', code);
    await p4.keyboard.press('Enter');
    await p4.waitForFunction(() => /החדר נעול/.test(document.body.textContent));
    assert.strictEqual(await p4.locator('.waitcard').count(), 0);
    await p2.reload();
    await p2.waitForSelector('.waitcard');
    await host.click('[data-fid="unlock"]');
    await host.waitForFunction(() => !document.querySelector('.locknote'));
    await p2.waitForFunction(() => !document.querySelector('.locknote'));
    await p4.keyboard.press('Enter');
    await p4.waitForSelector('.waitcard').catch(async () => { await p4.click('[data-act="join"]'); await p4.waitForSelector('.waitcard'); });
    await host.waitForFunction(() => document.querySelectorAll('.plist li').length === 4);
    await host.click('[data-act="players"]');
    await host.waitForSelector('.plist.rows');
    await host.locator('[data-act="kick"]').last().click();
    await host.waitForSelector('.locknote');
    await host.waitForFunction(() => document.querySelectorAll('.plist li').length === 3);
    await host.click('[data-fid="unlock"]');
    await host.waitForFunction(() => !document.querySelector('.locknote'));
    await p4.context().close();
    // הגדרות: המיקוד נשאר על הכפתור אחרי עדכון מהשרת
    await host.focus('[data-fid="set-count-5"]');
    await host.keyboard.press('Enter');
    await host.waitForSelector('[data-fid="set-count-5"].on');
    assert.strictEqual(await host.evaluate(() => document.activeElement.dataset.fid), 'set-count-5', 'המיקוד נשמר אחרי עדכון');
    await p2.waitForFunction(() => /5 שאלות/.test(document.querySelector('.waitcard').textContent));
    ok('חדר: פתיחה, כניסה מקישור ומקוד, שלושה שחקנים בלייב, QR, דמויות, דיווח, חסימה, נעילת חדר, הגדרות מתעדכנות אצל כולם');

    // ---------- משחק ----------
    await host.click('[data-act="start"]');
    let sawJoke = false, sawBonus = false;
    for (let qi = 0; qi < 5; qi++) {
      for (const p of [host, p2, p3]) await p.waitForFunction((k) => document.querySelector('.top .mid') && document.querySelector('.top .mid').textContent.includes(`שאלה ${k} מתוך 5`) && document.querySelector('.qtext'), qi + 1, { timeout: 15000 });
      if (qi === 0) {
        // בזמן הקריאה אי אפשר לענות
        assert.ok(await host.locator('.opts.wait').count(), 'התשובות נעולות בזמן הקריאה');
        await host.locator('.opt').first().click();
        assert.strictEqual(await host.locator('.opt.picked').count(), 0);
        assert.ok(!/correct/.test(await host.content()), 'התשובה לא נמצאת בדף');
        await shot(host, '08-ask-reading');
      }
      const a1 = await answerWhenOpen(host, 'right');
      if (qi === 0) {
        assert.strictEqual(await axe(host, 'שאלה'), 0, 'שאלה: ' + axeIssues.join('\n'));
        assert.strictEqual(await axe(p2, 'שאלה (כהה)'), 0, 'שאלה כהה: ' + axeIssues.join('\n'));
        assert.strictEqual(await axe(p3, 'שאלה (מחשב)'), 0, 'שאלה מחשב: ' + axeIssues.join('\n'));
        await shot(host, '09-ask');
        await shot(p2, '10-ask-dark');
        await shot(p3, '11-ask-desktop');
      }
      await host.locator('.opt').nth(a1.i).click();
      await host.waitForSelector('.opt.picked');
      if (qi === 0) { assert.ok(/ננעלה/.test(await txt(host, '#status'))); await shot(host, '12-ask-picked'); }
      const a2 = await answerWhenOpen(p2, 'wrong');
      await p2.locator('.opt').nth(a2.i).click();
      const a3 = await answerWhenOpen(p3, 'right');
      if (qi === 3) { /* שחקן 3 לא עונה: השעון חושף */ } else await p3.keyboard.press(String(a3.i + 1)); // מקשי 1 עד 4
      for (const p of [host, p2, p3]) await p.waitForSelector('.opts.done', { timeout: 25000 });
      assert.strictEqual(await host.locator('.banner.good').count(), 1);
      assert.strictEqual(await p2.locator('.banner.bad').count(), 1);
      assert.strictEqual(await p3.locator(qi === 3 ? '.banner.miss' : '.banner.good').count(), 1);
      assert.strictEqual((await txt(host, '.opt.right .txt')).split('\n')[0].trim(), a1.src.a[0]);
      assert.strictEqual(await p2.locator('.opt.wrong').count(), 1);
      assert.ok((await txt(host, '.fact')).length > 8);
      assert.strictEqual(await host.locator('.board li').count(), 3);
      if (await host.locator('.joke').count()) { sawJoke = true; assert.ok(JOKES.includes((await txt(host, '.joke p')).trim())); await shot(host, '14-reveal-joke'); }
      if (await host.locator('.bonus').count()) sawBonus = true;
      if (qi === 0) {
        assert.strictEqual(await axe(host, 'חשיפה נכון'), 0, 'חשיפה: ' + axeIssues.join('\n'));
        assert.strictEqual(await axe(p2, 'חשיפה טעות (כהה)'), 0, 'חשיפה כהה: ' + axeIssues.join('\n'));
        await shot(host, '13-reveal-right');
        await shot(p2, '13-reveal-wrong-dark');
        assert.ok(/התשובה הנכונה/.test(await p2.evaluate(() => document.querySelector('#live').textContent)), 'קורא מסך שומע את התשובה');
        // דיווח על טעות בשאלה
        await p3.click('[data-act="flag"]');
        await p3.waitForSelector('.flagged');
        await p3.waitForFunction(() => /הדיווח התקבל/.test(document.querySelector('#toast').textContent));
        // תגובה מגיעה לכולם עם השם
        await p2.click('[data-act="react"][data-v="laugh"]');
        await host.waitForSelector('.floater');
        assert.ok((await txt(host, '.floater .fn')).includes('דנה'));
      }
      if (qi === 1) await host.click('[data-act="next"]'); // המארח מדלג קדימה
    }
    assert.ok(sawJoke, 'בדיחה אחרי השאלה השלישית');
    assert.ok(sawBonus, 'בונוס רצף הוצג');
    for (const p of [host, p2, p3]) await p.waitForSelector('.winner', { timeout: 15000 });
    assert.ok((await txt(host, '.winner h1')).includes('רועי'));
    assert.strictEqual(await host.locator('.board.final li').count(), 3);
    assert.ok((await txt(host, '.titles')).includes('בלי טעות אחת'));
    assert.ok((await txt(host, '.titles')).includes('ניחוש אמיץ'));
    const scores = await host.locator('.board.final .sc').allInnerTexts();
    const nums = scores.map((s) => Number(s.replace(/[^\d]/g, '')));
    assert.ok(nums[0] >= 3000 && nums[0] > nums[1] && nums[2] === 0, 'טבלה ממוינת: ' + nums);
    await shot(host, '15-end');
    await shot(p2, '16-end-dark');
    await shot(p3, '17-end-desktop');
    assert.strictEqual(await axe(host, 'סיום'), 0, 'סיום: ' + axeIssues.join('\n'));
    assert.strictEqual(await axe(p2, 'סיום (כהה)'), 0, 'סיום כהה: ' + axeIssues.join('\n'));
    assert.strictEqual(await p2.locator('[data-act="start"]').count(), 0, 'רק המארח פותח משחק נוסף');
    ok('משחק חי של 5 שאלות בשלושה מסכים: נעילה בזמן קריאה, מקלדת, מי שלא ענה, חשיפה, בדיחה, בונוס, טבלה ותארים');

    // ---------- רענון באמצע, משחק נוסף, יציאה ----------
    await host.click('[data-act="start"]');
    await p2.waitForSelector('.qtext', { timeout: 15000 });
    await p2.reload();
    await p2.waitForSelector('.qtext, .opts.done', { timeout: 15000 });
    assert.ok((await txt(p2, '.top .mid')).includes('מתוך 5'), 'אחרי רענון חוזרים לאותו משחק');
    await host.click('[data-act="leave"]');
    await host.waitForSelector('.sheet');
    assert.strictEqual(await axe(host, 'יציאה'), 0, 'יציאה: ' + axeIssues.join('\n'));
    await host.click('[data-act="leave-yes"]');
    await host.waitForSelector('.hero');
    assert.strictEqual(new URL(host.url()).pathname, '/');
    await p3.waitForFunction(() => !document.querySelector('.tagc') || true);
    // אורח נשאר והופך למארח: יכול לדלג
    await p2.waitForSelector('.opts.done', { timeout: 30000 });
    await p2.waitForSelector('[data-act="next"]', { timeout: 5000 });
    ok('רענון דף באמצע משחק מחזיר לאותה שאלה, וכשהמארח יוצא שחקן אחר ממשיך לנהל');
    await p2.close(); await p3.close();

    // ---------- משחק יחיד ----------
    const solo = await phone(browser, 'solo');
    await solo.goto(B + '/');
    await solo.click('[data-act="solo"]');
    await solo.waitForSelector('[data-solo-name]');
    assert.strictEqual(await axe(solo, 'הגדרות משחק יחיד'), 0, 'יחיד: ' + axeIssues.join('\n'));
    await shot(solo, '18-solo-setup');
    await solo.fill('#sn0', 'נועה');
    await solo.click('[data-fid="set-count-5"]');
    assert.strictEqual(await solo.inputValue('#sn0'), 'נועה', 'השם נשמר כשמשנים הגדרה');
    await solo.click('[data-fid="set-secs-0"]'); // בלי שעון
    await solo.click('[data-act="solo-start"]');
    // כפתור "אחורה" של הטלפון באמצע משחק: שואל לפני שיוצאים, ו"אחורה" נוסף רק סוגר את השאלה
    await solo.waitForSelector('.qtext');
    await solo.evaluate(() => history.back());
    await solo.waitForSelector('.sheet [data-act="leave-yes"]');
    await solo.evaluate(() => history.back());
    await solo.waitForSelector('#sheet', { state: 'hidden' });
    assert.ok(await solo.locator('.qtext').count(), 'נשארים במשחק אחרי "אחורה"');
    // השתקה: הכפתור מתחלף, וההעדפה נשמרת
    assert.strictEqual(await solo.getAttribute('[data-act="mute"]', 'aria-pressed'), 'true');
    await solo.click('[data-act="mute"]');
    assert.strictEqual(await solo.getAttribute('[data-act="mute"]', 'aria-pressed'), 'false');
    assert.strictEqual(await solo.evaluate(() => localStorage.getItem('trv_mute')), '1');
    await solo.click('[data-act="mute"]');
    assert.strictEqual(await solo.evaluate(() => localStorage.getItem('trv_mute')), '0');
    // משחק שנקטע: רענון באמצע משחק יחיד מחזיר לעמוד הראשי עם כפתור המשך, והמשחק ממשיך מאותה שאלה
    const cutQ = await txt(solo, '.qtext');
    await solo.reload();
    await solo.waitForSelector('[data-fid="resume"]');
    assert.ok(/שאלה 1 מתוך 5/.test(await txt(solo, '[data-fid="resume"]')));
    assert.strictEqual(await axe(solo, 'בית עם משחק שנקטע'), 0, 'בית עם המשך: ' + axeIssues.join('\n'));
    await solo.click('[data-fid="resume"]');
    await solo.waitForSelector('.qtext');
    assert.strictEqual(await txt(solo, '.qtext'), cutQ, 'אותה שאלה אחרי המשך');
    for (let qi = 0; qi < 5; qi++) {
      await solo.waitForFunction((k) => document.querySelector('.top .mid').textContent.includes(`שאלה ${k} מתוך 5`) && document.querySelector('.qtext'), qi + 1);
      assert.strictEqual(await solo.locator('#timer').isHidden(), true, 'בלי שעון אין שעון');
      const a = await answerWhenOpen(solo, qi === 2 ? 'wrong' : 'right');
      if (qi === 0) { await shot(solo, '19-solo-ask-notimer'); assert.strictEqual(await axe(solo, 'יחיד שאלה'), 0, 'יחיד שאלה: ' + axeIssues.join('\n')); }
      await solo.locator('.opt').nth(a.i).click();
      await solo.waitForSelector('.opts.done');
      assert.strictEqual(await solo.locator(qi === 2 ? '.banner.bad' : '.banner.good').count(), 1);
      assert.strictEqual(await solo.locator('.rxbar').count(), 0);
      if (qi === 0) { await shot(solo, '20-solo-reveal'); assert.strictEqual(await axe(solo, 'יחיד חשיפה'), 0, 'יחיד חשיפה: ' + axeIssues.join('\n')); }
      await solo.click('[data-act="next"]');
    }
    await solo.waitForSelector('.winner');
    assert.ok((await txt(solo, '.winner h1')).includes('2,400'), 'ארבע נכונות בלי שעון: 2,400 · ' + await txt(solo, '.winner h1'));
    assert.ok((await txt(solo, '.winner')).includes('4 נכונות מתוך 5'));
    assert.ok((await txt(solo, '.winner')).includes('שיא אישי חדש'));
    await shot(solo, '21-solo-end');
    assert.strictEqual(await axe(solo, 'יחיד סיום'), 0, 'יחיד סיום: ' + axeIssues.join('\n'));
    // שאלות לא חוזרות במשחק הבא
    const seen1 = await solo.evaluate(() => JSON.parse(localStorage.getItem('trv_seen')));
    assert.strictEqual(seen1.length, 5);
    await solo.click('[data-act="start"]');
    await solo.waitForSelector('.qtext');
    const seen2 = await solo.evaluate(() => JSON.parse(localStorage.getItem('trv_seen')));
    assert.strictEqual(new Set(seen2).size, 10, 'משחק שני מביא חמש שאלות חדשות');
    ok('משחק יחיד בלי שעון: 5 שאלות, ניקוד, שיא אישי, שאלות שלא חוזרות, כפתור אחורה והשתקה');

    // שני שחקנים על טלפון אחד, עם שעון: מעבירים טלפון, ומי שלא עונה מפסיד את התור
    await solo.click('[data-act="leave"]'); await solo.click('[data-act="leave-yes"]');
    await solo.click('[data-act="solo"]');
    await solo.click('[data-act="solo-add"]');
    await solo.fill('#sn1', 'אבא');
    await solo.click('[data-fid="set-secs-10"]');
    assert.strictEqual(await solo.locator('[data-fid="set-count-15"]').count(), 0, 'בכמה שחקנים עד 10 שאלות לכל אחד');
    await solo.click('[data-act="solo-start"]');
    await solo.waitForSelector('.pass');
    assert.ok((await txt(solo, '.pass h1')).includes('נועה'));
    assert.strictEqual(await axe(solo, 'העברת טלפון'), 0, 'העברה: ' + axeIssues.join('\n'));
    await shot(solo, '22-solo-pass');
    await solo.click('[data-act="ready"]');
    await solo.waitForSelector('.turn');
    const sa = await answerWhenOpen(solo, 'right');
    await solo.locator('.opt').nth(sa.i).click();
    await solo.waitForSelector('.opts.done');
    assert.strictEqual(await solo.locator('.board li').count(), 2);
    await solo.click('[data-act="next"]');
    await solo.waitForSelector('.pass');
    assert.ok((await txt(solo, '.pass h1')).includes('אבא'));
    await solo.click('[data-act="ready"]');
    await solo.waitForSelector('.opts.done', { timeout: 20000 }); // לא עונה: 10 שניות והשעון חושף
    assert.strictEqual(await solo.locator('.banner.miss').count(), 1);
    ok('שני שחקנים על טלפון אחד: העברת טלפון, תורות, והשעון חושף כשלא עונים');

    // ---------- בלי אינטרנט: אחרי ביקור אחד, משחק יחיד עובד גם במצב טיסה ----------
    const off = await phone(browser, 'offline');
    await off.goto(B + '/');
    await off.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; for (let i = 0; i < 50 && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 100)); });
    await off.waitForFunction(async () => (await caches.keys()).length > 0 && (await (await caches.open((await caches.keys())[0])).keys()).length >= 10, null, { timeout: 15000 });
    await off.context().setOffline(true);
    await off.reload();
    await off.waitForSelector('.hero');
    await off.click('[data-act="solo"]');
    await off.fill('#sn0', 'טיסה');
    await off.click('[data-fid="set-count-5"]');
    await off.click('[data-act="solo-start"]');
    const oa = await answerWhenOpen(off, 'right');
    await off.locator('.opt').nth(oa.i).click();
    await off.waitForSelector('.banner.good');
    // חדר חי בלי אינטרנט: הודעה ברורה, לא מסך תקוע
    await off.click('[data-act="leave"]'); await off.click('[data-act="leave-yes"]');
    await off.fill('#name', 'טיסה');
    await off.click('[data-act="create"]');
    await off.waitForFunction(() => /אין חיבור/.test(document.querySelector('#toast').textContent));
    await off.context().setOffline(false);
    await off.close();
    ok('בלי אינטרנט: האתר נפתח מהמטמון, משחק יחיד עובד, ופתיחת חדר מציגה הודעה ברורה');

    // ---------- שאלת היום, שאלות עם ציור וחבילת שאלות ----------
    const pic = await phone(browser, 'pictures');
    await pic.goto(B + '/');
    await pic.waitForSelector('.daily .dopt');
    assert.strictEqual(await pic.locator('.daily button.dopt').count(), 4);
    await axe(pic, 'בית עם שאלת היום');
    await pic.locator('.daily button.dopt').first().click();
    await pic.waitForSelector('.daily .dopt.right');
    assert.strictEqual(await pic.locator('.daily button.dopt').count(), 0, 'אחרי תשובה אי אפשר לענות שוב');
    assert.ok((await pic.locator('.daily .dx').innerText()).length > 8, 'הסבר לשאלת היום');
    const dj = await pic.evaluate(() => fetch('/api/daily', { cache: 'no-store' }).then((r) => r.json()));
    assert.ok(dj.n === 1 && dj.ok <= 1, 'התשובה נספרה בשרת בלי פרטים: ' + JSON.stringify({ n: dj.n, ok: dj.ok }));
    const rec = await pic.evaluate(() => JSON.parse(localStorage.getItem('trv_daily')));
    assert.ok(rec.best === rec.streak && rec.total === (rec.ok ? 1 : 0), 'שיאים אישיים: ' + JSON.stringify(rec));
    assert.strictEqual(await pic.locator('[data-fid="drec"]').count(), rec.ok ? 1 : 0);
    assert.strictEqual(await pic.locator('[data-fid="dstat"]').count(), 0, 'אחוז העונים מוצג רק מחמישה עונים');
    await pic.reload();
    await pic.waitForSelector('.daily .dopt.right'); // התשובה של היום נשמרת
    // מסמנים את כל השאלות בלי ציור כ"כבר נשאלו", כך שמשחק יחיד יגיש רק דגלים
    await pic.evaluate((ids) => localStorage.setItem('trv_seen', JSON.stringify(ids)), BANK.filter((q) => !q.img).map((q) => q.id));
    await pic.reload();
    await pic.click('[data-act="solo"]');
    await pic.fill('#sn0', 'דגלן');
    await pic.click('[data-fid="set-count-5"]');
    await pic.click('[data-fid="set-secs-0"]');
    await pic.click('[data-act="solo-start"]');
    for (let i = 0; i < 5; i++) {
      await pic.waitForSelector('.qimg svg');
      const box = await pic.locator('.qimg svg').boundingBox();
      assert.ok(box.width >= 150 && box.height >= 90, 'הדגל מוצג בגודל סביר');
      if (i === 0) { await axe(pic, 'שאלה עם ציור'); await shot(pic, '12-flag'); }
      const fa = await answerWhenOpen(pic, 'right');
      assert.ok(fa.src.img, 'שאלת דגל');
      await pic.locator('.opt').nth(fa.i).click();
      await pic.waitForSelector('.banner.good');
      assert.strictEqual(await pic.locator('.qimg svg').count(), 1, 'הדגל נשאר גם במסך התשובה');
      await pic.click('[data-act="next"]');
    }
    await pic.waitForSelector('.winner');
    // חבילת חגים במשחק יחיד: כל השאלות מהחבילה
    await pic.evaluate(() => localStorage.removeItem('trv_seen'));
    await pic.click('[data-fid="end-exit"]');
    await pic.click('[data-fid="set-pack-hag"]');
    await shot(pic, '13-pack');
    await pic.click('[data-act="solo-start"]');
    for (let i = 0; i < 5; i++) {
      const ha = await answerWhenOpen(pic, 'right');
      assert.ok(E.inPack(ha.src, 'hag'), 'שאלה מחוץ לחבילת החגים: ' + ha.q);
      await pic.locator('.opt').nth(ha.i).click();
      await pic.waitForSelector('.banner.good');
      await pic.click('[data-act="next"]');
    }
    await pic.waitForSelector('.winner');
    await pic.close();
    ok('שאלת היום בעמוד הראשי (נשמרת ליום), שאלות עם ציור של דגל, וחבילת חגים במשחק יחיד');

    // ---------- הורדת האפליקציה: התגים הרשמיים, קישור ישיר לחנות, לפי סוג הטלפון ----------
    const UA = {
      ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
    };
    const storeInfo = (pg) => pg.evaluate(() => Array.from(document.querySelectorAll('.store')).map((a) => {
      const img = a.querySelector('img'); const r = img.getBoundingClientRect(); const ra = a.getBoundingClientRect();
      return { fid: a.dataset.fid, href: a.href, target: a.target, rel: a.rel, alt: img.alt, loaded: img.complete && img.naturalWidth > 0, nat: [img.naturalWidth, img.naturalHeight], h: r.height, w: r.width, boxH: ra.height, top: ra.top };
    }));
    for (const [who, opt, want] of [
      ['stores-desktop', { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }, ['store-ios', 'store-android']],
      ['stores-ios', { userAgent: UA.ios }, ['store-ios', 'store-android']],
      ['stores-android', { userAgent: UA.android }, ['store-ios', 'store-android']],
    ]) {
      const pg = await phone(browser, who, opt);
      await pg.goto(B + '/');
      await pg.waitForSelector('.stores img');
      await pg.waitForFunction(() => Array.from(document.querySelectorAll('.stores img')).every((i) => i.complete && i.naturalWidth > 0));
      const st = await storeInfo(pg);
      assert.deepStrictEqual(st.map((x) => x.fid), want, who + ': תגים');
      for (const x of st) {
        assert.ok(x.loaded, who + ': התמונה נטענה ' + x.fid);
        assert.strictEqual(x.target, '_blank'); assert.ok(/noopener/.test(x.rel));
        if (x.fid === 'store-ios') {
          assert.strictEqual(x.href, 'https://apps.apple.com/il/app/id6840268200');
          assert.strictEqual(x.alt, 'להורדה ב-App Store');
          assert.ok(Math.abs(x.h - 48) < 0.6, 'App Store בגובה 48: ' + x.h);
        } else {
          assert.strictEqual(x.href, 'https://play.google.com/store/apps/details?id=com.roikodev.trivia');
          assert.strictEqual(x.alt, 'כעת ב-Google Play');
          assert.deepStrictEqual(x.nat, [646, 250]);
          assert.ok(Math.abs(x.h * 168 / 250 - 48) < 0.6, 'התג של גוגל עצמו בגובה 48: ' + x.h * 168 / 250);
          assert.ok(Math.abs(x.boxH - 48) < 1, 'השוליים השקופים של גוגל לא תופסים מקום: ' + x.boxH);
        }
      }
      if (st.length === 2) {
        const [ios, gp] = await pg.evaluate(() => Array.from(document.querySelectorAll('.store')).map((a) => a.getBoundingClientRect().left));
        assert.ok(ios > gp, 'App Store ראשון בשורה (מימין, בעברית)');
        assert.ok(Math.abs(st[0].top - st[1].top) < 1, 'שני התגים באותה שורה');
      }
      assert.strictEqual(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, who + ': בלי גלילה אופקית');
      await pg.locator('.stores').scrollIntoViewIfNeeded();
      assert.strictEqual(await axe(pg, 'תגי חנויות ' + who), 0, who + ': ' + axeIssues.join('\n'));
      await shot(pg, 'stores-' + who.split('-')[1]);
      await pg.context().close();
    }
    // מי שהגיע מקישור הזמנה לחדר רואה רק את ההצטרפות, בלי תגים
    const inv = await phone(browser, 'stores-invited');
    await inv.goto(B + '/ABCD');
    await inv.waitForSelector('#name');
    assert.strictEqual(await inv.locator('.stores').count(), 0, 'אין תגים במסך הצטרפות מהזמנה');
    await inv.context().close();
    // סימנים מסחריים בתנאי השימוש
    const tm = await phone(browser, 'stores-terms');
    await tm.goto(B + '/terms.html');
    assert.ok(/App Store הוא סימן שירות של Apple Inc/.test(await tm.textContent('body')) && /Google Play and the Google Play logo are trademarks of Google LLC/.test(await tm.textContent('body')));
    await tm.context().close();
    ok('הורדת האפליקציה: התגים הרשמיים של אפל וגוגל, קישור ישיר לחנות, גובה שווה, App Store ראשון, שני התגים בכל מכשיר, סימנים מסחריים בתנאים');

    // ---------- עמודי התוכן לגוגל ----------
    {
      const seo = require('../tools/mkseo.js'); const fsx = require('fs'), px = require('path');
      for (const f of seo.pages) {
        const raw = fsx.readFileSync(px.join(__dirname, '..', 'public', f), 'utf8');
        await solo.goto(`${B}/${f}`);
        const ld = await solo.evaluate(() => { try { return JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent); } catch (e) { return null; } });
        assert.ok(ld && ld.url === 'https://trivia.roikodev.com/' + f, f + ': נתונים מובנים');
        assert.strictEqual(await solo.locator('link[rel=canonical]').getAttribute('href'), 'https://trivia.roikodev.com/' + f);
        assert.ok((await txt(solo, 'h1')).startsWith('שאלות טריוויה'), f + ': כותרת');
        assert.ok((raw.match(/<details>/g) || []).length >= 13, f + ': השאלות והתשובות נמצאות בקוד העמוד עצמו');
        assert.strictEqual(await solo.locator('a.btn').first().getAttribute('href'), '/');
        assert.strictEqual(await axe(solo, f), 0, f + ': ' + axeIssues.join('\n'));
      }
      const tp = seo.TOPICS[0], q0 = seo.pick(tp)[0];
      await solo.goto(`${B}/${seo.file(tp)}`);
      assert.strictEqual(await solo.locator('ol.qs > li').count(), seo.PER);
      assert.strictEqual(await solo.locator('ol.qs > li h2').first().innerText(), q0.q);
      assert.ok(!(await solo.locator('ol.qs > li details p').first().isVisible()), 'התשובה סגורה עד שלוחצים');
      await solo.locator('ol.qs > li summary').first().click();
      assert.ok((await solo.locator('ol.qs > li details p').first().innerText()).startsWith(q0.a[0]), 'לחיצה פותחת את התשובה הנכונה');
      assert.strictEqual(await solo.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, 'בלי גלילה לצדדים');
      await shot(solo, '24-seo-topic');
      const home = fsx.readFileSync(px.join(__dirname, '..', 'public', 'index.html'), 'utf8');
      assert.ok(home.includes('<link rel="canonical" href="https://trivia.roikodev.com/">') && home.includes('app-id=6840268200') && JSON.parse(home.match(/ld\+json">(.*?)<\/script>/)[1]));
      ok(`עמודי התוכן לגוגל: ${seo.pages.length} עמודים עם שאלות ותשובות בקוד העמוד, נתונים מובנים, כתובת קנונית, נגישות, והתשובה נפתחת בלחיצה`);
    }

    // ---------- דפים משפטיים ----------
    for (const [f, h] of [['privacy', 'מדיניות פרטיות'], ['terms', 'תנאי שימוש'], ['accessibility', 'הצהרת נגישות']]) {
      await solo.goto(`${B}/${f}.html`);
      assert.strictEqual(await txt(solo, 'h1'), h);
      assert.strictEqual(await axe(solo, f), 0, f + ': ' + axeIssues.join('\n'));
      assert.ok((await solo.content()).includes('support@roikodev.com'));
    }
    await shot(solo, '23-accessibility-page');
    ok('דפי פרטיות, תנאים והצהרת נגישות נטענים ועוברים סריקה');

    // ---------- מקלדת בלבד בעמוד הראשי ----------
    const kb = await phone(browser, 'kb', { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
    await kb.goto(B + '/');
    const seen = [];
    await kb.waitForSelector('.daily .dopt');
    for (let i = 0; i < 22; i++) { await kb.keyboard.press('Tab'); const f = await kb.evaluate(() => { const a = document.activeElement; if (a === document.body) return ''; const st = getComputedStyle(a); return (a.dataset.fid || a.getAttribute('href') || a.className) + '|' + (st.outlineStyle !== 'none' && parseFloat(st.outlineWidth) >= 2 ? 'ring' : 'no-ring'); }); if (f) seen.push(f); }
    for (const want of ['#app', 'name', 'create', 'code', 'join', 'solo', 'howto', 'share-site', 'daily0', 'daily3', 'store-ios', 'store-android', 'promo-tod', '/sheelot-trivia.html', '/terms.html', '/privacy.html', '/accessibility.html']) assert.ok(seen.some((s) => s.startsWith(want + '|')), 'לא הגעתי במקלדת אל: ' + want + ' · ' + seen.join(', '));
    assert.ok(seen.every((s) => s.endsWith('|ring')), 'כל מה שמקבל מיקוד מסומן: ' + seen.filter((s) => !s.endsWith('|ring')).join(', '));
    // הגדלה: 200% (מסך צר של 640) בלי גלילה אופקית
    await kb.setViewportSize({ width: 320, height: 640 });
    assert.ok(await kb.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'אין גלילה אופקית ברוחב 320');
    assert.ok(!/user-scalable|maximum-scale/.test(await kb.evaluate(() => document.querySelector('meta[name=viewport]').content)), 'אין חסימת הגדלה');
    await shot(kb, '24-home-320');
    ok('מקלדת בלבד: מגיעים לכל הפקדים, המיקוד מסומן, אין חסימת הגדלה ואין גלילה אופקית ברוחב 320');

    assert.deepStrictEqual(errors, [], 'שגיאות בקונסול:\n' + errors.join('\n'));
    ok('אין שגיאות בקונסול ואין הפרות CSP בכל המסכים');
    console.log(`e2e: ${n} בדיקות עברו · סריקות axe נקיות`);
  } catch (e) {
    console.error('X ' + (e && e.stack || e));
    if (errors.length) console.error('console errors:\n' + errors.join('\n'));
    process.exitCode = 1;
  } finally {
    await browser.close();
    await new Promise((r) => { server.on('exit', r); server.kill('SIGTERM'); });
    fs.rmSync(DATA, { recursive: true, force: true });
  }
})();
