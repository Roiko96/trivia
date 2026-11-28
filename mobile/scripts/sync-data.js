// מעתיק את מנוע המשחק ואת מאגר השאלות מהאתר אל האפליקציה, כדי שיהיה מקור אחד לשאלות ולניקוד.
// מריצים מתוך mobile/:  node scripts/sync-data.js        (מעתיק)
//                        node scripts/sync-data.js --check (רק בודק שהעותק זהה)
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..', 'public');
const out = path.join(__dirname, '..', 'src', 'data');
const check = process.argv.includes('--check');
const files = ['engine.js', 'questions.js', 'qrcode.js']; // qrcode.js: מחולל קוד ה-QR של האתר, לקוד ההזמנה בלובי

let bad = 0;
fs.mkdirSync(out, { recursive: true });
for (const name of files) {
  const text = fs.readFileSync(path.join(root, name), 'utf8');
  const p = path.join(out, name);
  const cur = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
  if (cur === text) continue;
  if (check) { console.log('שונה מהמקור: ' + name); bad++; } else { fs.writeFileSync(p, text); console.log('עודכן: ' + name); }
}
if (check && bad) { console.error('העותק באפליקציה לא זהה לאתר. מריצים: node scripts/sync-data.js'); process.exit(1); }
const n = require(path.join(out, 'questions.js')).BANK.length;
console.log(check ? `תקין: ${n} שאלות, זהה לאתר` : `מוכן: ${n} שאלות`);
