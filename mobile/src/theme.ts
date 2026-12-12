// צבעים ומידות. ערכה כהה אחת, בצבעי המותג של האתר.
export const C = {
  bg: ['#05050B', '#15133F', '#0A2C5C'] as const,
  card: '#1C1C26',
  card2: '#2A2A36',
  line: 'rgba(255,255,255,0.10)',
  text: '#FFFFFF',
  mute: 'rgba(235,235,245,0.70)',
  faint: 'rgba(235,235,245,0.46)',
  blue: '#0A84FF',
  link: '#6DB3FF',
  green: '#1F8A47',
  red: '#C4262E',
  gold: '#FFD60A',
  brand: ['#5E5CE6', '#0B63CE'] as const,
  wa: '#17753A',
  good: '#17753A',
  bad: '#C4262E',
  miss: '#55555C',
  joke: '#A9A8FF',
  fact: '#4CD97B',
  // ארבע התשובות, באותם צבעים כמו באתר
  opts: ['#0B63CE', '#C2255C', '#17753A', '#A84B00'] as const,
};
// הזכוכית של הסרגל התחתון: גוון מעל הזכוכית של המערכת, עוצמת הטשטוש ב-iOS ישן, צעיף מעל הטשטוש, משטח אטום וגבול.
export const G = { tint: 'rgba(21,19,63,0.35)', blur: 45, veil: 'rgba(10,10,24,0.55)', solid: 'rgba(24,24,38,0.97)', border: 'rgba(255,255,255,0.14)' };
export const R = { sm: 12, md: 16, lg: 22, pill: 999 };
export const PAD = 16;
