// ציור לשאלה (דגלים) וקוד QR, בלי קובצי תמונה ובלי ספריית גרפיקה.
// האפליקציה כולה מימין לשמאל, אבל דגל וקוד QR אסור להפוך. לכן:
//  - בדגל כל צורה ממורכזת ומוזזת ממרכז הציור (מרכוז והזזה לא תלויים בכיוון הכתיבה).
//  - בקוד ה-QR השורות מסודרות במפורש משמאל לימין.
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { QImg } from '../data';

export function Pic({ img, width }: { img: QImg; width: number }) {
  const inW = width - 2, u = inW / img.w, inH = img.h * u; // פיקסל אחד של מסגרת מכל צד
  const height = inH + 2;
  return (
    <View testID="qimg" accessible accessibilityRole="image" accessibilityLabel={img.alt} style={[s.pic, { width, height }]}>
      {img.s.map((x, i) => {
        const circle = x[0] === 'c';
        const w = (circle ? x[3] * 2 : x[3]) * u, h = (circle ? x[3] * 2 : (x[4] as number)) * u;
        const cx = (circle ? x[1] : x[1] + x[3] / 2) * u, cy = (circle ? x[2] : x[2] + (x[4] as number) / 2) * u;
        return (
          <View key={i} pointerEvents="none" style={s.layer}>
            {/* חצי פיקסל נוסף סוגר רווחים דקים בין פסים */}
            <View testID={`qimg-s${i}`} style={{ width: w + (circle ? 0 : 0.5), height: h + (circle ? 0 : 0.5), borderRadius: circle ? w / 2 : 0, backgroundColor: x[x.length - 1] as string, transform: [{ translateX: cx - inW / 2 }, { translateY: cy - inH / 2 }] }} />
          </View>
        );
      })}
    </View>
  );
}

type QrFactory = (type: number, level: string) => { addData: (t: string) => void; make: () => void; getModuleCount: () => number; isDark: (r: number, c: number) => boolean };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const qrcode = require('../data/qrcode') as QrFactory;

export function Qr({ text, size, label }: { text: string; size: number; label: string }) {
  // לכל שורה: רצפים של משבצות באותו צבע, כדי לצייר מעט רכיבים
  const rows = useMemo(() => {
    try {
      const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
      const n = qr.getModuleCount();
      const out: [boolean, number][][] = [];
      for (let r = 0; r < n; r++) {
        const runs: [boolean, number][] = [];
        for (let c = 0; c < n; c++) { const d = qr.isDark(r, c); const last = runs[runs.length - 1]; if (last && last[0] === d) last[1]++; else runs.push([d, 1]); }
        out.push(runs);
      }
      return out;
    } catch { return []; }
  }, [text]);
  if (!rows.length) return null;
  const n = rows.length;
  const cell = Math.floor((size - 24) / n);
  return (
    <View testID="qr" accessible accessibilityRole="image" accessibilityLabel={label} style={[s.qr, { width: cell * n + 24, height: cell * n + 24 }]}>
      {rows.map((runs, r) => (
        <View key={r} style={[s.qrRow, { height: cell }]}>
          {runs.map(([dark, len], i) => <View key={i} testID={r === 0 && i === 0 ? 'qr-first' : undefined} style={{ width: len * cell, height: cell, backgroundColor: dark ? '#000000' : '#FFFFFF' }} />)}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  pic: { alignSelf: 'center', borderRadius: 8, overflow: 'hidden', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', marginBottom: 14 },
  layer: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  qr: { alignSelf: 'center', backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12 },
  qrRow: { flexDirection: 'row', direction: 'ltr' },
});
