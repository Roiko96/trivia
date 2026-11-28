// משחק יחיד: אותו מנוע כמו בחדר החי, רץ כולו על הטלפון וגם בלי אינטרנט.
// מפיק את אותה צורת מצב שהשרת שולח, כך שאותם מסכים מציירים את שניהם.
import { AVATARS, BANK, COLORS, E, FACTS, JOKES, type BankQ, type Level, type Pack, type Prepared, type Rnd, type Stats, type Title } from './data';
import type { GameState, Player, Reveal } from './net/room';

export type SoloCfg = { names: string[]; count: number; secs: number; level: Level; pack: Pack };
export type SoloDeps = {
  rnd: Rnd;
  emit: (s: GameState) => void;
  seen: () => string[]; // שאלות שכבר הופיעו בטלפון הזה
  saveSeen: (ids: string[]) => void;
  best: (key: string) => number;
  saveBest: (key: string, score: number) => void;
  saveGame?: (snap: SoloSnap | null) => void; // משחק שנקטע: נשמר אחרי כל שלב, ונמחק בסיום או ביציאה יזומה
};
// משחק שמור: כמו המשחק עצמו, אבל רשימת השאלות היא מזהים בלבד
export type SoloSnap = { at: number; g: Record<string, unknown> };
type SoloPlayer = Player & Stats;
type Game = {
  players: SoloPlayer[]; cfg: SoloCfg; list: BankQ[]; n: number; total: number; per: number;
  phase: GameState['phase']; q: (Prepared & { mine: number | null; startsAt: number; endsAt: number }) | null;
  last: Reveal | null; final: { asked: number; titles: Title[]; best?: number; record?: boolean } | null;
  jokes: number[]; facts: number[]; breaks: number;
};

export const bestKey = (c: SoloCfg) => `${c.count}_${c.secs}_${c.level}${c.pack !== 'all' ? '_' + c.pack : ''}`;

// מנקה הגדרות שמורות: כל ערך שלא מוכר חוזר לברירת המחדל
export function cleanCfg(raw: unknown): SoloCfg {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<SoloCfg>;
  let names = Array.isArray(r.names) && r.names.length ? r.names.slice(0, 6).map((n) => String(n ?? '').slice(0, 16)) : [''];
  if (!names.length) names = [''];
  let count = E.COUNTS.includes(r.count as number) ? (r.count as number) : 10;
  if (names.length > 1 && count > 10) count = 10;
  const secs = r.secs === 0 || E.SECS.includes(r.secs as number) ? (r.secs as number) : 15;
  const level: Level = E.LEVELS.includes(r.level as Level) ? (r.level as Level) : 'mix';
  const pack: Pack = E.PACK_KEYS.includes(r.pack as Pack) ? (r.pack as Pack) : 'all';
  return { names, count, secs, level, pack };
}

export class Solo {
  private g: Game | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  constructor(private d: SoloDeps) {}

  get active() { return !!this.g; }

  stop() { if (this.timer) clearTimeout(this.timer); this.timer = null; this.g = null; }

  // יציאה יזומה מהמשחק: עוצרים, ואין מה להמשיך אחר כך
  quit() { this.stop(); if (this.d.saveGame) this.d.saveGame(null); }

  // בודק משחק שמור ומחזיר אותו מוכן להמשך, או null אם הוא ישן מדי, פגום, או שהשאלות שלו כבר לא במאגר
  static restore(snap: unknown): Game | null {
    const s = snap as SoloSnap | null;
    if (!s || typeof s !== 'object' || !s.g || !(Date.now() - Number(s.at) < 7 * 864e5)) return null;
    const g = s.g as unknown as Game & { list: unknown };
    const ids = Array.isArray(g.list) ? (g.list as unknown[]) : [];
    const list = ids.map((id) => BANK.find((q) => q.id === id));
    if (!list.length || list.some((q) => !q) || !Array.isArray(g.players) || !g.players.length || list.length !== g.total) return null;
    if (!(g.n >= 0 && g.n < g.total) || !['pass', 'ask', 'reveal'].includes(g.phase) || !g.q || !Array.isArray(g.q.opts) || g.q.opts.length !== 4 || !g.cfg) return null;
    if (g.phase === 'reveal' && !g.last) return null;
    return { ...g, cfg: cleanCfg(g.cfg), list: list as BankQ[], jokes: Array.isArray(g.jokes) ? g.jokes : [], facts: Array.isArray(g.facts) ? g.facts : [], breaks: Number(g.breaks) || 0 };
  }

  resume(snap: unknown): boolean {
    const g = Solo.restore(snap);
    if (!g) return false;
    this.stop();
    this.g = g;
    if (g.phase === 'ask' && g.q) { g.q.mine = null; this.open(); } else this.push(); // שאלה שנקטעה באמצע נפתחת מחדש, עם שעון מלא
    return true;
  }

  start(cfg: SoloCfg) {
    this.stop();
    const { rnd } = this.d;
    const first = rnd(AVATARS.length);
    const players = cfg.names.map((name, i) => {
      const p = { id: 'p' + i, name, avatar: AVATARS[(first + i * 7) % AVATARS.length], color: COLORS[i % COLORS.length], online: true } as SoloPlayer;
      E.resetStats(p);
      return p;
    });
    const total = cfg.count * players.length;
    const seen = this.d.seen();
    const picked = E.pickQuestions(BANK, { count: total, level: cfg.level, pack: cfg.pack, used: seen }, rnd);
    this.d.saveSeen((picked.reset ? [] : seen).concat(picked.list.map((q) => q.id)).slice(-BANK.length));
    this.g = {
      players, cfg, list: picked.list, n: 0, total, per: cfg.count, phase: 'lobby', q: null, last: null, final: null,
      jokes: E.shuffle(JOKES.map((_, i) => i), rnd), facts: E.shuffle(FACTS.map((_, i) => i), rnd), breaks: 0,
    };
    this.ask();
  }

  private cur(g: Game) { return g.players[g.n % g.players.length]; }

  private ask() {
    const g = this.g; if (!g) return;
    g.q = { ...E.prepare(g.list[g.n], this.d.rnd), mine: null, startsAt: 0, endsAt: 0 };
    g.last = null;
    if (g.players.length > 1) { g.phase = 'pass'; this.push(); } else this.open();
  }

  private open() {
    const g = this.g; if (!g || !g.q) return;
    const secs = g.cfg.secs;
    g.q.startsAt = Date.now() + (secs ? 1500 : 0);
    g.q.endsAt = secs ? g.q.startsAt + secs * 1000 : 0;
    g.phase = 'ask';
    if (this.timer) clearTimeout(this.timer);
    this.timer = secs ? setTimeout(() => this.reveal(null), g.q.endsAt - Date.now()) : null;
    this.push();
  }

  private reveal(ans: { c: number; ms: number } | null) {
    const g = this.g; if (!g || !g.q) return;
    const q = g.q, p = this.cur(g);
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const counts = [0, 0, 0, 0];
    if (ans) counts[ans.c]++;
    const res = E.applyAnswer(p, ans, q.correct, q.endsAt ? q.endsAt - q.startsAt : 0);
    const lastQ = g.n + 1 >= g.total;
    let joke: string | null = null, jk: 'joke' | 'fact' | null = null;
    if (!lastQ && (g.n + 1) % 3 === 0) {
      g.breaks++;
      if (g.breaks % 2 === 0 && g.facts.length) { joke = FACTS[g.facts.pop() as number]; jk = 'fact'; } else if (g.jokes.length) { joke = JOKES[g.jokes.pop() as number]; jk = 'joke'; }
    }
    g.last = { n: g.n, id: q.id, correct: q.correct, x: q.x, counts, results: { [p.id]: res }, joke, jk, nextAt: 0, lastQ };
    g.phase = 'reveal';
    this.push();
  }

  act(type: string, b: Record<string, unknown> = {}) {
    const g = this.g; if (!g) return;
    if (type === 'ready' && g.phase === 'pass') return this.open();
    if (type === 'answer' && g.phase === 'ask' && g.q && g.q.mine == null) {
      const c = Number(b.choice);
      if (!(c >= 0 && c <= 3)) return;
      if (Date.now() < g.q.startsAt) return; // עוד קוראים את השאלה
      g.q.mine = c;
      return this.reveal({ c, ms: g.q.endsAt ? Math.min(g.q.endsAt - g.q.startsAt, Math.max(0, Date.now() - g.q.startsAt)) : 0 });
    }
    if (type === 'next' && g.phase === 'reveal') {
      if (g.n + 1 >= g.total) return this.end();
      g.n++;
      return this.ask();
    }
    if (type === 'start' && g.phase === 'end') return this.start(g.cfg);
  }

  private end() {
    const g = this.g; if (!g) return;
    g.phase = 'end'; g.q = null; g.last = null;
    g.final = { asked: g.per, titles: E.titles(g.players, g.per) };
    if (g.players.length === 1) {
      const k = bestKey(g.cfg);
      const best = this.d.best(k);
      g.final.best = best;
      g.final.record = g.players[0].score > best && g.players[0].score > 0;
      if (g.final.record) this.d.saveBest(k, g.players[0].score);
    }
    this.push();
  }

  private push() {
    const g = this.g; if (!g) return;
    const cur = this.cur(g);
    const showQ = g.q && (g.phase === 'ask' || g.phase === 'reveal');
    this.d.emit({
      local: true, code: '', phase: g.phase, settings: { count: g.cfg.count, secs: g.cfg.secs, level: g.cfg.level, pack: g.cfg.pack }, hostId: cur.id, you: cur.id,
      players: g.players.map((p) => ({ ...p })), n: g.n, total: g.total,
      q: showQ && g.q ? { text: g.q.text, opts: g.q.opts, img: g.q.img, startsAt: g.q.startsAt, endsAt: g.q.endsAt, answered: [], mine: g.q.mine } : null,
      reveal: g.phase === 'reveal' ? g.last : null, final: g.phase === 'end' ? g.final : null, ts: Date.now(),
    });
    if (this.d.saveGame) this.d.saveGame(g.phase === 'end' ? null : { at: Date.now(), g: { ...g, list: g.list.map((q) => q.id) } });
  }
}
