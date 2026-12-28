/* ============================================================
   DOWNLOAD-DIENST für Originale in voller Auflösung
   (Cloudflare Worker „bg-downloads“)
   ============================================================
   Was er macht:
     - Kunden geben auf bg-naturfotografie.de/download.html einen
       Code ein und laden damit EIN Bild in voller Auflösung.
     - Ein Code gilt für ein Motiv, eine bestimmte Zahl Tage und
       eine bestimmte Zahl Downloads (im Admin wählbar).
     - Im Admin (admin/downloads.html) lädst du Originale hoch,
       erzeugst Codes und siehst, welchen Motiven noch das
       Original fehlt.

   WO LIEGEN DIE ORIGINALE?
     In deinem PRIVATEN GitHub-Repository „bg-originale“, dort als
     Dateien einer Veröffentlichung („Release“) namens „originale“.
     Nur du siehst dieses Repository. GitHub erlaubt dort Dateien bis
     2 GB, ohne Grenze für die Gesamtgröße. Der Worker begrenzt
     Uploads trotzdem auf 95 MB pro Datei (Grenze des Gratis-Tarifs).
     Die Codes stehen dort in codes.json, aber nur als Prüfwert
     (SHA-256), nie im Klartext.

   SICHERHEIT
     - Ohne gültigen Code kommt niemand an eine Datei. Der Kunde
       sieht nie eine GitHub-Adresse: Der Worker holt die Datei und
       reicht sie durch.
     - Codes: 12 Zeichen aus 32 Zeichen (= 60 Bit). Raten ist
       aussichtslos.
     - Admin-Funktionen nur mit deiner GitHub-Anmeldung aus dem
       Admin-Bereich. Der Worker fragt bei GitHub nach, wer
       angemeldet ist, und lässt nur ADMIN_LOGIN herein.
     - Der Schlüssel GITHUB_TOKEN darf NUR das Repository
       „bg-originale“ lesen/schreiben, sonst nichts.

   KOSTEN: 0 €, KEIN Zahlungsmittel nötig
     - Cloudflare Workers Free: über 100.000 Aufrufe am Tag werden
       abgewiesen, nicht berechnet.
     - GitHub: private Repositories und Releases sind kostenlos.

   EINSTELLUNGEN bei Cloudflare (Worker → Settings → Variables and Secrets):
     GITHUB_TOKEN    Fine-grained Token, nur „bg-originale“,
                     Contents: Read and write             (Secret!)
     ORIGINALE_REPO  bg-naturfotografie/bg-originale       (Text)
     ADMIN_LOGIN     bg-naturfotografie                    (Text)
     ERLAUBTE_SEITE  https://bg-naturfotografie.de         (Text)

   SPÄTER (Schritt 2, automatische Freigabe nach Zahlung):
     codeAnlegen() ist absichtlich eine eigene Funktion. Ein
     Zahlungsdienst kann später über einen zusätzlichen, geheimen
     Weg genau diese Funktion aufrufen.
   ============================================================ */

const ZEICHEN = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // ohne 0/O, 1/I
const MAX_DATEI = 95 * 1024 * 1024;                 // Worker Free: 100 MB pro Anfrage
const TYPEN = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/tiff': 'tif' };
const RELEASE_TAG = 'originale';
const anmeldungen = new Map();                      // kurzer Zwischenspeicher für Admin-Prüfung

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const herkunft = request.headers.get('Origin') || '';
    const erlaubt = (env.ERLAUBTE_SEITE || 'https://bg-naturfotografie.de').replace(/\/$/, '');
    const cors = {
      'Access-Control-Allow-Origin': herkunft === erlaubt ? erlaubt : 'null',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Dateiname',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!env.GITHUB_TOKEN || !env.ORIGINALE_REPO) return json({ ok: false, grund: 'Dienst noch nicht fertig eingerichtet (GITHUB_TOKEN oder ORIGINALE_REPO fehlt).' }, 500, cors);
    const gh = github(env);

    try {
      const pfad = url.pathname.replace(/\/+$/, '') || '/';

      /* ---------- Für Kunden ---------- */
      if (pfad === '/pruefen' && request.method === 'POST') {
        const daten = await request.json().catch(() => ({}));
        const g = await codePruefen(gh, daten.code);
        if (!g.ok) return json({ ok: false, grund: g.grund }, 200, cors);
        const c = g.eintrag;
        return json({
          ok: true, titel: c.titel, motiv: c.motiv, vorschau: c.vorschau || '',
          gueltigBis: c.ablauf, uebrig: c.maxDownloads - c.downloads,
          groesse: g.datei.size, dateiname: dateiname(c, g.datei),
        }, 200, cors);
      }
      if (pfad === '/laden' && request.method === 'POST') {
        // Formular-Absendung: Der Code steht nicht in der Adresse.
        const form = await request.formData().catch(() => null);
        const g = await codePruefen(gh, form ? form.get('code') : '');
        if (!g.ok) return fehlerSeite(g.grund, erlaubt);
        // Zählen, bevor die Datei fließt.
        await codesAendern(gh, (codes) => {
          const c = codes[g.schluessel];
          if (!c) return false;
          c.downloads += 1;
          c.verlauf = (c.verlauf || []).concat([new Date().toISOString()]).slice(-20);
          return true;
        });
        const antwort = await dateiHolen(gh, g.datei);
        if (!antwort) return fehlerSeite('Die Datei ist gerade nicht erreichbar. Bitte versuch es in ein paar Minuten nochmal.', erlaubt);
        return new Response(antwort.body, {
          headers: {
            'Content-Type': g.datei.content_type || 'application/octet-stream',
            'Content-Length': String(g.datei.size),
            'Content-Disposition': 'attachment; filename="' + dateiname(g.eintrag, g.datei) + '"',
            'Cache-Control': 'private, no-store',
            'X-Robots-Tag': 'noindex',
          },
        });
      }

      /* ---------- Für den Admin ---------- */
      if (pfad.startsWith('/admin/')) {
        const wer = await adminPruefen(request, env);
        if (!wer) return json({ ok: false, grund: 'anmeldung' }, 401, cors);

        if (pfad === '/admin/status' && request.method === 'GET') {
          const rel = await release(gh, true);
          const { codes } = await codesLesen(gh);
          const jetzt = Date.now();
          return json({
            ok: true, wer,
            originale: rel.assets.map((a) => ({
              motiv: a.name.replace(/\.[a-z]+$/, ''), groesse: a.size, hochgeladen: a.updated_at, typ: a.content_type,
            })),
            codes: Object.keys(codes).map((id) => {
              const c = codes[id];
              return {
                id, motiv: c.motiv, titel: c.titel, notiz: c.notiz, ende: c.ende, erstellt: c.erstellt,
                ablauf: c.ablauf, downloads: c.downloads, maxDownloads: c.maxDownloads,
                gesperrt: !!c.gesperrt, abgelaufen: jetzt > Date.parse(c.ablauf), verlauf: c.verlauf || [],
              };
            }).sort((a, b) => b.erstellt.localeCompare(a.erstellt)),
          }, 200, cors);
        }

        const orig = pfad.match(/^\/admin\/original\/([a-z0-9-]{1,60})$/);
        if (orig && request.method === 'PUT') {
          const typ = (request.headers.get('Content-Type') || '').split(';')[0].trim();
          if (!TYPEN[typ]) return json({ ok: false, grund: 'Nur JPG, PNG oder TIFF.' }, 400, cors);
          const laenge = Number(request.headers.get('Content-Length') || 0);
          if (!laenge || !request.body) return json({ ok: false, grund: 'Leere Datei.' }, 400, cors);
          if (laenge > MAX_DATEI) return json({ ok: false, grund: 'Datei zu groß (höchstens 95 MB).' }, 413, cors);
          const rel = await release(gh, true);
          // altes Original zu diesem Motiv ersetzen
          for (const a of rel.assets.filter((a) => a.name.replace(/\.[a-z]+$/, '') === orig[1])) {
            await gh('/releases/assets/' + a.id, { method: 'DELETE' });
          }
          const name = orig[1] + '.' + TYPEN[typ];
          const { readable, writable } = new FixedLengthStream(laenge);
          request.body.pipeTo(writable);
          const hoch = await fetch(rel.upload_url.replace(/\{.*\}$/, '') + '?name=' + encodeURIComponent(name), {
            method: 'POST',
            headers: kopfzeilen(env, { 'Content-Type': typ, 'Content-Length': String(laenge) }),
            body: readable,
          });
          if (!hoch.ok) return json({ ok: false, grund: 'GitHub hat den Upload abgelehnt (' + hoch.status + ').' }, 502, cors);
          return json({ ok: true }, 200, cors);
        }
        if (orig && request.method === 'DELETE') {
          const rel = await release(gh, true);
          for (const a of rel.assets.filter((a) => a.name.replace(/\.[a-z]+$/, '') === orig[1])) {
            await gh('/releases/assets/' + a.id, { method: 'DELETE' });
          }
          return json({ ok: true }, 200, cors);
        }

        if (pfad === '/admin/code' && request.method === 'POST') {
          const d = await request.json().catch(() => ({}));
          const erg = await codeAnlegen(gh, d);
          return json(erg, erg.ok ? 200 : 400, cors);
        }
        if (pfad === '/admin/sperren' && request.method === 'POST') {
          const d = await request.json().catch(() => ({}));
          const id = String(d.id || '');
          let gefunden = false;
          await codesAendern(gh, (codes) => {
            if (!/^[a-f0-9]{64}$/.test(id) || !codes[id]) return false;
            codes[id].gesperrt = d.gesperrt !== false;
            gefunden = true;
            return true;
          });
          return json(gefunden ? { ok: true } : { ok: false, grund: 'Unbekannter Code.' }, gefunden ? 200 : 404, cors);
        }
      }

      if (pfad === '/') return new Response('BG Naturfotografie · Download-Dienst', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      return json({ ok: false, grund: 'Nicht gefunden.' }, 404, cors);
    } catch (e) {
      return json({ ok: false, grund: 'Interner Fehler: ' + String(e && e.message || e).slice(0, 200) }, 500, cors);
    }
  },
};

/* ---------- Codes ---------- */

async function codeAnlegen(gh, d) {
  const motiv = String(d.motiv || '');
  if (!/^[a-z0-9-]{1,60}$/.test(motiv)) return { ok: false, grund: 'Kein Motiv gewählt.' };
  const rel = await release(gh, false);
  if (!rel || !originalZu(rel, motiv)) return { ok: false, grund: 'Für dieses Motiv ist noch kein Original hochgeladen.' };
  const tage = Math.min(Math.max(parseInt(d.tage, 10) || 10, 1), 60);
  const maxDownloads = Math.min(Math.max(parseInt(d.downloads, 10) || 3, 1), 10);
  const roh = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => ZEICHEN[b & 31]).join('');
  const code = 'BG-' + roh.slice(0, 4) + '-' + roh.slice(4, 8) + '-' + roh.slice(8, 12);
  const jetzt = new Date();
  const eintrag = {
    motiv, titel: String(d.titel || motiv).slice(0, 120), vorschau: String(d.vorschau || '').slice(0, 200),
    notiz: String(d.notiz || '').slice(0, 200), ende: roh.slice(8, 12),
    erstellt: jetzt.toISOString(), ablauf: new Date(jetzt.getTime() + tage * 864e5).toISOString(),
    maxDownloads, downloads: 0, gesperrt: false, verlauf: [],
  };
  const schluessel = await pruefwert(code);
  await codesAendern(gh, (codes) => {
    codes[schluessel] = eintrag;
    // Codes, die seit über 90 Tagen abgelaufen sind, aufräumen
    const alt = Date.now() - 90 * 864e5;
    Object.keys(codes).forEach((k) => { if (Date.parse(codes[k].ablauf) < alt) delete codes[k]; });
    return true;
  });
  return { ok: true, code, id: schluessel, gueltigBis: eintrag.ablauf, maxDownloads };
}

async function codePruefen(gh, code) {
  const sauber = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^BG/, '');
  if (sauber.length !== 12) return { ok: false, grund: 'Der Code ist unvollständig. Er hat die Form BG-XXXX-XXXX-XXXX.' };
  const schluessel = await pruefwert('BG-' + sauber.slice(0, 4) + '-' + sauber.slice(4, 8) + '-' + sauber.slice(8, 12));
  const { codes } = await codesLesen(gh);
  const eintrag = codes[schluessel];
  if (!eintrag) return { ok: false, grund: 'Diesen Code gibt es nicht. Bitte genau abschreiben oder den Link aus der Mail nehmen.' };
  if (eintrag.gesperrt) return { ok: false, grund: 'Dieser Code ist nicht mehr gültig.' };
  if (Date.now() > Date.parse(eintrag.ablauf)) return { ok: false, grund: 'Dieser Code ist abgelaufen. Schreib mir gern, dann bekommst du einen neuen.' };
  if (eintrag.downloads >= eintrag.maxDownloads) return { ok: false, grund: 'Mit diesem Code wurde schon so oft heruntergeladen wie vereinbart. Schreib mir gern, falls etwas schiefging.' };
  const rel = await release(gh, false);
  const datei = rel && originalZu(rel, eintrag.motiv);
  if (!datei) return { ok: false, grund: 'Die Datei ist gerade nicht verfügbar. Bitte melde dich bei mir.' };
  return { ok: true, eintrag, schluessel, datei };
}

async function codesLesen(gh) {
  const r = await gh('/contents/codes.json');
  if (r.status === 404) return { codes: {}, sha: null };
  if (!r.ok) throw new Error('codes.json nicht lesbar (' + r.status + ')');
  const j = await r.json();
  const bytes = Uint8Array.from(atob(j.content.replace(/\n/g, '')), (z) => z.charCodeAt(0));
  return { codes: JSON.parse(new TextDecoder().decode(bytes)).codes || {}, sha: j.sha };
}

async function codesAendern(gh, aenderung) {
  for (let versuch = 0; versuch < 3; versuch++) {
    const { codes, sha } = await codesLesen(gh);
    if (aenderung(codes) === false) return;
    const text = JSON.stringify({ codes }, null, 1);
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const r = await gh('/contents/codes.json', {
      method: 'PUT',
      body: JSON.stringify(Object.assign({ message: 'Codes aktualisiert', content: btoa(bin) }, sha ? { sha } : {})),
    });
    if (r.ok) return;
    if (r.status !== 409 && r.status !== 422) throw new Error('codes.json nicht speicherbar (' + r.status + ')');
  }
  throw new Error('codes.json: zu viele gleichzeitige Änderungen');
}

/* ---------- GitHub ---------- */

function kopfzeilen(env, extra) {
  return Object.assign({
    'Authorization': 'Bearer ' + env.GITHUB_TOKEN,
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'bg-downloads-worker',
    'X-GitHub-Api-Version': '2022-11-28',
  }, extra || {});
}

function github(env) {
  const basis = 'https://api.github.com/repos/' + env.ORIGINALE_REPO;
  return function (pfad, opt) {
    opt = opt || {};
    const extra = Object.assign({}, opt.headers || {});
    if (opt.body && !extra['Content-Type']) extra['Content-Type'] = 'application/json';
    return fetch(basis + pfad, Object.assign({}, opt, { headers: kopfzeilen(env, extra) }));
  };
}

async function release(gh, anlegen) {
  const r = await gh('/releases/tags/' + RELEASE_TAG);
  if (r.ok) {
    const rel = await r.json();
    // mehr als 30 Dateien: alle Seiten holen
    if (rel.assets.length >= 30) {
      const alle = [];
      for (let seite = 1; seite < 20; seite++) {
        const s = await gh('/releases/' + rel.id + '/assets?per_page=100&page=' + seite);
        if (!s.ok) break;
        const teil = await s.json();
        alle.push(...teil);
        if (teil.length < 100) break;
      }
      rel.assets = alle;
    }
    return rel;
  }
  if (r.status !== 404) throw new Error('GitHub antwortet mit ' + r.status + ' (Token oder ORIGINALE_REPO prüfen)');
  if (!anlegen) return null;
  const neu = await gh('/releases', {
    method: 'POST',
    body: JSON.stringify({ tag_name: RELEASE_TAG, name: 'Originale (privat)', body: 'Originale für den Downloadbereich. Nicht löschen.', draft: false, prerelease: false }),
  });
  if (!neu.ok) throw new Error('Ablage konnte nicht angelegt werden (' + neu.status + '). Hat das Repository mindestens eine Datei (README)?');
  const rel = await neu.json();
  rel.assets = rel.assets || [];
  return rel;
}

function originalZu(rel, motiv) {
  return rel.assets.find((a) => a.name.replace(/\.[a-z]+$/, '') === motiv && a.state === 'uploaded') || null;
}

async function dateiHolen(gh, asset) {
  // GitHub leitet auf eine kurzlebige, signierte Adresse um. Die bekommt
  // nur der Worker zu sehen, nie der Kunde.
  const r = await gh('/releases/assets/' + asset.id, { headers: { 'Accept': 'application/octet-stream' }, redirect: 'manual' });
  if (r.status >= 300 && r.status < 400 && r.headers.get('Location')) {
    const d = await fetch(r.headers.get('Location'));
    return d.ok ? d : null;
  }
  return r.ok ? r : null;
}

/* ---------- Hilfen ---------- */

async function adminPruefen(request, env) {
  const kopf = request.headers.get('Authorization') || '';
  const token = kopf.replace(/^(token|Bearer)\s+/i, '').trim();
  if (!token || token.length > 400) return null;
  const merk = await pruefwert('admin:' + token);
  const alt = anmeldungen.get(merk);
  if (alt && alt.bis > Date.now()) return alt.wer;
  const r = await fetch('https://api.github.com/user', {
    headers: { 'Authorization': 'token ' + token, 'User-Agent': 'bg-downloads-worker', 'Accept': 'application/vnd.github+json' },
  });
  if (!r.ok) return null;
  const u = await r.json();
  const erlaubt = String(env.ADMIN_LOGIN || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  const login = String(u.login || '').toLowerCase();
  if (!login || erlaubt.indexOf(login) === -1) return null;
  anmeldungen.set(merk, { wer: login, bis: Date.now() + 5 * 60e3 });
  return login;
}

async function pruefwert(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('bg-download:' + text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function dateiname(c, asset) {
  const endung = (asset.name.match(/\.([a-z]+)$/) || [, 'jpg'])[1];
  const basis = String(c.titel || c.motiv).replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || c.motiv;
  return 'BG-Naturfotografie_' + basis + '.' + endung;
}

function json(daten, status, cors) {
  return new Response(JSON.stringify(daten), {
    status, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, cors),
  });
}

function fehlerSeite(grund, seite) {
  const esc = (t) => String(t).replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z]));
  return new Response('<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex"><title>Download · BG Naturfotografie</title></head>' +
    '<body style="font:16px/1.5 system-ui,sans-serif;max-width:560px;margin:60px auto;padding:0 20px;color:#1f241b;background:#f5f3ee">' +
    '<h1 style="font-size:22px">Download nicht möglich</h1><p>' + esc(grund) + '</p>' +
    '<p><a href="' + esc(seite) + '/download.html" style="color:#b86a2e">← zurück zur Download-Seite</a></p></body></html>',
    { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
