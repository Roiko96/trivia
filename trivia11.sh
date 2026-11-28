# trivia11 · קישור לחדר נפתח באפליקציית האנדרואיד: מוסיף לשרת את טביעת מפתח החתימה של Google Play.
# כותב קובץ אחד: /srv/trivia/data/android-fingerprints.txt. בלי הפעלה מחדש (חדרים פעילים לא נופלים). לא נוגע ב-nginx, ב-tod או באפליקציות אחרות.
trivia11() {
  local DOM=trivia.roikodev.com NAME=trivia PORT=8788 ROOT=${TRIVIA_ROOT:-/srv/trivia} WAIT=${TRIVIA_WAIT:-75}
  local FP='0B:C5:DD:9A:40:B9:5E:A1:3B:F6:7B:6B:88:E5:5C:2A:E8:B1:76:A5:A6:45:6F:64:CF:34:2F:3D:74:31:EF:F0'
  local F="$ROOT/data/android-fingerprints.txt" TS BK OK=0 i BAD=0
  TS=$(date +%F-%H%M%S); BK=${TRIVIA_BK:-/root/backups}/trivia11-$TS
  ok() { echo "    V $1"; }; bad() { echo "    X $1"; BAD=$((BAD+1)); }

  echo "=================================================================="
  echo " trivia11 · טביעת מפתח החתימה של אנדרואיד (קישורים שנפתחים באפליקציה)"
  echo " מה: קובץ אחד בתיקיית הנתונים. למה: בלי זה אנדרואיד פותח קישור לחדר בדפדפן ולא באפליקציה."
  echo "=================================================================="
  for c in curl docker; do command -v "$c" >/dev/null || { echo "X חסר $c בשרת. לא שיניתי כלום."; return 1; }; done
  [ -d "$ROOT/data" ] || { echo "X התיקייה $ROOT/data לא קיימת. לא שיניתי כלום."; return 1; }
  echo "$FP" | grep -Eq '^([0-9A-F]{2}:){31}[0-9A-F]{2}$' || { echo "X הטביעה לא בפורמט תקין. לא שיניתי כלום."; return 1; }
  curl -fs --max-time 5 "http://127.0.0.1:$PORT/api/health" >/dev/null || { echo "X המשחק לא עונה בשרת. לא שיניתי כלום."; return 1; }
  echo "    לפני: $(curl -s --max-time 5 "http://127.0.0.1:$PORT/.well-known/assetlinks.json" | head -c 120)"

  echo "--- 1. גיבוי"
  mkdir -p "$BK" || { echo "X לא הצלחתי ליצור גיבוי. לא שיניתי כלום."; return 1; }
  if [ -f "$F" ]; then cp -a "$F" "$BK/android-fingerprints.txt" && ok "הקובץ הקודם נשמר ב-$BK"; else : > "$BK/was-missing"; ok "לא היה קובץ קודם (נרשם בגיבוי)"; fi

  trivia11_revert() {
    if [ -f "$BK/android-fingerprints.txt" ]; then cp -a "$BK/android-fingerprints.txt" "$F"; else rm -f "$F"; fi
    echo "    הקובץ הוחזר למצב הקודם. המשחק עצמו לא הופעל מחדש ולא הושפע."
  }

  echo "--- 2. כתיבת הקובץ"
  if [ -f "$F" ] && grep -qxF "$FP" "$F"; then ok "הטביעה כבר בקובץ"; else
    printf '%s\n' "$FP" >> "$F" || { echo "X הכתיבה נכשלה."; trivia11_revert; return 1; }
    ok "הטביעה נוספה"
  fi
  chown 1000:1000 "$F" 2>/dev/null; chmod 644 "$F"

  echo "--- 3. בדיקה שהשרת מגיש אותה (בלי הפעלה מחדש, עד $WAIT שניות)"
  for i in $(seq 1 $((WAIT/5+1))); do
    curl -s --max-time 5 "http://127.0.0.1:$PORT/.well-known/assetlinks.json" | grep -qF "$FP" && { OK=1; break; }; sleep 5
  done
  if [ "$OK" != 1 ]; then echo "X השרת לא מגיש את הטביעה. מחזיר לאחור."; trivia11_revert; return 1; fi
  ok "השרת מגיש את הטביעה"

  echo "--- 4. בדיקות מבחוץ"
  R() { curl -s --max-time 10 "$@"; }
  R "https://$DOM/.well-known/assetlinks.json" | grep -qF "$FP" && ok "assetlinks.json החי כולל את הטביעה" || bad "assetlinks.json החי עוד לא כולל את הטביעה (לנסות שוב בעוד דקה)"
  R "https://$DOM/.well-known/assetlinks.json" | grep -q '"package_name":"com.roikodev.trivia"' && ok "שם החבילה נכון: com.roikodev.trivia" || bad "שם החבילה חסר בקובץ החי"
  R -o /dev/null -w '%{content_type}' "https://$DOM/.well-known/assetlinks.json" | grep -q 'application/json' && ok "סוג התוכן application/json" || bad "סוג התוכן לא application/json"
  R "https://$DOM/api/health" | grep -q '"ok":true' && ok "המשחק חי: $(R "https://$DOM/api/health")" || bad "המשחק לא עונה מבחוץ"
  [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 https://tod.roikodev.com/api/health)" = 200 ] && ok "אמת או חובה ממשיך לעבוד כרגיל" || bad "tod.roikodev.com לא ענה 200 (הבלוק הזה לא נגע בו)"

  echo "=================================================================="
  [ "$BAD" = 0 ] && echo " trivia11 הצליח." || echo " trivia11 הסתיים עם $BAD הערות (למעלה, מסומנות X)."
  echo " מה השתפר: קישור לחדר (trivia.roikodev.com/ABCD) ייפתח באפליקציית האנדרואיד אחרי שהיא מותקנת מהחנות."
  echo " מה נשאר: להעלות את קובץ ה-AAB ב-Play Console ולשלוח לבדיקה · משחק אחד על שני טלפונים אמיתיים."
  echo " רעיון להמשך: חיבור Expo ל-Google Play, כדי שהגרסה הבאה תעלה לבד בלי העלאה ידנית."
  echo " חזרה אחורה: $([ -f "$BK/android-fingerprints.txt" ] && echo "cp -a $BK/android-fingerprints.txt $F" || echo "rm -f $F")"
  echo "=================================================================="
}; trivia11
