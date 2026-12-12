// אבני בניין: מסך עם רקע, טקסט, כפתור שמגיב למגע, כרטיס, שורת בחירה, ואזור תחתון שנשאר מעל כפתורי המערכת.
import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tap } from '../haptics';
import { C, PAD, R } from '../theme';
import { Glass } from './Glass';
import { typo } from './type';

export const NATIVE = Platform.OS !== 'web';

const InTxt = createContext(false);

export function Txt({ style, children, raw, ...p }: TextProps & { style?: StyleProp<TextStyle>; raw?: boolean }) {
  const nested = useContext(InTxt);
  const fix = raw || nested || p.allowFontScaling === false ? null : typo([s.txt, style]);
  return <Text maxFontSizeMultiplier={1.3} {...p} style={[s.txt, style, fix]}><InTxt.Provider value>{children}</InTxt.Provider></Text>;
}

// מסך מלא. הרקע נמשך מתחת לשורת המצב ולכפתורי המערכת, והתוכן נשאר באזור הבטוח.
export function Screen({ children, top = true, style }: { children: React.ReactNode; top?: boolean; style?: StyleProp<ViewStyle> }) {
  const ins = useSafeAreaInsets();
  const [h, setH] = useState(0);
  const dock = useMemo(() => ({ h, setH }), [h]);
  return (
    <DockCtx.Provider value={dock}>
      <View style={s.fill}>
        <LinearGradient colors={C.bg} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={[s.fill, { paddingTop: top ? ins.top : 0, paddingLeft: ins.left, paddingRight: ins.right }, style]}>{children}</View>
      </View>
    </DockCtx.Provider>
  );
}

// הסרגל התחתון מודיע למסך מה הגובה שלו, והתוכן הנגלל נמשך מתחתיו ומקבל ריפוד באותו גובה.
const DockCtx = createContext<{ h: number; setH: (n: number) => void }>({ h: 0, setH: () => {} });

// גלילה שהתוכן שלה עובר מתחת לסרגל התחתון, כדי שהזכוכית תראה אותו. הפריט האחרון תמיד נגלל אל מעל הסרגל.
export function Scroll({ style, contentContainerStyle, ...p }: ScrollViewProps) {
  const { h } = useContext(DockCtx);
  const base = Number((StyleSheet.flatten(contentContainerStyle) || {}).paddingBottom) || 0;
  return <ScrollView {...p} style={[s.fill, style, h ? { marginBottom: -h } : null]} contentContainerStyle={[contentContainerStyle, h ? { paddingBottom: base + h } : null]} />;
}

// כפתור שמתכווץ מתחת לאצבע וחוזר בקפיץ
export function Press({ onPress, children, style, disabled, haptic = true, label, hint, testID, selected, role = 'button' }: {
  onPress?: () => void; children: React.ReactNode; style?: StyleProp<ViewStyle>; disabled?: boolean; haptic?: boolean; label?: string; hint?: string; testID?: string; selected?: boolean; role?: 'button' | 'link';
}) {
  const k = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(k, { toValue: v, useNativeDriver: NATIVE, speed: 40, bounciness: 6 }).start();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, selected: selected === undefined ? undefined : selected }}
      disabled={disabled}
      onPressIn={() => to(0.96)}
      onPressOut={() => to(1)}
      onPress={() => { if (haptic) tap(); onPress?.(); }}
      hitSlop={6}
    >
      <Animated.View style={[style, { transform: [{ scale: k }] }, disabled && s.off]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Button({ title, onPress, colors, kind = 'primary', disabled, testID, small, label }: {
  title: string; onPress?: () => void; colors?: readonly [string, string]; kind?: 'primary' | 'ghost' | 'ok' | 'danger' | 'dark'; disabled?: boolean; testID?: string; small?: boolean; label?: string;
}) {
  const bg = kind === 'ok' ? C.green : kind === 'danger' ? C.red : kind === 'ghost' ? C.card2 : kind === 'dark' ? '#000000' : C.brand[1];
  const grad = colors || (kind === 'primary' ? C.brand : undefined);
  return (
    <Press onPress={onPress} disabled={disabled} testID={testID} label={label || title} style={[s.btn, small && s.btnSmall, { backgroundColor: bg }]}>
      {grad ? <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: R.md }]} /> : null}
      <Txt style={[s.btnTxt, small && s.btnTxtSmall]} numberOfLines={1} adjustsFontSizeToFit>{title}</Txt>
    </Press>
  );
}

// אזור תחתון קבוע: תמיד מעל כפתורי המערכת של אנדרואיד ומעל פס הבית של אייפון
// הוא צף מעל התוכן על משטח זכוכית (ב-iOS 26 הזכוכית של המערכת), ונשאר בזרימת המסך כדי שהמקלדת תדחוף אותו למעלה.
export function Dock({ children }: { children: React.ReactNode }) {
  const ins = useSafeAreaInsets();
  const { setH } = useContext(DockCtx);
  useEffect(() => () => setH(0), [setH]);
  return (
    <View pointerEvents="box-none" style={[s.dockWrap, { paddingBottom: Math.max(ins.bottom, 10) }]} onLayout={(e) => setH(Math.round(e.nativeEvent.layout.height))}>
      <Glass testID="dock" style={s.dock}>{children}</Glass>
    </View>
  );
}

export function Card({ children, style, label }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; label?: string }) {
  return <View accessibilityLabel={label} style={[s.card, style]}>{children}</View>;
}

export function Avatar({ emoji, color, size = 44 }: { emoji: string; color: string; size?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.52 }} allowFontScaling={false}>{emoji}</Text>
    </View>
  );
}

// שורת בחירה: אפשרות אחת מסומנת מתוך כמה
export function Pills<T extends string | number>({ title, options, value, onPick, id }: {
  title: string; options: [T, string][]; value: T; onPick: (v: T) => void; id: string;
}) {
  return (
    <View style={s.set} accessibilityRole="radiogroup" accessibilityLabel={title}>
      <Txt style={s.setL}>{title}</Txt>
      <View style={s.pills}>
        {options.map(([v, t]) => {
          const on = v === value;
          return (
            <Press key={String(v)} testID={`set-${id}-${v}`} onPress={() => onPick(v)} label={`${title}: ${t}`} selected={on} style={[s.pill, on && s.pillOn]}>
              <Txt style={[s.pillTxt, on && s.pillTxtOn]} numberOfLines={1}>{t}</Txt>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  txt: { color: C.text, fontSize: 16 },
  off: { opacity: 0.4 },
  btn: { minHeight: 54, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, overflow: 'hidden' },
  btnSmall: { minHeight: 46, paddingHorizontal: 10 },
  btnTxt: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  btnTxtSmall: { fontSize: 15, fontWeight: '700' },
  dockWrap: { paddingHorizontal: 10, paddingTop: 8, width: '100%', maxWidth: 580, alignSelf: 'center' },
  dock: { borderRadius: 26, paddingHorizontal: 10, paddingVertical: 10 },
  card: { backgroundColor: C.card, borderRadius: R.lg, padding: 16, marginTop: 14 },
  set: { marginBottom: 14 },
  setL: { fontSize: 14, color: C.mute, fontWeight: '700', marginBottom: 8 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, minWidth: 56, paddingHorizontal: 16, borderRadius: R.pill, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' },
  pillOn: { backgroundColor: C.brand[0] },
  pillTxt: { fontSize: 16, fontWeight: '700', color: C.mute },
  pillTxtOn: { color: '#FFFFFF' },
});
