# Süßer Fink · Website

Statische Website auf Basis von Eleventy, gehostet bei Netlify.
Anjuta pflegt Inhalte selbst über das Redaktions-Portal unter `/admin`.

**Stand:** 04.08.2026 · **Verantwortlich:** Michael Fabisiak

---

## Wie es zusammenhängt

```
GitHub-Repo  ──►  Netlify baut  ──►  suesser-fink.at
     ▲
     │  Anjuta speichert im Portal /admin
     └─────────────────────────────────────
```

Anjuta ändert etwas unter `suesser-fink.at/admin`, das Portal schreibt die Änderung ins
GitHub-Repo, Netlify baut die Seite neu. Nach etwa einer Minute ist es live.
Niemand muss dafür eine Datei hochladen.

---

## Ordner

```
suesser-fink/
├── eleventy.config.js        Konfiguration des Generators
├── netlify.toml              Build-Befehl und Sicherheits-Header
├── package.json
└── src/
    ├── _data/                ← ALLE INHALTE liegen hier (JSON)
    │   ├── site.json           Kontaktdaten, erscheinen überall
    │   ├── startseite.json
    │   ├── sortiment.json      Produkte, Preise, Allergene
    │   ├── ueberMich.json
    │   ├── termine.json        Kaffee-Finkerl, Dorfmarkt
    │   ├── bewertungen.json
    │   └── anfrage.json        Auswahlfelder im Konfigurator
    ├── _includes/base.njk    Kopf, Navigation, Fuß, Schema.org
    ├── admin/                Redaktions-Portal (Sveltia CMS)
    │   ├── index.html
    │   └── config.yml          legt fest, was Anjuta bearbeiten darf
    ├── assets/
    │   ├── css/style.css
    │   ├── fonts/              selbst gehostet, kein Google-Aufruf
    │   └── img/                hier landen auch Anjutas Uploads
    ├── index.njk  sortiment.njk  ueber-mich.njk  anfrage.njk
    ├── danke.njk  impressum.njk  datenschutz.njk
    ├── robots.njk  sitemap.njk
    ├── _headers  _redirects
    └── favicon.ico
```

**Merksatz:** Vorlagen (`.njk`) bestimmen das Aussehen, `_data/*.json` den Inhalt.
Wer Text ändern will, geht ins Portal oder in die JSON-Datei, nie in die Vorlage.

---

## Lokal arbeiten

```bash
npm install
npm start        # http://localhost:8080, lädt bei jeder Änderung neu
npm run build    # baut nach _site/
```

---

## Inbetriebnahme, Schritt für Schritt

### 1. GitHub-Repo anlegen
Neues **privates** Repo, z. B. `suesser-fink`. Diesen Ordner hineinschieben:

```bash
git init && git add . && git commit -m "Website Süßer Fink"
git branch -M main
git remote add origin https://github.com/DEIN-BENUTZER/suesser-fink.git
git push -u origin main
```

### 2. Netlify mit dem Repo verbinden
Netlify → *Add new site* → *Import from Git* → Repo wählen.
Build-Befehl und Publish-Ordner stehen schon in `netlify.toml`, Netlify erkennt sie.

### 3. Login-Dienst für das Portal einrichten
Das Portal meldet sich über GitHub an. Dafür braucht es einen kleinen Vermittler,
weil Netlify seinen eigenen Login-Dienst (Netlify Identity) abgekündigt hat.

1. GitHub → *Settings* → *Developer settings* → *OAuth Apps* → *New OAuth App*
   - Homepage-URL: `https://www.suesser-fink.at`
   - Authorization callback URL: `https://DEIN-WORKER.workers.dev/callback`
   - Client ID und Client Secret notieren
2. Cloudflare → Workers → neuen Worker aus `sveltia/sveltia-cms-auth` anlegen
   (fertige Vorlage, Ein-Klick-Deploy im Repo beschrieben)
3. Im Worker als Variablen hinterlegen: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`,
   `ALLOWED_DOMAINS = www.suesser-fink.at`
4. In `src/admin/config.yml` eintragen:
   - `repo:` dein GitHub-Benutzer plus Repo-Name
   - `base_url:` die Adresse des Workers

Kosten: keine. Beide Dienste laufen im Gratis-Kontingent.

### 4. Anjuta einen Zugang geben
Sie braucht ein GitHub-Konto (kostenlos, nur E-Mail und Passwort) und muss als
*Collaborator* mit Schreibrecht im Repo eingeladen werden.
Danach meldet sie sich unter `suesser-fink.at/admin` einmalig an, der Browser merkt sich das.

### 5. Formular scharfstellen
Netlify erkennt das Anfrageformular beim ersten Deploy automatisch (Name: `tortenanfrage`).
Dann in Netlify unter *Forms* → *Form notifications* → *Email notification*
die Adresse `office@suesser-fink.at` eintragen. Kopie an dich schadet in der Startphase nicht.

### 6. Domain umstellen
Netlify → *Domain management* → `suesser-fink.at` und `www.suesser-fink.at` hinzufügen,
DNS umstellen, HTTPS-Zertifikat wird automatisch ausgestellt.
Erst danach die alte WordPress-Installation abschalten, nicht vorher.

### 7. Nach dem Umzug
- Google Search Console: neue Property anlegen, `sitemap.xml` einreichen
- Google Business Profile: Website-Link prüfen
- Prüfen, ob KI-Dienste die Seite jetzt lesen können (das war das alte Hauptproblem;
  bei Netlify gibt es keine Bot-Sperre mehr, `robots.txt` erlaubt alle KI-Crawler ausdrücklich)

---

## Vor dem Livegang unbedingt erledigen

| Was | Wo | Warum |
|---|---|---|
| `PLATZHALTER_UID` ersetzen oder Zeile löschen | `src/impressum.njk` | Pflichtangabe, falls Anjuta eine UID hat. Als Kleinunternehmerin ohne UID: Zeile ersatzlos streichen |
| `PLATZHALTER_FIRMENBUCH` ersetzen oder Zeile löschen | `src/impressum.njk` | Einzelunternehmen ohne Eintragung haben keine Firmenbuchnummer, dann Zeile streichen |
| Gewerbebehörde und Kammer-Angaben bestätigen lassen | `src/impressum.njk` | Von Anjuta prüfen lassen, ich habe die üblichen Werte für 1100 Wien eingesetzt |
| Geo-Koordinaten prüfen | `src/_data/site.json` | Grob gesetzt, sollte auf die echte Adresse zeigen |
| Echte Fotos einsetzen | `src/assets/img/` | Aktuell nur die fünf Bilder von der alten Seite. Das Anjuta-Foto steht zweimal drin |
| Impressum und Datenschutz juristisch prüfen lassen | | Ich bin kein Jurist. Beide Texte sind sorgfältig gebaut, aber keine Rechtsberatung |

---

## Wenn etwas nicht funktioniert

**Portal lädt nicht:** meist `base_url` oder `repo` in `config.yml` falsch, oder die
Callback-URL in der GitHub-OAuth-App stimmt nicht mit dem Worker überein.

**Änderung erscheint nicht:** in Netlify unter *Deploys* nachsehen, ob der Build durchlief.
Bei Fehlern steht die Ursache im Log, meistens ein Tippfehler in einer JSON-Datei.

**Formular kommt nicht an:** Netlify → *Forms* prüfen, ob die Einsendung dort liegt.
Liegt sie dort, ist nur die E-Mail-Benachrichtigung nicht eingerichtet.
Liegt sie nicht dort, wurde das Formular beim Deploy nicht erkannt: dann prüfen,
dass `data-netlify="true"` und das versteckte Feld `form-name` im HTML stehen.

**Umstieg von Sveltia auf Decap:** in `src/admin/index.html` die eine Script-Zeile tauschen.
`config.yml` bleibt unverändert.

---

## Wording-Regeln für diese Seite

- **Niemals „zuckerreduziert"**, immer **„weniger Zucker"**.
  Grund: nährwertbezogene Angabe nach der EU-Health-Claims-Verordnung, nur mit Nachweis zulässig.
- **Niemals „jede Torte nur einmal gebacken"**. Es gibt ein festes Klassiker-Sortiment
  plus **Wunschtorten** auf Bestellung. Nicht „Dekortorte", das versteht kein Laie.
- Du-Form, Ich-Perspektive, warm und konkret.
- Keine Gedankenstriche in Kundentexten. Punkt oder Beistrich.
- Zahlen statt Adjektive.

---

## Stand 04.11.2026: Anfragekorb, Galerie, Kontakt

- **`src/assets/js/korb.js`** ist der gemeinsame Anfragekorb (`window.SFKorb`). Er gilt auf allen Seiten:
  Zähler im Menü, Keksdose und Plus-Knöpfe im Sortiment, Schokoladen-Fenster, Foto-Wechsel ganze Torte / Anschnitt.
  Gespeichert wird nur die Auswahl im Local Storage des Browsers (`sf-korb-v1`, 21 Tage), Kontaktdaten nur im Session Storage.
- **`src/assets/js/anfrage.js`** baut auf dem Korb auf: Auswahl → „In die Anfrage legen“ → Übersicht mit „+ Noch etwas dazu“ →
  Termin → Kontakt → Prüfen. Eine Mail an Anjuta mit allen Positionen (Feld „Auswahl“ und „Zusammenfassung“).
  Die Danke-Seite leert den Korb nach dem Absenden.
- **Foto-Wechsel:** jede Karte mit `foto` und `fotoSchnitt` in `sortiment.json` wechselt beim Drüberfahren, am Handy über den Knopf „Anschnitt“.
- **Neue Seiten:** `/galerie/` (Daten in `galerie.json`, Fotos in `assets/img/galerie/`), `/kontakt/` mit Netlify-Formular `kontakt`
  (Daten in `kontakt.json`), `/kontakt/danke/`.
- **Redaktions-Portal:** `src/admin/config.yml` wird mit `python3 tools/gencfg.py .` aus den JSON-Dateien erzeugt.
  Nach jeder neuen Datenstruktur neu ausführen, sonst löscht das Portal beim Speichern unbekannte Felder.
- **Nach Weihnachten:** `sortiment.json → weihnachten.an` auf `false` und `startseite.json → neuAn` auf `false`.
