/* Galerie-Blöcke für fotogalerie.html (früher auf der Startseite).
   Wird nach daten.js geladen. */
/* ============================================================
   GALERIE-BLÖCKE AUS daten/motive.json
   ============================================================
   Pro Serie ein Block: links das hohe Bild, rechts zwei
   Querformate — genau das bisherige Layout. Welche drei Motive
   das sind, steht im Admin-Bereich unter "Serien" →
   "Bilder auf der Startseite" (erstes = großes Bild links).
   Die Sprungmarken (#teichleben, #gartenleben …) bleiben gleich,
   damit alte Links und QR-Codes weiter funktionieren. */
BG.bereit(function () {
  var ziel = document.getElementById('galerie-bloecke');
  if (!ziel || typeof SERIEN === 'undefined' || !SERIEN.length) return;
  var esc = BG.escapeHtml;

  function motivMitId(id) {
    return GALERIE_BILDER.filter(function (b) { return b.id === id; })[0];
  }

  /* Handy: kleine Fassung (bilder/klein/), PC: großes Foto. Fehlt die
     kleine Fassung noch (kurz nach einem Upload), fällt die <source>
     weg und das große Foto wird geladen. */
  var erstes = true;
  function bildHtml(b, gross) {
    var sofort = gross && erstes;
    if (gross) erstes = false;
    return '<picture><source media="(max-width:700px)" srcset="' + esc(encodeURI(decodeURI(BG.klein(b.bild)))) + '">' +
      '<img' + (sofort ? '' : ' loading="lazy"') + ' src="' + esc(b.bild) + '" alt="' + esc(b.alt) + '"' +
      ' onerror="this.onerror=null;var q=this.parentNode.querySelector(\'source\');if(q)q.remove();"></picture>';
  }

  // Kurze Sprungleiste oben
  var html = '<div class="cat-nav">' + SERIEN.map(function (s) {
    return '<a href="#' + esc(s.id.toLowerCase()) + '">→ ' + esc(s.name) + '</a>';
  }).join('') + '</div>';

  SERIEN.forEach(function (s) {
    // Die gewählten Motive; fehlt eine Auswahl, die ersten drei der Serie
    var bilder = (s.startseite || []).map(motivMitId).filter(Boolean);
    if (bilder.length < 3) {
      GALERIE_BILDER.forEach(function (b) {
        if (bilder.length < 3 && b.kategorie === s.id && bilder.indexOf(b) === -1) bilder.push(b);
      });
    }
    if (!bilder.length) return; // leere Serie gar nicht zeigen

    html += '<div class="cat-block" id="' + esc(s.id.toLowerCase()) + '">' +
      '<h3>' + esc(s.titelStartseite) + '</h3>' +
      (s.kurz ? '<p class="cat-desc">' + esc(s.kurz) + '</p>' : '') +
      '<div class="grid">' +
      bilder.slice(0, 3).map(function (b, i) {
        return '<div class="card ' + (i === 0 ? 'hero' : 'side') + '">' +
          bildHtml(b, i === 0) +
          '<span class="tag">' + b.beschriftung + '</span></div>';
      }).join('') +
      '</div>' +
      (s.seite ? '<div class="cat-more"><a class="btn btn-outline" href="' + esc(s.seite) + '">' +
        BG.t('Mehr entdecken', 'Discover more') + '</a></div>' : '') +
      '</div>';
  });
  ziel.innerHTML = html;

  /* Kam jemand mit einer Sprungmarke (#waldleben) an, stand der
     Block beim Laden noch nicht da — jetzt nachträglich hinspringen. */
  if (location.hash && ziel.querySelector(location.hash.replace(/[^#\w-]/g, ''))) {
    document.querySelector(location.hash.replace(/[^#\w-]/g, '')).scrollIntoView();
  }
});

