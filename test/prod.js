// בדיקת עשן על האתר החי, בדפדפן אמיתי: חדר חי עם שני טלפונים, משחק יחיד, service worker ומצב טיסה.
// החדרים נפתחים עם טוקן שמתחיל ב-qa-, ולכן נמחקים לבד ולא נשמרים.
// הרצה: PLAYWRIGHT=/path/to/playwright node test/prod.js [https://trivia.roikodev.com] [תיקיית צילומי מסך]
'use strict';
const assert = require('assert');
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { BANK } = require('../public/questions.js');
const B = (process.argv[2] || 'https://trivia.roikodev.com').replace(/\/$/, '');
const SHOTS = process.argv[3] || '';
const keyOf = (text, img) => String(text).trim() + (img && img.alt ? '|' + img.alt : ''); // כמה שאלות עם ציור חולקות אותו ניסוח, אז המפתח כולל גם את תיאור הציור
const BY_TEXT = new Map(BANK.map((q) => [keyOf(q.q, q.img), q]));
async function qKey(page) { const alt = (await page.locator('.qimg').count()) ? await page.locator('.qimg').first().getAttribute('aria-label') : ''; return keyOf(await page.locator('.qtext, .qsmall').first().innerText(), { alt }); }

let n = 0;
const ok = (name) => { n++; console.log('  V ' + name); };
const errors = [];

async function phone(browser, name, opt) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'he-IL', hasTouch: true, isMobile: true }, opt || {}));
  await ctx.addInitScript((who) => { try { if (!localStorage.getItem('trv_token')) localStorage.setItem('trv_token', `qa-prod-${who}-${Date.now()}-${Math.random().toString(36).slice(2)}`); } catch (e) { /* ignore */ } }, name);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !(page.expect404 && /status of 404/.test(m.text())) && !(name === 'offline' && /ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(m.text()))) errors.push(`[${name}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${name}] ${e.message}`));
  return page;
}
const shot = async (page, file) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, file + '.png') }); };
const txt = (page, sel) => page.locator(sel).first().innerText();
async function pick(page, how) {
  await page.waitForSelector('.opts:not(.wait):not(.done) .opt', { timeout: 20000 });
  const src = BY_TEXT.get(await qKey(page));
  assert.ok(src, 'השאלה שבאתר לא נמצאת במאגר שבמאגר הקוד: גרסה ישנה באוויר?');
  const opts = await page.locator('.opt .txt').allInnerTexts();
  const right = opts.findIndex((o) => o.trim() === src.a[0]);
  await page.locator('.opt').nth(how === 'right' ? right : (right + 1) % 4).click();
}

(async () => {
  const browser = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  try {
    const host = await phone(browser, 'host');
    const res = await host.goto(B + '/');
    assert.strictEqual(res.status(), 200);
    assert.ok(host.url().startsWith('https://'));
    assert.strictEqual(await txt(host, 'h1'), 'טריוויה - אונליין');
    const sw = await host.evaluate(async () => { const r = await navigator.serviceWorker.ready; for (let i = 0; i < 80 && !navigator.serviceWorker.controller; i++) await new Promise((x) => setTimeout(x, 100)); return { scope: r.scope, controlled: !!navigator.serviceWorker.controller }; });
    assert.ok(sw.scope.startsWith(B) && sw.controlled, 'service worker לא נרשם');
    const man = await host.evaluate(async () => (await (await fetch('/manifest.webmanifest')).json()).name);
    assert.strictEqual(man, 'טריוויה - אונליין');
    await shot(host, 'prod-01-home');
    ok('האתר החי נטען ב-HTTPS, ה-service worker נרשם והמניפסט מוגש (אפשר להוסיף למסך הבית)');

    await host.fill('#name', 'בדיקה');
    await host.click('[data-act="create"]');
    await host.waitForSelector('.code', { timeout: 15000 });
    const code = (await txt(host, '.code')).trim();
    const p2 = await phone(browser, 'p2', { colorScheme: 'dark' });
    await p2.goto(`${B}/${code}`);
    await p2.fill('#name', 'בדיקה2');
    await p2.click('[data-act="join-invite"]');
    await p2.waitForSelector('.waitcard', { timeout: 15000 });
    await host.waitForFunction(() => document.querySelectorAll('.plist li').length === 2, null, { timeout: 15000 });
    await host.click('[data-act="qr"]');
    await host.waitForSelector('.qr svg');
    await shot(host, 'prod-02-qr');
    await host.keyboard.press('Escape');
    await host.click('[data-fid="set-count-5"]');
    await host.waitForSelector('[data-fid="set-count-5"].on');
    await host.click('[data-act="start"]');
    for (let qi = 0; qi < 5; qi++) {
      for (const p of [host, p2]) await p.waitForFunction((k) => document.querySelector('.top .mid') && document.querySelector('.top .mid').textContent.includes(`שאלה ${k} מתוך 5`) && document.querySelector('.qtext'), qi + 1, { timeout: 20000 });
      await pick(host, 'right');
      await pick(p2, 'wrong');
      for (const p of [host, p2]) await p.waitForSelector('.opts.done', { timeout: 20000 });
      assert.strictEqual(await host.locator('.banner.good').count(), 1);
      assert.strictEqual(await p2.locator('.banner.bad').count(), 1);
      if (qi === 0) { await shot(host, 'prod-03-reveal'); await p2.click('[data-act="react"][data-v="fire"]'); await host.waitForSelector('.floater', { timeout: 8000 }); }
      await host.click('[data-act="next"]');
    }
    for (const p of [host, p2]) await p.waitForSelector('.winner', { timeout: 20000 });
    assert.ok((await txt(host, '.winner h1')).includes('בדיקה'));
    await shot(host, 'prod-04-end');
    await shot(p2, 'prod-05-end-dark');
    ok('חדר חי באתר האמיתי: שני טלפונים, 5 שאלות בשעון אמיתי, תגובה חיה, טבלה וסיום');
    for (const p of [p2, host]) { await p.click('[data-act="leave"]'); await p.click('[data-act="leave-yes"]'); await p.waitForSelector('.hero'); }
    host.expect404 = true; // הבדיקה הבאה מבקשת בכוונה חדר שנמחק
    const gone = await host.evaluate(async (c) => (await fetch('/api/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: c, name: 'x', token: 'qa-prod-check-0000000000' }) })).status, code);
    assert.strictEqual(gone, 404);
    ok('חדר הבדיקה נמחק מהשרת');
    await p2.close();

    const off = await phone(browser, 'offline');
    await off.goto(B + '/');
    await off.evaluate(async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 80 && !navigator.serviceWorker.controller; i++) await new Promise((x) => setTimeout(x, 100)); });
    await off.waitForFunction(async () => { const k = await caches.keys(); return k.length > 0 && (await (await caches.open(k[0])).keys()).length >= 10; }, null, { timeout: 20000 });
    await off.context().setOffline(true);
    await off.reload();
    await off.waitForSelector('.hero');
    await off.click('[data-act="solo"]');
    await off.fill('#sn0', 'טיסה');
    await off.click('[data-fid="set-count-5"]');
    await off.click('[data-act="solo-start"]');
    await pick(off, 'right');
    await off.waitForSelector('.banner.good');
    await shot(off, 'prod-06-solo-offline');
    await off.context().setOffline(false);
    ok('מצב טיסה באתר האמיתי: האתר נפתח מהמטמון ומשחק יחיד עובד');

    assert.deepStrictEqual(errors, [], 'שגיאות בקונסול:\n' + errors.join('\n'));
    ok('אין שגיאות בקונסול ואין הפרות CSP');
    console.log(`prod: ${n} בדיקות עברו על ${B}`);
  } catch (e) {
    console.error('X ' + (e && e.stack || e));
    if (errors.length) console.error('console errors:\n' + errors.join('\n'));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
