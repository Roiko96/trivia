// מייצר את צלילי המשחק כקובצי WAV קצרים, באותם צלילים של האתר (סינתזה פשוטה, בלי הקלטות ובלי זכויות של אחרים).
// מריצים מתוך mobile/:  node scripts/make-sounds.js
const fs = require('fs');
const path = require('path');
const RATE = 22050;
const out = path.join(__dirname, '..', 'assets', 'sounds');
const wave = { sine: (p) => Math.sin(2 * Math.PI * p), triangle: (p) => 2 * Math.abs(2 * (p - Math.floor(p + 0.5))) - 1, square: (p) => (p - Math.floor(p) < 0.5 ? 1 : -1) };

// tones: [תדר, התחלה בשניות, משך, צורת גל, עוצמה]
function render(tones) {
  const len = Math.ceil((Math.max(...tones.map((t) => t[1] + t[2])) + 0.06) * RATE);
  const buf = new Float32Array(len);
  for (const [f, at, dur, type = 'sine', vol = 0.5] of tones) {
    const a = Math.floor(at * RATE), n = Math.floor(dur * RATE);
    for (let i = 0; i < n && a + i < len; i++) {
      const t = i / RATE;
      const env = Math.min(1, t / 0.012) * Math.pow(1 - i / n, 1.6); // כניסה מהירה ודעיכה רכה, בלי קליקים
      buf[a + i] += wave[type](f * t) * vol * env;
    }
  }
  const pcm = Buffer.alloc(44 + len * 2);
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + len * 2, 4); pcm.write('WAVE', 8); pcm.write('fmt ', 12);
  pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(RATE, 24); pcm.writeUInt32LE(RATE * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36); pcm.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, buf[i])) * 32767), 44 + i * 2);
  return pcm;
}

const SOUNDS = {
  ok: [[660, 0, 0.13], [990, 0.12, 0.24]],
  bad: [[220, 0, 0.16, 'triangle'], [165, 0.14, 0.28, 'triangle']],
  tick: [[1100, 0, 0.05, 'square', 0.16]],
  go: [[520, 0, 0.1, 'sine', 0.4]],
  win: [[523, 0, 0.16], [659, 0.14, 0.16], [784, 0.28, 0.16], [1047, 0.42, 0.5]],
};
fs.mkdirSync(out, { recursive: true });
for (const [name, tones] of Object.entries(SOUNDS)) { const b = render(tones); fs.writeFileSync(path.join(out, name + '.wav'), b); console.log(`${name}.wav · ${b.length} בייטים`); }
