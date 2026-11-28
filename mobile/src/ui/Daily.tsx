// שאלת היום: אותה שאלה לכולם, פעם ביום. מגיעה מהשרת, והתשובה נשמרת על הטלפון יחד עם רצף הימים.
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { success, warn } from '../haptics';
import { BASE, post } from '../net/room';
import { play } from '../sound';
import { C, R } from '../theme';
import { Card, Press, Txt } from './base';

type DailyQ = { date: string; text: string; opts: string[]; correct: number; x: string; n?: number; ok?: number };
// best ו-total הם שיאים אישיים שנשמרים רק על הטלפון: הרצף הארוך ביותר, וכמה תשובות נכונות עד היום
type Saved = { date: string; pick: number; ok: boolean; streak: number; best?: number; total?: number };
const KEY = 'trivia.daily.v1';

export function Daily() {
  const [q, setQ] = useState<DailyQ | null>(null);
  const [st, setSt] = useState<Saved | null>(null);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(KEY).then((raw) => { if (alive && raw) setSt(JSON.parse(raw) as Saved); }).catch(() => {});
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    fetch(BASE + '/api/daily', { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DailyQ | null) => { if (alive && d && typeof d.date === 'string' && Array.isArray(d.opts) && d.opts.length === 4) setQ(d); })
      .catch(() => { /* בלי אינטרנט אין שאלת היום */ })
      .finally(() => clearTimeout(timer));
    return () => { alive = false; ctl.abort(); clearTimeout(timer); };
  }, []);
  if (!q) return null;
  const mine = st && st.date === q.date ? st.pick : null;
  const streak = st && st.date === q.date ? st.streak : 0;

  const pick = (i: number) => {
    if (mine != null) return;
    const ok = i === q.correct;
    // רצף: עוד יום ברצף רק אם ענינו נכון גם אתמול
    const y = new Date(new Date(q.date + 'T12:00:00Z').getTime() - 864e5).toISOString().slice(0, 10);
    const streak = ok ? (st && st.date === y && st.ok ? (st.streak || 0) + 1 : 1) : 0;
    const next: Saved = { date: q.date, pick: i, ok, streak, best: Math.max(Number(st?.best) || 0, streak), total: (Number(st?.total) || 0) + (ok ? 1 : 0) };
    setSt(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
    // לשרת נשלחת רק הבחירה, בלי שם ובלי מזהה, כדי להציג כמה ענו נכון היום
    post('/api/daily/answer', { date: q.date, pick: i }).then((res) => { const d = res.data; if (res.ok && d.date === q.date && typeof d.n === 'number' && typeof d.ok === 'number') setQ((cur) => (cur && cur.date === q.date ? { ...cur, n: d.n as number, ok: d.ok as number } : cur)); }).catch(() => {});
    if (ok) { success(); play('ok'); } else { warn(); play('bad'); }
    AccessibilityInfo.announceForAccessibility(ok ? `נכון! ${q.x}` : `לא נכון. התשובה הנכונה: ${q.opts[q.correct]}. ${q.x}`);
  };

  return (
    <Card label="שאלת היום">
      <View style={s.head}>
        <Txt style={s.h} accessibilityRole="header">📅 שאלת היום</Txt>
        {streak > 1 ? <View style={s.tag}><Txt style={s.tagTxt}>רצף של {streak} ימים 🔥</Txt></View> : null}
      </View>
      <Txt testID="daily-q" style={s.q}>{q.text}</Txt>
      <View style={s.grid}>
        {q.opts.map((o, i) => {
          const right = i === q.correct, me = i === mine;
          if (mine == null) return <View key={i} style={s.cell}><Press testID={`daily${i}`} onPress={() => pick(i)} label={o} style={s.opt}><Txt style={s.optTxt}>{o}</Txt></Press></View>;
          return (
            <View key={i} style={s.cell}>
              <View testID={right ? 'daily-right' : me ? 'daily-wrong' : 'daily-other'} accessible accessibilityLabel={`${o}${right ? ', התשובה הנכונה' : ''}${me ? ', התשובה שלך' : ''}`} style={[s.opt, right ? s.right : me ? s.wrong : s.dim]}>
                <Txt style={s.optTxt}>{right ? '✓ ' : me ? '✗ ' : ''}{o}</Txt>
              </View>
            </View>
          );
        })}
      </View>
      {mine == null ? null : <Txt testID="daily-x" style={s.x}>{mine === q.correct ? 'נכון! ' : ''}{q.x}</Txt>}
      {mine != null && (q.n || 0) >= 5 ? <Txt testID="daily-stat" style={s.stat}><Txt style={s.statB}>{Math.round(((q.ok || 0) / (q.n || 1)) * 100)}%</Txt> ענו נכון היום ({q.n} עונים)</Txt> : null}
      {mine != null && st && (st.total || 0) > 0 ? <Txt testID="daily-rec" style={s.stat}>השיא שלך: רצף של {st.best || 1} {(st.best || 1) === 1 ? 'יום' : 'ימים'} · {st.total} תשובות נכונות עד היום</Txt> : null}
      {mine == null ? null : <Txt style={s.hint}>מחר מחכה כאן שאלה חדשה.</Txt>}
    </Card>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  h: { fontSize: 17, fontWeight: '800' },
  tag: { backgroundColor: C.brand[0], borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 3 },
  tagTxt: { fontSize: 12.5, fontWeight: '700' },
  q: { fontSize: 19, fontWeight: '700', lineHeight: 26, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  cell: { width: '50%', padding: 4 },
  opt: { minHeight: 50, borderRadius: 14, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 8 },
  optTxt: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  right: { backgroundColor: C.good },
  wrong: { backgroundColor: C.bad },
  dim: { opacity: 0.6 },
  x: { fontSize: 16, lineHeight: 23, marginTop: 12 },
  stat: { fontSize: 14.5, color: C.mute, textAlign: 'center', marginTop: 10 },
  statB: { fontWeight: '800', color: C.text },
  hint: { fontSize: 14, color: C.mute, marginTop: 4 },
});
