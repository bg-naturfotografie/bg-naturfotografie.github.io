# Downloadbereich: Originale gegen Code

Stand: 28.12.2026. Kosten: 0 €, kein Zahlungsmittel nötig.

## Was es macht

- Kunden bekommen von dir einen Code (Form `BG-XXXX-XXXX-XXXX`) bzw. einen Link
  `bg-naturfotografie.de/download.html#BG-…` und laden damit **ein** Foto in voller Auflösung.
- Ein Code gilt für ein Motiv, 3, 10 oder 30 Tage und 1 oder 3 Downloads (wählst du beim Erzeugen).
- Im Admin unter **⬇ Downloads** lädst du Originale hoch, erzeugst Codes (fertiger Mailtext inklusive)
  und kannst Codes sperren.
- Der Knopf **⬇ Downloads** unten links im Admin zeigt, wie vielen Motiven das Original noch fehlt.
  In der Bilder-Übersicht steht an jedem Foto „⬇ Original ✓“ oder „⬇ Original fehlt“.
- Bei **＋ Neues Foto** ist ein Haken „auch als Original für Downloads ablegen“ gesetzt. Dann wird
  dieselbe Datei in voller Größe gleich mit abgelegt.

## Wo liegt was?

| Was | Wo | Wer sieht es? |
|---|---|---|
| Originale | GitHub-Repository **bg-originale** (privat), unter *Releases → originale* | nur du |
| Codes | dort in `codes.json`, nur als Prüfwert, nie im Klartext | nur du |
| Prüfen und Ausliefern | Cloudflare Worker **bg-downloads** (`werkzeuge/cloudflare-downloads.js`) | niemand |
| Eingabeseite | `download.html` (nicht bei Google) | alle, aber ohne Code passiert nichts |

Sicher, weil: Das Repository ist privat. Den Schlüssel dafür kennt nur der Worker, und der rückt eine
Datei nur gegen einen gültigen Code heraus. Kunden sehen nie eine GitHub-Adresse. Codes sind 12 Zeichen
lang, Raten ist aussichtslos.

Kostenlos, weil: Private Repositories und Releases sind bei GitHub gratis (bis 2 GB pro Datei, keine
Grenze für Gesamtgröße oder Downloads). Der Worker läuft im Cloudflare-Gratis-Tarif. Wird der zu viel
genutzt (über 100.000 Aufrufe am Tag), lehnt Cloudflare ab, statt etwas zu berechnen.

## Einrichtung (einmalig)

### 1. Privates Repository „bg-originale“

Legt Claude für dich an (privat, mit einer README-Datei). Selbst: github.com → **New repository** →
Name `bg-originale` → **Private** → Häkchen **Add a README file** → **Create repository**.

### 2. Schlüssel (Token) nur für dieses Repository

1. github.com → oben rechts dein Bild → **Settings** → ganz unten links **Developer settings** →
   **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Name: `bg-downloads`. Expiration: die längste angebotene Dauer (falls ein Datum: in den Kalender
   eintragen, eine Woche vorher neuen Token erzeugen und in Schritt 4 austauschen).
3. **Repository access** → **Only select repositories** → `bg-originale`.
4. **Permissions** → **Repository permissions** → **Contents** → **Read and write**. Sonst nichts.
5. **Generate token** → Token kopieren (wird nur einmal gezeigt). Nicht per Chat oder Mail weitergeben.

### 3. Worker anlegen

1. Cloudflare → **Workers & Pages** → **Create** → **Start with Hello World!** → Name: `bg-downloads`
   → **Deploy**.
2. **Edit code** → Beispielcode komplett löschen → Inhalt von `werkzeuge/cloudflare-downloads.js`
   hineinkopieren → **Deploy**.
3. Die Adresse muss `https://bg-downloads.benedict-gertz.workers.dev` sein. Ist sie anders, die
   Zeile in `download-dienst.js` anpassen.

### 4. Einstellungen des Workers

**Settings** → **Variables and Secrets** → je Zeile **Add**:

| Name | Typ | Wert |
|---|---|---|
| `GITHUB_TOKEN` | **Secret** | der Token aus Schritt 2 |
| `ORIGINALE_REPO` | Text | `bg-naturfotografie/bg-originale` |
| `ADMIN_LOGIN` | Text | `bg-naturfotografie` |
| `ERLAUBTE_SEITE` | Text | `https://bg-naturfotografie.de` |

→ **Deploy**.

### 5. Testen

1. Im Admin anmelden → **⬇ Downloads**. Oben muss „✓ Download-Dienst verbunden“ stehen.
2. Bei einem Motiv **⬆ hochladen** → Original wählen → warten bis 100 %.
3. Oben Motiv wählen → **Code erzeugen** → Link öffnen → **Jetzt herunterladen**.

### 6. Automatische Mail mit dem Code (seit 28.12.2026)

Der vorhandene Worker **bestellmail** verschickt die Mail. Er braucht dafür nur den neuen Code:
Cloudflare → **Workers & Pages** → `bestellmail` → **Edit code** → alles ersetzen durch den Inhalt von
`werkzeuge/cloudflare-bestellmail.js` → **Deploy**. Einstellungen und Secrets bleiben, wie sie sind.

## Im Alltag: Bestellung aus dem Shop

1. In der Formspree-Bestellmail steht bei Downloads die Zeile **„Download freigeben“** mit einem Link.
2. Zahlung auf dem Konto? Dann den Link anklicken. Bist du nicht angemeldet, kommt erst die GitHub-Anmeldung, danach geht es
   von selbst zur Freigabe.
3. Betrag und Motive kurz vergleichen → **Bezahlt: Code jetzt schicken**.
4. Der Kunde bekommt die Mail mit Link und Code (10 Tage, 3 Downloads), du eine Kopie. Rechnung wie
   immer selbst schicken.

Fehlt ein Original, bleibt der Knopf grau, bis du es hochgeladen hast. Wurde die Bestellung schon
freigegeben, warnt dich die Seite. Der Link allein gibt nichts frei, dafür braucht es deine Anmeldung.

An der Kasse bestätigt der Kunde bei Downloads ein eigenes Häkchen zum Widerrufsrecht (AGB 7.3).
Die Mail mit dem Code wiederholt diese Zustimmung.

**Preis und Nutzung:** Den Preis änderst du im Admin unter Shop: Preise & Versand → Staffelpreise → Downloads.
Der Mengenpreis zählt verschiedene Bilder, jedes Bild geht nur einmal in den Warenkorb. Verkauft wird nur
private Nutzung (AGB, Punkt 3.2). Firmen, Vereine und Veröffentlichungen fragen über „Bildlizenz“ an.

**Du oder Sie:** Das wählt der Kunde an der Kasse (voreingestellt: Du). Bestellmail und Download-Mail
richten sich danach. In deiner Formspree-Mail steht die Wahl unter „Anrede in Mails“, damit deine
Rechnungsmail dazu passt. Englische Bestellungen bekommen beide Mails auf Englisch.

## Von Hand: Download außerhalb des Shops verkaufen

Bei Privatkunden vorher die Zustimmung zum Widerrufsrecht per Mail holen (Text steht auf der Seite).

1. Zahlung ist da → Admin → **⬇ Downloads**.
2. Fehlt das Original noch: beim Motiv **⬆ hochladen**.
3. Motiv wählen, Gültigkeit (Standard 10 Tage) und Anzahl (Standard 3-mal) → **Code erzeugen**.
4. **Text kopieren** → in deine Mail an den Kunden einfügen → schicken.

## Wenn etwas nicht klappt

| Was du siehst | Was es heißt |
|---|---|
| „Download-Dienst nicht erreichbar“ | Worker nicht angelegt, nicht deployt oder Adresse in `download-dienst.js` falsch |
| „Dienst noch nicht fertig eingerichtet“ | `GITHUB_TOKEN` oder `ORIGINALE_REPO` fehlt (Schritt 4) |
| „GitHub antwortet mit 401/403/404“ | Token falsch, abgelaufen oder nicht für `bg-originale` freigegeben (Schritt 2) |
| „Anmeldung abgelaufen oder nicht erlaubt“ | Im Admin neu anmelden; `ADMIN_LOGIN` prüfen |
| Kunde: „schon so oft heruntergeladen“ | Neuen Code erzeugen und schicken |

## Später: ganz ohne Klick

Das geht nur mit einem Online-Zahlungsdienst (z. B. Stripe, Gebühr je Verkauf), weil die Website
Überweisungen nicht sehen kann. Der Worker hat dafür schon die eigene Funktion `codeAnlegen()`.
