# trivia01 · התקנה ראשונה של "טריוויה - אונליין" על roikosrv1.
# נפרד לגמרי: תיקייה משלו, קונטיינר משלו, פורט פנימי משלו וקובץ nginx משלו. לא נוגע ב-tod ולא באף אפליקציה אחרת.
# הקובץ הזה נוצר אוטומטית על ידי tools/mkinstall.js. לא עורכים אותו ביד.
trivia01_install() {
  local DOM=trivia.roikodev.com NAME=trivia PORT=8788 C=__COMMIT__
  local ROOT=${TRIVIA_ROOT:-/srv/trivia} NGX=${TRIVIA_NGX:-/etc/nginx} RAW TS BK CONF LINK="" L6="" S6="" SSLINC="" PROXY
  local IP DNS CODE TMP f want got i OK="" HAD_ROOT="" HAD_CONF="" PASS=0 BAD="" OTHER
  RAW=${TRIVIA_RAW:-https://raw.githubusercontent.com/Roiko96/trivia/$C}
  TS=$(date +%F-%H%M%S); BK=${TRIVIA_BK:-/root/backups}/trivia01-$TS
  echo "=================================================================="
  echo " trivia01 · מה: התקנת \"טריוויה - אונליין\": שרת משחק קטן על פורט פנימי $PORT,"
  echo "             קובץ nginx נפרד ו-HTTPS ל-$DOM."
  echo " למה:  המשחק הבא אחרי אמת או חובה. חדר חי לכל הטלפונים ומשחק יחיד."
  echo " נוגע רק ב: $ROOT, קונטיינר \"$NAME\", וקובץ nginx אחד של $DOM."
  echo " לא נוגע ב: tod, EFS flow, RK CRM, לוח העיר, בתוקף, וההגדרות הכלליות של nginx."
  echo "=================================================================="

  # ---------- בדיקות לפני שנוגעים במשהו ----------
  [ "$(id -u)" = 0 ] || { echo "X צריך root. להריץ: sudo -i ואז להדביק שוב."; return 1; }
  [ -n "$ROOT" ] && [ "$ROOT" != / ] || { echo "X תיקיית יעד לא תקינה. לא שיניתי כלום."; return 1; }
  for f in curl sha256sum docker nginx; do command -v "$f" >/dev/null || { echo "X חסר $f בשרת. לא שיניתי כלום."; return 1; }; done
  docker info >/dev/null 2>&1 || { echo "X Docker לא פעיל. לא שיניתי כלום."; return 1; }
  nginx -t >/dev/null 2>&1 || { echo "X nginx -t נכשל עוד לפני שנגעתי. לא שיניתי כלום."; nginx -t; return 1; }
  if [ -d "$NGX/sites-available" ] && [ -d "$NGX/sites-enabled" ]; then
    CONF=$NGX/sites-available/$DOM; LINK=$NGX/sites-enabled/$DOM
  else
    CONF=$NGX/conf.d/$DOM.conf
  fi
  OTHER=$(grep -rlsE "server_name[^;]*[[:space:]]$DOM([[:space:];]|$)" "$NGX/sites-enabled" "$NGX/conf.d" 2>/dev/null | grep -vxF -e "$CONF" -e "$LINK" | head -1)
  [ -z "$OTHER" ] || { echo "X $DOM כבר מוגדר בקובץ nginx אחר: $OTHER. לא שיניתי כלום."; return 1; }
  if ! docker ps -a --format '{{.Names}}' | grep -qx "$NAME"; then
    if ss -ltnH 2>/dev/null | awk '{print $4}' | grep -q ":$PORT\$"; then echo "X פורט $PORT כבר תפוס על ידי משהו אחר. לא שיניתי כלום, לשלוח לי את הפלט."; return 1; fi
  fi
  echo "    V בדיקות מקדימות עברו (root, Docker, nginx תקין, פורט $PORT פנוי, הדומיין לא מוגדר במקום אחר)"

  echo "--- 1/8 גיבוי -> $BK"
  mkdir -p "$BK" || { echo "X הגיבוי נכשל. לא שיניתי כלום."; return 1; }
  if [ -d "$ROOT" ]; then HAD_ROOT=1; cp -a "$ROOT" "$BK/site" || { echo "X גיבוי $ROOT נכשל. לא שיניתי כלום."; return 1; }; fi
  if [ -f "$CONF" ]; then HAD_CONF=1; cp -a "$CONF" "$BK/nginx.conf" || { echo "X גיבוי קובץ ה-nginx נכשל. לא שיניתי כלום."; return 1; }; fi
  if [ -n "$HAD_ROOT" ]; then echo "    V גובתה ההתקנה הקודמת"; else echo "    V התקנה ראשונה: אין עדיין מה לגבות"; fi

  echo "--- 2/8 הורדה ואימות של __COUNT__ קבצים (עוד לא נוגע בשרת)"
  TMP=$(mktemp -d) || { echo "X לא נוצרה תיקייה זמנית. לא שיניתי כלום."; return 1; }
  while read -r want f; do
    [ -n "$f" ] || continue
    mkdir -p "$TMP/$(dirname "$f")"
    curl -fsSL --max-time 30 "$RAW/$f" -o "$TMP/$f" || { echo "X הורדת $f נכשלה. לא שיניתי כלום."; rm -rf "$TMP"; return 1; }
    got=$(sha256sum "$TMP/$f" | cut -d' ' -f1)
    [ "$got" = "$want" ] || { echo "X $f לא תואם למקור. לא שיניתי כלום."; rm -rf "$TMP"; return 1; }
  done <<'TRIVIA_FILES'
__MANIFEST__
TRIVIA_FILES
  echo "    V כל הקבצים ירדו ותואמים למקור (commit ${C:0:7})"

  # החזרה לאחור: מה שהיה לפני ההתקנה חוזר, ומה שלא היה נמחק
  trivia01_revert() {
    docker stop -t 5 "$NAME" >/dev/null 2>&1; docker rm -f "$NAME" >/dev/null 2>&1
    rm -rf "$ROOT"
    if [ -n "$HAD_ROOT" ]; then
      cp -a "$BK/site" "$ROOT"
      docker run -d --name "$NAME" --restart unless-stopped --user 1000:1000 \
        -p 127.0.0.1:$PORT:$PORT -e NODE_ENV=production -e HOST=0.0.0.0 -e PORT=$PORT -e DATA_DIR=/app/data \
        -v "$ROOT":/app -w /app node:22-alpine node server.js >/dev/null 2>&1
      echo "V הוחזרה ההתקנה הקודמת. nginx לא שונה, שאר האתרים לא הושפעו."
    else
      echo "V הוסר מה שהותקן. nginx לא שונה, שאר האתרים לא הושפעו."
    fi
  }

  echo "--- 3/8 התקנה ב-$ROOT"
  docker stop -t 5 "$NAME" >/dev/null 2>&1; docker rm -f "$NAME" >/dev/null 2>&1
  mkdir -p "$ROOT/data"
  rm -rf "$ROOT/public" "$ROOT/server.js" "$ROOT/qa.js" "$ROOT/package.json"
  cp -a "$TMP/." "$ROOT/" && rm -rf "$TMP"
  chown -R 1000:1000 "$ROOT"
  echo "    V הקבצים במקום (תיקיית הנתונים data נשמרת בין עדכונים)"

  echo "--- 4/8 הפעלת הקונטיינר \"$NAME\" על 127.0.0.1:$PORT"
  docker run -d --name "$NAME" --restart unless-stopped --user 1000:1000 \
    -p 127.0.0.1:$PORT:$PORT -e NODE_ENV=production -e HOST=0.0.0.0 -e PORT=$PORT -e DATA_DIR=/app/data \
    -v "$ROOT":/app -w /app node:22-alpine node server.js >/dev/null \
    || { echo "X הקונטיינר לא עלה."; trivia01_revert; return 1; }

  echo "--- 5/8 בדיקת חיים (auto-revert אם נכשל)"
  for i in $(seq 1 30); do
    curl -fs --max-time 3 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1 && { OK=1; break; }; sleep 2
  done
  if [ -z "$OK" ]; then
    echo "X השרת של המשחק לא עלה. לוג:"; docker logs --tail 20 "$NAME" 2>&1
    trivia01_revert; return 1
  fi
  echo "    V המשחק חי על 127.0.0.1:$PORT (לא חשוף החוצה): $(curl -s --max-time 3 "http://127.0.0.1:$PORT/api/health")"

  echo "--- 6/8 משחק בדיקה מלא על השרת (3 שחקני בדיקה, 5 שאלות, בערך 20 שניות)"
  if ! docker exec "$NAME" node qa.js "http://127.0.0.1:$PORT"; then
    echo "X משחק הבדיקה נכשל. מחזיר לאחור."
    trivia01_revert; return 1
  fi

  echo "--- 7/8 קובץ nginx (רק $DOM)"
  [ -e /proc/net/if_inet6 ] && { L6="listen [::]:80;"; S6="listen [::]:443 ssl;"; }
  PROXY="
    location /api/events {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Connection '';
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 1h;
    }
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }"
  if [ -f /etc/letsencrypt/live/$DOM/fullchain.pem ]; then
    [ -f /etc/letsencrypt/options-ssl-nginx.conf ] && SSLINC="include /etc/letsencrypt/options-ssl-nginx.conf;"
    cat > "$CONF" <<TRIVIANG
server {
    listen 80;
    $L6
    server_name $DOM;
    return 301 https://\$host\$request_uri;
}
server {
    listen 443 ssl;
    $S6
    server_name $DOM;
    ssl_certificate /etc/letsencrypt/live/$DOM/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOM/privkey.pem;
    $SSLINC
$PROXY
}
TRIVIANG
  else
    cat > "$CONF" <<TRIVIANG
server {
    listen 80;
    $L6
    server_name $DOM;
$PROXY
}
TRIVIANG
  fi
  [ -n "$LINK" ] && ln -sf "$CONF" "$LINK"
  if ! nginx -t 2>&1; then
    echo "X nginx -t נכשל. מחזיר את nginx לקדמותו."
    if [ -n "$HAD_CONF" ]; then cp -a "$BK/nginx.conf" "$CONF"; else rm -f "$CONF"; [ -n "$LINK" ] && rm -f "$LINK"; fi
    nginx -t >/dev/null 2>&1 && echo "V nginx חזר למצב הקודם. שאר האתרים לא הושפעו. המשחק רץ פנימית על $PORT ולא חשוף."
    return 1
  fi
  systemctl reload nginx 2>/dev/null || nginx -s reload
  CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 -H "Host: $DOM" http://127.0.0.1/api/health)
  echo "    V nginx תקין ונטען מחדש · דרך nginx -> $CODE (מצופה 200, או 301 אם כבר יש HTTPS)"

  echo "--- 8/8 DNS + HTTPS + אימות מבחוץ"
  ok() { echo "    V $1"; PASS=$((PASS+1)); }
  bad() { echo "    X $1"; BAD=1; }
  IP=$(curl -s4 --max-time 6 https://api.ipify.org || true)
  DNS=$(getent ahostsv4 "$DOM" 2>/dev/null | awk 'NR==1{print $1}')
  echo "    IP של השרת: ${IP:-לא זוהה} | $DOM מצביע כרגע אל: ${DNS:-אין רשומה עדיין}"
  if [ -n "$IP" ] && [ "$IP" = "$DNS" ]; then
    if [ ! -f /etc/letsencrypt/live/$DOM/fullchain.pem ]; then
      if command -v certbot >/dev/null; then
        certbot --nginx -d "$DOM" --non-interactive --redirect --keep-until-expiring \
          && echo "    V תעודת HTTPS הותקנה" || echo "    ! certbot נכשל. האתר עובד ב-HTTP. לשלוח לי את השגיאה."
      else echo "    ! certbot לא מותקן. האתר עובד ב-HTTP בלבד."; fi
    fi
    R() { curl -s --max-time 8 "$@"; }
    [ "$(R -o /dev/null -w '%{http_code}' "https://$DOM/api/health")" = 200 ] && ok "https://$DOM חי" || bad "https://$DOM לא עונה 200"
    R "https://$DOM/" | grep -q '<title>טריוויה - אונליין</title>' && ok "העמוד הראשי נטען" || bad "העמוד הראשי לא נטען"
    R "https://$DOM/questions.js?v=1" | grep -q "TRIVIA_BANK" && ok "מאגר השאלות מוגש" || bad "מאגר השאלות לא מוגש"
    R "https://$DOM/accessibility.html" | grep -q '<h1>הצהרת נגישות</h1>' && ok "הצהרת הנגישות מוגשת" || bad "הצהרת הנגישות לא מוגשת"
    [ "$(R -o /dev/null -w '%{http_code}' "http://$DOM/")" = 301 ] && ok "HTTP מפנה ל-HTTPS" || bad "HTTP לא מפנה ל-HTTPS"
    [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 https://tod.roikodev.com/api/health)" = 200 ] && ok "אמת או חובה ממשיך לעבוד כרגיל" || bad "tod.roikodev.com לא ענה 200, לבדוק"
    echo "    עברו $PASS מתוך 6"
  else
    echo "    ! ה-DNS עוד לא מצביע לשרת. זה השלב היחיד שנשאר לך:"
    echo "      Cloudflare > roikodev.com > DNS > Add record"
    echo "      Type: A | Name: trivia | IPv4: ${IP:-168.231.79.3} | Proxy status: DNS only (ענן אפור)"
    echo "      אחרי דקה להדביק שוב את אותו בלוק. הוא ימשיך מכאן ויוציא תעודת HTTPS."
  fi

  echo "=================================================================="
  if [ -n "$IP" ] && [ "$IP" = "$DNS" ] && [ -z "$BAD" ]; then
    echo " בוצע: המשחק באוויר בכתובת https://$DOM · תיקייה $ROOT · קונטיינר \"$NAME\" · גיבוי ב-$BK"
    echo " נשאר: לשלוח לי את הפלט, ולפתוח את האתר בטלפון ולשחק משחק אחד."
  elif [ -n "$BAD" ]; then
    echo " בוצע חלקית: המשחק רץ על השרת, אבל בדיקה מבחוץ נכשלה (מסומן ב-X למעלה). גיבוי ב-$BK"
    echo " נשאר: לשלוח לי את הפלט."
  else
    echo " בוצע: המשחק מותקן ורץ על השרת (פנימי), nginx מוכן. גיבוי ב-$BK"
    echo " נשאר: רשומת ה-DNS ב-Cloudflare (למעלה), ואז להדביק שוב את הבלוק."
  fi
  echo " רעיונות להמשך: עוד שאלות (יעד 500), צלילים, שאלות עם תמונה, אפליקציה לחנויות."
  echo " ביטול מלא: docker rm -f $NAME; rm -f $CONF $LINK; rm -rf $ROOT; nginx -t && systemctl reload nginx"
  echo "=================================================================="
}
trivia01_install
