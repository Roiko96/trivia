// מסך עדכון חובה. האמת היא מה שחי בחנות: השרת מפרסם איזו גרסה זמינה עכשיו בכל חנות,
// והאפליקציה משווה לגרסה של עצמה. אם בחנות יש גרסה חדשה יותר, אי אפשר להמשיך בלי לעדכן.
export type StoreState = { ios?: { version?: string; url?: string }; android?: { versionCode?: number; url?: string } };
export type Mine = { version: string; versionCode: number };

export function cmp(a: string, b: string): number {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1; }
  return 0;
}

// רק קישור אמיתי לחנות נפתח מהמסך הזה, גם אם הקובץ בשרת שובש.
export const isStoreUrl = (u: unknown): u is string => typeof u === 'string' && /^https:\/\/(apps\.apple\.com|play\.google\.com)\//.test(u);

// מחזיר את הקישור לעדכון, או null כשאין צורך לעדכן (או כשהמידע חסר או לא תקין).
export function updateUrl(os: string, mine: Mine, st: StoreState | null | undefined): string | null {
  if (!st || typeof st !== 'object') return null;
  if (os === 'ios') {
    const s = st.ios;
    return s && typeof s.version === 'string' && /^\d+(\.\d+){0,3}$/.test(s.version) && isStoreUrl(s.url) && cmp(s.version, mine.version) > 0 ? s.url : null;
  }
  if (os === 'android') {
    const s = st.android;
    return s && typeof s.versionCode === 'number' && Number.isFinite(s.versionCode) && isStoreUrl(s.url) && s.versionCode > mine.versionCode ? s.url : null;
  }
  return null;
}
