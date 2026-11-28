// בונה בלוק עדכון (triviaNN.sh) מהתבנית: commit, טביעות sha256 של כל הקבצים, מספר השאלות והגרסה לאימות.
// הרצה (אחרי commit של קבצי המשחק): node tools/mkupdate.js NN "מה" "למה" "בוצע" "נשאר" "רעיונות"
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const [nn, what, why, done, left, ideas] = process.argv.slice(2);
if (!/^\d\d$/.test(nn || '') || !what || !why || !done || !left || !ideas) { console.error('usage: mkupdate.js NN what why done left ideas'); process.exit(1); }
for (const t of [what, why, done, left, ideas]) if (/["`$\\]/.test(t)) { console.error('טקסט לא יכול להכיל " ` $ או \\: ' + t); process.exit(1); }
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const commit = execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim();
const dirty = execSync('git status --porcelain -- server.js package.json qa.js stats.js public', { cwd: ROOT }).toString().trim();
if (dirty) { console.error('יש שינויים שלא נכנסו ל-commit:\n' + dirty); process.exit(1); }
const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]));
const files = ['server.js', 'package.json', 'qa.js', 'stats.js'].concat(walk('public')).sort();
const v = (fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8').match(/app\.js\?v=(\d+)"/) || [])[1];
const swv = (fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8').match(/'trivia-v(\d+)'/) || [])[1];
if (!v || v !== swv) { console.error(`הגרסה ב-index.html (${v}) וב-sw.js (${swv}) לא זהה`); process.exit(1); }
const qcount = require(path.join(ROOT, 'public/questions.js')).BANK.length;
const name = 'trivia' + nn;
const out = fs.readFileSync(path.join(__dirname, 'update.tpl.sh'), 'utf8')
  .replace(/__NAME__/g, name).replace(/__COMMIT__/g, commit).replace(/__COUNT__/g, String(files.length))
  .replace('__MANIFEST__', files.map((f) => `${sha(path.join(ROOT, f))} ${f}`).join('\n'))
  .replace(/__QCOUNT__/g, String(qcount)).replace(/__V__/g, v)
  .replace('__WHAT__', what).replace('__WHY__', why).replace('__DONE__', done).replace('__LEFT__', left).replace('__IDEAS__', ideas);
fs.writeFileSync(path.join(ROOT, name + '.sh'), out);
console.log(`${name}.sh: ${files.length} קבצים · commit ${commit.slice(0, 7)} · ${qcount} שאלות · גרסה ${v} · sha256 ${sha(path.join(ROOT, name + '.sh'))}`);
