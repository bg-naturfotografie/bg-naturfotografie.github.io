/* ============ GESCHICHTEN-ÜBERSICHT AUFBAUEN ============
   Bild, Titel, Kategorie etc. kommen aus GALERIE_BILDER
   (daten/motive.json). Die Geschichte-TEXTE kommen aus der Google-
   Tabelle über das gemeinsame Modul geschichten-tabelle.js — dieselbe
   Tabelle, die auch geschichte.html befüllt. Ein Motiv taucht hier
   auf, sobald es in der Tabelle eine Zeile mit Text hat. Kein
   Eintrag mehr in daten/motive.json nötig — einfach in der Tabelle
   schreiben, hier erscheint es automatisch. */
/* Läuft erst, wenn daten.js alles geladen hat (BG.bereit) */
BG.bereit(function () {
  var container = document.getElementById('geschichten-liste');
  if (!container || typeof GALERIE_BILDER === 'undefined') return;

  // Reihenfolge und Namen der Serien aus daten/motive.json
  var SERIEN_LISTE = (window.SERIEN || []);

  function escapeAttr(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function stripHtml(str) {
    var div = document.createElement('div');
    div.innerHTML = str || '';
    return div.textContent || div.innerText || '';
  }

  function teaser(text, maxLen) {
    var t = text.trim();
    if (t.length <= maxLen) return t;
    var cut = t.slice(0, maxLen);
    var lastSpace = cut.lastIndexOf(' ');
    return cut.slice(0, lastSpace > 0 ? lastSpace : maxLen) + ' …';
  }

  function zeigeLeer() {
    container.innerHTML = '<p class="empty-note">' + BG.t('Noch keine Geschichten hinterlegt — schau bald wieder vorbei.', 'No stories yet — check back soon.') + '</p>';
  }

  function render(geschichtenMap) {
    // Fallback: falls für ein Motiv (noch) nichts in der Tabelle steht,
    // aber daten/motive.json noch einen alten geschichte-Text hat, wird
    // der übergangsweise mitgenommen.
    var motive = GALERIE_BILDER
      .map(function (b) {
        var ausTabelle = geschichtenMap[b.id];
        var text = ((ausTabelle && ausTabelle.geschichte) || b.geschichte || '').trim();
        return { motiv: b, text: text };
      })
      .filter(function (e) { return e.text !== ''; });

    if (!motive.length) { zeigeLeer(); return; }

    var html = '';
    var gruppen = [];

    SERIEN_LISTE.forEach(function (serie) {
      var gruppe = motive.filter(function (e) { return e.motiv.kategorie === serie.id; });
      if (!gruppe.length) return;

      gruppen.push(serie);
      html += '<div class="geschichten-gruppe" data-serie="' + escapeAttr(serie.id) + '">';
      html += '<h2>' + escapeAttr(serie.name) + '</h2>';
      html += '<div class="geschichten-grid">';

      gruppe.forEach(function (e) {
        var b = e.motiv;
        var titel = stripHtml(b.beschriftung) || b.id;
        var text = teaser(e.text, 130);
        html += '<a class="geschichten-card" data-klick="Geschichte öffnen" href="geschichte.html?id=' + escapeAttr(b.id) + '">' +
          '<img src="' + escapeAttr(BG.klein(b.bild)) + '"' + BG.bildFallback(b.bild) + ' alt="' + escapeAttr(b.alt) + '" loading="lazy">' +
          '<div class="geschichten-card-body">' +
          '<h3>' + b.beschriftung + '</h3>' +
          '<p>' + escapeAttr(text) + '</p>' +
          '<span class="geschichten-card-link">' + BG.t('Geschichte lesen', 'Read the story') + ' &rarr;</span>' +
          '</div></a>';
      });

      html += '</div></div>';
    });

    container.innerHTML = filterHtml(gruppen) + html;
    filterStarten(gruppen);
  }

  /* AUSWAHL NACH SERIE: Knöpfe über der Liste. Die Wahl steht in der
     Adresse (#waldleben), damit "Zurück" aus einer Geschichte wieder
     bei derselben Serie landet. */
  function filterHtml(gruppen) {
    if (gruppen.length < 2) return '';
    return '<div class="geschichten-filter" role="group" aria-label="' + BG.t('Nach Serie auswählen', 'Filter by series') + '">' +
      '<button type="button" data-serie="" aria-pressed="true">' + BG.t('Alle', 'All') + '</button>' +
      gruppen.map(function (s) {
        return '<button type="button" data-serie="' + escapeAttr(s.id) + '" aria-pressed="false">' + escapeAttr(s.name) + '</button>';
      }).join('') + '</div>';
  }

  function filterStarten(gruppen) {
    var knoepfe = container.querySelectorAll('.geschichten-filter button');
    if (!knoepfe.length) return;
    function waehle(id) {
      knoepfe.forEach(function (k) { k.setAttribute('aria-pressed', String(k.dataset.serie === id)); });
      container.querySelectorAll('.geschichten-gruppe').forEach(function (g) {
        g.hidden = id !== '' && g.dataset.serie !== id;
      });
    }
    knoepfe.forEach(function (k) {
      k.addEventListener('click', function () {
        waehle(k.dataset.serie);
        history.replaceState(null, '', k.dataset.serie ? '#' + k.dataset.serie.toLowerCase() : location.pathname + location.search);
      });
    });
    function ausAdresse() {
      var h = location.hash.slice(1).toLowerCase();
      var treffer = gruppen.filter(function (s) { return s.id.toLowerCase() === h; })[0];
      waehle(treffer ? treffer.id : '');
    }
    window.addEventListener('hashchange', ausAdresse);
    ausAdresse();
  }

  if (!window.GeschichtenTabelle) {
    // Modul fehlt (z.B. Script-Tag vergessen) — nur Fallback aus daten/motive.json nutzen.
    render({});
    return;
  }

  window.GeschichtenTabelle.holeAlleGeschichten().then(render);
}); // Ende BG.bereit
