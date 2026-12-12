import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';

// טיפוגרפיה בסגנון iOS, במקום אחד לכל האפליקציה:
// שום טקסט מתחת ל-13, בלי חצאי נקודות, וגובה שורה לפי סולם הטקסט של אפל (13/18, 15/20, 17/22...).
// לא נוגעים בטקסט שגודלו נעול (allowFontScaling=false: אימוג'י ותגובות), בטקסט שסומן raw, ולא בטקסט שיושב בתוך טקסט אחר.
export const LEAD: Record<number, number> = { 13: 18, 14: 19, 15: 20, 16: 21, 17: 22, 18: 23, 19: 24, 20: 25, 22: 28, 24: 30, 26: 32, 28: 34, 30: 37, 34: 41, 40: 48 };
export function typo(style: StyleProp<TextStyle>): TextStyle {
  const f = StyleSheet.flatten(style) || {};
  const raw = typeof f.fontSize === 'number' ? f.fontSize : 16;
  const size = Math.max(13, Math.ceil(raw));
  const out: TextStyle = {};
  if (size !== raw) out.fontSize = size;
  if (f.lineHeight == null) out.lineHeight = LEAD[size] ?? Math.round(size * 1.22 + 1);
  return out;
}
