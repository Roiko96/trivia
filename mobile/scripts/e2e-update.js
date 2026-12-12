// בדיקת מסך העדכון החובה, על הגרסה שמיוצאת לדפדפן. שימוש: node scripts/e2e-update.js <תיקיית הייצוא> <מזהה של רכיב ממסך הבית>
const fs = require('fs'), path = require('path'), http = require('http'), assert = require('assert');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const DIST = process.argv[2], HOME = process.argv[3].split(',');
const app = require('../app.json').expo;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon', '.ttf': 'font/ttf' };
const IOS = 'https://apps.apple.com/il/app/id1', AND = 'https://play.google.com/store/apps/details?id=' + app.android.package;
const next = app.version.replace(/\d+$/, (n) => String(Number(n) + 1));
(async () => {
  const srv = http.createServer((req, res) => { let f = path.join(DIST, decodeURIComponent(req.url.split('?')[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'index.html'); res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f)); }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.on('listening', r));
  const b = await chromium.launch(); let n = 0;
  const open = async (test) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'he-IL' });
    const p = await ctx.newPage();
    await p.addInitScript((t) => { if (t) globalThis.__updateTest = t; window.open = (u) => { globalThis.__opened = u; return null; }; }, test);
    await p.goto('http://127.0.0.1:' + srv.address().port + '/'); await p.waitForTimeout(1500);
    return p;
  };
  const has = async (p, id) => (await p.locator(`[data-testid="${id}"]`).count()) > 0;
  const home = async (p) => { for (const h of HOME) if (await has(p, h)) return true; return false; };
  const ok = (name) => { n++; console.log('  V ' + name); };

  let p = await open({ os: 'ios', state: { ios: { version: next, url: IOS }, android: { versionCode: app.android.versionCode, url: AND } } });
  assert.ok(await has(p, 'update-gate'), 'מסך העדכון לא הופיע'); assert.ok(!(await home(p)), 'האפליקציה נטענה מאחורי מסך העדכון');
  const box = await p.locator('[data-testid="update-go"]').boundingBox(); assert.ok(box && box.height >= 44 && box.y + box.height <= 844, 'כפתור העדכון לא בגודל נגיעה או מחוץ למסך');
  await p.locator('[data-testid="update-go"]').click(); await p.waitForTimeout(300);
  const opened = await p.evaluate(() => globalThis.__opened || location.href);
  assert.ok(String(opened).startsWith(IOS), 'הכפתור לא פתח את החנות: ' + opened);
  ok('אייפון, בחנות גרסה ' + next + ': רק מסך העדכון מוצג, והכפתור פותח את App Store');
  if (process.env.UPDATE_LOOK) { p = await open({ os: 'ios', state: { ios: { version: next, url: IOS } } }); await p.screenshot({ path: process.env.UPDATE_LOOK }); }

  p = await open({ os: 'android', state: { ios: { version: next, url: IOS }, android: { versionCode: app.android.versionCode + 1, url: AND } } });
  assert.ok(await has(p, 'update-gate') && !(await home(p)));
  ok('אנדרואיד, בחנות בילד חדש יותר: רק מסך העדכון מוצג');

  p = await open({ os: 'ios', state: { ios: { version: app.version, url: IOS }, android: { versionCode: app.android.versionCode + 1, url: AND } } });
  assert.ok(!(await has(p, 'update-gate')) && (await home(p)), 'נחסם בלי סיבה');
  ok('אייפון, בחנות אותה גרסה: האפליקציה נפתחת כרגיל (עדכון באנדרואיד לא חוסם אייפון)');

  p = await open({ os: 'ios', state: { ios: { version: '9.9.9', url: 'https://evil.example/' } } });
  assert.ok(!(await has(p, 'update-gate')) && (await home(p)));
  ok('קישור שאינו לחנות: לא חוסמים ולא פותחים אותו');

  p = await open(null);
  assert.ok(!(await has(p, 'update-gate')) && (await home(p)));
  ok('בלי מידע מהשרת: האפליקציה נפתחת כרגיל');
  await b.close(); srv.close(); console.log('update e2e: ' + n + ' בדיקות עברו');
})().catch((e) => { console.error('X ' + e.message); process.exit(1); });
