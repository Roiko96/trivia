// מצב המשחק היחיד לכל המסכים, כולל מה שנשמר על הטלפון: הגדרות, שאלות שכבר הופיעו ושיאים אישיים.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { GameState } from './net/room';
import { cleanCfg, Solo, type SoloCfg } from './solo';

const KEY = 'trivia.solo.v1';
type Saved = { cfg: SoloCfg; seen: string[]; best: Record<string, number>; name: string };
type Ctx = {
  ready: boolean;
  cfg: SoloCfg;
  name: string; // השם האחרון שנכתב, משותף למסך הבית ולמשחק היחיד
  state: GameState | null;
  setCfg: (c: SoloCfg) => void;
  setName: (n: string) => void;
  start: (c: SoloCfg) => void;
  act: (type: string, extra?: Record<string, unknown>) => void;
  stop: () => void;
};
const SoloCtx = createContext<Ctx | null>(null);

// מספר אקראי אמיתי, בלי הטיה
const rnd = (n: number) => {
  if (n <= 1) return 0;
  const b = Crypto.getRandomBytes(4);
  const v = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
  return v % n;
};

export function SoloProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [cfg, setCfgState] = useState<SoloCfg>(() => cleanCfg(null));
  const [name, setNameState] = useState('');
  const [state, setState] = useState<GameState | null>(null);
  const mem = useRef<Saved>({ cfg: cleanCfg(null), seen: [], best: {}, name: '' });
  const save = useCallback(() => { AsyncStorage.setItem(KEY, JSON.stringify(mem.current)).catch(() => {}); }, []);

  const game = useRef<Solo | null>(null);
  if (!game.current) {
    game.current = new Solo({
      rnd,
      emit: (s) => setState(s),
      seen: () => mem.current.seen,
      saveSeen: (ids) => { mem.current.seen = ids; save(); },
      best: (k) => Number(mem.current.best[k]) || 0,
      saveBest: (k, v) => { mem.current.best = { ...mem.current.best, [k]: v }; save(); },
    });
  }

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!alive || !raw) return;
        const j = JSON.parse(raw) as Partial<Saved>;
        mem.current = {
          cfg: cleanCfg(j.cfg),
          seen: Array.isArray(j.seen) ? j.seen.filter((x) => typeof x === 'string').slice(-5000) : [],
          best: j.best && typeof j.best === 'object' ? j.best : {},
          name: typeof j.name === 'string' ? j.name.slice(0, 16) : '',
        };
        setCfgState(mem.current.cfg);
        setNameState(mem.current.name);
      })
      .catch(() => {})
      .finally(() => { if (alive) setReady(true); });
    return () => { alive = false; game.current?.stop(); };
  }, []);

  const setCfg = useCallback((c: SoloCfg) => { const v = cleanCfg(c); mem.current.cfg = v; setCfgState(v); save(); }, [save]);
  const setName = useCallback((n: string) => { const v = n.slice(0, 16); mem.current.name = v.trim(); setNameState(v); save(); }, [save]);
  const start = useCallback((c: SoloCfg) => { setCfg(c); game.current?.start(c); }, [setCfg]);
  const act = useCallback((type: string, extra: Record<string, unknown> = {}) => { game.current?.act(type, extra); }, []);
  const stop = useCallback(() => { game.current?.stop(); setState(null); }, []);

  const value = useMemo(() => ({ ready, cfg, name, state, setCfg, setName, start, act, stop }), [ready, cfg, name, state, setCfg, setName, start, act, stop]);
  return <SoloCtx.Provider value={value}>{children}</SoloCtx.Provider>;
}

export function useSolo(): Ctx {
  const c = useContext(SoloCtx);
  if (!c) throw new Error('SoloProvider חסר');
  return c;
}
