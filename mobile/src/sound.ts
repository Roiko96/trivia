// צלילי המשחק: קצרים, מכבדים את מתג השקט של הטלפון, ולא עוצרים מוזיקה שמתנגנת ברקע.
// אפשר להשתיק מהמשחק, וההעדפה נשמרת. צליל שנכשל אף פעם לא מפיל את המשחק.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useEffect, useState } from 'react';

export type Snd = 'ok' | 'bad' | 'tick' | 'go' | 'win';
const SRC: Record<Snd, number> = {
  ok: require('../assets/sounds/ok.wav'),
  bad: require('../assets/sounds/bad.wav'),
  tick: require('../assets/sounds/tick.wav'),
  go: require('../assets/sounds/go.wav'),
  win: require('../assets/sounds/win.wav'),
};
const KEY = 'trivia.mute.v1';
let on = true;
let ready = false;
const players: Partial<Record<Snd, AudioPlayer>> = {};
const subs = new Set<(v: boolean) => void>();

AsyncStorage.getItem(KEY).then((v) => { if (v === '1') { on = false; subs.forEach((f) => f(on)); } }).catch(() => {});

export function play(name: Snd) {
  if (!on) return;
  try {
    if (!ready) { ready = true; setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {}); }
    let p = players[name];
    if (!p) { p = createAudioPlayer(SRC[name]); players[name] = p; }
    Promise.resolve(p.seekTo(0)).catch(() => {});
    p.play();
  } catch { /* בלי צליל */ }
}

export function setSound(v: boolean) {
  on = v;
  AsyncStorage.setItem(KEY, v ? '0' : '1').catch(() => {});
  subs.forEach((f) => f(on));
  if (v) play('go');
}

export function useSound(): [boolean, () => void] {
  const [v, setV] = useState(on);
  useEffect(() => { subs.add(setV); setV(on); return () => { subs.delete(setV); }; }, []);
  return [v, () => setSound(!on)];
}
