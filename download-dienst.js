/* ============================================================
   ADRESSE DES DOWNLOAD-DIENSTES (Cloudflare Worker „bg-downloads“)
   ============================================================
   Wird von download.html und den Admin-Seiten benutzt.
   Ändert sich die Worker-Adresse, nur diese eine Zeile anpassen.
   Leer ('') = Downloadbereich ausgeschaltet.
   Anleitung: ANLEITUNG-DOWNLOADS.md
   ============================================================ */
window.BG_DOWNLOAD_DIENST = 'https://bg-downloads.benedict-gertz.workers.dev';

/* Bestellmail-Dienst: verschickt nach „Bezahlt“ die Mail mit den Codes
   (gleiche Adresse wie BESTELLMAIL_URL in produkte-bestellen.html) */
window.BG_BESTELLMAIL_DIENST = 'https://bestellmail.benedict-gertz.workers.dev/';
