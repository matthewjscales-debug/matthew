# MICHAEL GARCIA – Exklusives Schauspieler- und Produktionsportal

Internes Portal für den Kurzfilm **„Michael Garcia“** (Drehbuch: Joshua A. Lommatzsch & Mats L. Laude).
Jede Rolle hat einen eigenen, per Zugangscode geschützten Arbeitsbereich mit den **unveränderten Originalseiten** des Drehbuchs.
Dazu kommen ein Production Calendar für das ganze Team und ein Admin-Bereich für die Produktion.

> **Wichtig:** Das Repository enthält das Original-Drehbuch (`private/drehbuch.pdf`). Halte das Repository **privat**.

---

## Funktionen

| Bereich | Inhalt |
| --- | --- |
| **Startseite** | Filmischer Hero, Szenenleiste, Charakterkarten für alle Rollen (7 Rollen + 5 Nebenrollen) |
| **Zugang** | Persönliches Profil (Name + Passwort, Registrierung nur mit Team-Einladungscode). Zusätzlich hat jede Rolle ihren eigenen Zugangscode. |
| **Rollenbereich** | Übersicht (Porträt, Beschreibung, Anzahl Szenen/Seiten/Einsätze), **Mein Drehbuch** (nur die eigenen Originalseiten aus dem PDF, mit Zoom, Vollbild und PDF-Download), **Schauspielmodus** (Lesen, Textlernen, Spielmodus, Szenenauswahl, Vollbild), **Audio-Übung** (Text-to-Speech mit Pausen für die eigenen Zeilen, Tempo, Stimmen pro Figur), **Vorbereitung** (Drehbuchbelege mit Seitenzahl getrennt von Interpretationsansätzen), **Drehorte**, **private Notizen** |
| **Production Calendar** | Tage per Klick oder Ziehen markieren (Verfügbar / Noch unsicher / Nicht verfügbar), Monats- und Wochenansicht, wiederkehrende Termine (jeden Montag … Sonntag, jede bis jede 4. Woche, bis Datum oder bis auf Widerruf), Ausnahmen, eigene Einträge einsehen und löschen |
| **Admin** | Rollen verwalten und anlegen, Codes ändern, Porträts tauschen, Rollen (de)aktivieren, Seitenzuordnung mit Seitenvorschau, Vollständigkeitsprüfung, Teamverwaltung (sperren, löschen, Passwort zurücksetzen, Profile zusammenführen), Kalender-Gesamtübersicht mit Filtern, **Drehtag-Finder** |

## Schnellstart

Voraussetzung: **Node.js 20 oder neuer**.

```bash
npm install
npm start          # → http://localhost:3000
npm test           # Qualitätskontrolle (Zugang, Seiten, Notizen, Kalender)
```

**Speicherort der Daten** (Profile, Notizen, Kalender, Codes, Porträts):

- **Mit `TURSO_DATABASE_URL` und `TURSO_AUTH_TOKEN`:** in einer kostenlosen Turso-Datenbank in der Cloud. Die Daten bleiben erhalten, auch wenn der Server neu startet.
- **Ohne diese Angaben:** in der lokalen Datei `./data/portal.db` (Ordner über `DATA_DIR` änderbar).

## Kostenlos online stellen (geht komplett vom Handy aus)

Die Seite läuft dabei kostenlos bei **Render**, die Daten liegen kostenlos bei **Turso**. Eine Kreditkarte brauchst du für beide nicht.

**1. Datenbank anlegen (Turso)**

1. **turso.tech** öffnen, „Sign up“ wählen und dich mit GitHub anmelden.
2. Eine **neue Datenbank** anlegen, Name z. B. `michael-garcia`, Region möglichst in Europa (z. B. Frankfurt).
3. Auf der Seite der Datenbank die **URL** kopieren. Sie beginnt mit `libsql://…turso.io`.
4. Dort ein **Token** erzeugen („Create Token“ bzw. „Generate Token“) und ebenfalls kopieren.

**2. Seite anlegen (Render)**

1. **render.com** öffnen und dich mit GitHub anmelden.
2. **New + → Blueprint** wählen, dann das Repository `matthew` und den Branch mit dem Portal auswählen.
3. Die abgefragten Felder ausfüllen:
   - `TURSO_DATABASE_URL`: die URL aus Schritt 1.3
   - `TURSO_AUTH_TOKEN`: das Token aus Schritt 1.4
   - `ADMIN_PASSWORD`: dein Admin-Passwort, mindestens 10 Zeichen
   - `TEAM_CODE`: der Einladungscode für Cast und Crew
4. **Apply** tippen und warten, bis „Live“ erscheint. Render zeigt dir dann die Adresse, z. B. `https://michael-garcia-portal.onrender.com`.

**Was du beim kostenlosen Tarif wissen musst:**

- Nach etwa 15 Minuten ohne Besuch schläft die Seite ein. Der nächste Aufruf dauert dann rund eine Minute, danach läuft sie normal.
- Die Daten bleiben trotzdem erhalten, weil sie bei Turso liegen.
- Im Admin-Bereich unter „Übersicht“ steht eine Warnung, falls die Datenbank nicht verbunden ist.

## Nach dem ersten Start: Platzhalter ersetzen

Beim ersten Start werden **Platzhalter** angelegt. Der Admin-Bereich zeigt Warnungen, bis alle ersetzt sind.

1. `/admin` öffnen und mit dem Admin-Passwort `regie-admin-2026` anmelden (oder vorher `ADMIN_PASSWORD` setzen).
2. **Einstellungen → Admin-Passwort** ändern.
3. **Einstellungen → Team-Einladungscode** ändern (Platzhalter `CREW-2026`). Diesen Code bekommen Cast und Crew zur Registrierung.
4. **Rollen & Codes:** Für jede Rolle einen eigenen Code setzen oder „Zufallscode erzeugen“ nutzen und diesen der jeweiligen Person geben.

Platzhalter-Rollencodes (Groß-/Kleinschreibung egal):

| Rolle | Platzhaltercode |
| --- | --- |
| Michael Garcia | `VISION-1307` |
| Riah Lee Thomsen | `POPCORN-0505` |
| Das Innere Ich | `SCHICKSAL-0001` |
| Elijah | `OBERARZT-1503` |
| T | `GLEIS-2445` |
| Mr. Martinez | `KIOSK-2050` |
| Der Tierarzt | `PLATTE-4311` |
| Die Kellnerin | `TASSE-0408` |
| Der Dieb | `TASCHE-1112` |
| Frau am Bahnsteig | `BAHNSTEIG-3131` |
| Die Maskierten | `MASKE-3840` |
| Saxofonist | `JAZZ-2626` |

Codes werden nur als scrypt-Hash gespeichert. Ein geänderter Code wird einmal angezeigt; danach kann er nur neu gesetzt werden. Ein Codewechsel beendet sofort alle offenen Sitzungen dieser Rolle. Derselbe Code kann nie zwei Rollen gegeben werden.

## Porträts

Bis echte Fotos oder KI-generierte Porträts vorliegen, zeigt jede Rolle ein **filmisches Konzeptbild**. Es ist eine Silhouette mit Licht, Farbe und einem Motiv aus den Szenen der Figur, zum Beispiel Spiegel, Rauch, Scheinwerfer oder Plattenspieler.
Echte Bilder lädst du unter **Admin → Rollen & Codes → Bild hochladen** hoch, auch direkt vom Handy aus der Fotogalerie. Am besten eignet sich ein Bild im Hochformat 3:4. Der Browser verkleinert es automatisch, und es wird in der Datenbank gespeichert.

## Sicherheit

- **Serverseitige Zugriffskontrolle** für alles: HTML-Seiten, Rollen-API, PDF-Auszüge, Szenentexte, Notizen, Kalender, Admin-API. Direkte URL-Aufrufe fremder Rollen zeigen nur die Code-Abfrage. Die API antwortet dann mit `403`.
- Drehbuch-PDF und Analyse-Daten liegen **außerhalb** des öffentlichen Ordners. Im Frontend-JavaScript stehen weder Codes noch Drehbuchinhalte.
- Passwörter und Codes werden mit scrypt gehasht (eigener Salt pro Eintrag). Sitzungen liegen serverseitig, das Cookie ist `HttpOnly`, `SameSite=Lax` und hinter HTTPS `Secure`.
- Rate-Limit bei Code-, Passwort- und Registrierungsversuchen. CSRF-Schutz über einen eigenen Header. Strikte Content-Security-Policy.
- Kalender: Normale Nutzer lesen und schreiben ausschließlich ihre eigenen Einträge. Die Gesamtübersicht und der Drehtag-Finder sind nur für Admins.

## Deployment (andere Anbieter)

Das Portal läuft auf jedem Node-Server. Die Daten liegen entweder in einer Turso-Datenbank (dann sind Neustarts egal) oder in `DATA_DIR`, der in diesem Fall dauerhaft gespeichert sein muss.

```bash
docker build -t michael-garcia-portal .
docker run -p 3000:3000 -v mg-data:/app/data -e ADMIN_PASSWORD='…' -e TEAM_CODE='…' michael-garcia-portal
```

| Variable | Bedeutung |
| --- | --- |
| `PORT` | Port (Standard 3000) |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | Kostenlose Cloud-Datenbank (empfohlen) |
| `DATA_DIR` | Ordner für die lokale Datenbank, wenn kein Turso verbunden ist (Standard `./data`) |
| `ADMIN_PASSWORD` | Admin-Passwort beim allerersten Start (sonst Platzhalter) |
| `TEAM_CODE` | Team-Einladungscode beim allerersten Start (sonst Platzhalter) |
| `NODE_ENV=production` | aktiviert `Secure`-Cookies und `trust proxy` (für HTTPS hinter einem Proxy) |
| `COOKIE_SECURE`, `TRUST_PROXY` | optional, um diese Werte einzeln zu überschreiben |

## Drehbuch aktualisieren

1. Neue Fassung als `private/drehbuch.pdf` ablegen.
2. `npm run analyze` ausführen. Das liest Szenen, Dialoge, Drehorte und die Präsenz jeder Figur pro Seite aus dem PDF und schreibt `server/data/script.json`.
3. Server neu starten und unter **Admin → Vollständigkeit** prüfen. Dort steht, ob jeder Dialog seiner Rolle zugeordnet ist.

So funktioniert die Zuordnung:

- Eine Seite gehört zu einer Rolle, wenn die Figur dort **spricht** oder in einer **Regieanweisung genannt** wird.
- Lücken innerhalb einer Szene werden geschlossen.
- Begründete manuelle Ergänzungen stehen in `tools/script-config.js`, zum Beispiel „Michaels Antwort ist direkt an Riah gerichtet“.
- Im Admin-Bereich kannst du jede Seite zusätzlich per Klick zuordnen oder entfernen.

## Kreativkonzept

Die visuelle Identität kommt aus dem Drehbuch und nicht aus einem Template:

- **Nacht & Neon:** Fast schwarzer Grund mit dem Licht einer U-Bahn-Station. Ein Lichtstreifen zieht wie ein vorbeifahrender Zug durch den Hero (Szene 5 und 8).
- **Der Spiegel:** Unter dem Titel steht sein verschwommenes Spiegelbild, leicht versetzt. Es verweist auf das Spiegelbild, „das sich nicht mitbewegt“ (Szene 4).
- **Visionen:** Der Titel erscheint aus der Unschärfe. Ab und zu flackert ein kurzer Farbversatz auf, wie Michaels verzerrte Wahrnehmung.
- **Blut als einziger Akzent:** Ein tiefes Rot (`#a3201d`) wird sparsam eingesetzt: für den aktiven Zustand, die „Schicksalslinie“ und die eigenen Dialoge im Probenmodus.
- **Schreibmaschinen-DNA:** Labels und der Probenmodus nutzen Courier Prime, die Schrift des Drehbuchs. Dazu kommen Cormorant Garamond für das Filmische und Inter Tight für die Bedienung.
- **Filmkorn und Vignette** über allem, außer über den Originalseiten. Die bleiben unberührt.

## Projektstruktur

```
server/            Express-Server, API, Sessions, Kalenderlogik, PDF-Auszüge
server/data/       script.json (Analyse) + characters.js (Rollenprofile mit Seitenbelegen)
tools/             Drehbuchanalyse (npm run analyze)
public/            HTML, CSS, JS (keine Drehbuchinhalte)
private/           Original-Drehbuch (nicht öffentlich ausgeliefert)
test/              Automatische Tests
```
