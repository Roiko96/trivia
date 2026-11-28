import AsyncStorage from '@react-native-async-storage/async-storage';
// מסכי המשחק עצמו: לובי, העברת טלפון, שאלה, תשובה וסיום. אותם מסכים לחדר חי ולמשחק יחיד,
// כי שניהם מפיקים את אותה צורת מצב.
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, Linking, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AVATARS, BAD_WORDS, E, KEYS, MISS_WORDS, OK_WORDS, PACK_OPTS, RX, endQuip, num, packName, type Level, type QImg } from '../data';
import { light, success, tap, warn } from '../haptics';
import { NAME, SITE, type GameState, type Player, type Reaction } from '../net/room';
import { play, useSound } from '../sound';
import { C, PAD, R } from '../theme';
import { Avatar, Button, Card, Dock, NATIVE, Pills, Press, Screen, Txt } from '../ui/base';
import { Pic, Qr } from '../ui/Pic';
import { Sheet } from '../ui/Sheet';

type Act = (type: string, extra?: Record<string, unknown>) => Promise<string | null> | void;
type Props = {
  r: GameState;
  offset: number;
  online: boolean;
  act: Act;
  flag: (id: string) => Promise<string | null>;
  reaction: (Reaction & { at: number }) | null;
  notice: string;
  clearNotice: () => void;
  onLeave: () => void; // יציאה אחרי אישור
  onSetup?: () => void; // משחק יחיד: חזרה להגדרות
};

const COUNT_OPTS: [number, string][] = E.COUNTS.map((v) => [v, String(v)]);
const SECS_OPTS: [number, string][] = E.SECS.map((v) => [v, String(v)]);
const LEVEL_OPTS: [Level, string][] = [['mix', 'מעורב'], ['hard', 'קשה'], ['easy', 'קל, למשפחה']];
const levelName = (l: Level) => (l === 'easy' ? 'קל' : l === 'hard' ? 'קשה' : 'מעורב');
const MEDALS = ['🥇', '🥈', '🥉'];

function useNow(ms: number) {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setT(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return t;
}

function Top({ mid, end, onLeave }: { mid: string; end?: React.ReactNode; onLeave: () => void }) {
  const [sound, toggle] = useSound();
  return (
    <View style={s.top}>
      <Press testID="leave" onPress={onLeave} label="יציאה מהמשחק" style={s.tbtn}><Txt style={s.tbtnTxt} allowFontScaling={false}>✕</Txt></Press>
      <Press testID="mute" onPress={toggle} label={sound ? 'צלילים פועלים. לחיצה משתיקה' : 'צלילים מושתקים. לחיצה מפעילה'} style={s.tbtn}><Txt style={s.tbtnTxt} allowFontScaling={false}>{sound ? '🔊' : '🔇'}</Txt></Press>
      <Txt style={s.topMid} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{mid}</Txt>
      <View style={s.topEnd}>{end}</View>
    </View>
  );
}

const Chip = ({ score }: { score: number }) => (
  <View style={s.chip} accessible accessibilityLabel={`הניקוד שלך: ${num(score)}`}><Txt style={s.chipTxt}>{num(score)}</Txt></View>
);

function Turn({ p, pre = 'התור של ' }: { p: Player; pre?: string }) {
  return <View style={s.turn}><Avatar emoji={p.avatar} color={p.color} size={30} /><Txt style={s.turnTxt}>{pre}<Txt style={s.b}>{p.name}</Txt></Txt></View>;
}

// הציור של השאלה, ברוחב שמתאים למסך
function QPic({ img, small }: { img?: QImg | null; small?: boolean }) {
  const { width } = useWindowDimensions();
  if (!img || !Array.isArray(img.s)) return null;
  return <Pic img={img} width={Math.round(Math.min(small ? 170 : 250, (Math.min(width, 560) - PAD * 2) * (small ? 0.5 : 0.66)))} />;
}

// ---------- לובי ----------
function Lobby({ r, act, onLeave, openPlayers, openAvatar, openQr }: { r: GameState; act: Act; onLeave: () => void; openPlayers: () => void; openAvatar: () => void; openQr: () => void }) {
  const host = r.hostId === r.you;
  const hostP = r.players.find((p) => p.id === r.hostId);
  const st = r.settings;
  const url = `${SITE}/${r.code}`;
  const text = `בואו לשחק ${NAME} 🧠\nנכנסים, כותבים שם ועונים ביחד בלייב:\n${url}`;
  return (
    <>
      <Top mid={`חדר ${r.code}`} onLeave={onLeave} end={<Press testID="players" onPress={openPlayers} label={`שחקנים בחדר: ${r.players.length}`} style={s.tbtnWide}><Txt style={s.tbtnWideTxt}>👥 {r.players.length}</Txt></Press>} />
      <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        <Card style={s.center} label="הזמנת חברים">
          <Txt style={s.codeL}>קוד החדר</Txt>
          <Txt testID="room-code" style={s.code} accessibilityLabel={r.code.split('').join(' ')} allowFontScaling={false} selectable>{r.code}</Txt>
          <Txt style={s.hint}>שולחים את הקישור, וכל מי שנכנס משחק בלייב. מהאפליקציה או מהדפדפן.</Txt>
          <View style={s.row}>
            <View style={s.waBtn}><Button testID="wa" small title="💬 וואטסאפ" colors={[C.wa, C.wa]} onPress={() => { Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`).catch(() => {}); }} /></View>
            <View style={s.grow}><Button testID="share" small kind="ghost" title="📲 שיתוף" onPress={() => { Share.share({ message: text }).catch(() => {}); }} /></View>
            <View style={s.qrBtn}><Button testID="qr-open" small kind="ghost" title="▦ QR" label="קוד QR להצטרפות" onPress={openQr} /></View>
          </View>
          {st.locked ? (
            <View testID="locknote" style={s.lockNote} accessibilityLiveRegion="polite">
              <Txt style={s.lockTxt}>🔒 החדר נעול: אף אחד חדש לא יכול להצטרף.</Txt>
              {host ? <Press testID="unlock" role="link" onPress={() => { act('lock', { on: false }); }} label="פתיחת הנעילה"><Txt style={s.link}>פתיחת הנעילה</Txt></Press> : null}
            </View>
          ) : null}
        </Card>
        <Card label="שחקנים בחדר">
          <View style={s.secH}>
            <Txt style={s.h2} accessibilityRole="header">בחדר עכשיו ({r.players.length} מתוך {r.max || 12})</Txt>
            <Press testID="avatar" onPress={openAvatar} label="החלפת דמות" role="link"><Txt style={s.link}>החלפת דמות</Txt></Press>
          </View>
          {r.players.map((p) => (
            <View key={p.id} testID="lobby-player" style={[s.prow, !p.online && s.dimmed]} accessible accessibilityLabel={`${p.name}${p.id === r.hostId ? ', מארח' : ''}${p.id === r.you ? ', את/ה' : ''}${p.online ? '' : ', לא מחובר כרגע'}`}>
              <Avatar emoji={p.avatar} color={p.color} size={40} />
              <Txt style={s.pn} numberOfLines={1}>{p.name}</Txt>
              {p.id === r.hostId ? <View style={s.tag}><Txt style={s.tagTxt}>מארח</Txt></View> : null}
              {p.id === r.you ? <View style={[s.tag, s.tagMe]}><Txt style={s.tagTxt}>את/ה</Txt></View> : null}
            </View>
          ))}
        </Card>
        {host ? (
          <Card label="הגדרות המשחק">
            <Pills id="count" title="מספר שאלות" options={COUNT_OPTS} value={st.count} onPick={(v) => { act('settings', { count: v }); }} />
            <Pills id="secs" title="שניות לשאלה" options={SECS_OPTS} value={st.secs} onPick={(v) => { act('settings', { secs: v }); }} />
            <Pills id="level" title="רמה" options={LEVEL_OPTS} value={st.level} onPick={(v) => { act('settings', { level: v }); }} />
            <Pills id="pack" title="חבילת שאלות" options={PACK_OPTS} value={st.pack || 'all'} onPick={(v) => { act('settings', { pack: v }); }} />
          </Card>
        ) : (
          <Card style={s.center}>
            <Txt style={s.wait}>מחכים ש<Txt style={s.b}>{hostP ? hostP.name : 'המארח'}</Txt> יתחיל את המשחק</Txt>
            <Txt testID="wait-hint" style={s.hint}>{st.count} שאלות · {st.secs} שניות לשאלה · {levelName(st.level)}{st.pack && st.pack !== 'all' ? ` · ${packName(st.pack)}` : ''}</Txt>
          </Card>
        )}
      </ScrollView>
      {host ? (
        <Dock>
          {r.players.length < 2 ? <Txt style={[s.hint, s.hintDock]}>אפשר להתחיל גם לבד, אבל עם חברים זה יותר כיף.</Txt> : null}
          <Button testID="start" title="מתחילים ▶" onPress={() => { act('start'); }} />
        </Dock>
      ) : null}
    </>
  );
}

// ---------- העברת הטלפון (משחק יחיד עם כמה שחקנים) ----------
function Pass({ r, act, onLeave }: { r: GameState; act: Act; onLeave: () => void }) {
  const me = r.players.find((p) => p.id === r.you) || r.players[0];
  return (
    <>
      <Top mid={`שאלה ${r.n + 1} מתוך ${r.total}`} onLeave={onLeave} />
      <View style={s.pass}>
        <Avatar emoji={me.avatar} color={me.color} size={110} />
        <Txt style={s.passH} accessibilityRole="header">התור של {me.name}</Txt>
        <Txt style={s.sub}>מעבירים את הטלפון, ורק אז לוחצים.</Txt>
      </View>
      <Dock><Button testID="ready" title="הטלפון אצלי, מתחילים ▶" onPress={() => { act('ready'); }} /></Dock>
    </>
  );
}

// ---------- שאלה ----------
function Ask({ r, offset, act, onLeave }: { r: GameState; offset: number; act: Act; onLeave: () => void }) {
  const q = r.q!;
  const me = r.players.find((p) => p.id === r.you);
  const [picked, setPicked] = useState<number | null>(null);
  const now = useNow(100) + offset;
  const pre = now < q.startsAt;
  const mine = q.mine != null ? q.mine : picked;
  const dur = q.endsAt ? q.endsAt - q.startsAt : 0;
  const left = !q.endsAt ? 0 : pre ? dur : Math.max(0, q.endsAt - now);
  const secs = Math.ceil(left / 1000);
  const hurry = !!q.endsAt && !pre && left <= 5000;
  const onlineN = r.players.filter((p) => p.online).length;
  const count = r.local ? '' : ` · ענו ${q.answered.length} מתוך ${onlineN}`;
  const status = pre ? `קוראים את השאלה… ${Math.max(1, Math.ceil((q.startsAt - now) / 1000))}` : mine != null ? `התשובה ננעלה 🔒${count}` : `בוחרים תשובה${count}`;

  // רטט קטן כשהתשובות נפתחות, ובשלוש השניות האחרונות
  const wasPre = useRef(true);
  useEffect(() => { if (wasPre.current && !pre && mine == null) { light(); play('go'); AccessibilityInfo.announceForAccessibility('אפשר לענות'); } wasPre.current = pre; }, [pre, mine]);
  useEffect(() => { if (q.endsAt && !pre && mine == null && secs > 0 && secs <= 3) { light(); play('tick'); } }, [secs, pre, mine, q.endsAt]);

  const choose = (i: number) => {
    if (pre || mine != null) return;
    setPicked(i);
    const p = act('answer', { choice: i });
    if (p && typeof p.then === 'function') p.then((err) => { if (err) setPicked(null); });
  };

  return (
    <>
      <Top mid={`שאלה ${r.n + 1} מתוך ${r.total}`} onLeave={onLeave} end={<Chip score={me ? me.score : 0} />} />
      <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        {r.local && r.players.length > 1 && me ? <Turn p={me} /> : null}
        {q.endsAt ? (
          <View style={s.timer}>
            <View style={s.bar}><View testID="tbar" style={[s.barIn, hurry && s.barHurry, { width: `${Math.max(0, Math.min(100, (left / dur) * 100))}%` }]} /></View>
            <Txt testID="tnum" style={[s.tnum, hurry && s.tnumHurry]} accessibilityRole="timer" accessibilityLabel={`${secs} שניות נשארו`} allowFontScaling={false}>{secs}</Txt>
          </View>
        ) : null}
        <QPic img={q.img} />
        <Txt testID="qtext" style={s.qtext} accessibilityRole="header">{q.text}</Txt>
        <View accessibilityLabel="תשובות">
          {q.opts.map((o, i) => (
            <Press key={i} testID={`opt${i}`} haptic={false} onPress={() => { tap(); choose(i); }} disabled={pre} selected={mine === i} label={`${KEYS[i]}. ${o}`}
              style={[s.opt, { backgroundColor: C.opts[i] }, mine === i && s.optPicked, mine != null && mine !== i && s.optDim]}>
              <View style={s.key}><Txt style={s.keyTxt} allowFontScaling={false}>{KEYS[i]}</Txt></View>
              <Txt style={s.optTxt}>{o}</Txt>
            </Press>
          ))}
        </View>
        <Txt testID="status" style={s.status} accessibilityLiveRegion="polite">{status}</Txt>
      </ScrollView>
    </>
  );
}

function Board({ r, limit }: { r: GameState; limit: number }) {
  const rank = E.ranked(r.players);
  const res = (r.reveal && r.reveal.results) || {};
  let rows = rank.slice(0, limit);
  const mine = rank.findIndex((p) => p.id === r.you);
  if (!r.local && mine >= limit) rows = rows.slice(0, limit - 1).concat([rank[mine]]);
  return (
    <View>
      {rows.map((p) => {
        const g = res[p.id] && res[p.id].gain;
        const place = rank.indexOf(p) + 1;
        return (
          <View key={p.id} testID="board-row" style={[s.brow, p.id === r.you && !r.local && s.browMe]} accessible accessibilityLabel={`מקום ${place}: ${p.name}, ${num(p.score)} נקודות`}>
            <Txt style={s.rk}>{place}</Txt>
            <Avatar emoji={p.avatar} color={p.color} size={32} />
            <Txt style={s.pn} numberOfLines={1}>{p.name}</Txt>
            {g ? <Txt style={s.gain}>+{num(g)}</Txt> : null}
            <Txt style={s.sc}>{num(p.score)}</Txt>
          </View>
        );
      })}
    </View>
  );
}

function Reactions({ act }: { act: Act }) {
  return (
    <View style={s.rxbar} accessibilityLabel="תגובות">
      {RX.map(([k, e, l]) => <Press key={k} testID={`rx-${k}`} onPress={() => { act('react', { emoji: k }); }} label={l} style={s.rxb}><Txt style={s.rxTxt} allowFontScaling={false}>{e}</Txt></Press>)}
    </View>
  );
}

// ---------- התשובה ----------
function RevealView({ r, offset, act, flag, toast, onLeave }: { r: GameState; offset: number; act: Act; flag: Props['flag']; toast: (m: string) => void; onLeave: () => void }) {
  const q = r.q, v = r.reveal!;
  const res = v.results[r.you || ''] || { c: null, ok: false, gain: 0, bonus: 0, streak: 0 };
  const me = r.players.find((p) => p.id === r.you);
  const multi = r.players.length > 1;
  const host = r.hostId === r.you;
  const [flagged, setFlagged] = useState(false);
  const quip = (list: string[]) => list[(String(v.id || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0) + r.n) % list.length];
  const start = useRef(Date.now() + offset);
  const now = useNow(v.nextAt ? 120 : 60000) + offset;
  const total = Math.max(1, v.nextAt - start.current);
  const frac = v.nextAt ? Math.min(1, Math.max(0, (v.nextAt - now) / total)) : 0;

  useEffect(() => {
    if (res.ok) { success(); play('ok'); } else { warn(); play('bad'); }
    const right = q ? q.opts[v.correct] : '';
    AccessibilityInfo.announceForAccessibility(res.ok ? `נכון! ${res.gain} נקודות. ${v.x}` : `${res.c == null ? 'הזמן נגמר' : 'לא נכון'}. התשובה הנכונה: ${right}. ${v.x}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const report = () => {
    if (flagged || !v.id) return;
    setFlagged(true);
    flag(v.id).then((err) => { if (err) { setFlagged(false); toast(err); } else toast('הדיווח התקבל, תודה'); });
  };

  return (
    <>
      <Top mid={`שאלה ${r.n + 1} מתוך ${r.total}`} onLeave={onLeave} end={<Chip score={me ? me.score : 0} />} />
      <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        {r.local && multi && me ? <Turn p={me} pre="" /> : null}
        <View testID="banner" style={[s.banner, { backgroundColor: res.ok ? C.good : res.c == null ? C.miss : C.bad }]} accessible accessibilityRole="header">
          <Txt style={s.bannerBig} allowFontScaling={false}>{res.ok ? '✅' : res.c == null ? '⏰' : '❌'}</Txt>
          <View style={s.grow}>
            <Txt style={s.bannerT}>{res.ok ? `${quip(OK_WORDS)} +${num(res.gain)}` : res.c == null ? quip(MISS_WORDS) : quip(BAD_WORDS)}</Txt>
            {res.ok && res.bonus ? <Txt style={s.bonus}>🔥 רצף של {res.streak}, בונוס {res.bonus}</Txt> : null}
          </View>
        </View>
        {q ? <QPic img={q.img} small /> : null}
        {q ? <Txt testID="qsmall" style={s.qsmall}>{q.text}</Txt> : null}
        {q ? q.opts.map((o, i) => {
          const right = i === v.correct, mine = res.c === i;
          return (
            <View key={i} testID={right ? 'opt-right' : mine ? 'opt-wrong' : 'opt-other'} accessible
              accessibilityLabel={`${o}${right ? ', התשובה הנכונה' : ''}${mine ? ', התשובה שלך' : ''}${!r.local && multi ? `, ענו כך: ${v.counts[i]}` : ''}`}
              style={[s.opt, s.optDone, right ? s.optRight : mine ? s.optWrong : s.optOther]}>
              <View style={s.key}><Txt style={s.keyTxt} allowFontScaling={false}>{right ? '✓' : mine ? '✗' : KEYS[i]}</Txt></View>
              <Txt style={s.optTxt}>{o}</Txt>
              {!r.local && multi ? <Txt style={s.cnt}>{v.counts[i]} 👤</Txt> : null}
            </View>
          );
        }) : null}
        {v.x ? <View style={s.fact}><Txt style={s.factE} allowFontScaling={false}>💡</Txt><Txt style={s.factTxt}>{v.x}</Txt></View> : null}
        {v.id ? (flagged
          ? <Txt style={s.flagged}>תודה, נבדוק את השאלה הזאת.</Txt>
          : <Press testID="flag" onPress={report} label="יש טעות בשאלה? דווחו לנו" role="link"><Txt style={s.flag}>יש טעות בשאלה? דווחו לנו</Txt></Press>) : null}
        {v.joke ? (
          <View testID="joke" style={[s.joke, v.jk === 'fact' && s.jokeFact]}>
            <Txt style={[s.jokeL, v.jk === 'fact' && s.jokeLFact]}>{v.jk === 'fact' ? '🤓 הידעת?' : '😄 הפסקת בדיחה'}</Txt>
            <Txt style={s.jokeTxt}>{v.joke}</Txt>
          </View>
        ) : null}
        {multi ? <View><Txt style={s.secT} accessibilityRole="header">טבלה</Txt><Board r={r} limit={5} /></View> : null}
        {r.local ? null : <Reactions act={act} />}
      </ScrollView>
      <Dock>
        {r.local ? <Button testID="next" title={v.lastQ ? 'לתוצאות 🏁' : 'השאלה הבאה ›'} onPress={() => { act('next'); }} /> : (
          <>
            <View style={s.nb}><View style={[s.nbIn, { width: `${frac * 100}%` }]} /></View>
            {host ? <Button testID="next" small kind="dark" title={v.lastQ ? 'לתוצאות 🏁' : 'ממשיכים ›'} onPress={() => { act('next'); }} /> : <Txt style={[s.hint, s.hintDock]}>{v.lastQ ? 'עוד רגע התוצאות…' : 'עוד רגע השאלה הבאה…'}</Txt>}
          </>
        )}
      </Dock>
    </>
  );
}

// ---------- סיום ----------
function End({ r, act, onLeave, onSetup, askLeave }: { r: GameState; act: Act; onLeave: () => void; onSetup?: () => void; askLeave: () => void }) {
  const rank = E.ranked(r.players);
  const win = rank[0];
  const f = r.final || { asked: 0, titles: [] };
  const single = r.players.length === 1;
  const host = r.hostId === r.you;
  const nameOf = (id: string) => (r.players.find((p) => p.id === id) || { name: '' }).name;
  useEffect(() => { success(); play('win'); }, []);
  const share = () => {
    const me = r.local ? rank[0] : r.players.find((p) => p.id === r.you) || rank[0];
    const place = rank.indexOf(me) + 1;
    const text = single ? `עשיתי ${num(me.score)} נקודות ב${NAME} (${me.ok || 0} מתוך ${f.asked}). מי עוקף אותי?` : r.local ? `${rank[0].name} במקום הראשון ב${NAME} עם ${num(rank[0].score)} נקודות!` : `סיימתי במקום ${place} ב${NAME} עם ${num(me.score)} נקודות. מי בא לסיבוב?`;
    Share.share({ message: `${text}\n${SITE}` }).catch(() => {});
  };
  return (
    <>
      <Top mid={r.local ? 'משחק יחיד' : `חדר ${r.code}`} onLeave={askLeave} />
      <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        {win ? (
          <View style={s.winner}>
            {single ? null : <Txt style={s.crown} allowFontScaling={false}>👑</Txt>}
            <Avatar emoji={win.avatar} color={win.color} size={96} />
            <Txt testID="end-title" style={s.winH} accessibilityRole="header">{single ? `${num(win.score)} נקודות` : `${win.name} במקום הראשון!`}</Txt>
            {single
              ? <Txt style={s.sub}>{win.ok || 0} נכונות מתוך {f.asked}{f.record ? ' · שיא אישי חדש! 🎉' : f.best ? ` · השיא שלך: ${num(f.best)}` : ''}</Txt>
              : <Txt style={s.sub}>{num(win.score)} נקודות · {win.ok || 0} נכונות מתוך {f.asked}</Txt>}
            {single ? <Txt style={s.quip}>{endQuip(win.ok || 0, f.asked)}</Txt> : rank[1] && win.score - rank[1].score <= 300 && win.score > 0 ? <Txt style={s.quip}>איזה צמוד! זה דורש משחק חוזר.</Txt> : null}
          </View>
        ) : null}
        {single ? null : (
          <Card label="טבלה סופית">
            <Txt style={s.h2} accessibilityRole="header">הטבלה הסופית</Txt>
            {rank.map((p, i) => (
              <View key={p.id} testID="final-row" style={[s.brow, p.id === r.you && !r.local && s.browMe]} accessible accessibilityLabel={`מקום ${i + 1}: ${p.name}, ${num(p.score)} נקודות, ${p.ok || 0} נכונות מתוך ${f.asked}`}>
                <Txt style={s.rk} allowFontScaling={false}>{MEDALS[i] || i + 1}</Txt>
                <Avatar emoji={p.avatar} color={p.color} size={32} />
                <Txt style={s.pn} numberOfLines={1}>{p.name}</Txt>
                <Txt style={s.okc}>{p.ok || 0}/{f.asked}</Txt>
                <Txt style={s.sc}>{num(p.score)}</Txt>
              </View>
            ))}
          </Card>
        )}
        {f.titles.length ? (
          <Card label="תארים">
            <Txt style={s.h2} accessibilityRole="header">תארים</Txt>
            {f.titles.map((t) => (
              <View key={t.id + t.key} testID="title-row" style={s.trow} accessible>
                <Txt style={s.te} allowFontScaling={false}>{t.emoji}</Txt>
                <View style={s.grow}>
                  <Txt style={s.tl}>{t.label}{single ? '' : ` · ${nameOf(t.id)}`}</Txt>
                  <Txt style={s.tt}>{t.text}</Txt>
                </View>
              </View>
            ))}
          </Card>
        ) : null}
        {r.local ? null : <Reactions act={act} />}
        <View style={[s.row, s.rowTop]}>
          <View style={s.grow}><Button testID="share-result" small kind="ghost" title="📲 שיתוף התוצאה" onPress={share} /></View>
          <View style={s.grow}><Button testID="end-exit" small kind="ghost" title={r.local ? 'שינוי הגדרות' : 'יציאה'} onPress={r.local && onSetup ? onSetup : onLeave} /></View>
        </View>
        {host && !r.local ? <View style={s.rowTop}><Button testID="lobby" kind="ghost" title="חזרה ללובי ושינוי הגדרות" onPress={() => { act('lobby'); }} /></View> : null}
      </ScrollView>
      <Dock>
        {host || r.local ? <Button testID="again" title="משחק נוסף 🔁" onPress={() => { act('start'); }} /> : <Txt style={[s.hint, s.hintDock]}>מחכים שהמארח יפתח משחק נוסף</Txt>}
      </Dock>
    </>
  );
}

// תגובה שעולה מלמטה ונעלמת
function Floater({ rx, onDone }: { rx: Reaction & { at: number }; onDone: () => void }) {
  const y = useRef(new Animated.Value(0)).current;
  const side = useRef(8 + (rx.at % 70)).current;
  const emoji = (RX.find((x) => x[0] === rx.emoji) || [])[1];
  useEffect(() => {
    Animated.timing(y, { toValue: 1, duration: 2400, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start(onDone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!emoji) return null;
  return (
    <Animated.View pointerEvents="none" style={[s.floater, { left: `${side}%`, opacity: y.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }), transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, -260] }) }] }]}>
      <Txt style={s.floatE} allowFontScaling={false}>{emoji}</Txt>
      <Txt style={s.floatN} numberOfLines={1}>{rx.name}</Txt>
    </Animated.View>
  );
}

// חסימת שחקן: השם, הדמות והתגובות שלו מוסתרים בטלפון הזה בלבד, בחדר הזה. נשמר על הטלפון
const BLK_KEY = 'trivia.blk.v1';
const maskBlocked = (r: GameState, ids: string[]): GameState => (r.local || !ids.length ? r : { ...r, players: r.players.map((x) => (ids.includes(x.id) ? { ...x, name: 'שחקן חסום', avatar: '🚫' } : x)) });

export default function Play(p: Props) {
  const { act } = p;
  const [blocked, setBlocked] = useState<string[]>([]);
  const r = useMemo(() => maskBlocked(p.r, blocked), [p.r, blocked]);
  const code = p.r.local ? '' : p.r.code;
  useEffect(() => {
    if (!code) return;
    let alive = true;
    AsyncStorage.getItem(BLK_KEY).then((raw) => { const j = raw ? JSON.parse(raw) : null; if (alive && j && j.code === code && Array.isArray(j.ids)) setBlocked(j.ids.filter((x: unknown) => typeof x === 'string').slice(0, 20)); }).catch(() => {});
    return () => { alive = false; };
  }, [code]);
  const toggleBlock = (id: string) => {
    const on = !blocked.includes(id);
    const next = on ? blocked.concat([id]) : blocked.filter((x) => x !== id);
    setBlocked(next);
    AsyncStorage.setItem(BLK_KEY, JSON.stringify({ code, ids: next })).catch(() => {});
    setSheet(null);
    say(on ? 'השחקן נחסם: השם והתגובות שלו מוסתרים אצלך' : 'החסימה בוטלה');
  };
  const [sheet, setSheet] = useState<null | 'players' | 'avatar' | 'leave' | 'qr'>(null);
  const { width: winW } = useWindowDimensions();
  const [toast, setToast] = useState('');
  const [floats, setFloats] = useState<(Reaction & { at: number })[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = (m: string) => { setToast(m); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setToast(''), 2800); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // המסך נשאר דולק כל עוד משחקים: בלובי מחכים לחברים, ושאלה יכולה להימשך חצי דקה בלי נגיעה
  useEffect(() => {
    activateKeepAwakeAsync('trivia-play').catch(() => {});
    return () => { deactivateKeepAwake('trivia-play').catch(() => {}); };
  }, []);

  // הודעות שגיאה מהשרת
  useEffect(() => { if (p.notice) { say(p.notice); p.clearNotice(); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [p.notice]);
  useEffect(() => { if (p.reaction && !(p.reaction.from && blocked.includes(p.reaction.from))) setFloats((f) => f.concat([p.reaction!]).slice(-8)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [p.reaction]);
  useEffect(() => { if (r.phase === 'end') setSheet(null); }, [r.phase]);

  const askLeave = () => {
    if (!r.local && r.phase === 'lobby' && r.players.length === 1) return p.onLeave();
    setSheet('leave');
  };
  // כפתור "אחורה" של אנדרואיד: סוגר חלון פתוח, ובאמצע משחק שואל לפני שיוצאים
  const latest = useRef({ sheet, askLeave });
  latest.current = { sheet, askLeave };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (latest.current.sheet) setSheet(null); else latest.current.askLeave(); return true; });
    return () => sub.remove();
  }, []);

  const host = r.hostId === r.you;
  const mineAv = (r.players.find((x) => x.id === r.you) || { avatar: '' }).avatar;
  const taken = new Set(r.players.filter((x) => x.id !== r.you).map((x) => x.avatar));
  const done = (type: string, id: string, okMsg: string) => { setSheet(null); const q = act(type, { id }); if (q && typeof q.then === 'function') q.then((err) => { if (!err) say(okMsg); }); };

  return (
    <Screen>
      {!r.local && !p.online ? <View style={s.net} accessibilityLiveRegion="polite"><Txt style={s.netTxt}>מתחברים מחדש…</Txt></View> : null}
      {r.phase === 'lobby' ? <Lobby r={r} act={act} onLeave={askLeave} openPlayers={() => setSheet('players')} openAvatar={() => setSheet('avatar')} openQr={() => setSheet('qr')} />
        : r.phase === 'pass' ? <Pass key={'p' + r.n} r={r} act={act} onLeave={askLeave} />
          : r.phase === 'ask' && r.q ? <Ask key={'a' + r.n} r={r} offset={p.offset} act={act} onLeave={askLeave} />
            : r.phase === 'reveal' && r.reveal ? <RevealView key={'r' + r.n} r={r} offset={p.offset} act={act} flag={p.flag} toast={say} onLeave={askLeave} />
              : <End r={r} act={act} onLeave={p.onLeave} onSetup={p.onSetup} askLeave={askLeave} />}

      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {floats.map((f) => <Floater key={f.at + f.name + f.emoji} rx={f} onDone={() => setFloats((x) => x.filter((y) => y !== f))} />)}
      </View>
      {toast ? <View pointerEvents="none" style={s.toastWrap}><View style={s.toast}><Txt testID="toast" style={s.toastTxt} accessibilityLiveRegion="assertive">{toast}</Txt></View></View> : null}

      <Sheet open={sheet === 'leave'} dismissible onClose={() => setSheet(null)} testID="sheet-leave">
        <Txt style={s.sheetH} accessibilityRole="header">לצאת מהמשחק?</Txt>
        <Txt style={s.sheetP}>{r.local ? 'המשחק הנוכחי לא יישמר.' : 'אפשר לחזור לחדר עם אותו קוד כל עוד הוא פתוח.'}</Txt>
        <Button testID="leave-yes" kind="danger" title="יוצאים" onPress={() => { setSheet(null); p.onLeave(); }} />
        <View style={s.gap} />
        <Button testID="leave-no" kind="ghost" title="נשארים" onPress={() => setSheet(null)} />
      </Sheet>

      <Sheet open={sheet === 'players'} dismissible onClose={() => setSheet(null)} testID="sheet-players">
        <Txt style={s.sheetH} accessibilityRole="header">שחקנים בחדר ({r.players.length})</Txt>
        <ScrollView style={s.sheetScroll} showsVerticalScrollIndicator={false}>
          {r.players.map((x) => (
            <View key={x.id} style={s.prow}>
              <Avatar emoji={x.avatar} color={x.color} size={38} />
              <Txt style={s.pn} numberOfLines={1}>{x.name}{x.id === r.hostId ? ' · מארח' : ''}</Txt>
              {x.id === r.you ? <View style={[s.tag, s.tagMe]}><Txt style={s.tagTxt}>את/ה</Txt></View> : (
                <>
                  {host ? <Press testID="kick" onPress={() => done('kick', x.id, 'השחקן הוסר, והחדר ננעל למצטרפים חדשים')} label={`הסרה של ${x.name} מהחדר`} style={s.tiny}><Txt style={s.tinyTxt}>הסרה</Txt></Press> : null}
                  <Press testID="report" onPress={() => done('report', x.id, 'הדיווח התקבל, תודה')} label={`דיווח על ${x.name}`} style={s.tiny}><Txt style={s.tinyTxt}>דיווח</Txt></Press>
                  {r.local ? null : <Press testID="block" selected={blocked.includes(x.id)} onPress={() => toggleBlock(x.id)} label={blocked.includes(x.id) ? 'ביטול החסימה' : `חסימה של ${x.name}`} style={s.tiny}><Txt style={s.tinyTxt}>{blocked.includes(x.id) ? 'ביטול חסימה' : 'חסימה'}</Txt></Press>}
                </>
              )}
            </View>
          ))}
        </ScrollView>
        <Txt style={s.sheetP}>דיווח נשלח אלינו עם קוד החדר ושני הכינויים. חסימה מסתירה אצלך את השם, הדמות והתגובות של שחקן. מארח החדר יכול להסיר שחקן, ואז החדר ננעל למצטרפים חדשים. אפשר גם לנעול ולפתוח את החדר ביד.</Txt>
        {host && !r.local ? (
          <>
            <Button testID="lock" kind="ghost" title={r.settings.locked ? '🔓 פתיחת הנעילה' : '🔒 נעילת החדר'} label={r.settings.locked ? 'פתיחת החדר למצטרפים חדשים' : 'נעילת החדר: בלי מצטרפים חדשים'} onPress={() => { const on = !r.settings.locked; setSheet(null); const q = act('lock', { on }); if (q && typeof q.then === 'function') q.then((err) => { if (!err) say(on ? 'החדר ננעל: אף אחד חדש לא מצטרף' : 'החדר נפתח למצטרפים חדשים'); }); }} />
            <View style={s.gap} />
          </>
        ) : null}
        <Button kind="ghost" title="סגירה" onPress={() => setSheet(null)} />
      </Sheet>

      <Sheet open={sheet === 'qr'} dismissible onClose={() => setSheet(null)} testID="sheet-qr">
        <Txt style={s.sheetH} accessibilityRole="header">סורקים ומצטרפים</Txt>
        {sheet === 'qr' ? <Qr text={`${SITE}/${r.code}`} size={Math.min(300, winW - PAD * 2)} label={`קוד QR להצטרפות לחדר ${r.code.split('').join(' ')}`} /> : null}
        <Txt style={[s.sheetP, s.qrUrl]} selectable>{`${SITE.replace(/^https?:\/\//, '')}/${r.code}`}</Txt>
        <Button kind="ghost" title="סגירה" onPress={() => setSheet(null)} />
      </Sheet>

      <Sheet open={sheet === 'avatar'} dismissible onClose={() => setSheet(null)} testID="sheet-avatar">
        <Txt style={s.sheetH} accessibilityRole="header">בוחרים דמות</Txt>
        <ScrollView style={s.sheetScroll} showsVerticalScrollIndicator={false}>
          <View style={s.avgrid}>
            {AVATARS.map((a, i) => (
              <Press key={a} testID={`av${i}`} disabled={taken.has(a)} selected={a === mineAv} onPress={() => { setSheet(null); act('avatar', { avatar: a }); }}
                label={`דמות ${i + 1}${a === mineAv ? ', הדמות שלך' : ''}${taken.has(a) ? ', תפוסה' : ''}`} style={[s.avb, a === mineAv && s.avbOn]}>
                <Txt style={s.avTxt} allowFontScaling={false}>{a}</Txt>
              </Press>
            ))}
          </View>
        </ScrollView>
      </Sheet>
    </Screen>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1 },
  qrBtn: { width: 70 },
  waBtn: { flex: 1.35 },
  qrUrl: { textAlign: 'center', marginTop: 12, writingDirection: 'ltr' },
  gap: { height: 10 },
  lockNote: { alignItems: 'center', marginTop: 4 },
  lockTxt: { fontSize: 14, color: C.mute, textAlign: 'center', lineHeight: 20 },
  b: { fontWeight: '800' },
  center: { alignItems: 'center' },
  dimmed: { opacity: 0.45 },
  body: { paddingHorizontal: PAD, paddingBottom: 24, width: '100%', maxWidth: 560, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: PAD, paddingVertical: 8, gap: 8, width: '100%', maxWidth: 560, alignSelf: 'center' },
  tbtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' },
  tbtnTxt: { fontSize: 18, fontWeight: '700' },
  tbtnWide: { minWidth: 64, height: 44, borderRadius: 22, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  tbtnWideTxt: { fontSize: 16, fontWeight: '700' },
  topMid: { flex: 1, textAlign: 'center', fontSize: 15.5, fontWeight: '700', color: C.mute },
  topEnd: { minWidth: 44, alignItems: 'flex-end' },
  chip: { minHeight: 34, paddingHorizontal: 12, borderRadius: R.pill, backgroundColor: C.brand[0], alignItems: 'center', justifyContent: 'center' },
  chipTxt: { fontSize: 15, fontWeight: '800' },
  turn: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', backgroundColor: C.card, borderRadius: R.pill, paddingVertical: 6, paddingHorizontal: 12, marginBottom: 10 },
  turnTxt: { fontSize: 15, color: C.mute },
  row: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  rowTop: { marginTop: 14 },
  codeL: { fontSize: 14, color: C.mute, fontWeight: '700' },
  code: { fontSize: 52, fontWeight: '900', letterSpacing: 10, marginVertical: 4, writingDirection: 'ltr' },
  hint: { fontSize: 14, color: C.mute, textAlign: 'center', lineHeight: 20, marginBottom: 12 },
  hintDock: { marginBottom: 10 },
  secH: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  h2: { fontSize: 17, fontWeight: '800', marginBottom: 6 },
  link: { fontSize: 15, color: C.link, fontWeight: '600', paddingVertical: 8 },
  prow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  pn: { flex: 1, fontSize: 17, fontWeight: '600' },
  tag: { backgroundColor: C.card2, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 3 },
  tagMe: { backgroundColor: C.brand[0] },
  tagTxt: { fontSize: 12.5, fontWeight: '700' },
  wait: { fontSize: 18, textAlign: 'center', marginBottom: 6 },
  pass: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: PAD },
  passH: { fontSize: 32, fontWeight: '900', textAlign: 'center', marginTop: 18 },
  sub: { fontSize: 16, color: C.mute, textAlign: 'center', marginTop: 8, lineHeight: 23 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  bar: { flex: 1, height: 10, borderRadius: 5, backgroundColor: C.card2, overflow: 'hidden' },
  barIn: { height: 10, borderRadius: 5, backgroundColor: C.blue },
  barHurry: { backgroundColor: '#FF6B5E' },
  tnum: { minWidth: 34, textAlign: 'center', fontSize: 24, fontWeight: '900' },
  tnumHurry: { color: '#FF8A80' },
  qtext: { fontSize: 25, fontWeight: '800', lineHeight: 34, textAlign: 'center', marginBottom: 18 },
  opt: { minHeight: 64, borderRadius: R.md, flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 12, gap: 12, marginBottom: 10, borderWidth: 3, borderColor: 'transparent' },
  optPicked: { borderColor: '#FFFFFF' },
  optDim: { opacity: 0.45 },
  optDone: { minHeight: 54, marginBottom: 8 },
  optRight: { backgroundColor: C.good, borderColor: '#7CE3A1' },
  optWrong: { backgroundColor: C.bad, borderColor: '#FF9C9C' },
  optOther: { backgroundColor: C.card, opacity: 0.75 },
  key: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.28)', alignItems: 'center', justifyContent: 'center' },
  keyTxt: { fontSize: 16, fontWeight: '800' },
  optTxt: { flex: 1, fontSize: 19, fontWeight: '700', lineHeight: 25 },
  cnt: { fontSize: 14, fontWeight: '700', color: C.mute },
  status: { fontSize: 15, color: C.mute, textAlign: 'center', marginTop: 6, minHeight: 22 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: R.lg, padding: 16, marginBottom: 12 },
  bannerBig: { fontSize: 34 },
  bannerT: { fontSize: 22, fontWeight: '900' },
  bonus: { fontSize: 15, fontWeight: '700', marginTop: 2 },
  qsmall: { fontSize: 16, color: C.mute, textAlign: 'center', marginBottom: 10, lineHeight: 22 },
  fact: { flexDirection: 'row', gap: 10, backgroundColor: C.card, borderRadius: 18, padding: 14, marginTop: 4 },
  factE: { fontSize: 20 },
  factTxt: { flex: 1, fontSize: 16, lineHeight: 23 },
  flag: { fontSize: 13.5, color: C.faint, textAlign: 'center', textDecorationLine: 'underline', paddingVertical: 12 },
  flagged: { fontSize: 13.5, color: C.mute, textAlign: 'center', paddingVertical: 12 },
  joke: { borderRadius: 18, padding: 14, backgroundColor: C.card, borderWidth: 2, borderStyle: 'dashed', borderColor: C.joke, marginBottom: 6 },
  jokeFact: { borderColor: C.fact },
  jokeL: { fontSize: 14, fontWeight: '800', color: C.joke, marginBottom: 4 },
  jokeLFact: { color: C.fact },
  jokeTxt: { fontSize: 18, fontWeight: '600', lineHeight: 26 },
  secT: { fontSize: 15, fontWeight: '800', color: C.mute, marginTop: 14, marginBottom: 4 },
  brow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, paddingHorizontal: 8, borderRadius: R.sm },
  browMe: { backgroundColor: 'rgba(94,92,230,0.30)' },
  rk: { width: 28, textAlign: 'center', fontSize: 16, fontWeight: '800', color: C.mute },
  gain: { fontSize: 14, fontWeight: '800', color: '#7CE3A1' },
  sc: { fontSize: 17, fontWeight: '800' },
  okc: { fontSize: 14, color: C.mute, fontWeight: '600' },
  rxbar: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 14, flexWrap: 'wrap' },
  rxb: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  rxTxt: { fontSize: 24 },
  nb: { height: 6, borderRadius: 3, backgroundColor: C.card2, overflow: 'hidden', marginBottom: 10 },
  nbIn: { height: 6, borderRadius: 3, backgroundColor: C.brand[0] },
  winner: { alignItems: 'center', marginTop: 6, marginBottom: 4 },
  crown: { fontSize: 40, marginBottom: -6 },
  winH: { fontSize: 30, fontWeight: '900', textAlign: 'center', marginTop: 12 },
  quip: { fontSize: 16, fontWeight: '700', color: C.joke, textAlign: 'center', marginTop: 8 },
  trow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 },
  te: { fontSize: 28 },
  tl: { fontSize: 16, fontWeight: '800' },
  tt: { fontSize: 14, color: C.mute, marginTop: 1 },
  net: { backgroundColor: '#8A6500', paddingVertical: 6, alignItems: 'center' },
  netTxt: { fontSize: 14, fontWeight: '700' },
  toastWrap: { position: 'absolute', left: 0, right: 0, bottom: 110, alignItems: 'center', paddingHorizontal: PAD },
  toast: { backgroundColor: 'rgba(0,0,0,0.92)', borderRadius: R.md, paddingVertical: 11, paddingHorizontal: 18, borderWidth: 1, borderColor: C.line },
  toastTxt: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  floater: { position: 'absolute', bottom: 120, alignItems: 'center' },
  floatE: { fontSize: 40 },
  floatN: { fontSize: 12, fontWeight: '700', backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden', maxWidth: 110 },
  sheetH: { fontSize: 21, fontWeight: '900', marginBottom: 8 },
  sheetP: { fontSize: 14.5, color: C.mute, lineHeight: 21, marginBottom: 14, marginTop: 4 },
  sheetScroll: { maxHeight: 380 },
  tiny: { minHeight: 40, paddingHorizontal: 11, borderRadius: R.pill, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' },
  tinyTxt: { fontSize: 14, fontWeight: '700' },
  avgrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', paddingBottom: 8 },
  avb: { width: 54, height: 54, borderRadius: 27, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'transparent' },
  avbOn: { borderColor: C.blue },
  avTxt: { fontSize: 28 },
});
