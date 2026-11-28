# trivia03 · סוגר את מה שנשאר כדי ש"טריוויה - אונליין" תעלה לאוויר: רשומת DNS, תעודת HTTPS ואימות.
# הטוקן של Cloudflare, אם בוחרים להשתמש בו, מוקלד בשרת בלבד: לא מוצג, לא נשמר ולא עובר בצ'אט.
trivia03_run() {
  local DOM=trivia.roikodev.com ZONE=roikodev.com NAME=trivia PORT=8788 NGX=${TRIVIA_NGX:-/etc/nginx} TTY=${TRIVIA_TTY:-/dev/tty}
  local API=https://api.cloudflare.com/client/v4
  local TS BK CONF IP DNS="" CODE T i VIA="" PASS=0 BAD="" TOKEN="" ZID OUT HAVE NS CREATED=""
  TS=$(date +%F-%H%M%S); BK=${TRIVIA_BK:-/root/backups}/trivia03-$TS
  echo "=================================================================="
  echo " trivia03 · מה: מוסיף את רשומת ה-DNS של $DOM (אם תרצה, דרך ה-API של Cloudflare),"
  echo "             מוציא תעודת HTTPS ובודק את האתר."
  echo " למה:  המשחק מותקן ו-nginx מגיש אותו. חסרה רק הכתובת כדי לעלות לאוויר."
  echo " נוגע רק ב: רשומת DNS אחת (trivia) וקובץ ה-nginx של $DOM. המשחק לא מופעל מחדש."
  echo "=================================================================="
  [ "$(id -u)" = 0 ] || { echo "X צריך root. להריץ: sudo -i ואז להדביק שוב."; return 1; }
  CONF=$NGX/sites-available/$DOM; [ -f "$CONF" ] || CONF=$NGX/conf.d/$DOM.conf
  [ -f "$CONF" ] || { echo "X לא מצאתי את קובץ ה-nginx של $DOM. קודם מריצים את trivia01."; return 1; }

  echo "--- 1/6 גיבוי -> $BK"
  mkdir -p "$BK" && cp -a "$CONF" "$BK/nginx.conf" || { echo "X הגיבוי נכשל. לא שיניתי כלום."; return 1; }
  echo "    V קובץ ה-nginx של $DOM גובה"

  echo "--- 2/6 המשחק ו-nginx"
  CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:$PORT/api/health")
  [ "$CODE" = 200 ] || { echo "X המשחק לא עונה על 127.0.0.1:$PORT (קיבלתי $CODE). לא שיניתי כלום."; docker ps -a --filter "name=^$NAME\$" --format '    {{.Names}} · {{.Status}}'; return 1; }
  CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 --resolve "$DOM:80:127.0.0.1" "http://$DOM/api/health")
  case "$CODE" in 200|301) ;; *) echo "X nginx לא מגיש את $DOM (קיבלתי $CODE). לא שיניתי כלום. להריץ את trivia02 ולשלוח לי את הפלט."; return 1 ;; esac
  echo "    V המשחק חי, ו-nginx מגיש אותו ($CODE)"

  echo "--- 3/6 DNS"
  IP=$(curl -s4 --max-time 6 https://api.ipify.org || true)
  [ -n "$IP" ] || { echo "X לא הצלחתי לזהות את ה-IP של השרת. לא שיניתי כלום."; return 1; }
  # שואלים קודם את שרתי השמות של הדומיין עצמם (בלי מטמון), ואז שירותי DNS ציבוריים, ואז את השרת
  dnsnow() {
    DNS=""
    if command -v dig >/dev/null; then
      NS=$(dig +short +time=3 +tries=1 NS "$ZONE" 2>/dev/null | head -1)
      [ -n "$NS" ] && DNS=$(dig +short +time=3 +tries=1 A "$DOM" "@$NS" 2>/dev/null | grep -E '^[0-9.]+$' | head -1)
    fi
    [ -n "$DNS" ] || DNS=$(curl -s --max-time 6 -H 'accept: application/dns-json' "https://cloudflare-dns.com/dns-query?name=$DOM&type=A" | grep -o '"data":"[0-9.]*"' | head -1 | cut -d'"' -f4)
    [ -n "$DNS" ] || DNS=$(curl -s --max-time 6 "https://dns.google/resolve?name=$DOM&type=A" | grep -o '"data":"[0-9.]*"' | head -1 | cut -d'"' -f4)
    [ -n "$DNS" ] || DNS=$(getent ahostsv4 "$DOM" 2>/dev/null | awk 'NR==1{print $1}')
  }
  dnsnow
  echo "    IP של השרת: $IP | $DOM מצביע כרגע אל: ${DNS:-אין רשומה עדיין}"
  if [ -n "$DNS" ] && [ "$DNS" != "$IP" ]; then
    echo "X $DOM כבר מצביע לכתובת אחרת ($DNS). לא נוגע ברשומה קיימת. לתקן אותה ב-Cloudflare ל-$IP (DNS only) ולהדביק שוב."
    return 1
  fi
  if [ -z "$DNS" ]; then
    echo "    אין עדיין רשומה. שתי דרכים:"
    echo "      א. להדביק כאן טוקן API של Cloudflare (הרשאת Edit zone DNS ל-$ZONE) וללחוץ Enter."
    echo "         הטוקן לא מוצג על המסך, לא נשמר בשרת, ונמחק מהזיכרון בסוף הבלוק."
    echo "      ב. ללחוץ Enter בלי להדביק כלום, ולהוסיף את הרשומה ביד בלוח של Cloudflare."
    printf '    טוקן (או Enter לדילוג): '
    IFS= read -rs TOKEN < "$TTY"; echo
    if [ -z "$TOKEN" ]; then
      echo "    דילגת. להוסיף ביד: Cloudflare > $ZONE > DNS > Add record"
      echo "      Type: A | Name: trivia | IPv4: $IP | Proxy status: DNS only (ענן אפור)"
      echo "=================================================================="
      echo " בוצע: לא שיניתי כלום."
      echo " נשאר: להוסיף את הרשומה, לחכות דקה, ולהדביק שוב את אותו בלוק."
      echo "=================================================================="
      return 0
    fi
    case "$TOKEN" in *[!A-Za-z0-9_-]*) TOKEN=""; echo "X זה לא נראה כמו טוקן של Cloudflare (תווים לא צפויים). לא שיניתי כלום."; return 1 ;; esac
    [ ${#TOKEN} -ge 30 ] || { TOKEN=""; echo "X הטוקן קצר מדי. לא שיניתי כלום."; return 1; }
    # הטוקן עובר ל-curl דרך קלט ולא כפרמטר, כדי שלא יופיע ברשימת התהליכים
    cf() { printf 'header = "Authorization: Bearer %s"\nheader = "Content-Type: application/json"\n' "$TOKEN" | curl -s --max-time 15 -K - "$@"; }
    OUT=$(cf "$API/user/tokens/verify")
    echo "$OUT" | grep -q '"status":"active"' || { TOKEN=""; echo "X Cloudflare לא אישר את הטוקן (לא פעיל או שגוי). לא שיניתי כלום."; return 1; }
    ZID=$(cf "$API/zones?name=$ZONE" | grep -o '"id":"[0-9a-f]\{32\}"' | head -1 | cut -d'"' -f4)
    [ -n "$ZID" ] || { TOKEN=""; echo "X לטוקן אין גישה לדומיין $ZONE. צריך הרשאת Edit zone DNS לדומיין הזה. לא שיניתי כלום."; return 1; }
    OUT=$(cf "$API/zones/$ZID/dns_records?name=$DOM")
    echo "$OUT" | grep -q '"success":true' || { TOKEN=""; echo "X לא הצלחתי לקרוא את רשומות ה-DNS. לא שיניתי כלום."; return 1; }
    HAVE=$(echo "$OUT" | grep -o '"content":"[^"]*"' | head -1 | cut -d'"' -f4)
    if [ -n "$HAVE" ] && [ "$HAVE" != "$IP" ]; then
      TOKEN=""; echo "X כבר קיימת רשומה ל-$DOM עם ערך אחר ($HAVE). לא נוגע בה. לתקן ביד ולהדביק שוב."; return 1
    elif [ "$HAVE" = "$IP" ]; then
      echo "    V הרשומה כבר קיימת ב-Cloudflare ומצביעה לשרת"
      echo "$OUT" | grep -q '"proxied":true' && { TOKEN=""; echo "X הרשומה מוגדרת עם הענן הכתום (Proxied). לשנות ל-DNS only בלוח של Cloudflare ולהדביק שוב."; return 1; }
    else
      OUT=$(cf -X POST "$API/zones/$ZID/dns_records" --data "{\"type\":\"A\",\"name\":\"$DOM\",\"content\":\"$IP\",\"ttl\":1,\"proxied\":false,\"comment\":\"trivia game\"}")
      echo "$OUT" | grep -q '"success":true' || { TOKEN=""; echo "X Cloudflare לא יצר את הרשומה:"; echo "$OUT" | grep -o '"message":"[^"]*"' | head -3 | sed 's/^/      /'; return 1; }
      echo "    V נוצרה רשומה: A | trivia | $IP | DNS only"
    fi
    TOKEN=""; unset -f cf; CREATED=1
    command -v resolvectl >/dev/null && resolvectl flush-caches 2>/dev/null
    for i in $(seq 1 12); do dnsnow; [ "$DNS" = "$IP" ] && break; sleep 5; done
    if [ "$DNS" = "$IP" ]; then echo "    V הרשומה כבר נראית מבחוץ"; else echo "    ! הרשומה נוצרה אבל עוד לא נראית בכל מקום. ממשיך, כי מי שמנפיק את התעודה שואל את Cloudflare ישירות."; fi
  fi

  echo "--- 4/6 תעודת HTTPS (auto-revert אם nginx נשבר)"
  if grep -q "ssl_certificate" "$CONF"; then
    echo "    V כבר יש תעודה מוגדרת, לא נוגע"
  else
    command -v certbot >/dev/null || { echo "X certbot לא מותקן. האתר עובד ב-HTTP בלבד. לשלוח לי את הפלט."; return 1; }
    [ -n "$CREATED" ] && sleep 10
    if certbot --nginx -d "$DOM" --non-interactive --redirect --keep-until-expiring; then
      echo "    V התעודה הותקנה"
    else
      echo "X certbot נכשל (השגיאה למעלה)."
      cp -a "$BK/nginx.conf" "$CONF"
      if nginx -t >/dev/null 2>&1; then systemctl reload nginx 2>/dev/null || nginx -s reload; echo "V קובץ ה-nginx חזר למצב שלפני. האתר נשאר ב-HTTP, שאר האתרים לא הושפעו."; else echo "X nginx -t נכשל גם אחרי ההחזרה. לשלוח לי את הפלט:"; nginx -t; fi
      echo "  אם זה קרה מיד אחרי יצירת הרשומה: לחכות שתי דקות ולהדביק שוב את אותו בלוק."
      return 1
    fi
  fi

  echo "--- 5/6 nginx אחרי התעודה"
  if ! nginx -t >/dev/null 2>&1; then
    echo "X nginx -t נכשל אחרי התעודה. מחזיר את הקובץ."
    cp -a "$BK/nginx.conf" "$CONF"
    nginx -t >/dev/null 2>&1 && { systemctl reload nginx 2>/dev/null || nginx -s reload; echo "V קובץ ה-nginx חזר למצב שלפני. שאר האתרים לא הושפעו."; }
    return 1
  fi
  echo "    V nginx -t תקין"

  echo "--- 6/6 אימות דרך הכתובת החיצונית של השרת"
  ok() { echo "    V $1"; PASS=$((PASS+1)); }
  bad() { echo "    X $1"; BAD=1; }
  # הכתובת נקבעת ידנית ל-IP של השרת, כדי שהבדיקה לא תלויה במטמון ה-DNS המקומי. התעודה נבדקת כרגיל.
  R() { curl -s --max-time 8 --resolve "$DOM:443:$IP" --resolve "$DOM:80:$IP" "$@"; }
  [ "$(R -o /dev/null -w '%{http_code}' "https://$DOM/api/health")" = 200 ] && ok "https://$DOM חי, עם תעודה תקפה" || bad "https://$DOM לא עונה 200"
  R "https://$DOM/" | grep -q '<title>טריוויה - אונליין</title>' && ok "העמוד הראשי נטען" || bad "העמוד הראשי לא נטען"
  R "https://$DOM/questions.js?v=1" | grep -q "TRIVIA_BANK" && ok "מאגר השאלות מוגש" || bad "מאגר השאלות לא מוגש"
  R "https://$DOM/accessibility.html" | grep -q '<h1>הצהרת נגישות</h1>' && ok "הצהרת הנגישות מוגשת" || bad "הצהרת הנגישות לא מוגשת"
  [ "$(R -o /dev/null -w '%{http_code}' "http://$DOM/")" = 301 ] && ok "HTTP מפנה ל-HTTPS" || bad "HTTP לא מפנה ל-HTTPS"
  R -N --max-time 4 "https://$DOM/api/events?code=ZZZZ&token=x" | grep -q "event: gone" && ok "עדכונים חיים (SSE) עוברים דרך nginx" || bad "עדכונים חיים לא עוברים דרך nginx"
  [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 https://tod.roikodev.com/api/health)" = 200 ] && ok "אמת או חובה ממשיך לעבוד כרגיל" || bad "tod.roikodev.com לא ענה 200, לבדוק"
  echo "    עברו $PASS מתוך 7"
  echo "=================================================================="
  if [ -z "$BAD" ]; then
    echo " בוצע: טריוויה - אונליין באוויר: https://$DOM · גיבוי ב-$BK"
    echo " נשאר: לשלוח לי את הפלט, ולשחק משחק אחד בטלפון (לבד, ואז חדר עם עוד טלפון)."
    [ -n "$CREATED" ] && echo "        אם הטלפון עוד לא מוצא את הכתובת, לחכות כמה דקות או לכבות ולהדליק Wi-Fi."
    [ -n "$CREATED" ] && echo "        את הטוקן אפשר למחוק עכשיו ב-Cloudflare."
  else
    echo " בוצע חלקית: יש בדיקה שנכשלה (מסומנת ב-X). גיבוי ב-$BK"
    echo " נשאר: לשלוח לי את הפלט."
  fi
  echo " רעיונות להמשך: עוד שאלות (יעד 500), צלילים, שאלות עם תמונה, אפליקציה לחנויות."
  echo "=================================================================="
}
trivia03_run
