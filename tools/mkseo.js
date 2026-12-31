// מנוע התוכן לגוגל: בונה מתוך מאגר השאלות עצמו עמודי "שאלות טריוויה עם תשובות" לפי נושא, עמוד מרכז, ואת מפת האתר.
// כל עמוד הוא HTML סטטי עם טקסט אמיתי (שאלה, תשובה והסבר), כך שגוגל קורא אותו בלי להריץ את המשחק.
// הרצה: node tools/mkseo.js          בונה מחדש את העמודים, sitemap.xml ו-robots.txt
//        node tools/mkseo.js --check  נכשל אם העמודים השמורים לא תואמים למאגר (לפני כל שחרור)
'use strict';
const fs = require('fs');
const path = require('path');
const PUB = path.join(__dirname, '..', 'public');
const V = (fs.readFileSync(path.join(PUB, 'index.html'), 'utf8').match(/app\.js\?v=(\d+)"/) || [])[1];
const SITE = 'https://trivia.roikodev.com';
const { BANK } = require(path.join(PUB, 'questions.js'));
const TOTAL = BANK.length;
const PER = 15;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const STORE_IOS = 'https://apps.apple.com/il/app/id6840268200';
const STORE_ANDROID = 'https://play.google.com/store/apps/details?id=com.roikodev.trivia';

// נושא במאגר -> כתובת, שם, ומשפט פתיחה. נושא שלא מופיע כאן לא מקבל עמוד.
const TOPICS = [
  { t: 'il', slug: 'israel', name: 'ישראל', lead: 'מדינה, אנשים, מקומות ורגעים שכל ישראלי אמור להכיר.' },
  { t: 'geo', slug: 'geografia', name: 'גיאוגרפיה', lead: 'בירות, יבשות, נהרות והרים מכל העולם.' },
  { t: 'sci', slug: 'mada', name: 'מדע', lead: 'גוף האדם, חלל, כימיה ופיזיקה, בלי נוסחאות.' },
  { t: 'his', slug: 'historia', name: 'היסטוריה', lead: 'אירועים, מנהיגים והמצאות ששינו את העולם.' },
  { t: 'an', slug: 'baalei-haim', name: 'בעלי חיים', lead: 'מהנמלה ועד הלווייתן הכחול.' },
  { t: 'sp', slug: 'sport', name: 'ספורט', lead: 'כדורגל, כדורסל, אולימפיאדה ומה שביניהם.' },
  { t: 'fd', slug: 'ochel', name: 'אוכל', lead: 'מאכלים, מטבחים ומה שבאמת יש בצלחת.' },
  { t: 'mu', slug: 'muzika', name: 'מוזיקה', lead: 'להקות, זמרים, כלי נגינה ושירים שכולם מכירים.' },
  { t: 'tv', slug: 'sratim', name: 'סרטים וטלוויזיה', lead: 'סרטים מצוירים, להיטי קולנוע וסדרות.' },
  { t: 'hag', slug: 'hagim', name: 'חגי ישראל', lead: 'מנהגים, מאכלים וסיפורים מכל חגי השנה.' },
  { t: 'hnk', slug: 'hanuka', name: 'חנוכה', lead: 'נרות, סופגניות, מכבים ונס פך השמן.' },
  { t: 'pur', slug: 'purim', name: 'פורים', lead: 'המגילה, התחפושות, משלוחי המנות ואוזני המן.' },
  { t: 'pes', slug: 'pesach', name: 'פסח', lead: 'ליל הסדר, ההגדה ויציאת מצרים.' },
];
const file = (tp) => `sheelot-trivia-${tp.slug}.html`;
const HUB = 'sheelot-trivia.html';
// קודם הקלות, בסדר המאגר. בלי שאלות עם ציור (דגלים), כי בעמוד טקסט אין ציור.
const pick = (tp, n) => BANK.filter((q) => q.t === tp.t && !q.img).map((q, i) => ({ q, i })).sort((a, b) => a.q.d - b.q.d || a.i - b.i).slice(0, n || PER).map((x) => x.q);

const STYLE = `:root{color-scheme:light dark;--bg:#F2F2F7;--card:#fff;--text:#111;--mute:#55555c;--link:#0058d6;--line:#d9d9de;--btn:#0058d6;--btnt:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#000;--card:#1C1C1E;--text:#fff;--mute:#b4b4bd;--link:#6db3ff;--line:#34343a;--btn:#6db3ff;--btnt:#000}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:17px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}
main{max-width:720px;margin:0 auto;padding:calc(env(safe-area-inset-top) + 20px) 18px 48px}
a{color:var(--link)}a:focus-visible,summary:focus-visible{outline:3px solid var(--link);outline-offset:2px;border-radius:4px}
h1{font-size:30px;line-height:1.2;margin:14px 0 4px}h2{font-size:20px;margin:26px 0 6px}h3,h2.q{font-size:17px;margin:0}
.card{background:var(--card);border-radius:16px;padding:14px 18px;margin-top:12px;border:1px solid var(--line)}
.mute{color:var(--mute);font-size:15px}ol,ul{padding-inline-start:22px;margin:6px 0}li{margin:4px 0}
nav{font-size:16px}footer{margin-top:28px;font-size:15px;color:var(--mute)}
.btn{display:inline-block;background:var(--btn);color:var(--btnt);font-weight:700;text-decoration:none;padding:13px 22px;border-radius:14px;margin:10px 0}
details{margin-top:8px}summary{cursor:pointer;color:var(--link);font-weight:600;padding:6px 0}
.topics{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.topics a{display:block;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px;text-decoration:none;font-weight:600}`;

const head = (title, desc, url, ld) => `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="apple-itunes-app" content="app-id=6840268200">
<meta property="og:type" content="article">
<meta property="og:locale" content="he_IL">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/icons/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${url}">
<link rel="icon" href="/icons/icon-192.png">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>
${STYLE}
</style>
<link rel="stylesheet" href="/guard.css?v=${V}">
<script src="/guard.js?v=${V}"></script>
</head>
<body>
<main>
<nav><a href="/">‹ למשחק עצמו</a></nav>`;
const foot = `<section class="card"><h2>שאלות נפוצות</h2>
<h3>זה בחינם?</h3>
<p>כן. המשחק חינם, בלי הרשמה ובלי חשבון.</p>
<h3>איך משחקים עם חברים?</h3>
<p>אחד פותח חדר ושולח לכולם קוד של ארבע אותיות. כל אחד נכנס מהטלפון שלו, וכולם עונים על אותה שאלה באותו זמן. יש גם משחק יחיד.</p>
<h3>יש גם אפליקציה?</h3>
<p>כן, אותו משחק ואותן שאלות: <a href="${STORE_IOS}" rel="noopener">App Store</a> לאייפון ו-<a href="${STORE_ANDROID}" rel="noopener">Google Play</a> לאנדרואיד.</p></section>
<footer><p><a href="/privacy.html">מדיניות פרטיות</a> · <a href="/terms.html">תנאי שימוש</a> · <a href="/accessibility.html">הצהרת נגישות</a></p></footer>
</main>
</body>
</html>
`;
const crumb = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });

function topicPage(tp) {
  const qs = pick(tp), url = `${SITE}/${file(tp)}`;
  const title = `שאלות טריוויה על ${tp.name}: ${qs.length} שאלות עם תשובות · טריוויה - אונליין`;
  const desc = `${qs.length} שאלות טריוויה על ${tp.name}, עם תשובות והסברים קצרים. ${tp.lead} מתוך המשחק החינמי "טריוויה - אונליין".`;
  const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: `שאלות טריוויה על ${tp.name}`, url, inLanguage: 'he', description: desc,
    isPartOf: { '@type': 'WebSite', name: 'טריוויה - אונליין', url: SITE + '/' },
    breadcrumb: crumb([['טריוויה - אונליין', SITE + '/'], ['שאלות טריוויה עם תשובות', `${SITE}/${HUB}`], [tp.name, url]]) };
  const others = TOPICS.filter((o) => o !== tp).map((o) => `<li><a href="/${file(o)}">${esc(o.name)}</a></li>`).join('');
  return head(title, desc, url, ld) + `
<h1>שאלות טריוויה על ${esc(tp.name)}</h1>
<p>${esc(tp.lead)} ${qs.length} שאלות, מהקלה לקשה. חושבים רגע, ואז פותחים את התשובה.</p>
<p><a class="btn" href="/">משחקים עכשיו, חינם</a></p>
<ol class="qs">
${qs.map((q) => `<li class="card"><h2 class="q">${esc(q.q)}</h2><details><summary>לתשובה</summary><p><strong>${esc(q.a[0])}</strong>${q.x ? '. ' + esc(q.x) : ''}</p></details></li>`).join('\n')}
</ol>
<section class="card"><h2>רוצים עוד?</h2>
<p>אלה ${qs.length} שאלות מתוך ${TOTAL} שיש במשחק. ב"טריוויה - אונליין" יש לכל שאלה ארבע תשובות ושעון, עונים מהטלפון, ובסוף כל שאלה רואים מי צדק ולמה.</p>
<p><a class="btn" href="/">פותחים את המשחק</a></p></section>
<h2>עוד נושאים</h2>
<ul class="topics">${others}</ul>
<p><a href="/${HUB}">כל שאלות הטריוויה, לפי נושא</a></p>
` + foot;
}

function hubPage() {
  const url = `${SITE}/${HUB}`;
  const title = `שאלות טריוויה עם תשובות, לפי נושא · טריוויה - אונליין`;
  const desc = `שאלות טריוויה בעברית עם תשובות והסברים, ב-${TOPICS.length} נושאים: ישראל, גיאוגרפיה, מדע, היסטוריה, ספורט, חגים ועוד. מתוך המשחק החינמי "טריוויה - אונליין".`;
  const ld = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'שאלות טריוויה עם תשובות', url, inLanguage: 'he', description: desc,
    isPartOf: { '@type': 'WebSite', name: 'טריוויה - אונליין', url: SITE + '/' },
    breadcrumb: crumb([['טריוויה - אונליין', SITE + '/'], ['שאלות טריוויה עם תשובות', url]]) };
  return head(title, desc, url, ld) + `
<h1>שאלות טריוויה עם תשובות</h1>
<p>שאלות טריוויה בעברית, מסודרות לפי נושא. בכל נושא ${PER} שאלות עם תשובה והסבר קצר, מתאים לערב עם חברים, לארוחת שישי או לנסיעה ארוכה. כל השאלות לקוחות מהמשחק "טריוויה - אונליין", שיש בו ${TOTAL} שאלות.</p>
<p><a class="btn" href="/">משחקים עכשיו, חינם</a></p>
<h2>בוחרים נושא</h2>
<ul class="topics">${TOPICS.map((o) => `<li><a href="/${file(o)}">${esc(o.name)}</a></li>`).join('')}</ul>
<h2>טעימה מכל נושא</h2>
${TOPICS.map((tp) => { const q = pick(tp, 1)[0]; return `<section class="card"><h3>${esc(tp.name)}: ${esc(q.q)}</h3><details><summary>לתשובה</summary><p><strong>${esc(q.a[0])}</strong>${q.x ? '. ' + esc(q.x) : ''}</p></details><p class="mute"><a href="/${file(tp)}">עוד שאלות על ${esc(tp.name)}</a></p></section>`; }).join('\n')}
` + foot;
}

const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', '/' + HUB, ...TOPICS.map((t) => '/' + file(t)), '/terms.html', '/privacy.html', '/accessibility.html'].map((u) => `<url><loc>${SITE}${u}</loc></url>`).join('\n')}\n</urlset>\n`;
const robots = () => `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`;

const out = Object.fromEntries([[HUB, hubPage()], ...TOPICS.map((t) => [file(t), topicPage(t)]), ['sitemap.xml', sitemap()], ['robots.txt', robots()]]);
if (process.argv.includes('--check')) {
  const bad = Object.keys(out).filter((f) => !fs.existsSync(path.join(PUB, f)) || fs.readFileSync(path.join(PUB, f), 'utf8') !== out[f]);
  if (bad.length) { console.error('עמודי התוכן לא תואמים למאגר. להריץ node tools/mkseo.js: ' + bad.join(', ')); process.exit(1); }
  console.log(`תקין: ${TOPICS.length + 1} עמודי תוכן, מפת האתר ו-robots.txt תואמים למאגר`);
} else if (require.main === module) {
  for (const f of Object.keys(out)) fs.writeFileSync(path.join(PUB, f), out[f]);
  console.log(`${TOPICS.length} עמודי נושא (${TOPICS.map((t) => pick(t).length).join(',')} שאלות) · עמוד מרכז · sitemap.xml · robots.txt`);
}
module.exports = { TOPICS, HUB, PER, file, pick, pages: Object.keys(out).filter((f) => f.endsWith('.html')) };
