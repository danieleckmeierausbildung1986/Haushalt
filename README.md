# Haushalt

Private Haushalts-Plattform als statische Web-App (GitHub Pages).
Modul 1: **Belege** erfassen (Händler, Kategorie, Betrag, Datum, Foto) und in die
SharePoint-Liste „Belege“ einer privaten Website schreiben – mit deinem eigenen
Microsoft-365-Login, ohne Server und ohne Secret.

## Aufbau

| Datei | Zweck |
|---|---|
| `index.html`, `style.css` | Oberfläche |
| `app.js` | Einstieg: Anmeldung, Navigation, Modul-Registry |
| `config.js` | Client-ID, Tenant-ID, Site-ID, Auswahlwerte, Händler→Kategorie |
| `js/auth.js` | MSAL.js (Code Flow mit PKCE), Token holen |
| `js/api.js` | Microsoft Graph (Liste, Einträge, Foto-Upload) |
| `js/modules/belege.js` | Formular und Speichern |
| `js/modules/einrichtung.js` | Verbindung prüfen, Liste anlegen |
| `redirect.html`, `redirect.js` | Rücksprungseite der Anmeldung (von MSAL v5 verlangt) |
| `vendor/` | MSAL.js 5.31.1, lokal abgelegt (kein fremdes CDN) |

Ein neuer Bereich (Verträge, Dokumente, Kinder, Dashboard …) ist eine neue Datei in
`js/modules/` mit `id`, `title`, `render(root, ctx)` und einem Eintrag in `MODULES` in `app.js`.

## Einrichtung

### 1. Private SharePoint-Website
Neue Website (z. B. „Privat“), du als einziger Besitzer. Getrennt von den Websites der Akademie.

### 2. App-Registrierung (Entra Admin Center)
- Name: „Haushalts-App“, Kontotyp: nur dieses Organisationsverzeichnis
- Plattform **Single-Page-Application**, Redirect-URI:
  `https://<username>.github.io/<repo>/redirect.html`
  (**mit `redirect.html`**: MSAL v5 leitet über diese Seite zurück. Die genaue URL zeigt
  die App auch unter „Einrichtung“. Zum lokalen Testen zusätzlich z. B. `http://localhost:8000/redirect.html`.)
- API-Berechtigungen, beide **delegiert**, dann Administratorzustimmung erteilen:
  - Microsoft Graph → `Sites.Selected`
- Client-ID und Tenant-ID notieren

### 3. Site-Berechtigung für die App
Im Graph Explorer (als Admin), einmalig:

```
POST https://graph.microsoft.com/v1.0/sites/{site-id}/permissions
{
  "roles": ["write"],
  "grantedTo": { "application": { "id": "<client-id>", "displayName": "Haushalts-App" } }
}
```

Die Site-ID bekommst du mit
`GET https://graph.microsoft.com/v1.0/sites/<tenant>.sharepoint.com:/sites/Privat`.

> **Zum Anlegen der Liste reicht „write“ nicht.** Entweder vorübergehend `"roles": ["manage"]`
> vergeben, die Liste unter „Einrichtung“ anlegen und danach wieder auf `write` zurückstufen
> (`PATCH /sites/{site-id}/permissions/{permission-id}`), oder die Liste von Hand anlegen (unten).

### 4. Werte eintragen und veröffentlichen
`config.js` ausfüllen, committen, pushen. Im Repo unter Settings → Pages:
„Deploy from a branch“, Branch `main`, Ordner `/ (root)`.

### 5. Liste anlegen
App öffnen → anmelden → „Einrichtung“ → „Verbindung prüfen“ (zeigt Name und URL der
Website: muss die private sein) → „Liste ‚Belege‘ anlegen“.

**Von Hand** (falls du der App kein `manage` geben willst): Liste „Belege“ mit diesen Spalten.
Der *Spaltenname beim Anlegen* muss exakt stimmen, weil die App ihn als internen Namen benutzt.

| Spalte | Typ | Einstellungen |
|---|---|---|
| Title | (vorhanden) | |
| Datum | Datum und Uhrzeit | nur Datum, erforderlich |
| Haendler | Auswahl | Rewe, Edeka, Lidl, Aldi, Netto, Aral, Shell, Esso, Sonstige; **„Eigene Werte zulassen“: Ja**; erforderlich |
| Kategorie | Auswahl | Lebensmittel, Tanken, Haushalt, Kind, Sonstiges |
| Betrag | Währung | Euro (Deutschland), 2 Dezimalstellen, erforderlich |
| Kind | Auswahl | -, Kind 1, Kind 2; Standardwert „-“ |
| Foto | Eine Textzeile | enthält die Web-Adresse des Fotos |

## Wo landen die Fotos?
Microsoft Graph kann **keine Anhänge an Listeneinträge** schreiben. Die App lädt das Foto deshalb
über Graph als Datei in den Ordner `Belege-Fotos` der Dokumentenbibliothek der Website und trägt
die Web-Adresse in der Textspalte „Foto“ des Eintrags ein. (Eine Hyperlink-Spalte nahm Graph beim Schreiben nicht an: „Invalid property“.) Dafür reicht die Rolle `write`.
(Der Weg über die SharePoint-REST-API `AttachmentFiles/add` wurde mit `Sites.Selected` abgelehnt:
`UnauthorizedAccessException`, auch mit `manage`.)

Schlägt nur das Foto fehl, bleibt der Eintrag gespeichert und die App sagt das deutlich.

## Kalender und Übersicht
- Zusätzliche delegierte Graph-Berechtigung `Calendars.ReadWrite` (mit Administratorzustimmung). Sie gilt für
  **alle** Kalender des Kontos; dass der Arbeitskalender nur gelesen wird, stellt die App selbst sicher.
- „Privat“, „Kind 1“, „Kind 2“ legt die App per Knopfdruck an. ProDrive ist standardmäßig der Standardkalender
  des Kontos (änderbar unter „Einstellungen“).
- Spracheingabe über die Web Speech API des Browsers (Chrome/Edge/Safari; die Aufnahme verarbeitet der Browser-Hersteller).
- Vornamen für die Spracherkennung werden nur im Browser gespeichert, nie im Code.
- Liste „Fahrzeugkosten“ (Monat: Textzeile; kWh, Strompreis, Kilometerstand: Zahl) unter „Einstellungen“
  anlegen (braucht kurz `manage`, wie bei „Belege“) oder von Hand.
- **Schließtage aus PDF** (Reiter Kalender): Das PDF wird nur im Browser gelesen (pdf.js 6.5.438 von Mozilla, Apache-2.0,
  als `vendor/pdfjs/pdf.min.js` und `pdf.worker.min.js`, siehe `vendor/pdfjs/LICENSE`). Erkannt werden Daten wie „24.12.2026“,
  „27.–31.12.“ oder „24. Dezember“; gescannte PDFs ohne Text gehen nicht. Die Liste wird vor dem Eintragen geprüft.
  Nur dieser Import schreibt (als ganztägig „Abwesend“) auch in den ProDrive-Kalender; das normale Terminformular nicht.
- Diagramme sind eigenes SVG (`js/charts.js`), keine fremde Bibliothek.
- Tests: `node test/parse.test.mjs` und `node test/schliesstage.test.mjs`

## Lokal testen
```
python -m http.server 8000
```
→ http://localhost:8000 (die Redirect-URI `http://localhost:8000/redirect.html` muss registriert sein).

## Sicherheit
- Kein Client Secret im Code: SPA mit PKCE. Client-, Tenant- und Site-ID sind öffentlich unbedenklich.
- SharePoint nur über `Sites.Selected` (dazu `Calendars.ReadWrite` für die Kalender), per Site-Berechtigung an die eine private Website gebunden.
  Auf die Akademie-Websites hat die App keinen Zugriff.
- Redirect-URI exakt auf die GitHub-Pages-Adresse beschränkt.
- Content-Security-Policy: Skripte nur aus dem Repo, Verbindungen nur zu Microsoft-Login und Graph.
