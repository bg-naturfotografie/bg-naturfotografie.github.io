/* ============================================================
   ZUSATZ-KNÖPFE im Admin-Bereich (unten links, über dem
   Übersetzungs-Hinweis)
   ============================================================
     🖼 Bilder-Übersicht       → admin/bilder.html (Plattformen, Stufe, Notizen)
     ＋ Neues Foto             → admin/bilder.html#neu (Tag + L/M/K automatisch)
     📋 Bestand & Nummern      → admin/uebersicht.html
     📖 3 ohne Geschichte      → admin/uebersicht.html#geschichten
     🎟 Gutscheine             → admin/gutscheine.html (Codes anlegen)
     ⬇ Downloads              → admin/downloads.html (Originale & Download-Codes;
                                zeigt, wie vielen Motiven das Original fehlt)

   Die Knöpfe erscheinen erst, wenn du mit GitHub angemeldet bist.

   Die Zahl „ohne Geschichte“ zählt Motive, die im Shop als Druck
   vorrätig sind (Lesezeichen, Postkarte, Klappkarte oder Poster mit
   Stückzahl über 0), aber noch keine Geschichte haben.
   Gelesen wird der Stand der Webseite (nach dem Speichern 1–2
   Minuten Verzögerung). Dieses Skript ändert nichts.
   ============================================================ */
(function () {
  'use strict';
  var ARTEN = ['lesezeichen', 'postkarte', 'klappkarte', 'poster'];

  var stil = document.createElement('style');
  stil.textContent =
    '#bg-zusatz{position:fixed;left:14px;bottom:58px;z-index:2147483000;display:flex;flex-direction:column;gap:6px;align-items:flex-start;' +
    'font:13px/1.4 system-ui,-apple-system,Segoe UI,sans-serif;}' +
    '#bg-zusatz a{display:inline-block;border-radius:999px;padding:7px 13px;box-shadow:0 2px 8px rgba(0,0,0,.25);' +
    'font-weight:600;text-decoration:none;background:#2f4a2a;color:#fff;}' +
    '#bg-zusatz a.warn{background:#C97C3D;}' +
    '#bg-zusatz a:hover{filter:brightness(1.1);}';
  document.head.appendChild(stil);

  var box = document.createElement('div');
  box.id = 'bg-zusatz';
  box.innerHTML = '<a href="bilder.html">🖼 Bilder-Übersicht</a>' +
    '<a href="bilder.html#neu">＋ Neues Foto (Codes automatisch)</a>' +
    '<a href="uebersicht.html#bestand">📋 Bestand &amp; Nummern</a>' +
    '<a href="gutscheine.html">🎟 Gutscheine</a>' +
    '<a href="downloads.html" class="downloads">⬇ Downloads</a>' +
    '<a href="uebersicht.html#geschichten" class="geschichten">📖 Geschichten prüfen …</a>';
  var link = box.querySelector('.geschichten');

  function zaehlen() {
    Promise.all(['motive', 'geschichten'].map(function (d) {
      return fetch('../daten/' + d + '.json', { cache: 'no-cache' }).then(function (r) { return r.json(); });
    })).then(function (r) {
      var mitText = {};
      (r[1].geschichten || []).forEach(function (g) {
        if (g && g.id && g.geschichte && String(g.geschichte.de || '').trim()) mitText[g.id] = true;
      });
      var n = (r[0].motive || []).filter(function (m) {
        if (m.versteckt === true || m.imShop === false || mitText[m.id]) return false;
        return ARTEN.some(function (a) { var o = m[a] || {}; return o.vorraetig === true && Number(o.bestand) > 0; });
      }).length;
      link.className = 'geschichten' + (n ? ' warn' : '');
      link.textContent = n ? '📖 ' + n + (n === 1 ? ' Shop-Foto' : ' Shop-Fotos') + ' ohne Geschichte' : '📖 Alle Shop-Fotos haben eine Geschichte';
    }).catch(function () { link.textContent = '📖 Fotos ohne Geschichte'; });
  }

  /* Wie vielen sichtbaren Motiven fehlt das Original im Downloadbereich? */
  var dlLink = box.querySelector('.downloads');
  function downloadsZaehlen() {
    var dienst = String(window.BG_DOWNLOAD_DIENST || '').replace(/\/$/, '');
    var token = null;
    try { var u = JSON.parse(localStorage.getItem('sveltia-cms.user') || 'null'); token = u && u.token; } catch (e) {}
    if (!dienst || !token) return;
    Promise.all([
      fetch('../daten/motive.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }),
      fetch(dienst + '/admin/status', { headers: { 'Authorization': 'token ' + token }, cache: 'no-store' }).then(function (r) { return r.json(); }),
    ]).then(function (r) {
      if (!r[1] || !r[1].ok) return;
      var da = {}; r[1].originale.forEach(function (o) { da[o.motiv] = true; });
      var n = (r[0].motive || []).filter(function (m) { return m.versteckt !== true && !da[m.id]; }).length;
      dlLink.className = 'downloads' + (n ? ' warn' : '');
      dlLink.textContent = n ? '⬇ Downloads · ' + n + (n === 1 ? ' Original fehlt' : ' Originale fehlen') : '⬇ Downloads · alle Originale da';
    }).catch(function () {});
  }

  /* Knöpfe erst nach der GitHub-Anmeldung zeigen (vorher verwirren sie
     nur). Sveltia legt die Anmeldung in localStorage „sveltia-cms.user“
     ab; wir schauen alle 2 Sekunden nach, ob sie da ist oder weg. */
  function angemeldet() {
    try {
      var u = JSON.parse(localStorage.getItem('sveltia-cms.user') || 'null');
      return !!(u && u.backendName === 'github' && u.token);
    } catch (e) { return false; }
  }
  var gestartet = false;
  function ersterStart() {
    gestartet = true;
    zaehlen();
    if (window.BG_DOWNLOAD_DIENST) downloadsZaehlen();
    else {
      var sk = document.createElement('script');
      sk.src = '../download-dienst.js';
      sk.onload = downloadsZaehlen;
      document.head.appendChild(sk);
    }
    setInterval(function () { if (angemeldet()) zaehlen(); }, 120000);
  }
  /* FREIGABE-LINK aus der Bestellmail: Wer beim Anklicken nicht
     angemeldet war, landet hier und geht nach der Anmeldung von
     selbst zurück zur Freigabe (gemerkt nur in diesem Tab, 15 Min.) */
  var hinweis = null;
  function freigabeOffen() {
    try {
      var f = JSON.parse(sessionStorage.getItem('bg-freigabe') || 'null');
      if (f && /^#freigabe=[A-Za-z0-9_-]+$/.test(f.hash) && Date.now() - f.zeit < 15 * 60000) return f.hash;
      if (f) sessionStorage.removeItem('bg-freigabe');
    } catch (e) {}
    return null;
  }
  function pruefen() {
    var an = angemeldet(), hash = freigabeOffen();
    if (hash && an) {
      sessionStorage.removeItem('bg-freigabe');
      location.replace('downloads.html' + hash);
      return;
    }
    if (hash && !hinweis) {
      hinweis = document.createElement('div');
      hinweis.textContent = 'Bitte mit GitHub anmelden. Danach geht es automatisch zur Download-Freigabe.';
      hinweis.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483000;background:#C97C3D;color:#fff;padding:12px 16px;text-align:center;font:600 15px/1.4 system-ui,sans-serif;';
      document.body.appendChild(hinweis);
    } else if (!hash && hinweis) { hinweis.remove(); hinweis = null; }
    if (an && !box.parentNode) {
      document.body.appendChild(box);
      if (!gestartet) ersterStart();
    } else if (!an && box.parentNode) {
      box.parentNode.removeChild(box);
    }
  }
  function start() {
    pruefen();
    setInterval(pruefen, 2000);
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
