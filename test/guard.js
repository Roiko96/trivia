// בדיקת ההגנה על התוכן בדפדפן אמיתי: מקשים, קליק ימני, סימון, העתקה והדבקה, הדפסה, צילום מסך וכלי מפתחים.
// הרצה: BASE=http://127.0.0.1:PORT PLAYWRIGHT=/path/to/playwright node test/guard.js   (BASE יכול להיות גם האתר החי)
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const BASE = (process.env.BASE || '').replace(/\/$/, '');
if (!BASE) { console.error('חסר BASE'); process.exit(1); }
const PUB = path.join(__dirname, '..', 'public');
const PAGES = fs.readdirSync(PUB).filter((f) => f.endsWith('.html') && fs.readFileSync(path.join(PUB, f), 'utf8').includes('guard.js'));
let pass = 0; const fails = [];
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  V ' + name); } else { fails.push(name); console.log('  X ' + name + (extra ? ' · ' + extra : '')); } };
// כל הפיקסלים לבנים? פענוח PNG קצר בלי תלויות
function allWhite(buf) {
  let p = 8, w, h, ct; const idat = [];
  while (p < buf.length) { const len = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), b = buf.subarray(p + 8, p + 8 + len); if (t === 'IHDR') { w = b.readUInt32BE(0); h = b.readUInt32BE(4); ct = b[9]; } if (t === 'IDAT') idat.push(b); p += 12 + len; }
  const n = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), st = w * n; let prev = Buffer.alloc(st);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (st + 1)], line = Buffer.from(raw.subarray(y * (st + 1) + 1, (y + 1) * (st + 1)));
    for (let i = 0; i < st; i++) {
      const a = i >= n ? line[i - n] : 0, b = prev[i], c = i >= n ? prev[i - n] : 0; let v = 0;
      if (f === 1) v = a; else if (f === 2) v = b; else if (f === 3) v = (a + b) >> 1; else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      line[i] = (line[i] + v) & 255; if (line[i] !== 255) return false;
    }
    prev = line;
  }
  return true;
}
(async () => {
  const live = /^https:/.test(BASE), px = live && (process.env.HTTPS_PROXY || process.env.https_proxy);
  const browser = await chromium.launch(px ? { proxy: { server: px } } : {});
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, locale: 'he-IL', serviceWorkers: 'block' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
  const hidden = () => page.evaluate(() => document.documentElement.classList.contains('g-hide'));
  // האם אירוע נחסם
  const fire = (type, init, sel) => page.evaluate(([type, init, sel]) => {
    const C = /^key/.test(type) ? KeyboardEvent : /copy|cut|paste/.test(type) ? ClipboardEvent : MouseEvent;
    const e = new C(type, Object.assign({ bubbles: true, cancelable: true }, init));
    (sel ? document.querySelector(sel) : document.body).dispatchEvent(e); return e.defaultPrevented;
  }, [type, init || {}, sel || '']);

  for (const f of PAGES) {
    await page.goto(BASE + '/' + (f === 'index.html' ? '' : f)); await page.waitForTimeout(250);
    const visible = !allWhite(await page.screenshot());
    const menu = await fire('contextmenu'), f12 = await fire('keydown', { key: 'F12', code: 'F12' });
    const sel = await page.evaluate(() => { const bad = [...document.querySelectorAll('body, body *')].filter((e) => !/^(INPUT|TEXTAREA|SCRIPT|STYLE)$/.test(e.tagName) && getComputedStyle(e).userSelect !== 'none'); return bad.length; });
    await page.emulateMedia({ media: 'print' }); const print = allWhite(await page.screenshot()); await page.emulateMedia({ media: null });
    ok(`${f}: נראה רגיל, קליק ימני ו-F12 חסומים, אין סימון, הדפסה לבנה`, visible && menu && f12 && !sel && print, JSON.stringify({ visible, menu, f12, sel, print }));
  }
  await page.goto(BASE + '/'); await page.waitForTimeout(500);
  // מקלדת בעברית: key הוא אות עברית, code נשאר המקש הפיזי
  const combos = [['Ctrl+Shift+I', 'ן', 'KeyI', { ctrlKey: true, shiftKey: true }], ['Ctrl+Shift+J', 'ח', 'KeyJ', { ctrlKey: true, shiftKey: true }], ['Ctrl+Shift+C', 'ב', 'KeyC', { ctrlKey: true, shiftKey: true }],
    ['Cmd+Option+I', 'ן', 'KeyI', { metaKey: true, altKey: true }], ['Ctrl+U', 'ו', 'KeyU', { ctrlKey: true }], ['Ctrl+S', 'ד', 'KeyS', { ctrlKey: true }], ['Ctrl+P', 'פ', 'KeyP', { ctrlKey: true }], ['Cmd+P', 'פ', 'KeyP', { metaKey: true }],
    ['Ctrl+C', 'ב', 'KeyC', { ctrlKey: true }], ['Ctrl+V', 'ה', 'KeyV', { ctrlKey: true }], ['Ctrl+X', 'ס', 'KeyX', { ctrlKey: true }], ['Ctrl+A', 'ש', 'KeyA', { ctrlKey: true }]];
  const open = []; for (const [n, key, code, m] of combos) if (!(await fire('keydown', Object.assign({ key, code }, m)))) open.push(n);
  ok(`${combos.length} קיצורי מקלדת חסומים גם במקלדת עברית`, !open.length, open.join(', '));
  const free = []; for (const [n, i] of [['Tab', { key: 'Tab', code: 'Tab' }], ['Enter', { key: 'Enter', code: 'Enter' }], ['Ctrl+R', { key: 'r', code: 'KeyR', ctrlKey: true }], ['Ctrl++', { key: '+', code: 'Equal', ctrlKey: true }], ['אות', { key: 'א', code: 'KeyT' }]]) if (await fire('keydown', i)) free.push(n);
  ok('מקשים רגילים, רענון והגדלה ממשיכים לעבוד', !free.length, free.join(', '));
  ok('העתקה, גזירה והדבקה חסומות', (await fire('copy')) && (await fire('cut')) && (await fire('paste')));
  ok('גרירת תמונות וטקסט חסומה', await fire('dragstart'));
  // סימון אמיתי בעכבר ובמקלדת לא תופס כלום, והלוח לא משתנה
  await page.evaluate(() => navigator.clipboard.writeText('לפני'));
  await page.mouse.move(300, 100); await page.mouse.down(); await page.mouse.move(900, 700, { steps: 6 }); await page.mouse.up();
  await page.keyboard.press('Control+a'); await page.keyboard.press('Control+c');
  ok('סימון והעתקה אמיתיים לא מעתיקים כלום', (await page.evaluate(() => getSelection().toString())) === '' && (await page.evaluate(() => navigator.clipboard.readText())) === 'לפני');
  // כפתורי "העתקת קישור" של המשחק: הדרך הרגילה והדרך החלופית
  const own = await page.evaluate(async () => { const ta = document.createElement('textarea'); ta.value = 'קישור-לחדר'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); return navigator.clipboard.readText(); });
  ok('כפתור "העתקת קישור" של המשחק עדיין עובד', own === 'קישור-לחדר', own);
  // שדה הקלדה: כותבים ומוחקים כרגיל, הדבקה חסומה
  const f = await page.evaluate(async () => { const i = document.createElement('input'); i.id = 'g-test'; i.style.cssText = 'position:fixed;top:0;left:0;z-index:99999'; document.body.prepend(i); i.focus(); return getComputedStyle(i).userSelect; });
  await page.keyboard.type('רועי'); await page.keyboard.press('Control+v'); await page.keyboard.press('Backspace');
  ok('שדות הקלדה עובדים כרגיל, בלי הדבקה', f === 'text' && (await page.inputValue('#g-test')) === 'רוע', await page.inputValue('#g-test'));
  await page.evaluate(() => document.getElementById('g-test').remove());
  // PDF אמיתי: אין בו שום טקסט
  const pdf = await page.pdf(); const fonts = /\/FontFile|\/Type\s*\/Font\b/.test(pdf.toString('latin1'));
  ok('שמירה כ-PDF יוצאת ריקה', !fonts);
  // צילום מסך
  await page.keyboard.press('PrintScreen'); await page.waitForTimeout(80);
  ok('PrintScreen: המסך לבן מיד', (await hidden()) && allWhite(await page.screenshot()));
  await page.waitForTimeout(150); ok('PrintScreen: התמונה בלוח מוחלפת', (await page.evaluate(() => navigator.clipboard.readText())).trim() === '');
  await page.waitForTimeout(2700); ok('אחרי PrintScreen המשחק חוזר לבד', !(await hidden()));
  await page.keyboard.down('Meta'); await page.keyboard.down('Shift'); await page.waitForTimeout(50);
  ok('Win+Shift+S / Cmd+Shift+4: המסך לבן עוד לפני האות האחרונה', (await hidden()) && allWhite(await page.screenshot()));
  await page.keyboard.up('Shift'); await page.keyboard.up('Meta'); await page.mouse.click(5, 5); ok('לחיצה בדף מחזירה את המשחק', !(await hidden()));
  // הדפסה
  await page.evaluate(() => dispatchEvent(new Event('beforeprint'))); const bp = await hidden(); await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  ok('חלון ההדפסה: לבן, ואחריו חוזר', bp && !(await hidden()));
  // כלי מפתחים: מחקים מנפה פתוח שממשיך אחרי כל עצירה
  await page.waitForTimeout(1500); ok('כלי מפתחים סגורים: המשחק נראה', !(await hidden()));
  const cdp = await ctx.newCDPSession(page); let stops = 0;
  cdp.on('Debugger.paused', () => { stops++; setTimeout(() => cdp.send('Debugger.resume').catch(() => {}), 300); });
  await cdp.send('Debugger.enable'); await page.waitForTimeout(2600);
  ok('כלי מפתחים פתוחים: הקוד נעצר והמסך לבן', stops > 0 && (await hidden()), 'עצירות: ' + stops);
  await cdp.send('Debugger.disable'); await page.waitForTimeout(2400); ok('סגירת הכלים מחזירה את המשחק', !(await hidden()));
  // טלפון: אין בדיקת כלי מפתחים ואין הסתרה
  const m = await (await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, locale: 'he-IL', serviceWorkers: 'block' })).newPage();
  await m.goto(BASE + '/'); await m.waitForTimeout(1500);
  ok('בטלפון המשחק נראה ועובד רגיל', !(await m.evaluate(() => document.documentElement.classList.contains('g-hide'))) && !allWhite(await m.screenshot()));
  ok('אין שגיאות בקונסול', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\n${fails.length ? 'X' : 'V'} הגנה: עברו ${pass}, נכשלו ${fails.length}`);
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
