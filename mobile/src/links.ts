// קישור לחדר שנפתח ישר באפליקציה: https://trivia.roikodev.com/ABCD או trivia://ABCD
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

export function codeFromUrl(url: string | null | undefined): string {
  if (!url) return '';
  const m = /^https?:\/\/(?:www\.)?trivia\.roikodev\.com\/([A-Za-z]{4})\/?(?:[?#].*)?$/.exec(url) || /^trivia:\/\/(?:room\/)?([A-Za-z]{4})\/?(?:[?#].*)?$/.exec(url);
  return m ? m[1].toUpperCase() : '';
}

// מחזיר את קוד החדר מהקישור שפתח את האפליקציה (או שהגיע בזמן שהיא פתוחה), ופונקציה שמסמנת שטיפלנו בו
export function useInvite(): [string, () => void] {
  const [code, setCode] = useState('');
  useEffect(() => {
    let alive = true;
    Linking.getInitialURL().then((u) => { const c = codeFromUrl(u); if (alive && c) setCode(c); }).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => { const c = codeFromUrl(e.url); if (c) setCode(c); });
    return () => { alive = false; sub.remove(); };
  }, []);
  return [code, () => setCode('')];
}
