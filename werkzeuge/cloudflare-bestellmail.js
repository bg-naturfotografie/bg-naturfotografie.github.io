/* ============================================================
   BESTELLMAIL-DIENST für den Shop (Cloudflare Worker)
   ============================================================
   Was er macht:
     Nach „Zahlungspflichtig bestellen“ schickt der Shop die
     Bestellung hierher. Der Dienst
       1. prüft den unsichtbaren Spam-Schutz (Cloudflare Turnstile),
       2. schickt dem Kunden über Brevo eine Mail mit Bestellnummer,
          Positionen, Betrag und Zahlungsdaten, die AGB mit
          Widerrufsbelehrung hängen als PDF an,
       3. schickt dir eine unsichtbare Kopie (BCC),
       4. meldet dem Shop „verschickt“ oder „fehlgeschlagen“. Das
          steht dann in deiner Formspree-Bestellmail.
   Außerdem (seit Nov. 2026): Widerrufe von der Seite widerruf.html
   bekommen sofort eine Eingangsbestätigung (Pflicht nach § 356a BGB).
   Und (seit 28.12.2026): Nach deinem Klick auf „Bezahlt“ im Admin
   (admin/downloads.html) schickt er dem Kunden die Download-Codes.
   Das geht nur mit deiner GitHub-Anmeldung.
   Die Bestellung selbst geht wie bisher über Formspree an dich.
   Fällt dieser Dienst aus, geht also keine Bestellung verloren,
   nur die Kundenmail fehlt (und deine Bestellmail sagt dir das).

   EINSTELLUNGEN bei Cloudflare (Worker → Settings → Variables and Secrets):
     BREVO_API_KEY      API-Schlüssel von Brevo                 (Secret!)
     TURNSTILE_SECRET   Geheimer Schlüssel von Turnstile        (Secret!)
     IBAN               deine IBAN                              (Secret)
     KONTOINHABER       Name wie auf dem Konto                  (Text)
     BIC                optional                                (Text)
     PAYPAL_ME          dein PayPal.me-Name, ohne Link          (Text)
     ABSENDER           z. B. shop@bg-naturfotografie.de        (Text)
                        (Domain muss bei Brevo bestätigt sein)
     ANTWORT_AN         deine echte Mailadresse für Antworten   (Text)
     KOPIE_AN           wohin die BCC-Kopie geht                (Text)
     AGB_PDF            https://bg-naturfotografie.de/dokumente/agb-und-widerruf.pdf
     ERLAUBTE_SEITE     https://bg-naturfotografie.de           (Text)
     ADMIN_LOGIN        freiwillig, sonst „bg-naturfotografie“  (Text)

   Was der Dienst bewusst NICHT tut:
     - Er speichert nichts. Keine Datenbank, kein Protokoll mit
       Kundendaten (Brevo hat ein eigenes Versandprotokoll).
     - Er nimmt keine freien Texte des Kunden in die Mail (keine
       Anmerkung), damit niemand ihn als Spam-Schleuder nutzt.
   ============================================================ */

const MAX_GESAMT = 500;          // Bestellungen darüber: keine Automatik
const MAX_POSITIONEN = 40;

export default {
  /* WACHHALTEN: Brevo-Schlüssel verfallen nach 90 Tagen ohne Nutzung.
     Ein wöchentlicher Zeitplan (Cron Trigger, siehe Anleitung) ruft
     hier kurz die Kontoinfo ab, dann bleibt der Schlüssel aktiv.
     Braucht beim Schlüssel die Berechtigung „Konto: Lesen“. */
  async scheduled(event, env) {
    await fetch('https://api.brevo.com/v3/account', {
      headers: { 'api-key': env.BREVO_API_KEY || '', 'Accept': 'application/json' },
    }).catch(() => null);
  },

  async fetch(request, env) {
    const erlaubt = (env.ERLAUBTE_SEITE || 'https://bg-naturfotografie.de').replace(/\/$/, '');
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': erlaubt,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const antwort = (status, daten) => new Response(JSON.stringify(daten), {
      status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' },
    });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return antwort(405, { ok: false, grund: 'nur POST' });
    if (origin !== erlaubt && origin !== erlaubt.replace('https://', 'https://www.')) {
      return antwort(403, { ok: false, grund: 'falsche Seite' });
    }

    let d;
    try { d = await request.json(); } catch (e) { return antwort(400, { ok: false, grund: 'kein JSON' }); }

    /* ---------- DOWNLOAD-CODES (nur für dich, aus dem Admin) ---------- */
    if (d.typ === 'download') return downloadCodesSchicken(d, request, env, antwort);

    /* ---------- 1. Spam-Schutz ---------- */
    const pruefung = new FormData();
    pruefung.append('secret', env.TURNSTILE_SECRET || '');
    pruefung.append('response', String(d.turnstile || ''));
    pruefung.append('remoteip', request.headers.get('CF-Connecting-IP') || '');
    const ts = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: pruefung })
      .then(r => r.json()).catch(() => ({ success: false }));
    if (!ts.success) return antwort(403, { ok: false, grund: 'Spam-Schutz' });

    /* ---------- WIDERRUF (Seite widerruf.html, § 356a BGB) ----------
       Schickt dem Kunden sofort eine Eingangsbestätigung mit Inhalt,
       Datum und Uhrzeit, und dir eine Kopie (BCC). */
    if (d.typ === 'widerruf') return widerrufBestaetigen(d, env, antwort);

    /* ---------- 2. Eingaben prüfen und säubern ---------- */
    const sauber = (s, max) => String(s == null ? '' : s)
      .replace(/https?:\/\/\S+|www\.\S+/gi, '')   // keine Links
      .replace(/[<>]/g, '')                        // kein HTML
      .replace(/\s+/g, ' ').trim().slice(0, max);
    const email = String(d.email || '').trim().slice(0, 120);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return antwort(400, { ok: false, grund: 'E-Mail' });
    const name = sauber(d.name, 80) || 'Kundin/Kunde';
    const nr = String(d.nr || '');
    if (!/^BG-\d{4,6}$/.test(nr)) return antwort(400, { ok: false, grund: 'Bestellnummer' });
    const zahlweg = d.zahlweg === 'bar' ? 'bar' : 'ueberweisung';   // PayPal seit 19.11.2026 abgeschaltet
    const liefer = sauber(d.lieferart, 80) || 'Versand';
    const en = d.sprache === 'en';
    const sie = !en && d.anrede === 'sie';   // Kunde wählt Du oder Sie an der Kasse
    const nurDownload = liefer === 'Download';
    /* Gutschein (seit Dez. 2026): nur ein Hinweistext wie
       „MARKT26 · Marktpreise“. Die Preise in den Positionen sind
       schon die Gutschein-Preise. Fehlt das Feld, passiert nichts. */
    const gutschein = sauber(d.gutschein, 60);

    const positionen = (Array.isArray(d.positionen) ? d.positionen : []).slice(0, MAX_POSITIONEN).map(p => ({
      menge: Math.max(1, Math.min(99, parseInt(p.menge, 10) || 1)),
      text: sauber(p.text, 90),
      summe: Math.max(0, Math.min(MAX_GESAMT, Number(p.summe) || 0)),
    })).filter(p => p.text);
    if (!positionen.length) return antwort(400, { ok: false, grund: 'keine Positionen' });

    const versand = Math.max(0, Math.min(20, Number(d.versand) || 0));
    const ware = positionen.reduce((s, p) => s + p.summe, 0);
    const gesamt = Math.round((ware + versand) * 100) / 100;
    if (gesamt <= 0 || gesamt > MAX_GESAMT) return antwort(400, { ok: false, grund: 'Betrag' });

    /* ---------- 3. Mail zusammenbauen ---------- */
    /* T(Du-Text, englischer Text, Sie-Text). Ohne Sie-Text gilt der erste für beide. */
    const T = (du, eng, sieText) => (en ? eng : (sie && sieText ? sieText : du));
    const euro = n => n.toFixed(2).replace('.', ',') + ' €';
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const iban = String(env.IBAN || '').replace(/\s+/g, '').toUpperCase();
    const ibanSchoen = iban.replace(/(.{4})/g, '$1 ').trim();
    const paypalLink = env.PAYPAL_ME
      ? 'https://paypal.me/' + encodeURIComponent(env.PAYPAL_ME) + '/' + gesamt.toFixed(2) : '';   // ohne „EUR“: sonst zeigt die PayPal-App oft 0,00 €

    let zahlungText, zahlungHtml;
    if (zahlweg === 'bar') {
      zahlungText = T('Du zahlst bar bei der Übergabe. Ich melde mich in den nächsten Tagen persönlich mit einem Vorschlag für Ort und Zeit.',
        'You pay cash at the hand-over. I will get back to you personally in the next few days with a suggestion for place and time.',
        'Sie zahlen bar bei der Übergabe. Ich melde mich in den nächsten Tagen persönlich mit einem Vorschlag für Ort und Zeit.');
      zahlungHtml = '<p>' + esc(zahlungText) + '</p>';
    } else if (zahlweg === 'paypal' && paypalLink) {
      zahlungText = T('Bitte bezahle innerhalb von 7 Tagen per PayPal:', 'Please pay within 7 days via PayPal:') + '\n' + paypalLink +
        '\n' + T('Steht bei PayPal 0,00 €, trag bitte ' + euro(gesamt) + ' ein. Wichtig: Schreib die Bestellnummer ' + nr + ' in das Feld „Mitteilung“.', 'If PayPal shows 0.00, please enter ' + euro(gesamt) + '. Important: put the order number ' + nr + ' in the message field.');
      zahlungHtml = '<p>' + T('Bitte bezahle innerhalb von 7 Tagen per PayPal:', 'Please pay within 7 days via PayPal:') + '</p>' +
        '<p><a href="' + esc(paypalLink) + '" style="display:inline-block;background:#ffc439;color:#111;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">' +
        T('Mit PayPal bezahlen', 'Pay with PayPal') + ' · ' + euro(gesamt) + '</a></p>' +
        '<p>' + esc(T('Steht bei PayPal 0,00 €, trag bitte ' + euro(gesamt) + ' ein. Wichtig: Schreib die Bestellnummer ' + nr + ' in das Feld „Mitteilung“.', 'If PayPal shows 0.00, please enter ' + euro(gesamt) + '. Important: put the order number ' + nr + ' in the message field.')) + '</p>';
    } else {
      const zeilen = [
        [T('Empfänger', 'Recipient'), env.KONTOINHABER || ''],
        ['IBAN', ibanSchoen],
      ];
      if (env.BIC) zeilen.push(['BIC', env.BIC]);
      zeilen.push([T('Betrag', 'Amount'), euro(gesamt)], [T('Verwendungszweck', 'Reference'), nr]);
      zahlungText = T('Bitte überweise innerhalb von 7 Tagen:', 'Please transfer within 7 days:', 'Bitte überweisen Sie innerhalb von 7 Tagen:') + '\n' +
        zeilen.map(z => z[0] + ': ' + z[1]).join('\n');
      zahlungHtml = '<p>' + T('Bitte überweise innerhalb von 7 Tagen:', 'Please transfer within 7 days:', 'Bitte überweisen Sie innerhalb von 7 Tagen:') + '</p>' +
        '<table cellpadding="4" style="border-collapse:collapse">' +
        zeilen.map(z => '<tr><td style="color:#555">' + esc(z[0]) + '</td><td><strong>' + esc(z[1]) + '</strong></td></tr>').join('') +
        '</table>';
    }

    const posText = positionen.map(p => p.menge + ' × ' + p.text + ' — ' + euro(p.summe)).join('\n');
    const posHtml = positionen.map(p => '<tr><td>' + p.menge + ' ×</td><td>' + esc(p.text) +
      '</td><td style="text-align:right">' + euro(p.summe) + '</td></tr>').join('');

    const betreff = T('Deine Bestellung ' + nr + ' bei BG Naturfotografie', 'Your order ' + nr + ' from BG Naturfotografie', 'Ihre Bestellung ' + nr + ' bei BG Naturfotografie');
    const schluss = zahlweg === 'bar'
      ? T('Die Rechnung bekommst du bei der Übergabe.', 'You get the invoice at the hand-over.', 'Die Rechnung bekommen Sie bei der Übergabe.')
      : nurDownload
      ? T('Sobald ich den Zahlungseingang geprüft habe, bekommst du per E-Mail für jedes Bild einen Link mit Download-Code und die Rechnung.',
          'Once I have checked that the payment arrived, you get a link with a download code for each image and the invoice by e-mail.',
          'Sobald ich den Zahlungseingang geprüft habe, bekommen Sie per E-Mail für jedes Bild einen Link mit Download-Code und die Rechnung.')
      : T('Sobald das Geld da ist, bekommst du die Rechnung per E-Mail und deine Bestellung geht auf den Weg.',
          'As soon as the money arrives, you get the invoice by e-mail and your order is on its way.',
          'Sobald das Geld da ist, bekommen Sie die Rechnung per E-Mail und Ihre Bestellung geht auf den Weg.');

    const text =
      T('Hallo ', 'Hello ', 'Guten Tag ') + name + ',\n\n' +
      T('vielen Dank für deine Bestellung! Hier noch einmal alles zum Nachlesen.', 'thank you for your order! Here is everything again for your records.', 'vielen Dank für Ihre Bestellung! Hier noch einmal alles zum Nachlesen.') + '\n\n' +
      T('Bestellnummer: ', 'Order number: ') + nr + '\n' +
      T('Lieferung: ', 'Delivery: ') + liefer + '\n\n' +
      posText + '\n' +
      (gutschein ? T('Gutschein: ', 'Voucher: ') + gutschein + '\n' : '') +
      (versand ? T('Versand: ', 'Shipping: ') + euro(versand) + '\n' : '') +
      T('Gesamt: ', 'Total: ') + euro(gesamt) + '\n' +
      T('Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.', 'No VAT is charged under § 19 UStG (small business).') + '\n\n' +
      zahlungText + '\n\n' + schluss + '\n\n' +
      T('Im Anhang findest du meine AGB mit Widerrufsbelehrung und Muster-Widerrufsformular.',
        'Attached are my terms with the cancellation policy and model withdrawal form.',
        'Im Anhang finden Sie meine AGB mit Widerrufsbelehrung und Muster-Widerrufsformular.') + '\n' +
      T('Fragen oder Stornierung: einfach auf diese Mail antworten.', 'Questions or cancellation: just reply to this e-mail.') + '\n\n' +
      T('Herzliche Grüße aus Halstenbek', 'Warm regards from Halstenbek') + '\nBenedict Gertz · BG Naturfotografie\nhttps://bg-naturfotografie.de';

    const html =
      '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#222;max-width:560px">' +
      '<p>' + T('Hallo ', 'Hello ', 'Guten Tag ') + esc(name) + ',</p>' +
      '<p>' + T('vielen Dank für deine Bestellung! Hier noch einmal alles zum Nachlesen.', 'thank you for your order! Here is everything again for your records.', 'vielen Dank für Ihre Bestellung! Hier noch einmal alles zum Nachlesen.') + '</p>' +
      '<p><strong>' + T('Bestellnummer', 'Order number') + ': ' + nr + '</strong><br>' + T('Lieferung', 'Delivery') + ': ' + esc(liefer) + '</p>' +
      '<table cellpadding="4" style="border-collapse:collapse;width:100%">' + posHtml +
      (gutschein ? '<tr><td></td><td>' + T('Gutschein', 'Voucher') + ': ' + esc(gutschein) + '</td><td></td></tr>' : '') +
      (versand ? '<tr><td></td><td>' + T('Versand', 'Shipping') + '</td><td style="text-align:right">' + euro(versand) + '</td></tr>' : '') +
      '<tr><td></td><td><strong>' + T('Gesamt', 'Total') + '</strong></td><td style="text-align:right"><strong>' + euro(gesamt) + '</strong></td></tr></table>' +
      '<p style="font-size:13px;color:#555">' + T('Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.', 'No VAT is charged under § 19 UStG (small business).') + '</p>' +
      zahlungHtml + '<p>' + esc(schluss) + '</p>' +
      '<p style="font-size:13px;color:#555">' + T('Im Anhang findest du meine AGB mit Widerrufsbelehrung und Muster-Widerrufsformular. Fragen oder Stornierung: einfach auf diese Mail antworten.',
        'Attached are my terms with the cancellation policy and model withdrawal form. Questions or cancellation: just reply to this e-mail.',
        'Im Anhang finden Sie meine AGB mit Widerrufsbelehrung und Muster-Widerrufsformular. Fragen oder Stornierung: einfach auf diese Mail antworten.') + '</p>' +
      '<p>' + T('Herzliche Grüße aus Halstenbek', 'Warm regards from Halstenbek') + '<br>Benedict Gertz · BG Naturfotografie<br>' +
      '<a href="https://bg-naturfotografie.de">bg-naturfotografie.de</a></p></div>';

    const mail = {
      sender: { name: 'BG Naturfotografie', email: env.ABSENDER },
      to: [{ email, name }],
      replyTo: { email: env.ANTWORT_AN || env.ABSENDER, name: 'Benedict Gertz' },
      subject: betreff,
      textContent: text,
      htmlContent: html,
      tags: ['bestellung'],
    };
    if (env.KOPIE_AN) mail.bcc = [{ email: env.KOPIE_AN }];
    if (env.AGB_PDF) mail.attachment = [{ url: env.AGB_PDF, name: 'AGB-und-Widerruf-BG-Naturfotografie.pdf' }];

    /* ---------- 4. Verschicken über Brevo ---------- */
    const brevo = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY || '', 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(mail),
    }).catch(() => null);

    if (!brevo || !brevo.ok) {
      const fehler = brevo ? (await brevo.text()).slice(0, 200) : 'keine Verbindung';
      return antwort(502, { ok: false, grund: 'Brevo: ' + fehler });
    }
    const info = await brevo.json().catch(() => ({}));
    return antwort(200, { ok: true, id: info.messageId || '' });
  },
};

/* ============================================================
   WIDERRUF: Eingangsbestätigung
   Der Text sagt bewusst nur „eingegangen“, nicht „wirksam“.
   Er kommt ohne Du und Sie aus, weil die Widerrufsseite nicht
   weiß, was an der Kasse gewählt wurde.
   ============================================================ */
async function widerrufBestaetigen(d, env, antwort) {
  const sauber = (s, max) => String(s == null ? '' : s)
    .replace(/https?:\/\/\S+|www\.\S+/gi, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ').trim().slice(0, max);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const email = String(d.email || '').trim().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return antwort(400, { ok: false, grund: 'E-Mail' });
  const name = sauber(d.name, 80);
  const bestellung = sauber(d.bestellung, 80);
  const teil = sauber(d.teil, 300);
  if (!name || !bestellung) return antwort(400, { ok: false, grund: 'Angaben fehlen' });
  const en = d.sprache === 'en';
  const T = (de, eng) => (en ? eng : de);

  const zeit = new Date().toLocaleString('de-DE', {
    timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }) + ' Uhr';

  const zeilen = [
    [T('Eingang', 'Received'), zeit],
    ['Name', name],
    [T('Bestellung', 'Order'), bestellung],
    [T('Umfang', 'Scope'), teil ? T('nur: ', 'only: ') + teil : T('ganze Bestellung', 'whole order')],
    [T('Erklärung', 'Statement'), T('Hiermit widerrufe ich den oben genannten Vertrag.', 'I hereby withdraw from the contract named above.')],
  ];
  const weiter = T(
    'Eine Rücksendung ist nicht nötig, die Ware darf behalten werden. Ist der Widerruf wirksam, erstatte ich das Geld innerhalb von 14 Tagen auf demselben Weg, auf dem bezahlt wurde. Ich melde mich dazu noch persönlich.',
    'You do not need to send anything back, you may keep the goods. If the withdrawal is valid, you will get your money back within 14 days via the same payment method. I will also get in touch personally.');

  const text = T('Guten Tag ', 'Hello ') + name + ',\n\n' +
    T('hiermit bestätige ich den Eingang des Widerrufs:', 'this confirms receipt of your withdrawal:') + '\n\n' +
    zeilen.map(z => z[0] + ': ' + z[1]).join('\n') + '\n\n' + weiter + '\n\n' +
    T('Herzliche Grüße', 'Kind regards') + '\nBenedict Gertz · BG Naturfotografie\nhttps://bg-naturfotografie.de';
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#222;max-width:560px">' +
    '<p>' + T('Guten Tag ', 'Hello ') + esc(name) + ',</p>' +
    '<p>' + T('hiermit bestätige ich den Eingang des Widerrufs:', 'this confirms receipt of your withdrawal:') + '</p>' +
    '<table cellpadding="4" style="border-collapse:collapse">' +
    zeilen.map(z => '<tr><td style="color:#555;vertical-align:top">' + esc(z[0]) + '</td><td><strong>' + esc(z[1]) + '</strong></td></tr>').join('') +
    '</table><p>' + esc(weiter) + '</p>' +
    '<p>' + T('Herzliche Grüße', 'Kind regards') + '<br>Benedict Gertz · BG Naturfotografie<br><a href="https://bg-naturfotografie.de">bg-naturfotografie.de</a></p></div>';

  const mail = {
    sender: { name: 'BG Naturfotografie', email: env.ABSENDER },
    to: [{ email, name }],
    replyTo: { email: env.ANTWORT_AN || env.ABSENDER, name: 'Benedict Gertz' },
    subject: T('Eingangsbestätigung des Widerrufs (' + bestellung + ')', 'Confirmation of receipt of your withdrawal (' + bestellung + ')'),
    textContent: text,
    htmlContent: html,
    tags: ['widerruf'],
  };
  if (env.KOPIE_AN) mail.bcc = [{ email: env.KOPIE_AN }];

  const brevo = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY || '', 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(mail),
  }).catch(() => null);
  if (!brevo || !brevo.ok) {
    const fehler = brevo ? (await brevo.text()).slice(0, 200) : 'keine Verbindung';
    return antwort(502, { ok: false, grund: 'Brevo: ' + fehler });
  }
  return antwort(200, { ok: true, zeit });
}

/* ============================================================
   DOWNLOAD-CODES an den Kunden schicken
   Aufruf nur aus admin/downloads.html. Statt des Spam-Schutzes
   zählt hier deine GitHub-Anmeldung: Der Dienst fragt bei GitHub
   nach, wer du bist, und lässt nur ADMIN_LOGIN durch.
   Die Mail wiederholt die Zustimmung aus der Kasse, weil der Kunde
   sie auf Dauer nachlesen können muss (§ 312f Abs. 3 BGB).
   ============================================================ */
async function downloadCodesSchicken(d, request, env, antwort) {
  const token = (request.headers.get('Authorization') || '').replace(/^(token|Bearer)\s+/i, '').trim();
  if (!token || token.length > 400) return antwort(401, { ok: false, grund: 'anmeldung' });
  const wer = await fetch('https://api.github.com/user', {
    headers: { 'Authorization': 'token ' + token, 'User-Agent': 'bg-bestellmail-worker', 'Accept': 'application/vnd.github+json' },
  }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const login = String((wer && wer.login) || '').toLowerCase();
  const erlaubt = String(env.ADMIN_LOGIN || 'bg-naturfotografie').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  if (!login || !erlaubt.includes(login)) return antwort(401, { ok: false, grund: 'anmeldung' });

  /* Der Admin fragt vor dem Erzeugen der Codes, ob der Dienst bereit ist */
  if (d.nurPruefen) return antwort(200, { ok: true, bereit: true });

  const sauber = (s, max) => String(s == null ? '' : s).replace(/https?:\/\/\S+|www\.\S+/gi, '')
    .replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const email = String(d.email || '').trim().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return antwort(400, { ok: false, grund: 'E-Mail-Adresse ungültig' });
  const nr = String(d.nr || '');
  if (!/^BG-\d{4,6}$/.test(nr)) return antwort(400, { ok: false, grund: 'Bestellnummer ungültig' });
  if (d.zustimmung !== true) return antwort(400, { ok: false, grund: 'Zustimmung zum Widerrufsrecht fehlt' });
  const name = sauber(d.name, 80);
  const ablauf = new Date(d.gueltigBis);
  if (isNaN(ablauf)) return antwort(400, { ok: false, grund: 'Ablaufdatum fehlt' });
  const anzahl = Math.max(1, Math.min(10, parseInt(d.maxDownloads, 10) || 1));
  const bilder = (Array.isArray(d.bilder) ? d.bilder : []).slice(0, MAX_POSITIONEN)
    .map(b => ({ titel: sauber(b.titel, 120), code: String(b.code || '') }))
    .filter(b => b.titel && /^BG-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(b.code));
  if (!bilder.length || bilder.length !== (d.bilder || []).length) return antwort(400, { ok: false, grund: 'Codes unvollständig' });

  const seite = (env.ERLAUBTE_SEITE || 'https://bg-naturfotografie.de').replace(/\/$/, '') + '/download.html';
  const bis = ablauf.toLocaleString('de-DE', {
    timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }) + ' Uhr';
  const eins = bilder.length === 1;
  const en = d.anrede === 'en', sie = d.anrede === 'sie';
  /* T(Du-Text, Sie-Text, englischer Text) */
  const T = (du, sieText, eng) => (en ? eng : sie ? sieText : du);
  const anrede = T('Hallo', 'Guten Tag', 'Hello') + (name ? ' ' + name : '') + ',';
  const einleitung = T('vielen Dank, deine Zahlung', 'vielen Dank, Ihre Zahlung', 'thank you, your payment') +
    (en ? ' for order ' + nr + ' has arrived. ' : ' zur Bestellung ' + nr + ' ist angekommen. ') +
    (eins ? T('Hier ist dein Foto', 'Hier ist Ihr Foto', 'Here is your photo') : T('Hier sind deine Fotos', 'Hier sind Ihre Fotos', 'Here are your photos')) +
    (en ? ' in full resolution:' : ' in voller Auflösung:');
  const regeln = en
    ? (eins ? 'The code is' : 'Each code is') + ' valid until ' + bis.replace(' Uhr', ' (German time)') + ' and for ' + (anzahl === 1 ? 'one download' : anzahl + ' downloads') +
      '. It is best to save the ' + (eins ? 'file' : 'files') + ' on your computer straight away.'
    : (eins ? 'Der Code gilt' : 'Jeder Code gilt') + ' bis ' + bis + ' und für ' + (anzahl === 1 ? 'einen Download' : anzahl + ' Downloads') + '. ' +
      T('Speichere ', 'Speichern Sie ') + (eins ? 'die Datei' : 'die Dateien') + ' am besten gleich auf ' + T('deinem', 'Ihrem') + ' Rechner.';
  const hilfe = T('Falls ein Link nicht funktioniert, öffne bitte ' + seite + ' und gib dort den Code ein. Bei Fragen antworte einfach auf diese E-Mail.',
    'Falls ein Link nicht funktioniert, öffnen Sie bitte ' + seite + ' und geben Sie dort den Code ein. Bei Fragen antworten Sie einfach auf diese E-Mail.',
    'If a link does not work, please open ' + seite + ' and enter the code there. If you have any questions, just reply to this e-mail.');
  const rechnung = T('Die Rechnung bekommst du in einer eigenen E-Mail.', 'Die Rechnung bekommen Sie in einer eigenen E-Mail.', 'You will get the invoice in a separate e-mail.');
  const freude = en ? 'Enjoy your ' + (eins ? 'photo' : 'photos') + '!' : 'Viel Freude mit ' + (eins ? 'dem Bild' : 'den Bildern') + '!';
  const gruss = T('Herzliche Grüße', 'Mit freundlichen Grüßen', 'Kind regards');
  const nutzung = T(
    (eins ? 'Das Bild ist' : 'Die Bilder sind') + ' für deine private Nutzung: Du darfst ' + (eins ? 'es' : 'sie') + ' ausdrucken, aufhängen und als Hintergrundbild verwenden. Möchtest du ' + (eins ? 'es' : 'sie') + ' veröffentlichen oder geschäftlich nutzen, schreib mir bitte vorher.',
    (eins ? 'Das Bild ist' : 'Die Bilder sind') + ' für Ihre private Nutzung: Sie dürfen ' + (eins ? 'es' : 'sie') + ' ausdrucken, aufhängen und als Hintergrundbild verwenden. Möchten Sie ' + (eins ? 'es' : 'sie') + ' veröffentlichen oder geschäftlich nutzen, schreiben Sie mir bitte vorher.',
    (eins ? 'The image is' : 'The images are') + ' for your private use: you may print ' + (eins ? 'it, hang it' : 'them, hang them') + ' up and use ' + (eins ? 'it' : 'them') + ' as a wallpaper. If you would like to publish ' + (eins ? 'it or use it' : 'them or use them') + ' commercially, please write to me first.');
  const zustimmung = T(
    'Zu deinem Widerrufsrecht: Du hast bei der Bestellung ausdrücklich zugestimmt, dass ich mit der Bereitstellung der Downloads vor Ablauf der Widerrufsfrist beginne, und bestätigt, dass du dadurch dein Widerrufsrecht für die Downloads verlierst.',
    'Zu Ihrem Widerrufsrecht: Sie haben bei der Bestellung ausdrücklich zugestimmt, dass ich mit der Bereitstellung der Downloads vor Ablauf der Widerrufsfrist beginne, und bestätigt, dass Sie dadurch Ihr Widerrufsrecht für die Downloads verlieren.',
    'About your right of withdrawal: when ordering, you expressly agreed that I start providing the downloads before the withdrawal period ends, and confirmed that you thereby lose your right of withdrawal for the downloads.');

  const text = anrede + '\n\n' + einleitung + '\n\n' +
    bilder.map(b => b.titel + '\n' + seite + '#' + b.code + '\nCode: ' + b.code).join('\n\n') + '\n\n' +
    regeln + '\n\n' + nutzung + '\n\n' + hilfe + '\n\n' + rechnung + '\n\n' + freude +
    '\n\n' + gruss + '\n\nBenedict Gertz\nBG Naturfotografie\nbg-naturfotografie.de\n\n' + zustimmung;
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#222;max-width:560px">' +
    '<p>' + esc(anrede) + '</p><p>' + esc(einleitung) + '</p>' +
    bilder.map(b => '<div style="border:1px solid #ddd;border-radius:6px;padding:14px 16px;margin:0 0 12px"><strong>' + esc(b.titel) + '</strong><br>' +
      '<a href="' + esc(seite + '#' + b.code) + '" style="display:inline-block;background:#b86a2e;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold;margin:10px 0 8px">' + (en ? 'Go to download' : 'Zum Download') + '</a><br>' +
      '<span style="font-size:13px;color:#555">Code: ' + esc(b.code) + '</span></div>').join('') +
    '<p>' + esc(regeln) + '</p><p>' + esc(nutzung) + '</p><p>' + esc(hilfe) + '</p><p>' + rechnung + '</p><p>' + freude + '</p>' +
    '<p>' + gruss + '</p><p>Benedict Gertz<br>BG Naturfotografie<br><a href="https://bg-naturfotografie.de">bg-naturfotografie.de</a></p>' +
    '<p style="font-size:13px;color:#555">' + esc(zustimmung) + '</p></div>';

  const mail = {
    sender: { name: 'BG Naturfotografie', email: env.ABSENDER },
    to: [name ? { email, name } : { email }],
    replyTo: { email: env.ANTWORT_AN || env.ABSENDER, name: 'Benedict Gertz' },
    subject: en ? 'Your ' + (eins ? 'photo' : 'photos') + ' to download (order ' + nr + ')'
      : (eins ? T('Dein Foto', 'Ihr Foto') : T('Deine Fotos', 'Ihre Fotos')) + ' zum Herunterladen (Bestellung ' + nr + ')',
    textContent: text,
    htmlContent: html,
    tags: ['download'],
  };
  if (env.KOPIE_AN) mail.bcc = [{ email: env.KOPIE_AN }];

  const brevo = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY || '', 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify(mail),
  }).catch(() => null);
  if (!brevo || !brevo.ok) {
    const fehler = brevo ? (await brevo.text()).slice(0, 200) : 'keine Verbindung';
    return antwort(502, { ok: false, grund: 'Brevo: ' + fehler });
  }
  return antwort(200, { ok: true });
}
