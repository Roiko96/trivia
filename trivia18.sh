# trivia18 · עדכון ל"טריוויה - אונליין". נוצר אוטומטית על ידי tools/mkupdate.js, לא עורכים ביד.
# מחליף רק את קבצי המשחק ב-/srv/trivia ומפעיל מחדש את הקונטיינר trivia. לא נוגע ב-nginx, ב-tod או באפליקציות אחרות.
trivia18_run() {
  local DOM=trivia.roikodev.com NAME=trivia PORT=8788 C=7f9649bb00b0bd6ee8198af60e596b442d919296 ROOT=${TRIVIA_ROOT:-/srv/trivia}
  local RAW TS BK TMP f want got i OK="" PASS=0 BAD="" IP
  RAW=${TRIVIA_RAW:-https://raw.githubusercontent.com/Roiko96/trivia/$C}
  TS=$(date +%F-%H%M%S); BK=${TRIVIA_BK:-/root/backups}/trivia18-$TS
  echo "=================================================================="
  echo " trivia18 · מה: גרסה 12: עמודי שאלות טריוויה עם תשובות, כדי שימצאו את המשחק בגוגל"
  echo " למה:  מי שמחפש שאלות טריוויה בעברית צריך להגיע אלינו ומשם למשחק ולאפליקציה"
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

  echo "--- 2/7 הורדה ואימות של 39 קבצים (עוד לא נוגע בשרת)"
  TMP=$(mktemp -d) || { echo "X לא נוצרה תיקייה זמנית. לא שיניתי כלום."; return 1; }
  while read -r want f; do
    [ -n "$f" ] || continue
    mkdir -p "$TMP/$(dirname "$f")"
    curl -fsSL --max-time 30 "$RAW/$f" -o "$TMP/$f" || { echo "X הורדת $f נכשלה. לא שיניתי כלום."; rm -rf "$TMP"; return 1; }
    got=$(sha256sum "$TMP/$f" | cut -d' ' -f1)
    [ "$got" = "$want" ] || { echo "X $f לא תואם למקור. לא שיניתי כלום."; rm -rf "$TMP"; return 1; }
  done <<'TRIVIA_FILES'
3f2816a1c901c8643b17450129f04dd0e3a535e85e2e44e1d6fcad7c376b4871 package.json
965a02ed2aba2406fefc703c5d8c417587e8fd3c4ae7c3318a70b761dfdd99b4 public/accessibility.html
83ce3a7edae455104bf48190e2da4a692438c274ac437c65ed18caa4d775cd98 public/app.css
332376d07b955a2315472ad46fe35af1d9521dde8c6e11abd89315edaeaa648b public/app.js
0bbb10db515d76474bb46b9871905bc82ce8ead92730eea35d9c3ff39f71f0b2 public/engine.js
df7a1a5917741ae2f5d264f27ba9bd04d535424d42758a90f182633bd7d5c4b4 public/icons/apple-touch-icon.png
e0ed003efa194a29a51b70222ed5b3cce84c6192c08b3409c418f4ff212c195f public/icons/badge-app-store-he.svg
8d15dc1036350d62443089bf1e284d99e5c1389b9baac10e7bf1de9f8e5c1a66 public/icons/badge-google-play-he.png
3fe53309245f6b5322835fa46bad20b8bb99e9f4b92b83f56c8427299605b5cc public/icons/icon-192.png
66ec00a89e44f3d85685b650795d07a3c0aeeb4a345cc05101d4ce6e3ee06401 public/icons/icon-512.png
a725085db78da6e5e8cc28a2e806e452a6471affead50e6672dbd4b32290b45c public/icons/icon-maskable-512.png
878eea8c5f5beb3a91cd7fad495eb33fe0f70109a9e19456b55909138688b350 public/icons/icon.svg
f7b4a6bf092e4e2a636e45e670fbb5f41ff0282707a930743726ad17f0f11007 public/icons/og.jpg
e66484c5a0d0acdf34e1bfc9ff9f19ceecc815495205abbae78b42eadbc5b5c2 public/index.html
1125bc02d9691d3bd5f716fae923515976d7cdec61cfe8eec70e7837c324bf2d public/manifest.webmanifest
70b1ecdf7a4727719dd3f44bfc5e9018a7121f6481112ec51661051530f4c128 public/privacy.html
18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780 public/qrcode.js
cedfdbdda470e8b8411de55dc6a5fe66a6d0708533ff6dd5078b7256c869074e public/questions.js
faa1da30553630a1d90a4738261ff31bfe51f768de36fec0bd4fb8bf03663935 public/robots.txt
0ba4f13bc100739bae8e896f6109ac0f2ae0624ea6a21e50f43cc7e9490298f3 public/sheelot-trivia-baalei-haim.html
7fca74ceb1b2eddb1e81c55aac0410595177bed5efc62e32901375b53ae6c4a9 public/sheelot-trivia-geografia.html
f8aefcc6286ea24f0a19e33332bd85ca6b21447bf64cf0908f5238ac808e645b public/sheelot-trivia-hagim.html
ad6620b479034236c9e75f5ebf2a740b7e713764bb8b6e47f89972160382a6dc public/sheelot-trivia-hanuka.html
320857003f0153f19bbc7c8fdb320bb01ee0412a2a09ff3113aac7ed3abdcb28 public/sheelot-trivia-historia.html
42d9437e4033d2e601c524a7229c25a5beaf4af30d10be5099d8a3ca5ea48914 public/sheelot-trivia-israel.html
18f8a5a614403d7ce305bfd5b84f53e44de767b0c5bac2b1c8968b26e95b7edd public/sheelot-trivia-mada.html
86c1780f5baec1ee41aeae08761bafe0baf84c3f9c73725c348aac1c275db336 public/sheelot-trivia-muzika.html
bf3295b29126bcd32aeca7741d92b3a5df620f5e02179f8533e58cff87d7d15b public/sheelot-trivia-ochel.html
af72ed26ab33dc4701f49b1b9188b9cc4ef96a1d313721275b4da42fa9e290e0 public/sheelot-trivia-pesach.html
b2fd402b94e93e7693414b587d806ea843bca548f109279d6663484340f20cff public/sheelot-trivia-purim.html
3827d08771c6d5942c43760504432c3021907af03fc29c9c734c2aafb6efc45e public/sheelot-trivia-sport.html
b9f5913858f394b5c5c3a0cc9626ff4ac00e95cf26dde76971baec395969f741 public/sheelot-trivia-sratim.html
abcb141b2c9cf1ddc6ccab686b4135616c39c8bcbb3497593f685f8112a6d499 public/sheelot-trivia.html
f3efff1710b1311425d1daccbe717c40d0411bf1d7ee8f40f04d225df539f516 public/sitemap.xml
6a93674fc12b60dbe941e26deb41d828ea79415859c5f5653d6f2540da730061 public/sw.js
4bef1acdc040d534fae7729fc350957227c1430216b6af47af144d9f88e91710 public/terms.html
8e7f52bab3754fca4397a5dc529bb791e42c7c1955adb52daaab81f3c8370f0b qa.js
4f631cd897196a9f3326accff997bdeed178b1b43c5a6908791701fa08734f91 server.js
0e24ad3aa785f3bd317924357dc8d432e8a0eaa79c56407de9aecdc17c24e095 stats.js
TRIVIA_FILES
  echo "    V כל הקבצים ירדו ותואמים למקור (commit ${C:0:7})"

  # החזרה לאחור: הקבצים מהגיבוי חוזרים למקום והמשחק מופעל מחדש
  trivia18_revert() {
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
  docker restart -t 8 "$NAME" >/dev/null || { echo "X ההפעלה מחדש נכשלה. מחזיר לאחור."; trivia18_revert; return 1; }

  echo "--- 5/7 בדיקת חיים (auto-revert אם נכשל)"
  for i in $(seq 1 30); do
    curl -fs --max-time 3 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && { OK=1; break; }; sleep 2
  done
  if [ -z "$OK" ]; then
    echo "X המשחק לא עלה אחרי העדכון. לוג:"; docker logs --tail 20 "$NAME" 2>&1
    trivia18_revert; return 1
  fi
  echo "    V המשחק חי: $(curl -s --max-time 3 "http://127.0.0.1:$PORT/api/health")"

  echo "--- 6/7 משחק בדיקה מלא על השרת (auto-revert אם נכשל)"
  if ! docker exec "$NAME" node qa.js "http://127.0.0.1:$PORT"; then
    echo "X משחק הבדיקה נכשל. מחזיר לאחור."
    trivia18_revert; return 1
  fi

  echo "--- 7/7 אימות דרך הכתובת החיצונית של השרת"
  ok() { echo "    V $1"; PASS=$((PASS+1)); }
  bad() { echo "    X $1"; BAD=1; }
  IP=$(curl -s4 --max-time 6 https://api.ipify.org || true)
  R() { if [ -n "$IP" ]; then curl -s --max-time 8 --resolve "$DOM:443:$IP" "$@"; else curl -s --max-time 8 "$@"; fi; }
  R "https://$DOM/api/health" | grep -q '"questions":905[,}]' && ok "האתר החי מגיש 905 שאלות" || bad "האתר החי לא מגיש 905 שאלות"
  R "https://$DOM/" | grep -q 'app.js?v=12"' && ok "העמוד הראשי בגרסה 12" || bad "העמוד הראשי לא בגרסה 12"
  R "https://$DOM/sw.js" | grep -q "'trivia-v12'" && ok "המטמון של הטלפונים יתעדכן לגרסה 12" || bad "sw.js לא בגרסה 12"
  R -N --max-time 4 "https://$DOM/api/events?code=ZZZZ&token=x" | grep -q "event: gone" && ok "עדכונים חיים (SSE) עוברים" || bad "עדכונים חיים לא עוברים"
  [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 https://tod.roikodev.com/api/health)" = 200 ] && ok "אמת או חובה ממשיך לעבוד כרגיל" || bad "tod.roikodev.com לא ענה 200, לבדוק"
  echo "    עברו $PASS מתוך 5"
  # תמונת מצב של השרת, לקריאה בלבד: עוזרת להעריך כמה שחקנים הוא מחזיק בו זמנית
  echo "    מצב השרת: $(nproc 2>/dev/null) ליבות · זיכרון פנוי $(free -m 2>/dev/null | awk '/^Mem:/{print $7}')MB · nginx: $(nginx -T 2>/dev/null | grep -E '^[[:space:]]*worker_(processes|connections|rlimit_nofile)' | tr -s ' ' | tr '\n' ' ')· המשחק: $(docker stats --no-stream --format '{{.MemUsage}} · {{.CPUPerc}}' "$NAME" 2>/dev/null) · $(curl -s --max-time 3 "http://127.0.0.1:$PORT/api/health")"
  echo "=================================================================="
  if [ -z "$BAD" ]; then echo " בוצע: 13 עמודי נושא ועמוד מרכז מתוך המאגר, מפת אתר, robots, נתונים מובנים ובאנר האפליקציה בספארי · גיבוי ב-$BK"; else echo " בוצע חלקית: המשחק עודכן ורץ, אבל בדיקה נכשלה (מסומנת ב-X). גיבוי ב-$BK"; fi
  echo " נשאר: אותו מנוע לאמת או חובה; לבדוק ב-Search Console בעוד שבוע שהעמודים נסרקו"
  echo " רעיונות להמשך: עמוד שאלות טריוויה לילדים; עמוד שאלת היום; קישור הדדי בין המשחקים"
  echo " חזרה לגרסה הקודמת: cp -a $BK/site/. $ROOT/ && chown -R 1000:1000 $ROOT && docker restart $NAME"
  echo "=================================================================="
}
trivia18_run
