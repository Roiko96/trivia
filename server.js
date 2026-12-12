// טריוויה - אונליין · שרת המשחק. בלי תלויות: קבצים סטטיים, API, עדכונים חיים (SSE), שעון שאלות וניקוד.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const E = require('./public/engine.js');
const { BANK, JOKES, FACTS } = require('./public/questions.js');

const PORT = Number(process.env.PORT) || 8788;
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC = path.join(__dirname, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'rooms.json');
const REPORTS_FILE = path.join(DATA_DIR, 'reports.json');
const STATS_FILE = path.join(DATA_DIR, 'stats.json'); // סטטיסטיקה אנונימית לכל שאלה: כמה ענו, כמה צדקו, ומה בחרו
const QREPORTS_FILE = path.join(DATA_DIR, 'qreports.json'); // דיווחים של שחקנים על טעות בשאלה

const MAX_ROOMS = Number(process.env.MAX_ROOMS || 20000); // תקרת בטיחות בלבד, לא מגבלה על הקהל
const MAX_PLAYERS = 12; // עד 12 משתתפים בחדר
const MAX_STREAMS = 40; // חיבורים חיים לחדר אחד (כמה לשוניות לכל שחקן)
// וסת עומס: תקרת חיבורים חיים לכל השרת. מותאמת ל-nginx של השרת (4 תהליכים x 768 חיבורים, שני חיבורים לכל שחקן,
// ומשותף לכל האתרים), כך שהמשחק לעולם לא תופס את כל הקווים ולא מפריע לאתרים האחרים.
const MAX_CONNS = Number(process.env.MAX_CONNS || 800);
const MAX_LAG = Number(process.env.MAX_LAG || 250); // אלפיות שנייה של עיכוב בתגובה שמעליהן חדרים חדשים מחכים
const MAX_RSS = Number(process.env.MAX_RSS_MB || 700) * 1048576; // תקרת זיכרון שמעליה חדרים חדשים מחכים
const ROOM_TTL = 18 * 3600e3;
const LEAD_MS = Number(process.env.LEAD_MS || 3000); // זמן לקרוא את השאלה לפני שהתשובות נפתחות
const REVEAL_MS = Number(process.env.REVEAL_MS || 8000);
const JOKE_MS = Number(process.env.JOKE_MS || 4000); // תוספת זמן כשיש בדיחה
const JOKE_EVERY = Number(process.env.JOKE_EVERY || 3);
const GRACE_MS = 350; // תשובה שיצאה בזמן ונתקעה רגע ברשת
const TRUST_CF = process.env.TRUST_CF === '1'; // רק אם האתר יושב מאחורי הענן הכתום של Cloudflare
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const AVATARS = ['🦊', '🐼', '🦁', '🐸', '🐙', '🦄', '🐯', '🐨', '🐵', '🐧', '🦉', '🐲', '🦖', '🐳', '🦋', '🐝', '🦩', '🐢', '🦔', '🐺', '🐰', '🐱', '🐶', '🦒', '🐘', '🦜', '🐬', '🦀', '🐞', '🦥', '🦦', '🐿️', '🦚', '🐮', '🐷', '🐔', '🦈', '🐊', '🦓', '🐹'];
const COLORS = ['#0B63CE', '#C2255C', '#17753A', '#A84B00', '#7B3FC4', '#0A7285', '#8A6500', '#B5367E', '#4B49C9', '#7A5A32', '#2A6FB8', '#4C7A12'];
const REACTIONS = ['laugh', 'fire', 'shock', 'clap', 'brain', 'skull'];
const BY_ID = new Map(BANK.map((q) => [q.id, q]));

/** @type {Map<string, any>} */
const rooms = new Map();
/** @type {Map<string, Set<any>>} code -> set of {res, token} */
const streams = new Map();
/** @type {Map<string, any>} code -> timeout */
const timers = new Map();
let totalStreams = 0; // כמה טלפונים מחוברים כרגע בלייב, בכל החדרים

// מד עומס: בודק כל חצי שנייה בכמה השרת מתעכב. אם הוא מתחיל להאט, חדרים חדשים מחכים רגע,
// ומי שכבר משחק ממשיך בלי להרגיש.
let lagMs = 0;
let lagAt = Date.now();
setInterval(() => {
  const t = Date.now();
  lagMs = Math.round(lagMs * 0.7 + Math.max(0, t - lagAt - 500) * 0.3);
  lagAt = t;
}, 500).unref();
const crowded = () => rooms.size >= MAX_ROOMS || totalStreams >= MAX_CONNS * 0.9 || lagMs > MAX_LAG || process.memoryUsage.rss() > MAX_RSS;

// ---------- helpers ----------
const now = () => Date.now();
const rnd = (n) => crypto.randomInt(n);
const pick = (arr) => arr[rnd(arr.length)];
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const newId = () => crypto.randomBytes(6).toString('base64url');
const hash = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };

function newCode() {
  for (let i = 0; i < 200; i++) {
    let c = '';
    for (let j = 0; j < 4; j++) c += CODE_ABC[rnd(CODE_ABC.length)];
    if (!rooms.has(c)) return c;
  }
  throw new Error('no codes');
}

function hostOf(room) {
  const owner = room.players.find((p) => p.id === room.ownerId);
  if (owner && (owner.conns > 0 || now() - owner.lastSeen < 90e3)) return owner.id;
  const online = room.players.find((p) => p.conns > 0);
  return (online || owner || room.players[0] || {}).id || null;
}

// מה שכל טלפון רואה. בזמן שאלה התשובה הנכונה וההסבר לא יוצאים מהשרת.
function publicState(room, token) {
  const me = room.players.find((p) => p.token === token);
  const q = room.q;
  const showQ = q && (room.phase === 'ask' || room.phase === 'reveal');
  return {
    code: room.code,
    phase: room.phase,
    settings: room.settings,
    hostId: hostOf(room),
    you: me ? me.id : null,
    max: MAX_PLAYERS,
    players: room.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, score: p.score, streak: p.streak, ok: p.ok, online: p.conns > 0 })),
    n: room.n,
    total: room.total,
    q: showQ ? {
      text: q.text, opts: q.opts, img: (BY_ID.get(q.id) || {}).img || null, startsAt: q.startsAt, endsAt: q.endsAt,
      answered: Object.keys(q.answers),
      mine: me && q.answers[me.id] ? q.answers[me.id].c : null,
    } : null,
    reveal: room.phase === 'reveal' ? room.last : null,
    final: room.phase === 'end' ? room.final : null,
    ts: now(),
  };
}

function send(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function broadcast(room) {
  room.updatedAt = now();
  scheduleSave();
  const set = streams.get(room.code);
  if (!set) return;
  for (const s of set) send(s.res, 'state', publicState(room, s.token));
}

function broadcastEvent(room, event, data) {
  const set = streams.get(room.code);
  if (!set) return;
  for (const s of set) send(s.res, event, data);
}

// ---------- reports and names ----------
function logReport(room, by, target) {
  try {
    let list = [];
    try { list = JSON.parse(fs.readFileSync(REPORTS_FILE, 'utf8')) || []; } catch { list = []; }
    const cut = Date.now() - 90 * 24 * 3600e3;
    list = list.filter((r) => r && r.t > cut).slice(-2000);
    list.push({ t: Date.now(), code: room.code, by: String(by.name).slice(0, 16), name: String(target.name).slice(0, 16), qa: /^qa-/.test(String(by.token)) || undefined });
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(REPORTS_FILE, JSON.stringify(list));
  } catch { /* best effort */ }
}
// כינוי פוגעני לא נכנס לחדר
const BAD_NAME = /זונה|שרמוט|מניאק|כוס ?אמ|כוסאמ|בן ?זונ|מזדיינ|היטלר|נאצי|סקס|פורנו|fuck|shit|bitch|cunt|nigg|hitler|nazi|porn|sex/i;
function badName(n) { return BAD_NAME.test(String(n).replace(/[\s._\-*]+/g, '')) || BAD_NAME.test(String(n)); }

// ---------- סטטיסטיקה ודיווחים על שאלות: בלי שום פרט על השחקנים ----------
let stats = {};
let statsDirty = false;
function bumpStats(room) {
  const q = room.q;
  if (!q || !q.order || isQaRoom(room)) return;
  const s = stats[q.id] || (stats[q.id] = { n: 0, ok: 0, miss: 0, pick: [0, 0, 0, 0] });
  for (const p of room.players) {
    const a = q.answers[p.id];
    if (!a && !(p.conns > 0)) continue; // מי שהתנתק לא נספר
    s.n++;
    if (!a) { s.miss++; continue; }
    s.pick[q.order[a.c]]++; // לפי הסדר במאגר: 0 היא התשובה הנכונה
    if (a.c === q.correct) s.ok++;
  }
  statsDirty = true;
}
function logQuestionReport(id) {
  try {
    let list = [];
    try { list = JSON.parse(fs.readFileSync(QREPORTS_FILE, 'utf8')) || []; } catch { list = []; }
    const cut = Date.now() - 180 * 24 * 3600e3;
    list = list.filter((r) => r && r.t > cut).slice(-5000);
    list.push({ t: Date.now(), id });
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(QREPORTS_FILE, JSON.stringify(list));
  } catch { /* best effort */ }
}

// ---------- game flow ----------
function clearTimer(room) {
  const t = timers.get(room.code);
  if (t) { clearTimeout(t); timers.delete(room.code); }
}
function arm(room, at, fn) {
  clearTimer(room);
  const t = setTimeout(() => {
    timers.delete(room.code);
    if (rooms.get(room.code) !== room) return;
    try { fn(room); broadcast(room); } catch (e) { console.error('timer failed', e); }
  }, Math.max(0, at - now()));
  timers.set(room.code, t);
}

function setQuestion(room) {
  const src = BY_ID.get(room.ids[room.n]);
  const q = E.prepare(src, rnd);
  const startsAt = now() + LEAD_MS;
  room.q = { id: q.id, text: q.text, opts: q.opts, correct: q.correct, order: q.order, x: q.x, startsAt, endsAt: startsAt + room.settings.secs * 1000, answers: {} };
  room.phase = 'ask';
  room.last = null;
  arm(room, room.q.endsAt + GRACE_MS, reveal);
}

// דירוג קושי מדוד: כל 10 דקות מחשבים מחדש לפי הסטטיסטיקה האנונימית של התשובות (stats). ראו E.calibrate.
const CAL_MIN = Number(process.env.CAL_MIN) || 40; // כמה תשובות צריך לפני שסומכים על המדידה של שאלה
let cal = { at: 0, bank: BANK, changed: 0 };
function bankNow() {
  if (now() - cal.at > 10 * 60e3) {
    const c = E.calibrate(BANK, stats, CAL_MIN);
    // רמת "קל" חייבת מספיק שאלות קלות. אם המדידה מרוקנת אותה, נשארים עם הדירוג הכתוב
    cal = c.bank.filter((q) => q.d === 1).length >= 60 ? { at: now(), bank: c.bank, changed: c.changed } : { at: now(), bank: BANK, changed: 0 };
  }
  return cal.bank;
}

function startGame(room) {
  const picked = E.pickQuestions(bankNow(), { count: room.settings.count, level: room.settings.level, pack: room.settings.pack || 'all', used: room.used }, rnd);
  if (picked.reset) room.used = [];
  room.ids = picked.list.map((q) => q.id);
  room.used = room.used.concat(room.ids).slice(-BANK.length);
  room.total = room.ids.length;
  room.n = 0;
  room.final = null;
  room.jokes = E.shuffle(JOKES.map((_, i) => i), rnd);
  room.facts = E.shuffle(FACTS.map((_, i) => i), rnd);
  room.breaks = 0;
  room.players.forEach(E.resetStats);
  room.games = (room.games || 0) + 1;
  setQuestion(room);
}

function reveal(room) {
  if (room.phase !== 'ask' || !room.q) return;
  const q = room.q;
  const dur = q.endsAt - q.startsAt;
  const counts = [0, 0, 0, 0];
  const results = {};
  for (const p of room.players) {
    const a = q.answers[p.id] || null;
    if (a) counts[a.c]++;
    results[p.id] = E.applyAnswer(p, a, q.correct, dur);
  }
  bumpStats(room);
  const lastQ = room.n + 1 >= room.total;
  // הפסקה קצרה אחרי כל שאלה שלישית: פעם בדיחה, פעם "הידעת?"
  let joke = null, jk = null;
  if (!lastQ && (room.n + 1) % JOKE_EVERY === 0) {
    room.breaks = (room.breaks || 0) + 1;
    if (room.breaks % 2 === 0 && room.facts && room.facts.length) { joke = FACTS[room.facts.pop()]; jk = 'fact'; }
    else if (room.jokes && room.jokes.length) { joke = JOKES[room.jokes.pop()]; jk = 'joke'; }
  }
  room.phase = 'reveal';
  room.last = { n: room.n, id: q.id, correct: q.correct, x: q.x, counts, results, joke, jk, nextAt: now() + REVEAL_MS + (joke ? JOKE_MS : 0), lastQ };
  arm(room, room.last.nextAt, advance);
}

function advance(room) {
  if (room.phase !== 'reveal') return;
  if (room.n + 1 >= room.total) return endGame(room);
  room.n++;
  setQuestion(room);
}

function endGame(room) {
  clearTimer(room);
  const asked = room.phase === 'reveal' ? room.n + 1 : room.n; // כמה שאלות באמת נשאלו עד הסוף
  room.phase = 'end';
  room.q = null;
  room.last = null;
  room.final = { asked, titles: E.titles(room.players, asked) };
}

function allAnswered(room) {
  const present = room.players.filter((p) => p.conns > 0);
  return present.length > 0 && present.every((p) => room.q.answers[p.id]);
}

function addPlayer(room, name, token) {
  const usedA = new Set(room.players.map((p) => p.avatar));
  const usedC = new Set(room.players.map((p) => p.color));
  const avatar = pick(AVATARS.filter((a) => !usedA.has(a)).concat(usedA.size >= AVATARS.length ? AVATARS : []));
  const color = pick(COLORS.filter((c) => !usedC.has(c)).concat(usedC.size >= COLORS.length ? COLORS : []));
  const p = { id: newId(), token, name, avatar, color, conns: 0, lastSeen: now(), joinedAt: now() };
  E.resetStats(p);
  room.players.push(p);
  return p;
}

function removePlayer(room, p) {
  room.players = room.players.filter((x) => x !== p);
  if (room.q) delete room.q.answers[p.id];
  if (room.ownerId === p.id) room.ownerId = (room.players.find((x) => x.conns > 0) || room.players[0] || {}).id || null;
  const set = streams.get(room.code);
  if (set) for (const s of [...set]) if (s.token === p.token) { try { send(s.res, 'gone', { reason: 'removed' }); s.res.end(); } catch { /* closed */ } set.delete(s); }
}

function act(room, me, b) {
  const host = hostOf(room) === me.id;
  switch (b.type) {
    case 'settings': {
      if (!host) return 'רק מי שפתח את החדר משנה הגדרות';
      if (room.phase !== 'lobby' && room.phase !== 'end') return 'אי אפשר לשנות באמצע משחק';
      if (b.count != null) { if (!E.COUNTS.includes(b.count)) return 'מספר שאלות לא תקין'; room.settings.count = b.count; }
      if (b.secs != null) { if (!E.SECS.includes(b.secs)) return 'זמן לא תקין'; room.settings.secs = b.secs; }
      if (b.level != null) { if (!E.LEVELS.includes(b.level)) return 'רמה לא תקינה'; room.settings.level = b.level; }
      if (b.pack != null) { if (!E.PACK_KEYS.includes(b.pack)) return 'חבילה לא תקינה'; room.settings.pack = b.pack; }
      return null;
    }
    case 'lock': { // נעילת החדר: אף אחד חדש לא מצטרף. מי שכבר בחדר ממשיך וחוזר כרגיל.
      if (!host) return 'רק מי שפתח את החדר נועל אותו';
      room.settings.locked = b.on === true;
      return null;
    }
    case 'avatar': {
      if (!AVATARS.includes(b.avatar)) return 'דמות לא תקינה';
      if (room.players.some((p) => p !== me && p.avatar === b.avatar)) return 'הדמות הזאת כבר תפוסה';
      me.avatar = b.avatar;
      return null;
    }
    case 'start': {
      if (!host) return 'רק מי שפתח את החדר מתחיל';
      if (room.phase !== 'lobby' && room.phase !== 'end') return 'המשחק כבר רץ';
      startGame(room);
      return null;
    }
    case 'answer': {
      if (room.phase !== 'ask' || !room.q) return 'אין שאלה פתוחה';
      const q = room.q;
      if (!Number.isInteger(b.choice) || b.choice < 0 || b.choice > 3) return 'תשובה לא תקינה';
      if (q.answers[me.id]) return 'כבר ענית';
      const t = now();
      if (t < q.startsAt - 200) return 'עוד רגע';
      if (t > q.endsAt + GRACE_MS) return 'הזמן נגמר';
      q.answers[me.id] = { c: b.choice, ms: Math.min(q.endsAt - q.startsAt, Math.max(0, t - q.startsAt)) };
      if (allAnswered(room)) { clearTimer(room); reveal(room); }
      return null;
    }
    case 'next': {
      if (!host) return 'רק מי שפתח את החדר ממשיך';
      if (room.phase !== 'reveal') return 'אין מה לדלג';
      clearTimer(room);
      advance(room);
      return null;
    }
    case 'stop': {
      if (!host) return 'רק מי שפתח את החדר מסיים';
      if (room.phase !== 'ask' && room.phase !== 'reveal') return 'אין משחק פעיל';
      endGame(room);
      return null;
    }
    case 'lobby': {
      if (!host) return 'רק מי שפתח את החדר חוזר ללובי';
      if (room.phase !== 'end') return 'המשחק עוד רץ';
      room.phase = 'lobby';
      room.final = null;
      room.players.forEach(E.resetStats);
      return null;
    }
    case 'leave': {
      removePlayer(room, me);
      if (room.phase === 'ask' && room.q && allAnswered(room)) { clearTimer(room); reveal(room); }
      return null;
    }
    case 'kick': {
      if (!host) return 'רק מי שפתח את החדר מסיר שחקנים';
      const target = room.players.find((p) => p.id === b.id);
      if (!target || target === me) return 'שחקן לא נמצא';
      removePlayer(room, target);
      room.settings.locked = true; // מי שהוסר לא יכול לחזור עם הקוד. המארח יכול לפתוח את החדר שוב
      if (room.phase === 'ask' && room.q && allAnswered(room)) { clearTimer(room); reveal(room); }
      return null;
    }
    case 'report': {
      const target = room.players.find((p) => p.id === b.id);
      if (!target || target === me) return 'שחקן לא נמצא';
      if (me.lastReport && now() - me.lastReport < 5000) return null;
      me.lastReport = now();
      logReport(room, me, target);
      return null;
    }
    default:
      return 'פעולה לא מוכרת';
  }
}

// ---------- persistence ----------
let saveTimer = null;
const snapshot = () => [...rooms.values()].map((r) => ({ ...r, players: r.players.map((p) => ({ ...p, conns: 0 })) }));
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DATA_FILE + '.tmp', JSON.stringify(snapshot()));
      fs.renameSync(DATA_FILE + '.tmp', DATA_FILE);
      if (statsDirty) { statsDirty = false; fs.writeFileSync(STATS_FILE + '.tmp', JSON.stringify(stats)); fs.renameSync(STATS_FILE + '.tmp', STATS_FILE); }
    } catch (e) { console.error('save failed', e.message); }
  }, 1500);
}
function isQaRoom(r) { return r.players.length > 0 && r.players.every((p) => /^qa-/.test(String(p.token))); }
function load() {
  try {
    const st = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
    for (const id of Object.keys(st)) if (BY_ID.has(id) && st[id] && Array.isArray(st[id].pick)) stats[id] = st[id];
  } catch { /* אין עדיין סטטיסטיקה */ }
  try {
    const arr = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    for (const r of arr) {
      if (now() - r.updatedAt > ROOM_TTL) continue;
      if (!r.players.length || isQaRoom(r)) continue; // חדרים ריקים וחדרי בדיקה של העדכונים
      if (r.ids && r.ids.some((id) => !BY_ID.has(id))) { r.phase = 'lobby'; r.q = null; r.last = null; r.final = null; } // שאלה שהוסרה מהמאגר
      r.players.forEach((p) => { p.conns = 0; });
      rooms.set(r.code, r);
      // משחק שנקטע בהפעלה מחדש ממשיך מאותה נקודה
      if (r.phase === 'ask' && r.q) arm(r, r.q.endsAt + GRACE_MS, reveal);
      else if (r.phase === 'reveal' && r.last) arm(r, r.last.nextAt, advance);
    }
    console.log(`loaded ${rooms.size} rooms`);
  } catch { /* first run */ }
}
function dropRoom(room) {
  clearTimer(room);
  const set = streams.get(room.code);
  if (set) { for (const s of set) { try { send(s.res, 'gone', { reason: 'no-room' }); s.res.end(); } catch { /* closed */ } } streams.delete(room.code); }
  rooms.delete(room.code);
  scheduleSave();
}

// ---------- limits ----------
const floodLimiter = new Map(); // הצפה: יותר מ-1,500 פעולות בעשר שניות מאותה כתובת
const missLimiter = new Map(); // ניחוש קודים: יותר מ-40 חדרים שלא קיימים בעשר דקות
const createLimiter = new Map(); // יותר מ-30 חדרים חדשים בעשר דקות
const flagLimiter = new Map(); // יותר מ-30 דיווחים על שאלות בעשר דקות
function tooMany(map, ip, windowMs, max) {
  const t = now();
  let e = map.get(ip);
  if (!e || t - e.t > windowMs) { e = { t, n: 0 }; map.set(ip, e); }
  e.n++;
  return e.n > max;
}
function limited(ip) {
  const t = now();
  const arr = (createLimiter.get(ip) || []).filter((x) => t - x < 10 * 60e3);
  arr.push(t);
  createLimiter.set(ip, arr);
  return arr.length > 30;
}
setInterval(() => {
  for (const [code, r] of rooms) {
    if (now() - r.updatedAt > ROOM_TTL && !(streams.get(code) || new Set()).size) dropRoom(r);
    else if ((!r.players.length || isQaRoom(r)) && now() - r.updatedAt > 5 * 60e3) dropRoom(r);
  }
  const t = now();
  for (const [ip, arr] of createLimiter) if (!arr.some((x) => t - x < 10 * 60e3)) createLimiter.delete(ip);
  for (const m of [floodLimiter, missLimiter, flagLimiter]) for (const [ip, e] of m) if (t - e.t > 10 * 60e3) m.delete(ip);
}, 10 * 60e3).unref();

// ---------- שאלת היום (לווידג׳טים ולאפליקציה): אותה שאלה לכולם באותו יום ----------
const EASY = BANK.filter((q) => q.d === 2 && !q.img); // שאלת היום: רמה בינונית (מגרסה 8, קודם הייתה קלה) ובלי תמונה, כדי שתתאים גם לווידג׳ט
function daily(day) {
  let seed = hash('trivia:' + day);
  const next = (n) => { seed = (seed + 0x6D2B79F5) >>> 0; let x = seed; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * n); };
  const q = E.prepare(EASY[next(EASY.length)], next);
  return { date: day, text: q.text, opts: q.opts, correct: q.correct, x: q.x };
}

// שאלת היום: כמה ענו וכמה צדקו היום. ספירה בלבד, מתאפסת בכל יום, נשמרת בקובץ data/daily.json
const DAILY_FILE = path.join(DATA_DIR, 'daily.json');
let dstat = { date: '', n: 0, ok: 0 };
let dailyTimer = null;
const dailyLimiter = new Map(); // כמה תשובות נספרו היום מכל כתובת (עד 30, כדי שאי אפשר יהיה לנפח את הספירה)
const dayNow = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
function dstatFor(day) { if (dstat.date !== day) { dstat = { date: day, n: 0, ok: 0 }; dailyLimiter.clear(); } return dstat; }
function writeDaily() { try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(DAILY_FILE + '.tmp', JSON.stringify(dstat)); fs.renameSync(DAILY_FILE + '.tmp', DAILY_FILE); } catch (e) { console.error('daily save failed', e.message); } }
function saveDaily() { if (!dailyTimer) { dailyTimer = setTimeout(() => { dailyTimer = null; writeDaily(); }, 1500); dailyTimer.unref(); } }
try { const d = JSON.parse(fs.readFileSync(DAILY_FILE, 'utf8')); if (d && typeof d.date === 'string' && d.n >= 0 && d.ok >= 0 && d.ok <= d.n) dstat = { date: d.date, n: d.n, ok: d.ok }; } catch { /* עוד אין */ }

// ---------- http ----------
const APP_ID = 'com.roikodev.trivia';
const AASA = JSON.stringify({ applinks: { apps: [], details: [{ appID: '22UJU5D3F4.' + APP_ID, paths: ['/????'], appIDs: ['22UJU5D3F4.' + APP_ID], components: [{ '/': '/????', comment: 'room link' }] }] } });
// אנדרואיד מאמת את הקישורים לפי טביעת מפתח החתימה, שנודעת רק אחרי הבנייה הראשונה.
// שמים אותה בקובץ data/android-fingerprints.txt (טביעה בשורה), בלי להפעיל מחדש. עד אז הרשימה ריקה.
let linksCache = { at: 0, body: '[]' };
function assetLinks() {
  if (now() - linksCache.at < 60e3) return linksCache.body;
  let prints = [];
  try { prints = fs.readFileSync(path.join(DATA_DIR, 'android-fingerprints.txt'), 'utf8').split(/\s+/).filter((x) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x)); } catch { /* עוד אין */ }
  const body = JSON.stringify(prints.length ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: prints } }] : []);
  linksCache = { at: now(), body };
  return body;
}
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 8192) { const e = new Error('too big'); e.tooBig = true; reject(e); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); resolve(v && typeof v === 'object' ? v : {}); } catch { resolve({}); }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' || /^\/[A-Za-z]{4}\/?$/.test(pathname) ? '/index.html' : pathname;
  let file;
  try { file = path.join(PUBLIC, path.normalize(decodeURIComponent(rel)).replace(/^(\.\.[/\\])+/, '')); } catch { file = ''; }
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      // קובץ שלא קיים: נכס חסר מחזיר 404, וכל כתובת אחרת מגישה את המשחק
      if (/\.[a-z0-9]{2,12}$/i.test(rel) && !rel.endsWith('.html')) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('not found'); }
      file = path.join(PUBLIC, 'index.html');
      rel = '/index.html';
    }
    const ext = path.extname(file);
    const noCache = ext === '.html' || rel === '/sw.js' || ext === '.webmanifest';
    const head = {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      'Cache-Control': noCache ? 'no-cache' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    };
    if (ext === '.html') head['Content-Security-Policy'] = CSP;
    res.writeHead(200, head);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',').map((x) => x.trim()).filter(Boolean);
  // הכתובת האמיתית מגיעה מ-nginx (X-Forwarded-For = $remote_addr). כותרת של Cloudflare נחשבת רק אם הופעל TRUST_CF,
  // אחרת כל גולש היה יכול לזייף אותה ולעקוף את ההגבלות.
  const cf = TRUST_CF ? String(req.headers['cf-connecting-ip'] || '') : '';
  const ip = String(cf || fwd[fwd.length - 1] || req.socket.remoteAddress || '').slice(0, 64);
  const direct = !fwd.length && !cf; // פנייה ישירה מהשרת עצמו (בדיקות העדכון), בלי nginx
  if (!direct && req.method === 'POST' && tooMany(floodLimiter, ip, 10e3, 1500)) return json(res, 429, { error: 'יותר מדי בקשות, נסו עוד רגע' });

  try {
    if (p === '/api/health') return json(res, 200, { ok: true, rooms: rooms.size, questions: BANK.length, live: totalStreams, cap: MAX_CONNS, lag: lagMs, cal: (bankNow(), cal.changed) });

    // קישור לחדר (https://trivia.roikodev.com/ABCD) נפתח ישר באפליקציה אצל מי שהתקין אותה. בלי האפליקציה: האתר הרגיל.
    if (p === '/.well-known/apple-app-site-association' || p === '/apple-app-site-association') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' });
      return res.end(AASA);
    }
    if (p === '/.well-known/assetlinks.json') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=600' });
      return res.end(assetLinks());
    }

    if (p === '/api/daily' && req.method === 'GET') {
      const day = dayNow();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=600', 'Access-Control-Allow-Origin': '*' });
      const ds = dstatFor(day);
      return res.end(JSON.stringify(Object.assign(daily(day), { n: ds.n, ok: ds.ok })));
    }

    // תשובה לשאלת היום: נספרת רק הבחירה (נכון או לא), בלי שם, בלי טוקן ובלי כתובת. מחזיר כמה ענו וכמה צדקו היום
    if (p === '/api/daily/answer' && req.method === 'POST') {
      const b = await readBody(req);
      const day = dayNow(), ds = dstatFor(day), pick = Number(b.pick);
      if (b.date === day && Number.isInteger(pick) && pick >= 0 && pick <= 3 && !/^qa-/.test(String(b.token || ''))) {
        const c = (dailyLimiter.get(ip) || 0) + 1;
        dailyLimiter.set(ip, c);
        if (direct || c <= 30) { ds.n++; if (pick === daily(day).correct) ds.ok++; saveDaily(); }
      }
      return json(res, 200, { date: day, n: ds.n, ok: ds.ok });
    }

    if (p === '/api/qreport' && req.method === 'POST') {
      const b = await readBody(req);
      const id = clean(b.id, 12);
      if (!BY_ID.has(id)) return json(res, 400, { error: 'שאלה לא מוכרת' });
      if (!direct && tooMany(flagLimiter, ip, 10 * 60e3, 30)) return json(res, 429, { error: 'יותר מדי דיווחים, נסו עוד כמה דקות' });
      if (!/^qa-/.test(String(b.token || ''))) logQuestionReport(id);
      return json(res, 200, { ok: true });
    }

    if (p === '/api/create' && req.method === 'POST') {
      const b = await readBody(req);
      const name = clean(b.name, 16);
      const token = clean(b.token, 64);
      if (!name) return json(res, 400, { error: 'צריך שם' });
      if (badName(name)) return json(res, 400, { error: 'השם הזה לא מתאים. בוחרים שם אחר' });
      if (token.length < 16) return json(res, 400, { error: 'טוקן חסר' });
      if (!direct && limited(ip)) return json(res, 429, { error: 'יותר מדי חדרים, נסו עוד רגע' });
      if (crowded()) return json(res, 503, { error: 'השרת עמוס כרגע. מנסים שוב בעוד דקה' });
      const room = {
        code: newCode(), createdAt: now(), updatedAt: now(), ownerId: null,
        phase: 'lobby', settings: { count: 10, secs: 15, level: 'mix', pack: 'all' },
        players: [], ids: [], n: 0, total: 0, q: null, last: null, final: null, used: [], jokes: [], games: 0,
      };
      const me = addPlayer(room, name, token);
      room.ownerId = me.id;
      rooms.set(room.code, room);
      scheduleSave();
      return json(res, 200, { code: room.code });
    }

    if (p === '/api/join' && req.method === 'POST') {
      const b = await readBody(req);
      const room = rooms.get(clean(b.code, 4).toUpperCase());
      if (!room) {
        if (!direct && tooMany(missLimiter, ip, 10 * 60e3, 40)) return json(res, 429, { error: 'יותר מדי ניסיונות, נסו עוד כמה דקות' });
        return json(res, 404, { error: 'החדר לא נמצא' });
      }
      const name = clean(b.name, 16);
      const token = clean(b.token, 64);
      if (token.length < 16) return json(res, 400, { error: 'טוקן חסר' });
      let me = room.players.find((x) => x.token === token);
      if (!me) {
        if (!name) return json(res, 400, { error: 'צריך שם' });
        if (badName(name)) return json(res, 400, { error: 'השם הזה לא מתאים. בוחרים שם אחר' });
        if (room.settings.locked) return json(res, 403, { error: 'החדר נעול. מבקשים ממי שפתח אותו לפתוח את הנעילה' });
        if (room.players.length >= MAX_PLAYERS) return json(res, 403, { error: `החדר מלא: עד ${MAX_PLAYERS} משתתפים` });
        if (totalStreams >= MAX_CONNS) return json(res, 503, { error: 'השרת עמוס כרגע. מנסים שוב בעוד דקה' });
        me = addPlayer(room, name, token);
      } else if (name && !badName(name)) {
        me.name = name;
      }
      broadcast(room);
      return json(res, 200, { code: room.code, id: me.id });
    }

    if (p === '/api/events' && req.method === 'GET') {
      const room = rooms.get(String(url.searchParams.get('code') || '').toUpperCase());
      const token = String(url.searchParams.get('token') || '');
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write('retry: 1500\n\n');
      const me = room && room.players.find((x) => x.token === token);
      if (!room || !me) {
        send(res, 'gone', { reason: room ? 'not-member' : 'no-room' });
        return res.end();
      }
      if ((streams.get(room.code) || new Set()).size >= MAX_STREAMS) { send(res, 'gone', { reason: 'busy' }); return res.end(); }
      if (totalStreams >= MAX_CONNS) { send(res, 'gone', { reason: 'server-busy' }); return res.end(); }
      totalStreams++;
      const s = { res, token };
      if (!streams.has(room.code)) streams.set(room.code, new Set());
      streams.get(room.code).add(s);
      me.conns++;
      me.lastSeen = now();
      broadcast(room);
      const hb = setInterval(() => {
        res.write('event: ping\ndata: 1\n\n');
        const pl = room.players.find((x) => x.token === token);
        if (pl) pl.lastSeen = now();
      }, 15000);
      req.on('close', () => {
        clearInterval(hb);
        totalStreams = Math.max(0, totalStreams - 1);
        const set = streams.get(room.code);
        if (set) { set.delete(s); if (!set.size) streams.delete(room.code); }
        const pl = room.players.find((x) => x.token === token);
        if (pl) { pl.conns = Math.max(0, pl.conns - 1); pl.lastSeen = now(); }
        if (rooms.get(room.code) !== room) return;
        // מי שהתנתק לא מעכב את כל החדר
        if (room.phase === 'ask' && room.q && allAnswered(room)) { clearTimer(room); reveal(room); }
        broadcast(room);
      });
      return;
    }

    if (p === '/api/act' && req.method === 'POST') {
      const b = await readBody(req);
      const room = rooms.get(clean(b.code, 4).toUpperCase());
      if (!room) return json(res, 404, { error: 'החדר לא נמצא' });
      const me = room.players.find((x) => x.token === b.token);
      if (!me) return json(res, 403, { error: 'לא בחדר' });
      me.lastSeen = now();
      if (b.type === 'react') {
        if (!REACTIONS.includes(b.emoji)) return json(res, 400, { error: 'x' });
        if (me.lastReact && now() - me.lastReact < 350) return json(res, 200, { ok: true });
        me.lastReact = now();
        broadcastEvent(room, 'react', { emoji: b.emoji, from: me.id, name: me.name });
        return json(res, 200, { ok: true });
      }
      const err = act(room, me, b);
      if (err) return json(res, 400, { error: err });
      if (!room.players.length) { dropRoom(room); return json(res, 200, { ok: true }); }
      broadcast(room);
      return json(res, 200, { ok: true });
    }

    if (p.startsWith('/api/')) return json(res, 404, { error: 'not found' });
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    return serveStatic(req, res, p);
  } catch (e) {
    if (e && e.tooBig) return res.destroy();
    console.error(e);
    if (!res.headersSent) json(res, 500, { error: 'תקלה בשרת' });
    else res.end();
  }
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.requestTimeout = 0; // SSE

load();
server.listen(PORT, HOST, () => console.log(` trivia on http://${HOST}:${PORT} · ${BANK.length} questions`));

function shutdown() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(snapshot()));
    if (statsDirty) fs.writeFileSync(STATS_FILE, JSON.stringify(stats));
    if (dailyTimer) writeDaily();
  } catch { /* ignore */ }
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
