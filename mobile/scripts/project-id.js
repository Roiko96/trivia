// מזהה הפרויקט ב-Expo (נוצר ב-eas init). get מדפיס אותו, set <id> כותב אותו ל-app.json.
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'app.json');
const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
const [cmd, id] = process.argv.slice(2);
const cur = (((cfg.expo || {}).extra || {}).eas || {}).projectId || '';
if (cmd === 'set' && /^[0-9a-f-]{36}$/.test(id || '')) {
  cfg.expo.extra = { ...(cfg.expo.extra || {}), eas: { ...((cfg.expo.extra || {}).eas || {}), projectId: id } };
  if (!cfg.expo.owner) cfg.expo.owner = 'roikodev';
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
  console.log(id);
} else console.log(cur);
