# trivia01 · התקנה ראשונה של "טריוויה - אונליין" על roikosrv1.
# נפרד לגמרי: תיקייה משלו, קונטיינר משלו, פורט פנימי משלו וקובץ nginx משלו. לא נוגע ב-tod ולא באף אפליקציה אחרת.
# הקובץ הזה נוצר אוטומטית על ידי tools/mkinstall.js. לא עורכים אותו ביד.
trivia01_install() {
  local DOM=trivia.roikodev.com NAME=trivia PORT=8788 C=349ca739edac7e1ca896c92bde0ce7f07c8185dd
  local ROOT=${TRIVIA_ROOT:-/srv/trivia} NGX=${TRIVIA_NGX:-/etc/nginx} RAW TS BK CONF LINK="" L6="" S6="" SSLINC="" PROXY
  local IP DNS CODE TMP f want got i OK="" HAD_ROOT="" HAD_CONF="" PASS=0 BAD="" OTHER
  RAW=${TRIVIA_RAW:-https://raw.githubusercontent.com/Roiko96/tod/$C/trivia}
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

  echo "--- 2/8 הורדה ואימות של 20 קבצים (עוד לא נוגע בשרת)"
  TMP=$(mktemp -d) || { echo "X לא נוצרה תיקייה זמנית. לא שיניתי כלום."; return 1; }
  while read -r want f; do
    [ -n "$f" ] || continue
    mkdir -p "$TMP/$(dirname "$f")"
    curl -fsSL --max-time 30 "$RAW/$f" -o "$TMP/$f" || { echo "X הורדת $f נכשלה. לא שיניתי כלום."; rm -rf "$TMP"; return 1; }
    got=$(sha256sum "$TMP/$f" | cut -d' ' -f1)
    [ "$got" = "$want" ] || { echo "X $f לא תואם למקור. לא שיניתי כלום."; rm -rf "$TMP"; return 1; }
  done <<'TRIVIA_FILES'
3f2816a1c901c8643b17450129f04dd0e3a535e85e2e44e1d6fcad7c376b4871 package.json
e5c56670cc848a66772465239f4a560992e12fd8c989fceba94cd40974999170 public/accessibility.html
cc593f981a375e8f4949887bf354cd3e67813d69fa05d20a3d5b6b0e923d5d99 public/app.css
1885acfd875f9e5971a7ee00e890f64f9a2af8ee11eb9e88d3b58601193227f0 public/app.js
b930b4a866c8aa738829ef899ba1377571da2e5260e9dcbca26895db56154c6a public/engine.js
df7a1a5917741ae2f5d264f27ba9bd04d535424d42758a90f182633bd7d5c4b4 public/icons/apple-touch-icon.png
3fe53309245f6b5322835fa46bad20b8bb99e9f4b92b83f56c8427299605b5cc public/icons/icon-192.png
66ec00a89e44f3d85685b650795d07a3c0aeeb4a345cc05101d4ce6e3ee06401 public/icons/icon-512.png
a725085db78da6e5e8cc28a2e806e452a6471affead50e6672dbd4b32290b45c public/icons/icon-maskable-512.png
878eea8c5f5beb3a91cd7fad495eb33fe0f70109a9e19456b55909138688b350 public/icons/icon.svg
f7b4a6bf092e4e2a636e45e670fbb5f41ff0282707a930743726ad17f0f11007 public/icons/og.jpg
50cdedbed3432a23d5f00dad33ef09f8a7680e883119b8ef6df927476eb90300 public/index.html
1125bc02d9691d3bd5f716fae923515976d7cdec61cfe8eec70e7837c324bf2d public/manifest.webmanifest
eefd07c10fffe1711e7d2d0631f8818769056419d65cd2f1725bcdb0a5797b6a public/privacy.html
18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780 public/qrcode.js
cd6049f6eeae3a7e4c7d470e797326853d7be38ae0339747ec49bd8aef03d883 public/questions.js
77a937be6145ca0bd648778b6280fba85ac5cc7d12e145721accd98544a28bc4 public/sw.js
1ace3228eafb36366bf7975c940687f27eb5908b19d4cca41b1388e928404743 public/terms.html
3a75c0ac4dd5b8181f25a7ce88655721b3e2a5a51062ba379ee37901610b36b2 qa.js
291fbdb0d2cc86234477b24b8453c310efbb6accb5066576433c6c9059aae894 server.js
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
