// בדיקת עומס מקומית: הרבה חדרים במקביל, כל אחד עם כמה טלפונים מחוברים, משחקים שלוש שאלות.
// הרצה: node test/load.js [חדרים=40] [שחקנים בחדר=8]
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOMS = Number(process.argv[2] || 40), PER = Number(process.argv[3] || 8);
const PORT = 19600 + Math.floor(Math.random() * 300);
const B = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'trivia-load-'));
const post = (p, b) => fetch(B + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, body: await r.json() }));
let errors = 0, states = 0;
function listen(code, token, onState) {
  const ctl = new AbortController();
  (async () => {
    try {
      const r = await fetch(`${B}/api/events?code=${code}&token=${token}`, { signal: ctl.signal });
      const rd = r.body.getReader(); let buf = '';
      for (;;) { const { value, done } = await rd.read(); if (done) break; buf += Buffer.from(value).toString(); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const c = buf.slice(0, i); buf = buf.slice(i + 2); const m = c.match(/^event: state\ndata: (.+)$/m); if (m) { states++; onState(JSON.parse(m[1])); } } }
    } catch (e) { if (e.name !== 'AbortError') errors++; }
  })();
  return () => ctl.abort();
}
async function room(i) {
  const T = Array.from({ length: PER }, (_, k) => `qa-load-${i}-${k}-${Date.now()}`);
  const c = await post('/api/create', { name: 'מארח' + i, token: T[0] });
  if (c.status !== 200) { errors++; return 0; }
  const code = c.body.code;
  for (let k = 1; k < PER; k++) if ((await post('/api/join', { code, name: 'ש' + k, token: T[k] })).status !== 200) errors++;
  let done; const finished = new Promise((r) => { done = r; });
  const answered = new Set(); let asked = 0;
  const closers = T.map((t, k) => listen(code, t, (s) => {
    if (s.phase === 'ask' && !answered.has(k + ':' + s.n)) {
      answered.add(k + ':' + s.n); if (k === 0) asked = s.n + 1;
      setTimeout(() => post('/api/act', { code, token: t, type: 'answer', choice: (k + s.n) % 4 }).then((r) => { if (r.status !== 200) errors++; }).catch(() => errors++), Math.max(0, s.q.startsAt - s.ts) + 20 + k * 5);
    }
    if (k === 0 && s.phase === 'reveal') post('/api/act', { code, token: t, type: 'next' }).catch(() => {});
    if (k === 0 && s.phase === 'end') done();
  }));
  await new Promise((r) => setTimeout(r, 300));
  await post('/api/act', { code, token: T[0], type: 'settings', count: 5 });
  if ((await post('/api/act', { code, token: T[0], type: 'start' })).status !== 200) errors++;
  await Promise.race([finished, new Promise((r) => setTimeout(() => { errors++; r(); }, 60000))]);
  for (const t of T) await post('/api/act', { code, token: t, type: 'leave' }).catch(() => {});
  closers.forEach((f) => f());
  return asked;
}
(async () => {
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: DATA, LEAD_MS: '400', REVEAL_MS: '400', JOKE_MS: '0' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => child.stdout.on('data', (d) => { if (/trivia on/.test(String(d))) r(); }));
  const t0 = Date.now();
  const asked = await Promise.all(Array.from({ length: ROOMS }, (_, i) => room(i)));
  const ms = Date.now() - t0;
  const health = await fetch(B + '/api/health').then((r) => r.json());
  const mem = Number(fs.readFileSync(`/proc/${child.pid}/status`, 'utf8').match(/VmRSS:\s+(\d+)/)[1]) / 1024;
  console.log(`load: ${ROOMS} חדרים × ${PER} טלפונים = ${ROOMS * PER} חיבורים חיים · ${asked.reduce((a, b) => a + b, 0)} שאלות · ${states} עדכונים · ${ms}ms · זיכרון ${mem.toFixed(0)}MB · חדרים שנשארו ${health.rooms} · שגיאות ${errors}`);
  await new Promise((r) => { child.on('exit', r); child.kill('SIGTERM'); });
  fs.rmSync(DATA, { recursive: true, force: true });
  process.exit(errors || health.rooms !== 0 || asked.some((a) => a !== 5) ? 1 : 0);
})();
