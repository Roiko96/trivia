import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import type { Routes } from '../../App';
import { E, PACK_OPTS, cleanName, type Level } from '../data';
import { warn } from '../haptics';
import { useSolo } from '../soloStore';
import { C, PAD, R } from '../theme';
import { Button, Card, Dock, Pills, Press, Screen, Txt } from '../ui/base';

const LEVEL_OPTS: [Level, string][] = [['mix', 'מעורב'], ['hard', 'קשה'], ['easy', 'קל, למשפחה']];

// הגדרות למשחק יחיד: לבד, או כמה שחקנים שמעבירים את הטלפון מיד ליד. עובד גם בלי אינטרנט.
export default function SoloSetup({ navigation }: NativeStackScreenProps<Routes, 'SoloSetup'>) {
  const solo = useSolo();
  const c = solo.cfg;
  const [names, setNames] = useState<string[]>(() => (c.names[0] ? c.names : [solo.name.trim()].concat(c.names.slice(1))));
  const [note, setNote] = useState('');
  const many = names.length > 1;
  const count = many && c.count > 10 ? 10 : c.count;
  const set = (patch: Partial<typeof c>) => solo.setCfg({ ...c, names, count, ...patch });
  const edit = (i: number, t: string) => { setNames((n) => n.map((x, k) => (k === i ? t : x))); if (note) setNote(''); };

  const start = () => {
    const list = names.map((n) => cleanName(n));
    for (let i = 0; i < list.length; i++) {
      if (list[i]) continue;
      if (many) { setNote('חסר שם לשחקן ' + (i + 1)); warn(); return; }
      list[i] = 'אני';
    }
    if (!many && list[0] !== 'אני') solo.setName(list[0]);
    solo.start({ names: list, count, secs: c.secs, level: c.level, pack: c.pack });
    navigation.replace('SoloGame');
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Press haptic={false} onPress={() => navigation.goBack()} label="חזרה" testID="back"><Txt style={s.back}>‹ חזרה</Txt></Press>
          <Txt style={s.h} accessibilityRole="header">משחק יחיד 📱</Txt>
          <Txt style={s.sub}>משחקים על הטלפון הזה, גם בלי אינטרנט. לבד, או מעבירים את הטלפון בין כמה שחקנים.</Txt>
          <Card label="שחקנים">
            {names.map((n, i) => (
              <View key={i} style={s.nrow}>
                <TextInput testID={`sn${i}`} value={n} onChangeText={(t) => edit(i, t)} placeholder={many ? `שחקן ${i + 1}` : 'שם או כינוי'} placeholderTextColor={C.faint} maxLength={16} autoCorrect={false} returnKeyType="done" style={s.input} maxFontSizeMultiplier={1.3} accessibilityLabel={many ? `שם שחקן ${i + 1}` : 'איך קוראים לך?'} />
                {many ? <Press testID={`solo-del-${i}`} onPress={() => setNames((x) => x.filter((_, k) => k !== i))} label={`הסרת שחקן ${i + 1}`} style={s.del}><Txt style={s.delTxt} allowFontScaling={false}>✕</Txt></Press> : null}
              </View>
            ))}
            {names.length < 6 ? <Press testID="solo-add" role="link" onPress={() => setNames((x) => x.concat(['']))} label="עוד שחקן על אותו טלפון"><Txt style={s.add}>+ עוד שחקן על אותו טלפון</Txt></Press> : null}
          </Card>
          <Card label="הגדרות המשחק">
            <Pills id="count" title={many ? 'שאלות לכל שחקן' : 'מספר שאלות'} options={E.COUNTS.filter((v) => !many || v <= 10).map((v) => [v, String(v)] as [number, string])} value={count} onPick={(v) => set({ count: v })} />
            <Pills id="secs" title="שניות לשאלה" options={E.SECS.map((v) => [v, String(v)] as [number, string]).concat([[0, 'בלי שעון']])} value={c.secs} onPick={(v) => set({ secs: v })} />
            <Pills id="level" title="רמה" options={LEVEL_OPTS} value={c.level} onPick={(v) => set({ level: v })} />
            <Pills id="pack" title="חבילת שאלות" options={PACK_OPTS} value={c.pack} onPick={(v) => set({ pack: v })} />
          </Card>
          <Txt testID="solo-note" style={[s.note, !!note && s.bad]} accessibilityLiveRegion="polite">{note || ' '}</Txt>
        </ScrollView>
        <Dock><Button testID="solo-start" title="מתחילים ▶" onPress={start} /></Dock>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  body: { padding: PAD, paddingBottom: 20, width: '100%', maxWidth: 560, alignSelf: 'center' },
  back: { color: C.link, fontSize: 17, paddingVertical: 8 },
  h: { fontSize: 30, fontWeight: '900', marginTop: 4 },
  sub: { fontSize: 15.5, color: C.mute, marginTop: 6, lineHeight: 22 },
  nrow: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 10 },
  input: { flex: 1, minWidth: 0, minHeight: 52, backgroundColor: '#0E0E16', borderRadius: R.sm, paddingHorizontal: 14, color: C.text, fontSize: 18, borderWidth: 1, borderColor: C.line },
  del: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' },
  delTxt: { fontSize: 17, fontWeight: '700' },
  add: { fontSize: 16, color: C.link, fontWeight: '600', paddingVertical: 10 },
  note: { fontSize: 14, color: C.mute, textAlign: 'center', marginTop: 10, minHeight: 20 },
  bad: { color: '#FFB340' },
});
