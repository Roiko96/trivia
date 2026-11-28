// המנוע והשאלות מגיעים מהמשחק שבאתר (scripts/sync-data.js). כאן רק הטיפוסים.
export type Level = 'mix' | 'hard' | 'easy';
export type Pack = 'all' | 'hag' | 'party' | 'il' | 'life' | 'hanuka' | 'purim' | 'pesach';
// ציור לשאלה (דגלים): מלבנים ['r', x, y, רוחב, גובה, צבע] ועיגולים ['c', מרכז x, מרכז y, רדיוס, צבע]
export type Shape = ['r', number, number, number, number, string] | ['c', number, number, number, string];
export type QImg = { w: number; h: number; s: Shape[]; alt: string };
export type BankQ = { id: string; t: string; d: number; q: string; a: string[]; x: string; img?: QImg };
export type Prepared = { id: string; text: string; opts: string[]; correct: number; order: number[]; x: string; t: string; d: number; img: QImg | null };
export type Stats = { score: number; streak: number; best: number; ok: number; wrong: number; miss: number; tsum: number };
export type Result = { c: number | null; ok: boolean; gain: number; bonus: number; streak: number; ms?: number };
export type Title = { id: string; key: string; emoji: string; label: string; text: string };
export type Rnd = (n: number) => number;

type Ranked = { score?: number; ok?: number; tsum?: number };
type EngineModule = {
  BASE: number; SPEED: number; STREAK_FROM: number; STREAK_BONUS: number;
  COUNTS: number[]; SECS: number[]; LEVELS: Level[]; PACK_KEYS: Pack[];
  inPack: (q: BankQ, pack: string) => boolean;
  scoreFor: (ms: number, durMs: number) => number;
  streakBonus: (streak: number) => number;
  shuffle: <T>(arr: T[], rnd: Rnd) => T[];
  prepare: (q: BankQ, rnd: Rnd) => Prepared;
  pickQuestions: (bank: BankQ[], opt: { count: number; level: Level; pack?: Pack; used?: string[] }, rnd: Rnd) => { list: BankQ[]; reset: boolean };
  applyAnswer: (p: Partial<Stats>, ans: { c: number; ms: number } | null, correct: number, durMs: number) => Result;
  resetStats: (p: Partial<Stats>) => void;
  ranked: <T extends Ranked>(players: T[]) => T[];
  titles: (players: (Partial<Stats> & { id: string })[], perPlayer: number) => Title[];
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
export const E = require('./engine') as EngineModule;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const bank = require('./questions') as { BANK: BankQ[]; JOKES: string[]; FACTS: string[] };
export const BANK = bank.BANK;
export const JOKES = bank.JOKES;
export const FACTS = bank.FACTS;

export const AVATARS = ['🦊', '🐼', '🦁', '🐸', '🐙', '🦄', '🐯', '🐨', '🐵', '🐧', '🦉', '🐲', '🦖', '🐳', '🦋', '🐝', '🦩', '🐢', '🦔', '🐺', '🐰', '🐱', '🐶', '🦒', '🐘', '🦜', '🐬', '🦀', '🐞', '🦥', '🦦', '🐿️', '🦚', '🐮', '🐷', '🐔', '🦈', '🐊', '🦓', '🐹'];
export const COLORS = ['#0B63CE', '#C2255C', '#17753A', '#A84B00', '#7B3FC4', '#0A7285'];
export const KEYS = ['א', 'ב', 'ג', 'ד'];
export const PACK_OPTS: [Pack, string][] = [['all', 'הכול'], ['hanuka', 'חנוכה'], ['purim', 'פורים'], ['pesach', 'פסח'], ['life', 'על החיים'], ['party', 'מסיבה'], ['il', 'ישראל'], ['hag', 'חגים ומסורת']];
export const packName = (p: Pack | undefined) => (PACK_OPTS.find((x) => x[0] === p) || PACK_OPTS[0])[1];
export const RX: [string, string, string][] = [['laugh', '😂', 'צחוק'], ['fire', '🔥', 'אש'], ['shock', '😱', 'הלם'], ['clap', '👏', 'כפיים'], ['brain', '🤯', 'מוח מתפוצץ'], ['skull', '💀', 'גולגולת']];
export const OK_WORDS = ['נכון!', 'בול!', 'יש!', 'מדויק!', 'יפה מאוד!', 'איזה ראש!', 'פגיעה בול!'];
export const BAD_WORDS = ['לא הפעם', 'אופס', 'כמעט', 'זה לא זה', 'פספוס קטן', 'ניחוש אמיץ', 'בפעם הבאה'];
export const MISS_WORDS = ['הזמן נגמר', 'השעון ניצח הפעם', 'חשבנו יותר מדי'];
// שורה קטנה ומחויכת במסך הסיום, לפי אחוז התשובות הנכונות
export const endQuip = (ok: number, asked: number) => {
  const p = asked ? ok / asked : 0;
  return p === 1 ? 'מושלם. אין לנו מה ללמד אותך.' : p >= 0.8 ? 'כמעט מושלם. עוד סיבוב אחד וזה שם.' : p >= 0.5 ? 'לא רע בכלל. המוח התחמם.' : p >= 0.2 ? 'היו רגעים יפים. בעיקר בין השאלות.' : 'העיקר הבריאות. ועוד סיבוב.';
};
export const num = (n: number | undefined) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const cleanName = (s: string) => s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
