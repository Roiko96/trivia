// מסך עדכון חובה: כשבחנות יש גרסה חדשה יותר מזו שמותקנת, מוצג רק המסך הזה, עם כפתור אחד שפותח את החנות.
// אין כפתור סגירה, כפתור "חזרה" של אנדרואיד לא עושה כלום, והאפליקציה עצמה לא נטענת מאחוריו.
// המצב האחרון נשמר במכשיר, כך שגם בלי אינטרנט אי אפשר לעקוף אחרי שהעדכון כבר זוהה.
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, BackHandler, Image, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import app from '../../app.json';
import { updateUrl, type StoreState } from '../update';

const KEY = 'store_state_v1';
const MINE = { version: app.expo.version, versionCode: app.expo.android.versionCode };
const ICON = require('../../assets/icon.png');

export function UpdateGate({ url, bg, ink, mute, accent, onAccent, children }: { url: string; bg: string; ink: string; mute: string; accent: string; onAccent: string; children: React.ReactNode }) {
  const [link, setLink] = useState<string | null>(null);
  const check = useCallback(async () => {
    // בדפדפן אין חנות. הבדיקות האוטומטיות מדמות מכשיר דרך המשתנה הזה, שלא קיים באפליקציה אמיתית.
    const test = Platform.OS === 'web' ? (globalThis as { __updateTest?: { os: string; state: StoreState } }).__updateTest : undefined;
    if (Platform.OS === 'web') { if (test) setLink(updateUrl(test.os, MINE, test.state)); return; }
    try { const saved = await AsyncStorage.getItem(KEY); if (saved) setLink(updateUrl(Platform.OS, MINE, JSON.parse(saved))); } catch { /* אין מצב שמור */ }
    try {
      const c = new AbortController(); const t = setTimeout(() => c.abort(), 6000);
      const r = await fetch(url + '?t=' + Date.now(), { signal: c.signal, headers: { 'Cache-Control': 'no-cache' } });
      clearTimeout(t);
      if (!r.ok) return;
      const st: StoreState = await r.json();
      setLink(updateUrl(Platform.OS, MINE, st));
      await AsyncStorage.setItem(KEY, JSON.stringify(st));
    } catch { /* בלי אינטרנט נשארים עם המצב השמור */ }
  }, [url]);
  useEffect(() => { check(); const sub = AppState.addEventListener('change', (st) => { if (st === 'active') check(); }); return () => sub.remove(); }, [check]);
  useEffect(() => { if (!link) return; const sub = BackHandler.addEventListener('hardwareBackPress', () => true); return () => sub.remove(); }, [link]);
  if (!link) return <>{children}</>;
  return (
    <View testID="update-gate" style={[s.wrap, { backgroundColor: bg }]} accessibilityViewIsModal>
      <Image source={ICON} style={s.icon} accessibilityIgnoresInvertColors />
      <Text style={[s.h, { color: ink }]} maxFontSizeMultiplier={1.3} accessibilityRole="header">יש גרסה חדשה</Text>
      <Text style={[s.p, { color: mute }]} maxFontSizeMultiplier={1.3}>כדי להמשיך צריך לעדכן את האפליקציה.{'\n'}זה לוקח רגע.</Text>
      <Pressable testID="update-go" accessibilityRole="button" accessibilityLabel="לעדכון בחנות" onPress={() => { Linking.openURL(link).catch(() => {}); }} style={({ pressed }) => [s.btn, { backgroundColor: accent }, pressed && s.pressed]}>
        <Text style={[s.btnT, { color: onAccent }]} maxFontSizeMultiplier={1.3}>לעדכון בחנות</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  icon: { width: 104, height: 104, borderRadius: 24, marginBottom: 26 },
  h: { fontSize: 28, lineHeight: 34, fontWeight: '800', textAlign: 'center' },
  p: { fontSize: 17, lineHeight: 24, textAlign: 'center', marginTop: 10, marginBottom: 30 },
  btn: { alignSelf: 'stretch', minHeight: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  btnT: { fontSize: 18, lineHeight: 23, fontWeight: '700' },
  pressed: { opacity: 0.85 },
});
