# trivia20 · עדכון ל"טריוויה - אונליין". נוצר אוטומטית על ידי tools/mkupdate.js, לא עורכים ביד.
# מחליף רק את קבצי המשחק ב-/srv/trivia ומפעיל מחדש את הקונטיינר trivia. לא נוגע ב-nginx, ב-tod או באפליקציות אחרות.
trivia20_run() {
  local DOM=trivia.roikodev.com NAME=trivia PORT=8788 C=7cb05f31a88d36c4bbb852a2301d3b7489f6dbfb ROOT=${TRIVIA_ROOT:-/srv/trivia}
  local RAW TS BK TMP f want got i OK="" PASS=0 BAD="" IP
  RAW=${TRIVIA_RAW:-https://raw.githubusercontent.com/Roiko96/trivia/$C}
  TS=$(date +%F-%H%M%S); BK=${TRIVIA_BK:-/root/backups}/trivia20-$TS
  echo "=================================================================="
  echo " trivia20 · מה: גרסה 14: הגנה על התוכן בכל עמודי האתר"
  echo " למה:  שלא יהיה קל להעתיק, להדפיס או לפתוח כלי מפתחים"
  echo " נוגע רק ב: קבצי המשחק ב-$ROOT והקונטיינר \"$NAME\". חדרים פתוחים נשמרים וממשיכים אחרי ההפעלה מחדש."
  echo "=================================================================="
  [ "$(id -u)" = 0 ] || { echo "X צריך root. להריץ: sudo -i ואז להדביק שוב."; return 1; }
  [ -f "$ROOT/server.js" ] || { echo "X לא מצאתי התקנה ב-$ROOT. לא שיניתי כלום."; return 1; }
  docker ps -a --format '{{.Names}}' | grep -qx "$NAME" || { echo "X אין קונטיינר בשם $NAME. לא שיניתי כלום."; return 1; }
  echo "    לפני העדכון: $(curl -s --max-time 5 "http://127.0.0.1:$PORT/api/health" || echo 'המשחק לא עונה')"

  echo "--- 1/7 גיבוי -> $BK"
  mkdir -p "$BK/site" && cp -a "$ROOT/server.js" "$ROOT/qa.js" "$ROOT/package.json" "$ROOT/public" "$BK/site/" || { echo "X הגיבוי נכשל. לא שיניתי כלום."; return 1; }
  [ -f "$ROOT/stats.js" ] && cp -a "$ROOT/stats.js" "$BK/site/"
  [ -d "$ROOT/data" ] && cp -a "$ROOT/data" "$BK/data"
  echo "    V הגרסה הנוכחית גובתה"

  echo "--- 2/7 הורדה ואימות של 41 קבצים (עוד לא נוגע בשרת)"
  TMP=$(mktemp -d) || { echo "X לא נוצרה תיקייה זמנית. לא שיניתי כלום."; return 1; }
  while read -r want f; do
    [ -n "$f" ] || continue
    mkdir -p "$TMP/$(dirname "$f")"
    curl -fsSL --max-time 30 "$RAW/$f" -o "$TMP/$f" || { echo "X הורדת $f נכשלה. לא שיניתי כלום."; rm -rf "$TMP"; return 1; }
    got=$(sha256sum "$TMP/$f" | cut -d' ' -f1)
    [ "$got" = "$want" ] || { echo "X $f לא תואם למקור. לא שיניתי כלום."; rm -rf "$TMP"; return 1; }
  done <<'TRIVIA_FILES'
3f2816a1c901c8643b17450129f04dd0e3a535e85e2e44e1d6fcad7c376b4871 package.json
0af35186d57d4c691ebc4f3e79678bd8ad8e3fa9f14fb60fba182020c36dc5f2 public/accessibility.html
83ce3a7edae455104bf48190e2da4a692438c274ac437c65ed18caa4d775cd98 public/app.css
5f402b327f8ef90cc2408571ec6e4376411e9056ebdb556227511be22c71eb8d public/app.js
0bbb10db515d76474bb46b9871905bc82ce8ead92730eea35d9c3ff39f71f0b2 public/engine.js
90c75b1160f1e146a2e4835ee0d256a54875625a04a2e7b3be3e3f4fce987adc public/guard.css
e241c4d6957622b7bff9d0121cc01ceed7c5fde5c58d15e6d90bbc23061cb686 public/guard.js
df7a1a5917741ae2f5d264f27ba9bd04d535424d42758a90f182633bd7d5c4b4 public/icons/apple-touch-icon.png
e0ed003efa194a29a51b70222ed5b3cce84c6192c08b3409c418f4ff212c195f public/icons/badge-app-store-he.svg
8d15dc1036350d62443089bf1e284d99e5c1389b9baac10e7bf1de9f8e5c1a66 public/icons/badge-google-play-he.png
3fe53309245f6b5322835fa46bad20b8bb99e9f4b92b83f56c8427299605b5cc public/icons/icon-192.png
66ec00a89e44f3d85685b650795d07a3c0aeeb4a345cc05101d4ce6e3ee06401 public/icons/icon-512.png
a725085db78da6e5e8cc28a2e806e452a6471affead50e6672dbd4b32290b45c public/icons/icon-maskable-512.png
878eea8c5f5beb3a91cd7fad495eb33fe0f70109a9e19456b55909138688b350 public/icons/icon.svg
f7b4a6bf092e4e2a636e45e670fbb5f41ff0282707a930743726ad17f0f11007 public/icons/og.jpg
3937ffc59e3d34e608ed791696657edb6985a9f8e3d4aadc3166619e88de1450 public/index.html
1125bc02d9691d3bd5f716fae923515976d7cdec61cfe8eec70e7837c324bf2d public/manifest.webmanifest
282c27c348f115449f8eedf9211808aa51699dea41be5c2680e2d4a47aa51fae public/privacy.html
18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780 public/qrcode.js
cedfdbdda470e8b8411de55dc6a5fe66a6d0708533ff6dd5078b7256c869074e public/questions.js
faa1da30553630a1d90a4738261ff31bfe51f768de36fec0bd4fb8bf03663935 public/robots.txt
738d2416ec1b29cea5af68df50b308b8034af1c19e3a9526b415dbd75b2f5bba public/sheelot-trivia-baalei-haim.html
65f680e52fa8f99c6563e702114b928589fee6587aa3c0846645e25a261a3d51 public/sheelot-trivia-geografia.html
f234a00f11a8160a1cc6ccafc866cd057811d4e1141b41947f9f37acf491a74c public/sheelot-trivia-hagim.html
b7af602c9a87d0f878a5644b6268a40a1e59089fe6f93dc9dc7ca4c5c318ce6d public/sheelot-trivia-hanuka.html
fbb042b1dc10a4c96b211579ac98d391276c42c8ea0b68320ea7bb164d30b69d public/sheelot-trivia-historia.html
fcc0a499c0017cc1bf693c5f63af5b7e86e3aa48fd719ec26cdcbce8b21f42f9 public/sheelot-trivia-israel.html
3465c1be463ac5f4640f8fc2eb48ce1e113e3be852f1818ef87fa5d43f8b354e public/sheelot-trivia-mada.html
07934a299d1b6a495a267c1cd417e49360cd1efc21d9c6abfda225e8a8e36a33 public/sheelot-trivia-muzika.html
3cb893054d745212c104903ccaa008352ed86032629b614568e2d0549ec95f1d public/sheelot-trivia-ochel.html
c28d39414c5aa1479b8144f23cfb9ce51b330bcbb0c3cd0a0fa13e71b077da3f public/sheelot-trivia-pesach.html
0d637a76fa43daaab0dfc26307e0ff6223e5e5cbd68f262cc46ae046daa9df6a public/sheelot-trivia-purim.html
225ddb30f9569085ef9c7998b99e77a4aaca78ab014216a06f3f2504c471dc4d public/sheelot-trivia-sport.html
e8ff113772a896f7e46ae721ae6322640a363b0c8346cc7e96856869e8bb848c public/sheelot-trivia-sratim.html
447529a25ee530e2fefbbba598500c7ef3d6ddb18e74068d31bb10d720de836b public/sheelot-trivia.html
f3efff1710b1311425d1daccbe717c40d0411bf1d7ee8f40f04d225df539f516 public/sitemap.xml
077f6e3c90dabcd5a60a5fcf6926a36a76048d2bb79eeeefffa3214532595ef2 public/sw.js
eee707d95878fbc205a5f995cc35bc410188dba88fc70b04ea0936d6fdb5f3ad public/terms.html
8e7f52bab3754fca4397a5dc529bb791e42c7c1955adb52daaab81f3c8370f0b qa.js
4f631cd897196a9f3326accff997bdeed178b1b43c5a6908791701fa08734f91 server.js
0e24ad3aa785f3bd317924357dc8d432e8a0eaa79c56407de9aecdc17c24e095 stats.js
TRIVIA_FILES
  echo "    V כל הקבצים ירדו ותואמים למקור (commit ${C:0:7})"

  # החזרה לאחור: הקבצים מהגיבוי חוזרים למקום והמשחק מופעל מחדש
  trivia20_revert() {
    rm -rf "$ROOT/public" "$ROOT/server.js" "$ROOT/qa.js" "$ROOT/stats.js" "$ROOT/package.json"
    cp -a "$BK/site/." "$ROOT/" && chown -R 1000:1000 "$ROOT"
    docker restart -t 8 "$NAME" >/dev/null 2>&1
    for i in $(seq 1 20); do curl -fs --max-time 3 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && { echo "V הגרסה הקודמת חזרה ורצה: $(curl -s --max-time 3 "http://127.0.0.1:$PORT/api/health")"; return 0; }; sleep 2; done
    echo "X גם הגרסה הקודמת לא עלתה. לשלוח לי את הפלט:"; docker logs --tail 20 "$NAME" 2>&1
  }

  echo "--- 3/7 החלפת הקבצים"
  rm -rf "$ROOT/public" "$ROOT/server.js" "$ROOT/qa.js" "$ROOT/stats.js" "$ROOT/package.json"
  cp -a "$TMP/." "$ROOT/" && rm -rf "$TMP"
  chown -R 1000:1000 "$ROOT"
  echo "    V הקבצים הוחלפו (תיקיית הנתונים data לא נגעתי)"

  echo "--- 4/7 הפעלה מחדש של \"$NAME\""
  docker restart -t 8 "$NAME" >/dev/null || { echo "X ההפעלה מחדש נכשלה. מחזיר לאחור."; trivia20_revert; return 1; }

  echo "--- 5/7 בדיקת חיים (auto-revert אם נכשל)"
  for i in $(seq 1 30); do
    curl -fs --max-time 3 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && { OK=1; break; }; sleep 2
  done
  if [ -z "$OK" ]; then
    echo "X המשחק לא עלה אחרי העדכון. לוג:"; docker logs --tail 20 "$NAME" 2>&1
    trivia20_revert; return 1
  fi
  echo "    V המשחק חי: $(curl -s --max-time 3 "http://127.0.0.1:$PORT/api/health")"

  echo "--- 6/7 משחק בדיקה מלא על השרת (auto-revert אם נכשל)"
  if ! docker exec "$NAME" node qa.js "http://127.0.0.1:$PORT"; then
    echo "X משחק הבדיקה נכשל. מחזיר לאחור."
    trivia20_revert; return 1
  fi

  echo "--- 7/7 אימות דרך הכתובת החיצונית של השרת"
  ok() { echo "    V $1"; PASS=$((PASS+1)); }
  bad() { echo "    X $1"; BAD=1; }
  IP=$(curl -s4 --max-time 6 https://api.ipify.org || true)
  R() { if [ -n "$IP" ]; then curl -s --max-time 8 --resolve "$DOM:443:$IP" "$@"; else curl -s --max-time 8 "$@"; fi; }
  R "https://$DOM/api/health" | grep -q '"questions":905[,}]' && ok "האתר החי מגיש 905 שאלות" || bad "האתר החי לא מגיש 905 שאלות"
  R "https://$DOM/" | grep -q 'app.js?v=14"' && ok "העמוד הראשי בגרסה 14" || bad "העמוד הראשי לא בגרסה 14"
  R "https://$DOM/sw.js" | grep -q "'trivia-v14'" && ok "המטמון של הטלפונים יתעדכן לגרסה 14" || bad "sw.js לא בגרסה 14"
  R -N --max-time 4 "https://$DOM/api/events?code=ZZZZ&token=x" | grep -q "event: gone" && ok "עדכונים חיים (SSE) עוברים" || bad "עדכונים חיים לא עוברים"
  [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 https://tod.roikodev.com/api/health)" = 200 ] && ok "אמת או חובה ממשיך לעבוד כרגיל" || bad "tod.roikodev.com לא ענה 200, לבדוק"
  echo "    עברו $PASS מתוך 5"
  # תמונת מצב של השרת, לקריאה בלבד: עוזרת להעריך כמה שחקנים הוא מחזיק בו זמנית
  echo "    מצב השרת: $(nproc 2>/dev/null) ליבות · זיכרון פנוי $(free -m 2>/dev/null | awk '/^Mem:/{print $7}')MB · nginx: $(nginx -T 2>/dev/null | grep -E '^[[:space:]]*worker_(processes|connections|rlimit_nofile)' | tr -s ' ' | tr '\n' ' ')· המשחק: $(docker stats --no-stream --format '{{.MemUsage}} · {{.CPUPerc}}' "$NAME" 2>/dev/null) · $(curl -s --max-time 3 "http://127.0.0.1:$PORT/api/health")"
  echo "=================================================================="
  if [ -z "$BAD" ]; then echo " בוצע: הגנה פעילה בטריוויה · גיבוי ב-$BK"; else echo " בוצע חלקית: המשחק עודכן ורץ, אבל בדיקה נכשלה (מסומנת ב-X). גיבוי ב-$BK"; fi
  echo " נשאר: כלום באתר"
  echo " רעיונות להמשך: הסתרת השאלות ב-GitHub על ידי הפיכת המאגר לפרטי"
  echo " חזרה לגרסה הקודמת: cp -a $BK/site/. $ROOT/ && chown -R 1000:1000 $ROOT && docker restart $NAME"
  echo "=================================================================="
}
trivia20_run
