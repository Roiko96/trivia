trivia02() {
  local DOM=trivia.roikodev.com NAME=trivia PORT=8788 NGX=${TRIVIA_NGX:-/etc/nginx}
  local TS BK CONF IP DNS CODE T i VIA="" PASS=0 BAD=""
  TS=$(date +%F-%H%M%S); BK=${TRIVIA_BK:-/root/backups}/trivia02-$TS
  echo "=================================================================="
  echo " trivia02 · מה: בודק ש-nginx באמת מגיש את $DOM, ואם ה-DNS כבר מצביע"
  echo "             לשרת, מוציא תעודת HTTPS ובודק את האתר מבחוץ."
  echo " למה:  ב-trivia01 הבדיקה דרך nginx החזירה 000 במקום 200, וה-DNS עוד לא היה."
  echo " נוגע רק ב: קובץ ה-nginx של $DOM (ורק אם מוציאים תעודה). המשחק לא מופעל מחדש."
  echo "=================================================================="
  [ "$(id -u)" = 0 ] || { echo "X צריך root. להריץ: sudo -i ואז להדביק שוב."; return 1; }
  CONF=$NGX/sites-available/$DOM; [ -f "$CONF" ] || CONF=$NGX/conf.d/$DOM.conf
  [ -f "$CONF" ] || { echo "X לא מצאתי את קובץ ה-nginx של $DOM. קודם מריצים את trivia01."; return 1; }

  echo "--- 1/6 גיבוי -> $BK"
  mkdir -p "$BK" && cp -a "$CONF" "$BK/nginx.conf" || { echo "X הגיבוי נכשל. לא שיניתי כלום."; return 1; }
  echo "    V קובץ ה-nginx של $DOM גובה"

  echo "--- 2/6 המשחק עצמו (פנימי, בלי nginx)"
  CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:$PORT/api/health")
  if [ "$CODE" != 200 ]; then
    echo "X המשחק לא עונה על 127.0.0.1:$PORT (קיבלתי $CODE). לא שיניתי כלום. מצב הקונטיינר:"
    docker ps -a --filter "name=^$NAME\$" --format '    {{.Names}} · {{.Status}}'; docker logs --tail 15 "$NAME" 2>&1
    return 1
  fi
  echo "    V המשחק חי: $(curl -s --max-time 5 "http://127.0.0.1:$PORT/api/health")"

  echo "--- 3/6 האם nginx מגיש את $DOM"
  IP=$(curl -s4 --max-time 6 https://api.ipify.org || true)
  if nginx -T 2>/dev/null | grep -qE "server_name[[:space:]]+$DOM;"; then echo "    V ההגדרה של $DOM טעונה ב-nginx"; else echo "    ! ההגדרה של $DOM לא מופיעה בתצורה הטעונה"; fi
  via() { # בודק דרך nginx בפורט 80, פעם דרך 127.0.0.1 ופעם דרך הכתובת החיצונית של השרת
    VIA=""
    for T in 127.0.0.1 $IP; do
      CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 --resolve "$DOM:80:$T" "http://$DOM/api/health")
      echo "    דרך nginx על $T:80 -> $CODE"
      case "$CODE" in 200|301) VIA=$T ;; esac
    done
  }
  via
  if [ -z "$VIA" ]; then
    echo "    ! nginx עוד לא מגיש. טוען אותו מחדש (אחרי nginx -t) ומנסה שוב."
    if nginx -t >/dev/null 2>&1; then systemctl reload nginx 2>/dev/null || nginx -s reload; sleep 3; via; else echo "X nginx -t נכשל. לא נגעתי."; nginx -t; return 1; fi
  fi
  if [ -z "$VIA" ]; then
    echo "X nginx לא מגיש את $DOM בפורט 80. לא שיניתי כלום חוץ מטעינה מחדש. לשלוח לי את זה:"
    ss -ltnp 2>/dev/null | grep -E ':(80|443)[[:space:]]' | sed 's/^/      /'
    nginx -T 2>/dev/null | grep -nE "listen|server_name" | grep -B2 -A1 "$DOM" | sed 's/^/      /'
    return 1
  fi
  echo "    V nginx מגיש את $DOM"

  echo "--- 4/6 DNS"
  DNS=$(getent ahostsv4 "$DOM" 2>/dev/null | awk 'NR==1{print $1}')
  echo "    IP של השרת: ${IP:-לא זוהה} | $DOM מצביע כרגע אל: ${DNS:-אין רשומה עדיין}"
  if [ -z "$IP" ] || [ "$IP" != "$DNS" ]; then
    echo "    ! ה-DNS עוד לא מצביע לשרת. זה השלב היחיד שנשאר, והוא אצלך:"
    echo "      Cloudflare > roikodev.com > DNS > Add record"
    echo "      Type: A | Name: trivia | IPv4: ${IP:-168.231.79.3} | Proxy status: DNS only (ענן אפור)"
    echo "=================================================================="
    echo " בוצע: המשחק רץ, ו-nginx מגיש אותו. לא שיניתי שום קובץ."
    echo " נשאר: להוסיף את רשומת ה-DNS, לחכות דקה, ולהדביק שוב את אותו בלוק (trivia02)."
    echo "=================================================================="
    return 0
  fi

  echo "--- 5/6 תעודת HTTPS (auto-revert אם nginx נשבר)"
  if grep -q "ssl_certificate" "$CONF"; then
    echo "    V כבר יש תעודה מוגדרת, לא נוגע"
  else
    command -v certbot >/dev/null || { echo "X certbot לא מותקן. האתר עובד ב-HTTP בלבד. לשלוח לי את הפלט."; return 1; }
    if certbot --nginx -d "$DOM" --non-interactive --redirect --keep-until-expiring; then
      echo "    V התעודה הותקנה"
    else
      echo "X certbot נכשל (השגיאה למעלה)."
      cp -a "$BK/nginx.conf" "$CONF"
      if nginx -t >/dev/null 2>&1; then systemctl reload nginx 2>/dev/null || nginx -s reload; echo "V קובץ ה-nginx חזר למצב שלפני. האתר נשאר ב-HTTP, שאר האתרים לא הושפעו."; else echo "X nginx -t נכשל גם אחרי ההחזרה. לשלוח לי את הפלט:"; nginx -t; fi
      return 1
    fi
  fi
  if ! nginx -t >/dev/null 2>&1; then
    echo "X nginx -t נכשל אחרי התעודה. מחזיר את הקובץ."
    cp -a "$BK/nginx.conf" "$CONF"
    nginx -t >/dev/null 2>&1 && { systemctl reload nginx 2>/dev/null || nginx -s reload; echo "V קובץ ה-nginx חזר למצב שלפני. שאר האתרים לא הושפעו."; }
    return 1
  fi

  echo "--- 6/6 אימות מבחוץ"
  ok() { echo "    V $1"; PASS=$((PASS+1)); }
  bad() { echo "    X $1"; BAD=1; }
  R() { curl -s --max-time 8 "$@"; }
  [ "$(R -o /dev/null -w '%{http_code}' "https://$DOM/api/health")" = 200 ] && ok "https://$DOM חי" || bad "https://$DOM לא עונה 200"
  R "https://$DOM/" | grep -q '<title>טריוויה - אונליין</title>' && ok "העמוד הראשי נטען" || bad "העמוד הראשי לא נטען"
  R "https://$DOM/questions.js?v=1" | grep -q "TRIVIA_BANK" && ok "מאגר השאלות מוגש" || bad "מאגר השאלות לא מוגש"
  R "https://$DOM/accessibility.html" | grep -q '<h1>הצהרת נגישות</h1>' && ok "הצהרת הנגישות מוגשת" || bad "הצהרת הנגישות לא מוגשת"
  [ "$(R -o /dev/null -w '%{http_code}' "http://$DOM/")" = 301 ] && ok "HTTP מפנה ל-HTTPS" || bad "HTTP לא מפנה ל-HTTPS"
  R -N --max-time 4 "https://$DOM/api/events?code=ZZZZ&token=x" | grep -q "event: gone" && ok "עדכונים חיים (SSE) עוברים דרך nginx" || bad "עדכונים חיים לא עוברים דרך nginx"
  [ "$(R -o /dev/null -w '%{http_code}' https://tod.roikodev.com/api/health)" = 200 ] && ok "אמת או חובה ממשיך לעבוד כרגיל" || bad "tod.roikodev.com לא ענה 200, לבדוק"
  echo "    עברו $PASS מתוך 7"
  echo "=================================================================="
  if [ -z "$BAD" ]; then
    echo " בוצע: טריוויה - אונליין באוויר: https://$DOM · גיבוי ב-$BK"
    echo " נשאר: לשלוח לי את הפלט, ולשחק משחק אחד בטלפון (לבד, ואז חדר עם עוד טלפון)."
  else
    echo " בוצע חלקית: יש בדיקה שנכשלה (מסומנת ב-X). גיבוי ב-$BK"
    echo " נשאר: לשלוח לי את הפלט."
  fi
  echo " רעיונות להמשך: עוד שאלות (יעד 500), צלילים, שאלות עם תמונה, אפליקציה לחנויות."
  echo "=================================================================="
}
trivia02
