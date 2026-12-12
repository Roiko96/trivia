import { cmp, isStoreUrl, updateUrl } from '../src/update';

const IOS = 'https://apps.apple.com/il/app/id1', AND = 'https://play.google.com/store/apps/details?id=x';
const mine = { version: '1.1.0', versionCode: 4 };

describe('מסך עדכון חובה', () => {
  test('השוואת גרסאות לפי מספרים ולא לפי אותיות', () => {
    expect(cmp('1.10.0', '1.9.9')).toBe(1); expect(cmp('1.1', '1.1.0')).toBe(0); expect(cmp('1.0.9', '1.1.0')).toBe(-1);
  });
  test('אייפון: בחנות גרסה חדשה יותר - חובה לעדכן', () => {
    expect(updateUrl('ios', mine, { ios: { version: '1.1.1', url: IOS } })).toBe(IOS);
  });
  test('אייפון: אותה גרסה או ישנה יותר בחנות - לא חוסמים (כולל גרסה שעדיין בבדיקה)', () => {
    expect(updateUrl('ios', mine, { ios: { version: '1.1.0', url: IOS } })).toBeNull();
    expect(updateUrl('ios', mine, { ios: { version: '1.0.0', url: IOS } })).toBeNull();
  });
  test('אנדרואיד: לפי מספר הבילד', () => {
    expect(updateUrl('android', mine, { android: { versionCode: 5, url: AND } })).toBe(AND);
    expect(updateUrl('android', mine, { android: { versionCode: 4, url: AND } })).toBeNull();
  });
  test('כל חנות לעצמה: עדכון באנדרואיד לא חוסם אייפון', () => {
    expect(updateUrl('ios', mine, { android: { versionCode: 99, url: AND } })).toBeNull();
  });
  test('מידע חסר או משובש לא חוסם אף אחד', () => {
    expect(updateUrl('ios', mine, null)).toBeNull();
    expect(updateUrl('ios', mine, {} as never)).toBeNull();
    expect(updateUrl('ios', mine, { ios: { version: 'abc', url: IOS } })).toBeNull();
    expect(updateUrl('android', mine, { android: { versionCode: '9' as never, url: AND } })).toBeNull();
    expect(updateUrl('web', mine, { ios: { version: '9.0.0', url: IOS } })).toBeNull();
  });
  test('רק קישור אמיתי לחנות נפתח', () => {
    expect(isStoreUrl(IOS)).toBe(true); expect(isStoreUrl(AND)).toBe(true);
    expect(isStoreUrl('https://evil.example/app')).toBe(false); expect(isStoreUrl('http://apps.apple.com/x')).toBe(false);
    expect(updateUrl('ios', mine, { ios: { version: '9.0.0', url: 'https://evil.example/' } })).toBeNull();
  });
});
