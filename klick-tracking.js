/* ============================================================
   KLICK-ZÄHLUNG (Umami)
   ============================================================
   Zählt Klicks auf Links und Knöpfe, damit du in Umami unter
   "Ereignisse" (Events) siehst, was Besucher anklicken.
   Name eines Ereignisses: "Seite: Was", z. B.
     "Geschichte: Shop-Knopf"  oder  "Startseite: Menü Galerie".
   Dazu als Eigenschaften: Seite, Ziel (wohin der Link führt) und
   bei Geschichten das Motiv. Es werden keine persönlichen Daten
   erfasst, nur der Klick selbst (Umami ist cookielos).

   Feste Namen für wichtige Knöpfe stehen im HTML als
   data-klick="…". Alles andere bekommt automatisch einen Namen
   aus dem Bereich (Menü, Fußzeile) und dem Linktext.
   ============================================================ */
(function () {
  var datei = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '');
  var SEITEN = {
    index: 'Startseite', geschichte: 'Geschichte', geschichten: 'Geschichten',
    'produkte-bestellen': 'Shop', fotogalerie: 'Galerie', karte: 'Karte',
    vorstellung: 'Vorstellung', 'portfolio-laeden': 'Läden', 'portfolio-veranstalter': 'Veranstalter'
  };
  var seite = SEITEN[datei] || datei;
  if (/^galerie-/.test(datei)) seite = 'Galerie ' + datei.slice(8);

  function kurz(t) {
    t = String(t || '').replace(/\s+/g, ' ').replace(/[→←↗]|&rarr;|&larr;/g, '').trim();
    return t.length > 40 ? t.slice(0, 38) + '…' : t;
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('a, button, summary');
    if (!el || !window.umami || typeof umami.track !== 'function') return;
    var was = el.getAttribute('data-klick');
    if (!was) {
      var text = kurz(el.getAttribute('aria-label') || el.textContent ||
        (el.querySelector('img') && el.querySelector('img').alt));
      if (!text) return;
      var bereich = el.closest('nav, .nav, header') ? 'Menü '
        : el.closest('footer') ? 'Fußzeile ' : '';
      was = bereich + text;
    }
    var daten = { seite: seite };
    var href = el.getAttribute('href');
    if (href) daten.ziel = href.slice(0, 120);
    var id = new URLSearchParams(location.search).get('id');
    if (id) daten.motiv = id;
    try { umami.track(seite + ': ' + was, daten); } catch (err) {}
  }, true);
})();
