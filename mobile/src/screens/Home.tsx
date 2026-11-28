import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import type { Routes } from '../../App';
import { cleanName } from '../data';
import { warn } from '../haptics';
import { useInvite } from '../links';
import { NAME, SITE, cleanCode } from '../net/room';
import { useRoom } from '../roomStore';
import { useSolo } from '../soloStore';
import { C, PAD, R } from '../theme';
import { Button, Card, Press, Screen, Txt } from '../ui/base';
import { Daily } from '../ui/Daily';

const open = (url: string) => { Linking.openURL(url).catch(() => {}); };
const TOD = 'https://tod.roikodev.com/'; // הכתובת קבועה באפליקציה. השרת רק מדליק או מכבה את הכרטיס

// מסך הבית: שם, פתיחת חדר חי או הצטרפות בקוד, ומשחק יחיד על הטלפון הזה.
export default function Home({ navigation }: NativeStackScreenProps<Routes, 'Home'>) {
  const room = useRoom();
  const solo = useSolo();
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [promo, setPromo] = useState(false);

  // הודעה שהגיעה מהחדר (נסגר, הוסרת, עמוס) מוצגת כאן
  useEffect(() => { if (room.notice && !room.session) { setNote(room.notice); room.clearNotice(); } }, [room, room.notice, room.session]);

  const go = async (make: boolean, withCode = code) => {
    if (busy) return;
    const n = cleanName(solo.name);
    if (!n) { setNote('קודם כותבים שם או כינוי'); warn(); return; }
    if (!make && cleanCode(withCode).length !== 4) { setNote('קוד החדר הוא ארבע אותיות באנגלית'); warn(); return; }
    setBusy(true);
    setNote('');
    const err = make ? await room.create(n) : await room.join(withCode, n);
    setBusy(false);
    if (err) { setNote(err); warn(); return; }
    setCode('');
    navigation.navigate('Room');
  };

  // קישור לחדר שנפתח באפליקציה: מי שכבר כתב שם נכנס ישר, ומי שלא רואה את הקוד מוכן ורק מוסיף שם
  const [invite, doneInvite] = useInvite();
  const goRef = useRef(go);
  goRef.current = go;
  useEffect(() => {
    if (!invite || !solo.ready || !room.ready) return;
    doneInvite();
    if (room.session) { if (room.session.code !== invite) setNote(`כבר נמצאים בחדר ${room.session.code}. כדי להצטרף לחדר ${invite} יוצאים קודם מהחדר הנוכחי.`); return; }
    if (!navigation.isFocused()) return; // באמצע משחק יחיד לא קופצים לחדר
    setCode(invite);
    if (cleanName(solo.name)) goRef.current(false, invite); else setNote(`הוזמנת לחדר ${invite} 🎉 כותבים שם ולוחצים "מצטרפים"`);
  }, [invite, doneInvite, solo.ready, solo.name, room.ready, room.session, navigation]);

  return (
    <Screen>
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={s.hero}>
            <LinearGradient colors={C.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.logo}>
              <Txt style={s.logoQ} allowFontScaling={false}>?</Txt>
              <View style={[s.dot, s.d0]} /><View style={[s.dot, s.d1]} /><View style={[s.dot, s.d2]} /><View style={[s.dot, s.d3]} />
            </LinearGradient>
            <Txt style={s.title} accessibilityRole="header">{NAME}</Txt>
            <Txt style={s.sub}>המשחק החברתי: כולם עונים ביחד, כל אחד מהטלפון שלו</Txt>
          </View>

          {room.session ? <Button testID="room-resume" kind="ok" title={`חזרה לחדר ${room.session.code}`} onPress={() => navigation.navigate('Room')} /> : null}

          <Card label="כניסה למשחק">
            <Txt style={s.cap}>איך קוראים לך?</Txt>
            <TextInput testID="name" value={solo.name} onChangeText={(t) => { solo.setName(t); if (note) setNote(''); }} placeholder="שם או כינוי" placeholderTextColor={C.faint} maxLength={16} autoCorrect={false} returnKeyType="done" style={s.input} maxFontSizeMultiplier={1.3} accessibilityLabel="איך קוראים לך?" />
            <View style={s.gap} />
            <Button testID="create" title="פותחים חדר 🎉" disabled={busy} onPress={() => go(true)} />
            <Txt style={s.or}>או מצטרפים לחדר קיים</Txt>
            <View style={s.joinrow}>
              <View style={s.fill}><TextInput testID="code" value={code} onChangeText={(t) => { setCode(cleanCode(t)); if (note) setNote(''); }} placeholder="ABCD" placeholderTextColor={C.faint} maxLength={4} autoCapitalize="characters" autoCorrect={false} returnKeyType="go" onSubmitEditing={() => go(false)} style={[s.input, s.code]} maxFontSizeMultiplier={1.1} accessibilityLabel="קוד החדר, ארבע אותיות באנגלית" /></View>
              <View style={s.joinBtn}><Button testID="join" kind="dark" title="מצטרפים" disabled={busy} onPress={() => go(false)} /></View>
            </View>
            <Txt testID="note" style={[s.note, !!note && s.bad]} accessibilityLiveRegion="polite">{note || (busy ? 'מתחברים…' : ' ')}</Txt>
          </Card>

          <View style={s.gap} />
          <Button testID="solo" kind="ghost" title="📱 משחק יחיד, על הטלפון הזה" onPress={() => navigation.navigate('SoloSetup')} />
          <View style={s.row}>
            <View style={s.fill}><Button testID="guide" small kind="ghost" title="📖 הוראות" onPress={() => navigation.navigate('Guide')} /></View>
            <View style={s.fill}><Button testID="share-app" small kind="ghost" title="📲 שיתוף" onPress={() => { Share.share({ message: `${NAME}: פותחים חדר, שולחים קוד, וכולם עונים ביחד בלייב מהטלפון\n${SITE}` }).catch(() => {}); }} /></View>
          </View>

          <Daily onPromo={setPromo} />

          {promo ? (
            <Press testID="promo-tod" role="link" onPress={() => open(TOD)} label="עוד משחק מאיתנו: אמת או חובה - אונליין. משחק חברתי לערב עם חברים. נפתח בדפדפן" style={s.promo}>
              <Txt style={s.promoIc}>🎭</Txt>
              <View style={s.fill}>
                <Txt style={s.promoK}>עוד משחק מאיתנו</Txt>
                <Txt style={s.promoT}>אמת או חובה - אונליין</Txt>
                <Txt style={s.promoS}>משחק חברתי לערב עם חברים. נפתח בדפדפן</Txt>
              </View>
            </Press>
          ) : null}

          <Txt style={s.consent}>בכניסה למשחק מסכימים לתנאי השימוש ולמדיניות הפרטיות.</Txt>
          <View style={s.legal}>
            <Press haptic={false} testID="privacy" role="link" onPress={() => open(`${SITE}/privacy.html`)} label="מדיניות פרטיות"><Txt style={s.legalTxt}>מדיניות פרטיות</Txt></Press>
            <Txt style={s.legalDot}>·</Txt>
            <Press haptic={false} testID="terms" role="link" onPress={() => open(`${SITE}/terms.html`)} label="תנאי שימוש"><Txt style={s.legalTxt}>תנאי שימוש</Txt></Press>
            <Txt style={s.legalDot}>·</Txt>
            <Press haptic={false} testID="a11y" role="link" onPress={() => open(`${SITE}/accessibility.html`)} label="הצהרת נגישות"><Txt style={s.legalTxt}>הצהרת נגישות</Txt></Press>
          </View>
          <Press haptic={false} role="link" onPress={() => open('https://roikodev.com')} label="פיתוח: roikodev.com"><Txt style={s.credit}>פיתוח - roikodev.com</Txt></Press>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  gap: { height: 10 },
  body: { padding: PAD, paddingBottom: 30, width: '100%', maxWidth: 560, alignSelf: 'center' },
  hero: { alignItems: 'center', marginTop: 18, marginBottom: 18 },
  logo: { width: 104, height: 104, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  logoQ: { fontSize: 66, fontWeight: '900', lineHeight: 76 },
  dot: { position: 'absolute', width: 16, height: 16, borderRadius: 8, borderWidth: 2.5, borderColor: '#FFFFFF' },
  d0: { top: 12, left: 12, backgroundColor: C.opts[0] },
  d1: { top: 12, right: 12, backgroundColor: C.opts[1] },
  d2: { bottom: 12, left: 12, backgroundColor: C.opts[2] },
  d3: { bottom: 12, right: 12, backgroundColor: '#F08A00' },
  title: { fontSize: 34, fontWeight: '900', textAlign: 'center', marginTop: 14 },
  sub: { fontSize: 16, color: C.mute, textAlign: 'center', marginTop: 6, lineHeight: 23 },
  cap: { fontSize: 14, color: C.mute, marginBottom: 8, fontWeight: '700' },
  input: { minHeight: 52, backgroundColor: '#0E0E16', borderRadius: R.sm, paddingHorizontal: 14, color: C.text, fontSize: 18, borderWidth: 1, borderColor: C.line },
  or: { fontSize: 13.5, color: C.mute, textAlign: 'center', marginTop: 16, marginBottom: 10 },
  joinrow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  code: { textAlign: 'center', fontSize: 24, fontWeight: '900', letterSpacing: 6, minWidth: 0, width: '100%' },
  joinBtn: { width: 130 },
  note: { fontSize: 14, color: C.mute, textAlign: 'center', marginTop: 12, minHeight: 20 },
  bad: { color: '#FFB340' },
  row: { flexDirection: 'row', gap: 10, marginTop: 10 },
  promo: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R.md, borderWidth: 1, borderColor: C.line, padding: 14, marginTop: 12 },
  promoIc: { fontSize: 30 },
  promoK: { fontSize: 12.5, color: C.mute, fontWeight: '700' },
  promoT: { fontSize: 17, fontWeight: '800', marginTop: 2 },
  promoS: { fontSize: 13.5, color: C.mute, marginTop: 2, lineHeight: 19 },
  consent: { fontSize: 12.5, color: C.faint, textAlign: 'center', marginTop: 18 },
  legal: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  legalTxt: { fontSize: 12.5, color: C.mute, textDecorationLine: 'underline', paddingVertical: 8 },
  legalDot: { fontSize: 12.5, color: C.faint },
  credit: { fontSize: 13, color: C.mute, textAlign: 'center', paddingVertical: 6 },
});
