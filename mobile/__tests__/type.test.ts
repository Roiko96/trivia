import { typo } from '../src/ui/type';

describe('סולם הטקסט בסגנון iOS', () => {
  test('טקסט קטן מ-13 עולה ל-13 עם גובה שורה 18', () => {
    expect(typo({ fontSize: 11.5 })).toEqual({ fontSize: 13, lineHeight: 18 });
    expect(typo({ fontSize: 12 })).toEqual({ fontSize: 13, lineHeight: 18 });
  });
  test('חצאי נקודות מתעגלים למעלה', () => {
    expect(typo({ fontSize: 12.5 }).fontSize).toBe(13);
    expect(typo({ fontSize: 13.5 })).toEqual({ fontSize: 14, lineHeight: 19 });
    expect(typo({ fontSize: 14.5 })).toEqual({ fontSize: 15, lineHeight: 20 });
  });
  test('גודל שלם נשאר כמו שהוא ומקבל גובה שורה מהסולם', () => {
    expect(typo({ fontSize: 17 })).toEqual({ lineHeight: 22 });
    expect(typo({ fontSize: 34 })).toEqual({ lineHeight: 41 });
  });
  test('גובה שורה שנקבע במפורש לא משתנה', () => {
    expect(typo({ fontSize: 15, lineHeight: 26 })).toEqual({});
    expect(typo({ fontSize: 12.5, lineHeight: 30 })).toEqual({ fontSize: 13 });
  });
  test('בלי גודל: ברירת המחדל 16 עם גובה שורה 21', () => {
    expect(typo({})).toEqual({ lineHeight: 21 });
    expect(typo([{ fontSize: 16 }, { fontWeight: '700' }])).toEqual({ lineHeight: 21 });
  });
  test('גודל שאינו בסולם מקבל גובה שורה גדול ממנו', () => {
    const o = typo({ fontSize: 52 });
    expect(o.lineHeight).toBeGreaterThan(52);
  });
});
