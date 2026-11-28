// מצב החדר החי לכל המסכים: התחברות, פעולות, חיבור מחדש, ושמירת המקום בחדר בין הפעלות.
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { cleanCode, connect, newToken, post, type GameState, type Reaction } from './net/room';

const KEY = 'trivia.room.v1';
type Session = { code: string; token: string; name: string };
type Ctx = {
  ready: boolean;
  session: Session | null;
  state: GameState | null;
  offset: number; // שעון השרת פחות השעון של הטלפון
  online: boolean;
  reaction: (Reaction & { at: number }) | null;
  notice: string;
  create: (name: string) => Promise<string | null>;
  join: (code: string, name: string) => Promise<string | null>;
  act: (type: string, extra?: Record<string, unknown>) => Promise<string | null>;
  flag: (id: string) => Promise<string | null>;
  leave: () => void;
  clearNotice: () => void;
};
const RoomCtx = createContext<Ctx | null>(null);

const GONE: Record<string, string> = {
  'no-room': 'החדר נסגר',
  'not-member': 'המקום שלך בחדר כבר לא קיים',
  removed: 'הוסרת מהחדר',
  busy: 'החדר עמוס כרגע, מנסים שוב עוד רגע',
  'server-busy': 'השרת עמוס כרגע. מנסים שוב בעוד דקה',
};

export function RoomProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [state, setState] = useState<GameState | null>(null);
  const [offset, setOffset] = useState(0);
  const [online, setOnline] = useState(false);
  const [reaction, setReaction] = useState<(Reaction & { at: number }) | null>(null);
  const [notice, setNotice] = useState('');
  const conn = useRef<ReturnType<typeof connect> | null>(null);
  const sess = useRef<Session | null>(null);

  const drop = useCallback((msg = '') => {
    conn.current?.close();
    conn.current = null;
    sess.current = null;
    setSession(null);
    setState(null);
    setOnline(false);
    if (msg) setNotice(msg);
    AsyncStorage.removeItem(KEY).catch(() => {});
  }, []);

  const attach = useCallback((s: Session) => {
    conn.current?.close();
    sess.current = s;
    setSession(s);
    setState(null);
    AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});
    conn.current = connect(s.code, s.token, {
      onState: (st) => { if (typeof st.ts === 'number') setOffset(st.ts - Date.now()); setState(st); },
      onReact: (r) => setReaction({ ...r, at: Date.now() }),
      onStatus: (ok) => setOnline(ok),
      onGone: (reason) => drop(GONE[reason] || 'החיבור לחדר נסגר'),
    });
  }, [drop]);

  // חזרה לחדר אחרי סגירת האפליקציה
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!alive || !raw) return;
        const s = JSON.parse(raw) as Session;
        if (s && typeof s.code === 'string' && typeof s.token === 'string' && s.token.length >= 16) attach({ code: s.code, token: s.token, name: String(s.name || '') });
      })
      .catch(() => {})
      .finally(() => { if (alive) setReady(true); });
    return () => { alive = false; conn.current?.close(); };
  }, [attach]);

  // כשחוזרים לאפליקציה מהרקע, מתחברים מחדש מיד
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') conn.current?.kick(); });
    return () => sub.remove();
  }, []);

  const create = useCallback(async (name: string) => {
    const token = newToken();
    const r = await post('/api/create', { name, token });
    if (!r.ok || typeof r.data.code !== 'string') return String(r.data.error || 'לא הצלחנו לפתוח חדר');
    attach({ code: r.data.code, token, name });
    return null;
  }, [attach]);

  const join = useCallback(async (rawCode: string, name: string) => {
    const code = cleanCode(rawCode);
    if (code.length !== 4) return 'קוד החדר הוא ארבע אותיות באנגלית';
    const token = newToken();
    const r = await post('/api/join', { code, name, token });
    if (!r.ok) return String(r.data.error || 'לא הצלחנו להצטרף');
    attach({ code, token, name });
    return null;
  }, [attach]);

  const act = useCallback(async (type: string, extra: Record<string, unknown> = {}) => {
    const s = sess.current;
    if (!s) return 'לא בחדר';
    const r = await post('/api/act', { code: s.code, token: s.token, type, ...extra });
    if (r.ok) return null;
    const msg = String(r.data.error || 'הפעולה נכשלה');
    setNotice(msg);
    return msg;
  }, []);

  const flag = useCallback(async (id: string) => {
    const r = await post('/api/qreport', { id, token: sess.current?.token || '' });
    return r.ok ? null : String(r.data.error || 'הדיווח לא נשלח');
  }, []);

  const leave = useCallback(() => {
    const s = sess.current;
    if (s) post('/api/act', { code: s.code, token: s.token, type: 'leave' }).catch(() => {});
    drop();
  }, [drop]);

  const clearNotice = useCallback(() => setNotice(''), []);
  const value = useMemo(() => ({ ready, session, state, offset, online, reaction, notice, create, join, act, flag, leave, clearNotice }), [ready, session, state, offset, online, reaction, notice, create, join, act, flag, leave, clearNotice]);
  return <RoomCtx.Provider value={value}>{children}</RoomCtx.Provider>;
}

export function useRoom(): Ctx {
  const c = useContext(RoomCtx);
  if (!c) throw new Error('RoomProvider חסר');
  return c;
}
