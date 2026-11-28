// בדיקות למנוע המשחק היחיד שבאפליקציה, ולכך שהשאלות והניקוד זהים לאתר.
import fs from 'fs';
import path from 'path';
import { BANK, E, FACTS, JOKES, cleanName, num } from '../src/data';
import type { GameState } from '../src/net/room';
import { codeFromUrl } from '../src/links';
import { Solo, bestKey, cleanCfg, type SoloCfg } from '../src/solo';

// מחולל אקראי קבוע, כדי שהבדיקות יחזרו על עצמן
function seeded(seed: number) {
  let a = seed >>> 0;
  return (n: number) => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return (((t ^ (t >>> 14)) >>> 0) % n); };
}

function setup(seed = 7) {
  const states: GameState[] = [];
  const store = { seen: [] as string[], best: {} as Record<string, number> };
  const solo = new Solo({
    rnd: seeded(seed), emit: (s) => states.push(s),
    seen: () => store.seen, saveSeen: (ids) => { store.seen = ids; },
    best: (k) => store.best[k] || 0, saveBest: (k, v) => { store.best[k] = v; },
  });
  const last = () => states[states.length - 1];
  return { solo, states, store, last };
}
// כמה שאלות עם ציור חולקות אותו ניסוח, אז המפתח כולל גם את תיאור הציור
const keyOf = (text: string, img?: { alt: string } | null) => text + (img ? '|' + img.alt : '');
const BY_TEXT = new Map(BANK.map((q) => [keyOf(q.q, q.img), q]));
const srcOf = (s: GameState) => BY_TEXT.get(keyOf(s.q!.text, s.q!.img))!;
const rightOf = (s: GameState) => s.q!.opts.indexOf(srcOf(s).a[0]);

beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(new Date('2026-11-28T10:00:00Z')); });
afterEach(() => { jest.useRealTimers(); });

test('העותק של המנוע והשאלות באפליקציה זהה לאתר', () => {
  for (const f of ['engine.js', 'questions.js', 'qrcode.js']) {
    const site = fs.readFileSync(path.join(__dirname, '..', '..', 'public', f), 'utf8');
    const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'data', f), 'utf8');
    expect(app).toBe(site);
  }
  expect(BANK.length).toBeGreaterThanOrEqual(660);
  expect(JOKES.length).toBeGreaterThanOrEqual(50);
  expect(FACTS.length).toBeGreaterThanOrEqual(30);
});

test('משחק יחיד בלי שעון: 5 שאלות, ניקוד של 600 לתשובה נכונה, בונוס רצף, ושיא אישי נשמר', () => {
  const { solo, last, states, store } = setup();
  const cfg: SoloCfg = { names: ['רועי'], count: 5, secs: 0, level: 'mix', pack: 'all' };
  solo.start(cfg);
  expect(last().phase).toBe('ask');
  expect(last().local).toBe(true);
  expect(last().total).toBe(5);
  const texts = new Set<string>();
  for (let i = 0; i < 5; i++) {
    const s = last();
    expect(s.phase).toBe('ask');
    expect(s.q!.endsAt).toBe(0);
    expect(s.q!.opts).toHaveLength(4);
    expect((s as unknown as { q: { correct?: number } }).q.correct).toBeUndefined(); // התשובה הנכונה לא נמצאת במצב שמציירים
    texts.add(s.q!.text);
    solo.act('answer', { choice: rightOf(s) });
    const v = last();
    expect(v.phase).toBe('reveal');
    expect(v.reveal!.results.p0.ok).toBe(true);
    expect(v.reveal!.results.p0.gain).toBe(600 + (i >= 2 ? 100 : 0));
    expect(v.reveal!.x.length).toBeGreaterThan(0);
    expect(v.reveal!.lastQ).toBe(i === 4);
    solo.act('next');
  }
  expect(texts.size).toBe(5);
  const end = last();
  expect(end.phase).toBe('end');
  expect(end.players[0].score).toBe(600 * 5 + 300);
  expect(end.final!.asked).toBe(5);
  expect(end.final!.record).toBe(true);
  expect(end.final!.titles.some((t) => t.key === 'perfect')).toBe(true);
  expect(store.best[bestKey(cfg)]).toBe(3300);
  expect(store.seen).toHaveLength(5);
  expect(states.every((s) => s.code === '' && s.hostId === 'p0')).toBe(true);

  // משחק נוסף: שאלות חדשות, והשיא הקודם מוצג
  solo.act('start');
  for (let i = 0; i < 5; i++) { expect(texts.has(last().q!.text)).toBe(false); solo.act('answer', { choice: (rightOf(last()) + 1) % 4 }); solo.act('next'); }
  expect(last().phase).toBe('end');
  expect(last().players[0].score).toBe(0);
  expect(last().final!.record).toBe(false);
  expect(last().final!.best).toBe(3300);
  expect(store.seen).toHaveLength(10);
});

test('שעון: אי אפשר לענות בזמן הקריאה, תשובה מהירה שווה יותר, וכשהזמן נגמר השאלה נחשפת לבד', () => {
  const { solo, last } = setup(11);
  solo.start({ names: ['נועה'], count: 5, secs: 10, level: 'mix', pack: 'all' });
  let s = last();
  expect(s.q!.startsAt - Date.now()).toBe(1500);
  expect(s.q!.endsAt - s.q!.startsAt).toBe(10000);
  solo.act('answer', { choice: rightOf(s) }); // עוד קוראים את השאלה
  expect(last().phase).toBe('ask');
  expect(last().q!.mine).toBeNull();
  jest.advanceTimersByTime(1500);
  solo.act('answer', { choice: rightOf(s) });
  expect(last().phase).toBe('reveal');
  expect(last().reveal!.results.p0.gain).toBe(1000);
  solo.act('next');
  s = last();
  jest.advanceTimersByTime(1500 + 5000);
  solo.act('answer', { choice: rightOf(s) });
  expect(last().reveal!.results.p0.gain).toBe(800);
  solo.act('next');
  jest.advanceTimersByTime(1500 + 10000); // לא עונים
  expect(last().phase).toBe('reveal');
  expect(last().reveal!.results.p0.c).toBeNull();
  expect(last().players[0].streak).toBe(0);
  solo.act('answer', { choice: 0 }); // אחרי החשיפה כבר אי אפשר
  expect(last().phase).toBe('reveal');
});

test('כמה שחקנים על טלפון אחד: מעבירים את הטלפון, תורות לפי הסדר, וטבלה בסוף', () => {
  const { solo, last } = setup(3);
  solo.start({ names: ['אבא', 'אמא', 'יעל'], count: 5, secs: 0, level: 'easy', pack: 'all' });
  expect(last().total).toBe(15);
  const order: string[] = [];
  for (let i = 0; i < 15; i++) {
    expect(last().phase).toBe('pass');
    expect(last().q).toBeNull(); // השאלה לא נראית עד שהטלפון עבר
    order.push(last().you!);
    solo.act('ready');
    const s = last();
    expect(s.phase).toBe('ask');
    expect(srcOf(s).d).toBe(1); // רמה קלה
    solo.act('answer', { choice: s.you === 'p0' ? rightOf(s) : (rightOf(s) + 1) % 4 });
    solo.act('next');
  }
  expect(order.slice(0, 6)).toEqual(['p0', 'p1', 'p2', 'p0', 'p1', 'p2']);
  const end = last();
  expect(end.phase).toBe('end');
  expect(E.ranked(end.players)[0].name).toBe('אבא');
  expect(end.players.find((p) => p.id === 'p0')!.ok).toBe(5);
  expect(end.final!.best).toBeUndefined(); // שיא אישי רק במשחק של שחקן אחד
  expect(new Set(end.players.map((p) => p.avatar)).size).toBe(3);
});

test('בדיחות ועובדות קופצות לסירוגין כל שאלה שלישית, ולא אחרי השאלה האחרונה', () => {
  const { solo, last } = setup(5);
  solo.start({ names: ['דן'], count: 15, secs: 0, level: 'mix', pack: 'all' });
  const breaks: (string | null)[] = [];
  for (let i = 0; i < 15; i++) { solo.act('answer', { choice: 0 }); breaks.push(last().reveal!.jk); if (last().reveal!.jk) expect(last().reveal!.joke!.length).toBeGreaterThan(5); solo.act('next'); }
  expect(breaks.map((b, i) => (b ? i + 1 : 0)).filter(Boolean)).toEqual([3, 6, 9, 12]);
  expect(breaks.filter(Boolean)).toEqual(['joke', 'fact', 'joke', 'fact']);
});

test('עצירה באמצע: השעון מתבטל ושום מצב לא נשלח אחר כך', () => {
  const { solo, states } = setup();
  solo.start({ names: ['דן'], count: 5, secs: 10, level: 'mix', pack: 'all' });
  const n = states.length;
  solo.stop();
  jest.advanceTimersByTime(60000);
  solo.act('answer', { choice: 0 });
  expect(states.length).toBe(n);
  expect(solo.active).toBe(false);
});

test('הגדרות שמורות מנוקות: ערכים לא מוכרים חוזרים לברירת המחדל', () => {
  expect(cleanCfg(null)).toEqual({ names: [''], count: 10, secs: 15, level: 'mix', pack: 'all' });
  expect(cleanCfg({ pack: 'hag' }).pack).toBe('hag');
  expect(cleanCfg({ pack: 'nope' }).pack).toBe('all');
  expect(cleanCfg({ names: [], count: 7, secs: 99, level: 'nope' })).toEqual({ names: [''], count: 10, secs: 15, level: 'mix', pack: 'all' });
  expect(cleanCfg({ level: 'hard', pack: 'life' })).toMatchObject({ level: 'hard', pack: 'life' });
  expect(cleanCfg({ names: ['a', 'b'], count: 20, secs: 0, level: 'easy', pack: 'all' })).toEqual({ names: ['a', 'b'], count: 10, secs: 0, level: 'easy', pack: 'all' });
  expect(cleanCfg({ names: new Array(9).fill('x'.repeat(40)) }).names).toHaveLength(6);
  expect(cleanCfg({ names: ['x'.repeat(40)] }).names[0]).toHaveLength(16);
});

test('עזרים: מספרים עם פסיקים וניקוי שמות', () => {
  expect(num(0)).toBe('0');
  expect(num(950)).toBe('950');
  expect(num(12345)).toBe('12,345');
  expect(num(undefined)).toBe('0');
  expect(cleanName('  רועי   טאבה <b> ')).toBe('רועי טאבה b');
  expect(cleanName('א'.repeat(30))).toHaveLength(16);
});

test('חבילת חגים במשחק יחיד: רק שאלות מהחבילה, ושיא אישי נפרד לכל חבילה', () => {
  const { solo, last, store } = setup(9);
  const cfg: SoloCfg = { names: ['שירה'], count: 10, secs: 0, level: 'mix', pack: 'hag' };
  solo.start(cfg);
  expect(last().settings.pack).toBe('hag');
  for (let i = 0; i < 10; i++) { expect(E.inPack(srcOf(last()), 'hag')).toBe(true); solo.act('answer', { choice: rightOf(last()) }); solo.act('next'); }
  expect(last().phase).toBe('end');
  expect(bestKey(cfg)).toBe('10_0_mix_hag');
  expect(bestKey({ ...cfg, pack: 'all' })).toBe('10_0_mix');
  expect(store.best['10_0_mix_hag']).toBeGreaterThan(0);
});

test('שאלה עם ציור: הציור מגיע עם השאלה, ונשאר גם במסך התשובה', () => {
  const { solo, last, store } = setup(4);
  store.seen = BANK.filter((q) => !q.img).map((q) => q.id); // נשארו רק הדגלים
  solo.start({ names: ['גל'], count: 5, secs: 0, level: 'mix', pack: 'all' });
  for (let i = 0; i < 5; i++) {
    const s = last();
    expect(s.q!.img).toBeTruthy();
    expect(s.q!.img!.s.length).toBeGreaterThan(0);
    expect(s.q!.opts.some((o) => s.q!.img!.alt.includes(o))).toBe(false); // התיאור לקורא מסך לא מגלה את התשובה
    solo.act('answer', { choice: rightOf(s) });
    expect(last().reveal!.results.p0.ok).toBe(true);
    expect(last().q!.img).toEqual(s.q!.img);
    solo.act('next');
  }
});

test('קישור לחדר: מזהים קוד מקישור של האתר ומקישור של האפליקציה, ושום דבר אחר', () => {
  expect(codeFromUrl('https://trivia.roikodev.com/abcd')).toBe('ABCD');
  expect(codeFromUrl('https://trivia.roikodev.com/WXYZ/')).toBe('WXYZ');
  expect(codeFromUrl('https://trivia.roikodev.com/WXYZ?x=1')).toBe('WXYZ');
  expect(codeFromUrl('trivia://QRST')).toBe('QRST');
  expect(codeFromUrl('trivia://room/QRST')).toBe('QRST');
  for (const bad of ['', null, 'https://trivia.roikodev.com/', 'https://trivia.roikodev.com/privacy.html', 'https://trivia.roikodev.com/ABCDE', 'https://trivia.roikodev.com/AB1D', 'https://evil.example/ABCD', 'https://trivia.roikodev.com.evil.example/ABCD', 'trivia://'])
    expect(codeFromUrl(bad)).toBe('');
});

test('משחק שנקטע: נשמר אחרי כל שלב, ממשיך מאותה שאלה עם אותו ניקוד, ונמחק בסיום או ביציאה', () => {
  const mk = () => {
    const states: GameState[] = [];
    const box: { snap: unknown } = { snap: undefined };
    const solo = new Solo({ rnd: seeded(3), emit: (s) => states.push(s), seen: () => [], saveSeen: () => {}, best: () => 0, saveBest: () => {}, saveGame: (s) => { box.snap = s; } });
    return { solo, states, box, last: () => states[states.length - 1] };
  };
  const a = mk();
  a.solo.start({ names: ['דן'], count: 5, secs: 10, level: 'mix', pack: 'all' });
  jest.advanceTimersByTime(1600);
  a.solo.act('answer', { choice: rightOf(a.last()) });
  const score = a.last().players[0].score;
  expect(score).toBeGreaterThan(0);
  a.solo.act('next');
  const cutText = a.last().q!.text, cutOpts = a.last().q!.opts;
  const saved = JSON.parse(JSON.stringify(a.box.snap)); // מה שנשמר על הטלפון, כמו אחרי סגירת האפליקציה
  expect(saved.g.list.every((x: unknown) => typeof x === 'string')).toBe(true);

  const b = mk();
  expect(b.solo.resume(saved)).toBe(true);
  expect(b.last().phase).toBe('ask');
  expect(b.last().n).toBe(1);
  expect(b.last().q!.text).toBe(cutText);
  expect(b.last().q!.opts).toEqual(cutOpts);
  expect(b.last().q!.mine).toBeNull();
  expect(b.last().players[0].score).toBe(score);
  expect(b.last().q!.endsAt - b.last().q!.startsAt).toBe(10000); // השעון מתחיל מחדש
  jest.advanceTimersByTime(1600);
  b.solo.act('answer', { choice: rightOf(b.last()) });
  expect(b.last().phase).toBe('reveal');
  // גם משלב התשובה אפשר להמשיך
  const c = mk();
  expect(c.solo.resume(JSON.parse(JSON.stringify(b.box.snap)))).toBe(true);
  expect(c.last().phase).toBe('reveal');
  expect(c.last().reveal!.correct).toBe(b.last().reveal!.correct);
  for (let i = 0; i < 8 && c.last().phase !== 'end'; i++) { c.solo.act('next'); if (c.last().phase === 'ask') { jest.advanceTimersByTime(1600); c.solo.act('answer', { choice: 0 }); } }
  expect(c.last().phase).toBe('end');
  expect(c.box.snap).toBeNull();
  // יציאה יזומה מוחקת, ומשחק ישן, פגום או עם שאלה שכבר לא במאגר לא נטען
  const d = mk();
  d.solo.start({ names: ['א', 'ב'], count: 5, secs: 0, level: 'easy', pack: 'all' });
  expect(d.box.snap).not.toBeNull();
  d.solo.quit();
  expect(d.box.snap).toBeNull();
  expect(mk().solo.resume(null)).toBe(false);
  expect(mk().solo.resume({ ...saved, at: Date.now() - 8 * 864e5 })).toBe(false);
  expect(mk().solo.resume({ at: Date.now(), g: { ...saved.g, list: ['nope'] } })).toBe(false);
  expect(mk().solo.resume({ at: Date.now(), g: { ...saved.g, phase: 'end' } })).toBe(false);
});
