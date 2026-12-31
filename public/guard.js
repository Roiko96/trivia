// הגנה על התוכן: בלי קליק ימני, סימון, העתקה, הדבקה, הדפסה וכלי מפתחים. בצילום מסך מהמחשב הדף נהיה לבן.
// זו הרתעה ולא כספת: דפדפן לא יכול לחסום לגמרי מי שמתעקש, וצילום מסך בטלפון לא מדווח לאתר בכלל.
(function () {
  'use strict';
  var d = document, root = d.documentElement, HIDE = 'g-hide';
  var why = {}; // סיבות פעילות להסתרה: print, hidden, shot, tools
  function set(k, on) {
    if (on) why[k] = 1; else delete why[k];
    root.classList.toggle(HIDE, Object.keys(why).length > 0);
  }
  function stop(e) { e.preventDefault(); e.stopImmediatePropagation(); }
  function field(t) { return !!(t && t.closest && t.closest('input, textarea')); }

  // ---------- עכבר, מגע, סימון, העתקה והדבקה ----------
  d.addEventListener('contextmenu', stop, true);
  d.addEventListener('dragstart', stop, true);
  d.addEventListener('drop', stop, true);
  d.addEventListener('selectstart', function (e) {
    var t = e.target; if (t && t.nodeType === 3) t = t.parentElement;
    if (!field(t)) stop(e);
  }, true);
  // כפתורי "העתקת קישור" של המשחק עצמו ממשיכים לעבוד: הם מעתיקים משדה זמני שנוסף ישר ל-body
  function own(t) { return !!t && t.tagName === 'TEXTAREA' && t.parentNode === d.body; }
  ['copy', 'cut', 'paste'].forEach(function (n) {
    d.addEventListener(n, function (e) { if (!own(e.target)) stop(e); }, true);
  });

  // ---------- צילום מסך במחשב ----------
  var shotTimer = 0;
  function shot(ms) {
    set('shot', true); clearTimeout(shotTimer);
    shotTimer = setTimeout(function () { set('shot', false); }, ms);
  }
  function endShot() { if (why.shot) { clearTimeout(shotTimer); set('shot', false); } }
  d.addEventListener('pointerdown', endShot, true);

  // ---------- מקלדת (לפי המקש הפיזי, כדי שיעבוד גם כשהמקלדת בעברית) ----------
  function blocked(e) {
    var c = e.code || '', mod = e.ctrlKey || e.metaKey;
    if (c === 'F12' || e.key === 'F12') return true;
    if (!mod) return false;
    if ((e.shiftKey || e.altKey) && /^Key[IJCKEMU]$/.test(c)) return true; // כלי מפתחים
    if (/^Key[USP]$/.test(c)) return true; // קוד מקור, שמירה, הדפסה
    if (e.altKey || e.shiftKey) return false;
    if (/^Key[CXV]$/.test(c)) return true;
    return c === 'KeyA' && !field(e.target);
  }
  window.addEventListener('keydown', function (e) {
    if (e.key === 'PrintScreen' || e.code === 'PrintScreen') { shot(2500); return; }
    if (e.metaKey && e.shiftKey) { shot(8000); } // Win+Shift+S, ובמק Cmd+Shift+3/4/5
    else if (e.key !== 'Meta' && e.key !== 'Shift') endShot();
    if (blocked(e)) stop(e);
  }, true);
  window.addEventListener('keyup', function (e) {
    if (e.key !== 'PrintScreen' && e.code !== 'PrintScreen') return;
    shot(2500);
    // הצילום כבר בלוח: מחליפים אותו בטקסט ריק
    try { navigator.clipboard.writeText(' ').catch(function () {}); } catch (x) { /* אין הרשאה */ }
  }, true);

  // ---------- הדפסה ומעבר בין אפליקציות ----------
  window.addEventListener('beforeprint', function () { set('print', true); });
  window.addEventListener('afterprint', function () { set('print', false); });
  function vis() { set('hidden', d.visibilityState === 'hidden'); }
  d.addEventListener('visibilitychange', vis);
  window.addEventListener('pageshow', vis);

  // ---------- כלי מפתחים פתוחים: הקוד נעצר והדף לבן ----------
  // רק במחשב עם עכבר. השורה debugger לא עושה כלום כשהכלים סגורים.
  var fine = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  if (fine && !/bot|crawl|lighthouse|pagespeed/i.test(navigator.userAgent)) {
    setInterval(function () {
      if (d.visibilityState === 'hidden') return;
      var t = performance.now();
      debugger; // eslint-disable-line no-debugger
      set('tools', performance.now() - t > 120);
    }, 1000);
  }
})();
