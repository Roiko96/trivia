// בונה את install.sh מהתבנית: מכניס את ה-commit ואת טביעת sha256 של כל קובץ שמותקן בשרת.
// הרצה (אחרי commit של קבצי המשחק): node tools/mkinstall.js [commit]
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const commit = process.argv[2] || execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim();
const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]));
const files = ['server.js', 'package.json', 'qa.js'].concat(walk('public')).sort();
const manifest = files.map((f) => `${sha(path.join(ROOT, f))} ${f}`).join('\n');
const out = fs.readFileSync(path.join(__dirname, 'install.tpl.sh'), 'utf8')
  .replace(/__COMMIT__/g, commit).replace(/__COUNT__/g, String(files.length)).replace('__MANIFEST__', manifest);
fs.writeFileSync(path.join(ROOT, 'install.sh'), out);
console.log(`install.sh: ${files.length} קבצים · commit ${commit.slice(0, 7)} · sha256 ${sha(path.join(ROOT, 'install.sh'))}`);
