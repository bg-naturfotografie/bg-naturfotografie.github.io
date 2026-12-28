# Admin-Bereich & Englisch — so funktioniert's

Stand: 09.10.2026 (ergänzt: Übersetzungs-Hinweis, Anmelde-Knopf, Geschichten)

Seit diesem Umbau musst du für Termine, Texte, Motive, Lagerbestände,
Geschichten und Preise **keinen Code mehr anfassen**. Alles geht über
Formulare unter:

**https://bg-naturfotografie.de/admin/**

Die Adresse ist nirgends verlinkt und für Suchmaschinen gesperrt.
Geschützt wird der Bereich aber durch die **Anmeldung**: Speichern kann
nur, wer Schreibrecht auf das GitHub-Repo hat — also du.

---

## 1. Anmelden

Auf der Admin-Seite gibt es zwei Wege. Beide laufen über dein
GitHub-Konto.

### a) Sofort: mit Zugangsschlüssel („Sign In Using Access Token“)

Einmalig einen Schlüssel bei GitHub erzeugen:

1. Auf GitHub oben rechts auf dein Bild → **Settings** →
   ganz unten **Developer settings** → **Personal access tokens** →
   **Fine-grained tokens** → **Generate new token**.
2. Name: z. B. `Admin bg-naturfotografie`.
   Ablaufdatum: am besten 1 Jahr (danach einfach einen neuen erzeugen).
3. **Resource owner:** `bg-naturfotografie` (die Organisation, nicht dein
   persönliches Konto).
4. **Repository access:** *Only select repositories* →
   `bg-naturfotografie.github.io`.
5. **Permissions → Repository permissions → Contents:** *Read and write*.
6. **Generate token**, den Schlüssel kopieren (er wird nur einmal angezeigt).
7. Auf `bg-naturfotografie.de/admin/` → **Sign In Using Access Token** →
   einfügen. Der Browser merkt sich die Anmeldung.

> Falls GitHub meldet, dass die Organisation solche Schlüssel nicht
> erlaubt: In der Organisation unter **Settings → Personal access tokens**
> „Allow access via fine-grained personal access tokens“ einschalten.

Den Schlüssel wie ein Passwort behandeln: nicht weitergeben, nicht in
Dateien speichern.

### b) Bequemer, auf Dauer: Knopf „Sign In with GitHub“

GitHub erlaubt die Anmeldung nicht direkt von einer reinen Webseite aus.
Dazwischen braucht es einen winzigen Vermittler (den „Anmelde-Dienst“),
der kostenlos bei Cloudflare läuft. Einmalig ca. 15 Minuten:

**Teil A — Anmelde-Dienst bei Cloudflare anlegen (ohne GitHub-Verbindung)**

Der Anmelde-Dienst liegt fertig im Repo: `werkzeuge/cloudflare-anmeldedienst.js`.
Gegenüber dem Original lässt er **nur dein GitHub-Konto** herein.

1. Auf **dash.cloudflare.com** ein kostenloses Konto anlegen.
2. **Workers & Pages** → **Create** → **Start with Hello World!**
   (bzw. „Create Worker“). Name: `sveltia-cms-auth` → **Deploy**.
   *Nicht* „Import a repository“ wählen — das würde versuchen, deine ganze
   Webseite samt Fotos hochzuladen (Fehler „Asset too large“).
3. Danach **Edit code**: den ganzen Beispielcode löschen, den Inhalt von
   `werkzeuge/cloudflare-anmeldedienst.js` hineinkopieren → **Deploy**.
4. Oben steht die Adresse, z. B.
   `https://sveltia-cms-auth.DEIN-NAME.workers.dev`. **Notieren.**

**Teil B — GitHub den Anmelde-Dienst bekannt machen**

5. Auf GitHub: **github.com/organizations/bg-naturfotografie/settings/applications**
   öffnen (Organisation → Settings → Developer settings → **OAuth Apps**)
   → **New OAuth App**.
6. Ausfüllen:
   - Application name: `BG Naturfotografie Admin`
   - Homepage URL: `https://bg-naturfotografie.de`
   - Authorization callback URL:
     `https://sveltia-cms-auth.DEIN-NAME.workers.dev/callback`
     (deine Adresse aus Schritt 4 **plus `/callback`**)
   - → **Register application**
7. Auf der nächsten Seite die **Client ID** kopieren, dann
   **Generate a new client secret** klicken und das **Secret** kopieren
   (wird nur einmal angezeigt).

**Teil C — Einstellungen bei Cloudflare eintragen**

8. Bei Cloudflare: **Workers & Pages** → `sveltia-cms-auth` →
   **Settings** → **Variables and Secrets** → **Add**:
   - `GITHUB_CLIENT_ID` = die Client ID (Typ: Text)
   - `GITHUB_CLIENT_SECRET` = das Secret (Typ: **Secret**)
   - `ALLOWED_DOMAINS` = `bg-naturfotografie.de` (Typ: Text)
   - `ALLOWED_USERS` = **dein GitHub-Benutzername** (Typ: Text) — steht auf
     GitHub, wenn du oben rechts auf dein Profilbild klickst.
   → **Deploy** / speichern.

**Teil D — Adresse in den Admin-Bereich eintragen**

9. Schick mir die Adresse aus Schritt 4 — ich trage sie ein.
   (Oder selbst: auf GitHub die Datei `admin/config.yml` öffnen → Stift-Symbol
   → bei `# base_url: …` die `# ` am Anfang löschen und deine Adresse
   einsetzen → **Commit changes**.)
10. Fertig: Auf `bg-naturfotografie.de/admin/` erscheint jetzt der Knopf
    **Sign In with GitHub**. Beim ersten Mal fragt GitHub einmal, ob du
    der App vertraust — bestätigen.

### Wer kann sich anmelden? Nur du.

- **Der Anmelde-Dienst lässt nur die Konten aus `ALLOWED_USERS` herein.**
  Meldet sich jemand anderes bei GitHub an, wird er abgewiesen („Dieses
  GitHub-Konto ist für den Admin-Bereich nicht freigeschaltet“) und sein
  gerade ausgestellter Zugang sofort ungültig gemacht.
- Zusätzlich: Sehen kann den Anmelde-Knopf jeder, der die Adresse kennt. Entscheidend
  ist aber, was danach passiert: Der Admin-Bereich speichert jede Änderung
  **mit deinem GitHub-Konto direkt ins Repo**. GitHub lässt das nur zu,
  wenn das Konto **Schreibrecht** auf `bg-naturfotografie.github.io` hat.
  Ein fremdes Konto kann also nichts speichern — es könnte höchstens die
  Inhalte ansehen, die ohnehin öffentlich auf deiner Webseite stehen.
- `ALLOWED_DOMAINS` sorgt zusätzlich dafür, dass dein Anmelde-Dienst nur
  für deine eigene Webseite arbeitet.
- **Einmal prüfen, wer Schreibrecht hat:** GitHub → Repo
  `bg-naturfotografie.github.io` → **Settings** → **Collaborators and teams**
  bzw. Organisation → **People**. Dort sollte nur dein Konto mit
  „Write“/„Admin“/„Owner“ stehen.
- Schütze dein GitHub-Konto mit **Zwei-Faktor-Anmeldung** (GitHub →
  Settings → Password and authentication). Dann reicht selbst ein
  gestohlenes Passwort nicht für den Admin-Bereich.

---

## 2. Was du wo bearbeitest

| Im Admin-Bereich | Datei | Was |
|---|---|---|
| **Termine** | `daten/termine.json` | Märkte mit Datum, Uhrzeit, Ort. Vergangene Termine verschwinden **automatisch** von der Seite. Der nächste Termin steht zusätzlich oben auf der Startseite. |
| **Motive & Serien** | `daten/motive.json` | Alle Fotos: Bild, Name, Alt-Text, Lagerbestand (Postkarte/Poster/Lesezeichen), Aufnahmeort für die Karte. Darunter die Serien mit Namen, Beschreibung, Reihenfolge und den drei Startseiten-Bildern. |
| **Geschichten** | `daten/geschichten.json` | Die Texte hinter den Fotos inkl. Infokasten und Zusatzbildern (ersetzt die Google-Tabelle, siehe unten). |
| **Startseite: Startbild und Bildwechsel** | `daten/startseite.json` | Das große Foto oben, Bildausschnitt, Tempo der Galerie-Reihe. |
| **Kundenstimmen** | `daten/stimmen.json` | Bis zu fünf kurze Stimmen zum Wischen auf der Startseite. Ohne Eintrag unsichtbar. Nur echte Rückmeldungen mit Einverständnis. |
| **Shop: Preise & Versand** | `daten/shop.json` | Staffelpreise (auch Downloads), Versandkosten, Saal-Digital-Link, Sticker. Preise ändern sich automatisch überall (Shop, Startseite, Warenkorb). |
| **Seitentexte** | `daten/texte.json` | Begrüßung, Über mich, Kontakt, Shop-Einleitung usw. |

Bei jedem Text gibt es ein Feld **Deutsch** und eins **English**.
Lässt du English leer, steht auf der englischen Seite vorerst der
deutsche Text, und unten links erscheint **„⚠ Übersetzung fehlt“**
(siehe Abschnitt 4).

**Formatierung in Texten:** `**fett**`, `*kursiv*`,
`[Linktext](adresse)`. HTML wird bewusst nicht ausgeführt.

### Wichtig bei Motiven

- Die **ID** (z. B. `gartenleben21`) steht in den gedruckten QR-Codes.
  Niemals ändern, sobald etwas gedruckt ist. Neue Motive bekommen eine
  neue ID (z. B. `gartenleben26`).
- **Aufnahmeort:** Bei „Punkt“ oder „Kreis“ die Koordinaten aus Google
  Maps einfügen (Rechtsklick auf die Stelle → erste Zeile anklicken =
  kopiert). Für Flächen: `bg-naturfotografie.de/gebiet-zeichnen.html`.
  Brut- und Ruheplätze bitte nur als Kreis oder Fläche.
- **Vorübergehend ausblenden** nimmt ein Motiv von der Seite, ohne es
  zu löschen.
- **Inventar-Code** (M-01, M-02 …) ist derselbe wie auf deiner
  ausgedruckten Inventarliste. Er steht in der Motivliste ganz vorn, so
  findest du beim Bestand-Pflegen sofort das richtige Motiv. Auf der
  Webseite erscheint er nirgends. Motive ohne Code (noch nicht gedruckt)
  zeigen dort „––––“. Neues gedrucktes Motiv: nächste freie Nummer
  eintragen (zurzeit M-33).
- **Stückzahl:** ab 4 zeigt der Shop „… auf Lager“, bei 1–3 „Nur noch …
  auf Lager“. Leer oder 0 heißt „Druck in 1–2 Wochen nach Bestellung“.

### Seiten nur per Link (Veranstalter, Läden)

Drei Seiten stehen nicht im Menü und nicht bei Google — du schickst
sie gezielt per Link:

- `bg-naturfotografie.de/portfolio-veranstalter.html` — für Märkte und
  Veranstalter.
- `bg-naturfotografie.de/portfolio-laeden.html` — für Läden, die deine
  Sachen in **Kommission** verkaufen. Preise, Druckereien und die
  Motive „die gerade da sind“ aktualisieren sich von selbst aus
  Shop-Preisen und Lagerbestand. Überschrift, Einleitung, Konditionen
  und den Regional-Text änderst du unter **Seitentexte → Seite für
  Läden**. Die Seite lässt sich auch gut ausdrucken (Druckansicht ist
  hell).
- `bg-naturfotografie.de/vorstellung.html` — eine Vorstellung ohne
  Konditionen: wer du bist, wie aus einem Foto ein Produkt wird (alles
  selbst, nur der Druck ist ausgelagert), Produkte, Serien und eine
  Motivauswahl. Gedacht für Anfragen bei Plattformen und Shops.
  Alle Texte änderst du unter **Seitentexte → Vorstellungsseite**,
  auch die Punkte neben „Über mich“ und die Schritte „Vom Foto zum
  Produkt“ (hinzufügen, löschen, verschieben). Im Schritt-Text wird
  `{druckereien}` automatisch durch deine Druckereien ersetzt.

### Bilder hochladen

Im Feld „Foto“ einfach ein Bild hineinziehen. Es wird beim Hochladen
**automatisch verkleinert** (max. 1600 px, WebP) und landet in
`bilder/fotos/`. Für Drucke nimmst du weiter deine Originaldateien —
die gehören nicht auf die Webseite.

Danach legt GitHub **von selbst** eine kleine Fassung jedes Fotos in
`bilder/klein/` an (Roboter-Eintrag „Vorschaubilder aktualisiert“ in
der Commit-Liste, dauert ca. 1–2 Minuten). Die kleinen Fassungen
werden im Shop, in den Galerien, bei den Geschichten und auf der Karte
gezeigt — die Seite lädt dadurch am Handy viel schneller. Du musst
dafür nichts tun. Bis die kleine Fassung da ist, zeigt die Seite
einfach das große Foto. Den Ordner `bilder/klein/` bitte nicht von
Hand bearbeiten.

### Wann ist eine Änderung live?

Nach dem Speichern baut GitHub die Seite neu — meist **1–2 Minuten**.
Danach einmal neu laden.

### Übersicht „Bestand & Nummern“ und „Ohne Geschichte“

Unten links im Admin-Bereich stehen zwei Knöpfe:

- **📋 Bestand & Nummern** öffnet eine Liste aller Motive mit Bild.
  Daneben je Produktart (Lesezeichen, Postkarte, Klappkarte, Poster)
  „vorrätig“, Stückzahl und interne Nummer. Nummern je Art:
  **L1, L2 …** Lesezeichen, **M1, M2 …** Postkarten, **K1, K2 …**
  Klappkarten. Ändern → unten **Speichern**. Geänderte Felder werden
  gelb, doppelt vergebene Nummern rot. Oben „Lesezeichen“ wählen zeigt
  das Lesezeichen-Bild wie im Shop.
- **📖 … ohne Geschichte** zeigt, welche Fotos im Shop (als Druck
  vorrätig) noch keine Geschichte haben.

Die Übersicht nutzt deine Anmeldung aus dem Admin-Bereich. Nach dem
Speichern dort einmal zurück zum Admin gehen — dann lädt er den neuen
Stand. Die Nummern stehen auch im Motiv-Formular bei Postkarte,
Lesezeichen und Klappkarte; der alte Code M-01 … bleibt nur zum
Nachschauen stehen.

### Bilder-Übersicht und „＋ Neues Foto“ (Knöpfe unten links)

- **🖼 Bilder-Übersicht** (admin/bilder.html): alle Fotos groß wie in
  der Galerie, darunter Titel, Tag (waldleben2 …), Nummern (L/M/K),
  „seit“-Datum, Stufe A/B/Kunst, Geschichte ja/nein und je Plattform
  ✓ schon drauf / gut / geht. **✎ Markieren** → je Plattform
  gut/geht/nein und Haken „schon hochgeladen“ (Datum = heute), Notiz.
  Unten **Speichern**. Filter: z. B. Plattform „imageBROKER“ +
  „geeignet, noch nicht drauf“ = To-do-Liste. Postkarte, Lesezeichen,
  Klappkarte und eigener Shop erkennt die Seite selbst aus dem Bestand.
  Gespeichert wird in `daten/bilder-intern.json`; die öffentliche
  Webseite zeigt davon nichts an (die Datei ist wie das ganze Repo
  aber technisch öffentlich lesbar – nichts Geheimes reinschreiben).
- **＋ Neues Foto** (admin/bilder.html#neu): Foto wählen, Serie wählen →
  Tag wird automatisch vergeben (höchste Zahl der Serie + 1, also nie
  doppelt und nie ein alter QR-Code). Produkte anhaken → L…/M…/K…
  automatisch (höchste + 1). Speichert Foto, Motiv und interne Daten in
  einem Schritt. Englisch, Ort und Karte danach im Admin ergänzen.
- In **📋 Bestand & Nummern** gilt jetzt: wird ein Produkt „vorrätig“
  und hat noch keine Nummer, vergibt die Seite die nächste freie.

### Gutscheincodes (Knopf „🎟 Gutscheine“ unten links)

Seit 07.12.2026. Zwei Arten:

- **Marktpreise**: Im Shop gelten dieselben Preise wie am Stand
  (Postkarten/Lesezeichen 1 = 2 €, 3 = 5 €, 4 = 6,50 €, 5 = 7,50 €;
  Klappkarten 1 = 3 €, 2 = 5 €). Ändern unter „Shop: Preise & Versand“
  → „Marktpreise“. Poster und Downloads bleiben beim Shoppreis.
- **Prozent**: z. B. 10 % auf alle Produkte, nicht auf den Versand.

Anlegen: „🎟 Gutscheine“ → Art wählen → Code ausdenken oder
„🎲 Vorschlag“ → optional „gültig bis“ → „Gutschein anlegen“. Danach
zeigt die Seite den Code, einen Link, der ihn gleich einlöst
(`…/produkte-bestellen.html?code=CODE`), und einen fertigen Text für
den WhatsApp-Status. **Code notieren**: In der Datei steht nur ein
verschlüsselter Prüfwert und „beginnt mit …“, nicht der Code selbst.
Ausschalten oder löschen: auf derselben Seite oder im Admin unter
„Shop: Preise & Versand“ → „Gutscheincodes“.

Versandkostenfrei ab 30 € zählt der Betrag **nach** Gutschein. In deiner
Bestellmail stehen der Code im Betreff, oben bei „Gutschein:“ und in der
Produktliste. Ehrlich: Eine Webseite ohne eigenen Server kann einen Code
nie ganz absichern. Wer sich auskennt, könnte Preise im Browser
verändern. Deshalb vor dem Verschicken kurz prüfen, ob Code und Betrag
passen.

### Ort auf der Karte

Die Karte zeigt über der Karte Ortsknöpfe („Halstenbek“, „Schenefeld“,
„Hamburg“, „Schottland“ …). Den Ort erkennt sie selbst aus den
Koordinaten. Soll dort etwas anderes stehen, im Motiv unter
„Aufnahmeort“ das Feld **Ort für die Kartenliste** ausfüllen
(z. B. „Heede“).

### Etwas kaputt gemacht?

Jede Speicherung ist eine eigene Version auf GitHub (Einträge
„Admin: …“ in der Commit-Liste). Jede ältere Version lässt sich
wiederherstellen — notfalls einfach melden.

---

## 3. Geschichten

Alle 32 Geschichten aus der Google-Tabelle sind umgezogen und übersetzt.
Die Tabelle wird nicht mehr benutzt — neue Geschichten legst du im
Admin-Bereich unter **Geschichten** an.

---

## 4. Englisch

### Neue Texte übersetzen

Es gibt **keine automatische Übersetzung** — du trägst das Englisch
selbst ein (oder lässt es von mir übersetzen, siehe unten). Damit nichts
untergeht, zeigt der Admin-Bereich **unten links** einen Hinweis:

- **⚠ 3 Übersetzungen fehlen** — anklicken: Liste, wo genau Deutsch
  steht, aber das Englisch fehlt (z. B. „gartenleben26 › Bildbeschreibung“),
  mit Link „bearbeiten →“ zum passenden Bereich.
- **✓ Englisch vollständig** — alles da.

Nach dem Speichern dauert es 1–2 Minuten, bis der Hinweis den neuen
Stand zeigt (er prüft jede Minute, „Neu prüfen“ geht sofort).

Solange das Englisch fehlt, steht auf der englischen Seite einfach der
deutsche Text — kaputt geht nichts.

**Bequem:** Schreib mir „übersetze die fehlenden Texte“ — ich trage
alles, was im Hinweis steht, auf Englisch ein und schicke es dir als
Änderung zum Ansehen.

### Allgemein

- Oben rechts im Menü sitzt der Umschalter **DE | EN**. Die Wahl wird
  im Browser gemerkt.
- Ein Link direkt auf die englische Fassung, z. B. für die
  Instagram-Bio: **https://bg-naturfotografie.de/?lang=en**
- Die Seite stellt sich **nicht** automatisch nach Browsersprache um —
  sonst würde Google die englische Fassung in die deutsche Suche
  übernehmen.
- **Rechtstexte** (Impressum, Datenschutz, AGB) bleiben deutsch. Auf
  Englisch steht oben ein Hinweis, dass die deutsche Fassung gilt.
  Rechtstexte bitte nur von einer Fachperson übersetzen lassen.
- Das **Aussteller-Portfolio** für Veranstalter ist bewusst nur deutsch.
- Im Kontakt- und Bestellformular kommt ein Feld „Sprache“ mit, damit
  du siehst, ob du auf Englisch antworten solltest.

Feste Texte (Knöpfe, Menü, Formulare) stehen direkt im HTML: der
deutsche Text im Element, die englische Fassung im Attribut `data-en`.

---

## 5. Was weiterhin im Code steht

- Rechtstexte (`impressum.html`, `datenschutz.html`, `agb.html`).
  **Achtung:** Wechselst du eine Druckerei, stehen die Namen dort
  zusätzlich als fester Text.
- Gestaltung (`styles.css`) und Seitenaufbau.
- Das Aussteller-Portfolio (`portfolio-veranstalter.html`).

---

## 6. Technik in Kürze

- `daten.js` lädt die JSON-Dateien und stellt sie den Seiten bereit.
- `sprache.js` regelt Deutsch/Englisch und baut den Umschalter ein.
- `admin/uebersetzungen-pruefen.js`: der Hinweis „Übersetzung fehlt“
  unten links im Admin-Bereich (liest nur, ändert nichts).
- `admin/` enthält den Admin-Bereich (Sveltia CMS, kostenlos, Open
  Source); die Formulare stehen in `admin/config.yml`.
- Lokal (Doppelklick auf eine HTML-Datei) laden die Daten nicht — der
  Browser erlaubt das bei `file://` nicht. Zum Testen am Rechner im
  Ordner `python -m http.server` starten und `localhost:8000` öffnen.

---

## 7. Änderungen von Claude: ansehen, übernehmen, rückgängig machen

Größere Umbauten bekommst du als **Pull Request** („Änderungsvorschlag“).
Solange du ihn nicht übernimmst, ändert sich an der echten Seite nichts.

**Ansehen, bevor es live geht:** Zu jedem Pull Request bekommst du von mir
einen **Vorschau-Link** — die komplette neue Seite zum Durchklicken.
Einziger Unterschied zur echten Seite: Formulare dort bitte nicht
abschicken, und Statistik/Karte können in der Vorschau eingeschränkt sein.

**Übernehmen (live schalten):**
1. Den Link zum Pull Request öffnen (github.com/bg-naturfotografie/bg-naturfotografie.github.io/pulls).
2. Unten auf **Merge pull request** → **Confirm merge** klicken.
3. Nach ca. 1–2 Minuten ist alles auf bg-naturfotografie.de live
   (einmal neu laden, ggf. mit Strg+F5).

**Rückgängig machen:**
1. Den (zusammengeführten) Pull Request auf GitHub öffnen — er steht unter
   **Pull requests → Closed**.
2. Unten auf **Revert** klicken. GitHub legt einen neuen Pull Request an,
   der genau diese Änderungen zurücknimmt.
3. Dort **Merge pull request** → **Confirm merge**. Nach 1–2 Minuten ist
   die alte Seite wieder da.

Nichts geht dabei verloren — GitHub hebt jede Version auf, und ein
Rückgängig lässt sich selbst wieder rückgängig machen.

## Versandkosten (Stand 05.12.2026)

Admin → **Shop: Preise & Versand → Versandkosten**. Der Shop wählt die Versandart selbst:

| Im Warenkorb | Versandart | Preis | Warum |
|---|---|---|---|
| Nur Lesezeichen, bis 10 Stück | Brief (Kompaktbrief) | 1,50 € | Lesezeichen sind flach und leicht (ca. 4 g). Kompaktbrief: bis 50 g und 1 cm dick. Mit Umschlag und Pappe passen ca. 10 Stück. Porto 2027: 1,25 €. |
| Alles andere: Postkarten, Klappkarten, Poster, Sticker, Mischungen oder mehr als 10 Lesezeichen | Großbrief | 2,90 € | Größerer Umschlag nötig. Großbrief 2027: bis 1 kg und 3 cm, Porto 2,35 €. |
| Häkchen „Mit Sendungsverfolgung“ | Einschreiben Einwurf | + 2,35 € | Nur auf Wunsch, zusätzlich zum Porto, auch bei Gratisversand. |
| Warenwert ab 30 € | – | 0 € | Versand geschenkt (Tracking trotzdem extra). |

Die Preise sind bewusst rund: Porto + Umschlag/Pappe + kleiner Puffer, damit kein Minus entsteht. Ändert die Post das Porto, rechne: neues Porto + ca. 0,25 € (Brief) bzw. + ca. 0,50 € (Großbrief) und runde auf einen schönen Betrag. Die Grenze „10 Lesezeichen“ steht im Feld „Brief gilt bis zu so vielen Lesezeichen“; einmal mit der Küchenwaage nachwiegen.

