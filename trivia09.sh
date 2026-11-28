# trivia09 · עדכון ל"טריוויה - אונליין". נוצר אוטומטית על ידי tools/mkupdate.js, לא עורכים ביד.
# מחליף רק את קבצי המשחק ב-/srv/trivia ומפעיל מחדש את הקונטיינר trivia. לא נוגע ב-nginx, ב-tod או באפליקציות אחרות.
trivia09_run() {
  local DOM=trivia.roikodev.com NAME=trivia PORT=8788 C=deb3343901749301586be2e91bb9c1efb5395f40 ROOT=${TRIVIA_ROOT:-/srv/trivia}
  local RAW TS BK TMP f want got i OK="" PASS=0 BAD="" IP
  RAW=${TRIVIA_RAW:-https://raw.githubusercontent.com/Roiko96/trivia/$C}
  TS=$(date +%F-%H%M%S); BK=${TRIVIA_BK:-/root/backups}/trivia09-$TS
  echo "=================================================================="
  echo " trivia09 · מה: עדכון שביעי: 663 שאלות, שאלות עם ציור של דגלים, חבילות שאלות (חגים, מסיבה, ישראל), שאלת היום בעמוד הראשי, וקישור לחדר שנפתח באפליקציה"
  echo " למה:  אלה הרעיונות שאישרת. האפליקציה שנבנית מיד אחרי צריכה את השרת בגרסה הזאת"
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

  echo "--- 2/7 הורדה ואימות של 21 קבצים (עוד לא נוגע בשרת)"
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
e31c81e39ecaa335af4e9834946ca0c29d7fc6a8872da0772be248e3d580b548 public/app.css
a5ce0c8306dcd26603ad03eeeb60778024489650d594848f0e3c6b2a3c8b419b public/app.js
d3c39dc51a258fc3cae000ce812b5aaa7842b82d75d77e94492c725e50d730e3 public/engine.js
df7a1a5917741ae2f5d264f27ba9bd04d535424d42758a90f182633bd7d5c4b4 public/icons/apple-touch-icon.png
3fe53309245f6b5322835fa46bad20b8bb99e9f4b92b83f56c8427299605b5cc public/icons/icon-192.png
66ec00a89e44f3d85685b650795d07a3c0aeeb4a345cc05101d4ce6e3ee06401 public/icons/icon-512.png
a725085db78da6e5e8cc28a2e806e452a6471affead50e6672dbd4b32290b45c public/icons/icon-maskable-512.png
878eea8c5f5beb3a91cd7fad495eb33fe0f70109a9e19456b55909138688b350 public/icons/icon.svg
f7b4a6bf092e4e2a636e45e670fbb5f41ff0282707a930743726ad17f0f11007 public/icons/og.jpg
52b629ba104061bc05ad9c5c442ef88ccaf3bce1b2a5fe4bbe31f79a016701a1 public/index.html
1125bc02d9691d3bd5f716fae923515976d7cdec61cfe8eec70e7837c324bf2d public/manifest.webmanifest
faef1e02afd30b403ddad4d324b48359ca91d4991ed0d10a5790db5a79226581 public/privacy.html
18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780 public/qrcode.js
e3e25e226d62ba3a22db82978f1fd4f08b62155ec5407c5b72010547249a4f62 public/questions.js
5696a6c58f2f95417c4ffce362e1022222ce943ec891b93a03603e60dec225d7 public/sw.js
df5a0dca5973999c9e87678a0805152afb56e88ba1793a5218c5a1455b006537 public/terms.html
2a0e141716850df124031162afcd79aa06912a684aa02b3c24272bfe9864fec0 qa.js
d46be76f6120e97ecc6b8e18620782464c915234a38d84cb27fd48456054dd0a server.js
0e24ad3aa785f3bd317924357dc8d432e8a0eaa79c56407de9aecdc17c24e095 stats.js
TRIVIA_FILES
  echo "    V כל הקבצים ירדו ותואמים למקור (commit ${C:0:7})"

  # החזרה לאחור: הקבצים מהגיבוי חוזרים למקום והמשחק מופעל מחדש
  trivia09_revert() {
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
  docker restart -t 8 "$NAME" >/dev/null || { echo "X ההפעלה מחדש נכשלה. מחזיר לאחור."; trivia09_revert; return 1; }

  echo "--- 5/7 בדיקת חיים (auto-revert אם נכשל)"
  for i in $(seq 1 30); do
    curl -fs --max-time 3 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && { OK=1; break; }; sleep 2
  done
  if [ -z "$OK" ]; then
    echo "X המשחק לא עלה אחרי העדכון. לוג:"; docker logs --tail 20 "$NAME" 2>&1
    trivia09_revert; return 1
  fi
  echo "    V המשחק חי: $(curl -s --max-time 3 "http://127.0.0.1:$PORT/api/health")"

  echo "--- 6/7 משחק בדיקה מלא על השרת (auto-revert אם נכשל)"
  if ! docker exec "$NAME" node qa.js "http://127.0.0.1:$PORT"; then
    echo "X משחק הבדיקה נכשל. מחזיר לאחור."
    trivia09_revert; return 1
  fi

  echo "--- 7/7 אימות דרך הכתובת החיצונית של השרת"
  ok() { echo "    V $1"; PASS=$((PASS+1)); }
  bad() { echo "    X $1"; BAD=1; }
  IP=$(curl -s4 --max-time 6 https://api.ipify.org || true)
  R() { if [ -n "$IP" ]; then curl -s --max-time 8 --resolve "$DOM:443:$IP" "$@"; else curl -s --max-time 8 "$@"; fi; }
  R "https://$DOM/api/health" | grep -q '"questions":663[,}]' && ok "האתר החי מגיש 663 שאלות" || bad "האתר החי לא מגיש 663 שאלות"
  R "https://$DOM/" | grep -q 'app.js?v=7"' && ok "העמוד הראשי בגרסה 7" || bad "העמוד הראשי לא בגרסה 7"
  R "https://$DOM/sw.js" | grep -q "'trivia-v7'" && ok "המטמון של הטלפונים יתעדכן לגרסה 7" || bad "sw.js לא בגרסה 7"
  R -N --max-time 4 "https://$DOM/api/events?code=ZZZZ&token=x" | grep -q "event: gone" && ok "עדכונים חיים (SSE) עוברים" || bad "עדכונים חיים לא עוברים"
  [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 https://tod.roikodev.com/api/health)" = 200 ] && ok "אמת או חובה ממשיך לעבוד כרגיל" || bad "tod.roikodev.com לא ענה 200, לבדוק"
  echo "    עברו $PASS מתוך 5"
  # תמונת מצב של השרת, לקריאה בלבד: עוזרת להעריך כמה שחקנים הוא מחזיק בו זמנית
  echo "    מצב השרת: $(nproc 2>/dev/null) ליבות · זיכרון פנוי $(free -m 2>/dev/null | awk '/^Mem:/{print $7}')MB · nginx: $(nginx -T 2>/dev/null | grep -E '^[[:space:]]*worker_(processes|connections|rlimit_nofile)' | tr -s ' ' | tr '\n' ' ')· המשחק: $(docker stats --no-stream --format '{{.MemUsage}} · {{.CPUPerc}}' "$NAME" 2>/dev/null) · $(curl -s --max-time 3 "http://127.0.0.1:$PORT/api/health")"
  echo "=================================================================="
  if [ -z "$BAD" ]; then echo " בוצע: האתר עודכן לגרסה 7 עם 663 שאלות, דגלים, חבילות ושאלת היום · גיבוי ב-$BK"; else echo " בוצע חלקית: המשחק עודכן ורץ, אבל בדיקה נכשלה (מסומנת ב-X). גיבוי ב-$BK"; fi
  echo " נשאר: הבנייה של האפליקציה לשתי החנויות, שמתחילה מיד אחרי הבלוק הזה"
  echo " רעיונות להמשך: עוד דגלים וציורים, חבילות לחגים לפי העונה, טבלת שיאים לשאלת היום. דוח שאלות: docker exec trivia node stats.js"
  echo " חזרה לגרסה הקודמת: cp -a $BK/site/. $ROOT/ && chown -R 1000:1000 $ROOT && docker restart $NAME"
  echo "=================================================================="
}
trivia09_run
