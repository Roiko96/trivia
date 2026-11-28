import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { Routes } from '../../App';
import { C, PAD, R } from '../theme';
import { Button, Dock, Screen, Txt } from '../ui/base';

const STEPS: [string, string, string][] = [
  ['🎉', 'פותחים חדר', 'שולחים לחברים את הקוד או את הקישור. עד 12 משתתפים בחדר, מהאפליקציה או מהדפדפן.'],
  ['📱', 'כולם רואים את אותה שאלה', 'כל אחד עונה מהטלפון שלו, באותו זמן.'],
  ['⚡', 'תשובה נכונה שווה נקודות', 'מי שעונה מהר יותר מקבל יותר.'],
  ['🔥', 'שלוש נכונות ברצף?', 'בונוס על כל תשובה נכונה, עד שהרצף נשבר.'],
  ['🏆', 'בסוף', 'טבלה, מקום ראשון ותארים.'],
];

export default function Guide({ navigation }: NativeStackScreenProps<Routes, 'Guide'>) {
  return (
    <Screen>
      <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        <Txt style={s.h} accessibilityRole="header">איך משחקים?</Txt>
        {STEPS.map(([e, t, d], i) => (
          <View key={t} style={s.step} testID="guide-step" accessible>
            <View style={s.num}><Txt style={s.numTxt} allowFontScaling={false}>{e}</Txt></View>
            <View style={s.grow}>
              <Txt style={s.t}>{i + 1}. {t}</Txt>
              <Txt style={s.d}>{d}</Txt>
            </View>
          </View>
        ))}
        <Txt style={s.note}>אין חברים בסביבה? יש משחק יחיד על הטלפון הזה, לבד או בהעברת הטלפון מיד ליד. אפשר לבחור יותר זמן לשאלה, ובמשחק יחיד גם לשחק בלי שעון. משחק יחיד עובד גם בלי אינטרנט.</Txt>
      </ScrollView>
      <Dock><Button testID="guide-close" title="הבנתי, משחקים" onPress={() => navigation.goBack()} /></Dock>
    </Screen>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1 },
  body: { padding: PAD, paddingBottom: 20, width: '100%', maxWidth: 560, alignSelf: 'center' },
  h: { fontSize: 30, fontWeight: '900', marginTop: 10, marginBottom: 14 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: C.card, borderRadius: R.md, padding: 14, marginBottom: 10 },
  num: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' },
  numTxt: { fontSize: 24 },
  t: { fontSize: 17, fontWeight: '800' },
  d: { fontSize: 15, color: C.mute, marginTop: 3, lineHeight: 21 },
  note: { fontSize: 14.5, color: C.mute, lineHeight: 22, marginTop: 8 },
});
