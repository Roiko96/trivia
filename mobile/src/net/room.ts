// חיבור לחדר חי בשרת המשחק. אותו שרת ואותם חדרים כמו באתר, כך שאפשר לשחק יחד מאפליקציה ומדפדפן.
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import type { Level, Pack, QImg, Result, Title } from '../data';

// בדפדפן (בדיקות) פונים לשרת שהגיש את הדף. באפליקציה תמיד לשרת האמיתי.
export const BASE = Platform.OS === 'web' ? '' : 'https://trivia.roikodev.com';
export const SITE = 'https://trivia.roikodev.com';
export const NAME = 'טריוויה - אונליין';

export type Player = { id: string; name: string; avatar: string; color: string; score: number; streak: number; ok: number; online: boolean; best?: number; wrong?: number; miss?: number; tsum?: number };
export type Settings = { count: number; secs: number; level: Level; pack?: Pack; locked?: boolean };
export type Question = { text: string; opts: string[]; img?: QImg | null; startsAt: number; endsAt: number; answered: string[]; mine: number | null };
export type Reveal = { n: number; id: string; correct: number; x: string; counts: number[]; results: Record<string, Result>; joke: string | null; jk: 'joke' | 'fact' | null; nextAt: number; lastQ: boolean };
export type Final = { asked: number; titles: Title[]; best?: number; record?: boolean };
// מצב המשחק כפי שמציירים אותו: מהשרת (חדר חי) או מהמנוע המקומי (משחק יחיד). אותה צורה בשניהם.
export type GameState = {
  local?: boolean; code: string; phase: 'lobby' | 'pass' | 'ask' | 'reveal' | 'end';
  settings: Settings; hostId: string | null; you: string | null; max?: number;
  players: Player[]; n: number; total: number;
  q: Question | null; reveal: Reveal | null; final: Final | null; ts: number;
};
export type Reaction = { emoji: string; from?: string; name: string };

export function newToken(): string {
  const b = Crypto.getRandomBytes(20);
  let s = '';
  for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, '0');
  return s;
}

export const cleanCode = (raw: string) => raw.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4);

export async function post(path: string, body: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 9000);
    const res = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    clearTimeout(timer);
    let data: Record<string, unknown> = {};
    try { data = (await res.json()) as Record<string, unknown>; } catch { /* גוף ריק */ }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: 'אין חיבור לשרת. בודקים את האינטרנט ומנסים שוב.' } };
  }
}

type Handlers = {
  onState: (s: GameState) => void;
  onReact: (r: Reaction) => void;
  onGone: (reason: string) => void;
  onStatus: (online: boolean) => void;
};

// זרם אירועים מהשרת (SSE) מעל XMLHttpRequest, שעובד באייפון, באנדרואיד ובדפדפן. מתחבר מחדש לבד.
export function connect(code: string, token: string, h: Handlers): { close: () => void; kick: () => void } {
  let xhr: XMLHttpRequest | null = null;
  let closed = false;
  let seen = 0;
  let buf = '';
  let tries = 0;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let watchdog: ReturnType<typeof setInterval> | null = null;
  let lastData = Date.now();

  const handle = (block: string) => {
    let event = 'message';
    let data = '';
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data += line.slice(5).trim();
    }
    if (!data) return;
    let j: unknown;
    try { j = JSON.parse(data); } catch { return; }
    if (event === 'state') h.onState(j as GameState);
    else if (event === 'react') h.onReact(j as Reaction);
    else if (event === 'gone') { closed = true; stop(); h.onGone(String((j as { reason?: string }).reason || 'gone')); }
  };

  const stop = () => {
    if (xhr) { xhr.onprogress = null; xhr.onerror = null; xhr.onload = null; xhr.onabort = null; try { xhr.abort(); } catch { /* כבר סגור */ } xhr = null; }
    if (retry) { clearTimeout(retry); retry = null; }
  };

  const again = () => {
    if (closed) return;
    stop();
    h.onStatus(false);
    tries++;
    retry = setTimeout(open, Math.min(8000, 400 * 2 ** Math.min(tries, 5)));
  };

  function open() {
    if (closed) return;
    stop();
    seen = 0;
    buf = '';
    lastData = Date.now();
    const x = new XMLHttpRequest();
    xhr = x;
    x.open('GET', `${BASE}/api/events?code=${encodeURIComponent(code)}&token=${encodeURIComponent(token)}`);
    x.setRequestHeader('Accept', 'text/event-stream');
    x.setRequestHeader('Cache-Control', 'no-cache');
    x.onprogress = () => {
      if (xhr !== x) return;
      const text = x.responseText || '';
      if (text.length <= seen) return;
      buf += text.slice(seen);
      seen = text.length;
      lastData = Date.now();
      tries = 0;
      h.onStatus(true);
      let k: number;
      while ((k = buf.indexOf('\n\n')) >= 0) { const block = buf.slice(0, k); buf = buf.slice(k + 2); handle(block); if (closed) return; }
      if (seen > 400000) again(); // הטקסט שנצבר גדל כל הזמן, אז פותחים חיבור נקי
    };
    x.onerror = () => { if (xhr === x) again(); };
    x.onload = () => { if (xhr === x) again(); };
    x.send();
  }

  open();
  // אם לא הגיע כלום הרבה זמן (השרת שולח פינג קבוע), החיבור כנראה מת בשקט
  watchdog = setInterval(() => { if (!closed && Date.now() - lastData > 45000) again(); }, 10000);

  return {
    close: () => { closed = true; stop(); if (watchdog) clearInterval(watchdog); },
    kick: () => { if (!closed) { tries = 0; open(); } },
  };
}
