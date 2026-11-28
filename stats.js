// דוח על השאלות מתוך הנתונים שהשרת אוסף: דיווחים של שחקנים, שאלות חשודות, והקשות והקלות ביותר.
// הרצה בשרת: docker exec trivia node stats.js   (קורא בלבד, לא משנה כלום)
'use strict';
const fs = require('fs');
const path = require('path');
const { BANK } = require('./public/questions.js');
const DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const MIN = Number(process.argv[2] || 8); // מינימום תשובות כדי ששאלה תיכנס לדירוג
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch { return d; } };
const stats = read('stats.json', {});
const reports = read('qreports.json', []);
const byId = new Map(BANK.map((q) => [q.id, q]));
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const line = (id, extra) => { const q = byId.get(id); return q ? `  ${id.padEnd(6)} ${extra} · ${q.q} [${q.a[0]}]` : `  ${id} ${extra} · (נמחקה מהמאגר)`; };
const rows = Object.keys(stats).filter((id) => byId.has(id)).map((id) => Object.assign({ id }, stats[id]));
const total = rows.reduce((s, r) => s + r.n, 0);
console.log(`שאלות במאגר: ${BANK.length} · שאלות שכבר נשאלו: ${rows.length} · תשובות שנספרו: ${total} · דיווחים על טעות: ${reports.length}`);
const rep = {};
reports.forEach((r) => { rep[r.id] = (rep[r.id] || 0) + 1; });
const repList = Object.keys(rep).sort((a, b) => rep[b] - rep[a]).slice(0, 15);
console.log('\nדיווחים של שחקנים על טעות בשאלה:');
if (!repList.length) console.log('  אין דיווחים.'); else repList.forEach((id) => console.log(line(id, `${rep[id]} דיווחים`)));
const enough = rows.filter((r) => r.n >= MIN);
const sus = enough.filter((r) => Math.max(r.pick[1], r.pick[2], r.pick[3]) > r.pick[0]).sort((a, b) => pct(a.ok, a.n) - pct(b.ok, b.n)).slice(0, 15);
console.log(`\nחשודות: תשובה "שגויה" נבחרה יותר מהנכונה (מינימום ${MIN} תשובות). לבדוק אם השאלה או התשובה שגויות:`);
if (!sus.length) console.log('  אין.'); else sus.forEach((r) => { const q = byId.get(r.id); const w = [1, 2, 3].sort((a, b) => r.pick[b] - r.pick[a])[0]; console.log(line(r.id, `${pct(r.ok, r.n)}% צדקו מתוך ${r.n}`) + ` · הכי נבחרה: ${q.a[w]} (${r.pick[w]})`); });
const sorted = enough.slice().sort((a, b) => pct(a.ok, a.n) - pct(b.ok, b.n));
console.log('\nהקשות ביותר:');
if (!sorted.length) console.log('  עוד אין מספיק נתונים.'); else sorted.slice(0, 10).forEach((r) => console.log(line(r.id, `${pct(r.ok, r.n)}% צדקו מתוך ${r.n} · קושי ${byId.get(r.id).d}`)));
console.log('\nהקלות ביותר:');
if (!sorted.length) console.log('  עוד אין מספיק נתונים.'); else sorted.slice(-10).reverse().forEach((r) => console.log(line(r.id, `${pct(r.ok, r.n)}% צדקו מתוך ${r.n} · קושי ${byId.get(r.id).d}`)));
const off = enough.filter((r) => { const q = byId.get(r.id); const p = pct(r.ok, r.n); return (q.d === 1 && p < 45) || (q.d === 3 && p > 80); });
console.log('\nרמת קושי שלא מתאימה למה שקורה בפועל (קלה שרוב השחקנים טועים בה, או קשה שכמעט כולם יודעים):');
if (!off.length) console.log('  אין.'); else off.slice(0, 15).forEach((r) => console.log(line(r.id, `${pct(r.ok, r.n)}% צדקו מתוך ${r.n} · קושי ${byId.get(r.id).d}`)));
