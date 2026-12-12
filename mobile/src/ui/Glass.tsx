// משטח "זכוכית" בשלוש דרגות, לפי מה שהמכשיר יודע:
// iOS 26 ומעלה: הזכוכית של המערכת עצמה. iOS ישן יותר: טשטוש דק. אנדרואיד, דפדפן ומצב "הפחת שקיפות": משטח כמעט אטום.
import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, LayoutChangeEvent, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { G } from '../theme';

// בודקים פעם אחת בלבד, ובתוך try: בחלק מגרסאות iOS 26 ה-API חסר, ושימוש בו מפיל את האפליקציה.
let LIQUID = false;
try { LIQUID = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable(); } catch { LIQUID = false; }

export type GlassTier = 'liquid' | 'blur' | 'solid';
export const tierFor = (os: string, liquid: boolean, reduceTransparency: boolean): GlassTier =>
  os !== 'ios' || reduceTransparency ? 'solid' : liquid ? 'liquid' : 'blur';

// מי שביקש בהגדרות הנגישות להפחית שקיפות מקבל משטח אטום, גם אם שינה את ההגדרה בזמן שהאפליקציה פתוחה.
export function useReduceTransparency(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let alive = true;
    AccessibilityInfo.isReduceTransparencyEnabled().then((v) => { if (alive) setOn(!!v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', (v) => setOn(!!v));
    return () => { alive = false; sub.remove(); };
  }, []);
  return on;
}

export function Glass({ style, children, testID, onLayout }: { style?: StyleProp<ViewStyle>; children?: React.ReactNode; testID?: string; onLayout?: (e: LayoutChangeEvent) => void }) {
  const tier = tierFor(Platform.OS, LIQUID, useReduceTransparency());
  if (tier === 'liquid') {
    return <GlassView testID={testID} onLayout={onLayout} glassEffectStyle="clear" colorScheme="dark" tintColor={G.tint} style={[s.box, style]}>{children}</GlassView>;
  }
  if (tier === 'blur') {
    return (
      <View testID={testID} onLayout={onLayout} style={[s.box, s.clip, style]}>
        <BlurView tint="dark" intensity={G.blur} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: G.veil }]} />
        {children}
      </View>
    );
  }
  return <View testID={testID} onLayout={onLayout} style={[s.box, { backgroundColor: G.solid }, style]}>{children}</View>;
}

const s = StyleSheet.create({
  box: { borderWidth: StyleSheet.hairlineWidth, borderColor: G.border },
  clip: { overflow: 'hidden' },
});
