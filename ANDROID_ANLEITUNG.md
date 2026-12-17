# Break & Rank als Android-App im Google Play Store

Die Android-App ist eine **Trusted Web Activity (TWA)**: eine dünne Android-Hülle, die
`https://billard-app.vercel.app` im Vollbild öffnet. Es gibt **keinen zweiten Code**:

- Jede Änderung, die auf `main` landet, ist sofort auch in der Android-App (Vercel wie bisher).
- Eine neue Store-Version braucht es nur, wenn sich die Hülle ändert (Name, Symbol, Farben, Paketname).
- Push, Login-Links, Offline-Modus und Updates funktionieren wie in der installierten Web-App.

Was im Projekt schon vorbereitet ist:

| Datei | Zweck |
|---|---|
| `android/twa-manifest.json` | Bauplan der Hülle für Bubblewrap (Name, Farben, Symbole, Adresse, Paketname) |
| `android/.gitignore` | hält Signierschlüssel und Build-Dateien aus dem Repo |
| `scripts/makeAssetLinks.mjs` | erzeugt `public/.well-known/assetlinks.json` aus den Fingerabdrücken |
| `vercel.json` | liefert `assetlinks.json` mit dem richtigen Typ aus |
| `public/datenschutz.html` | öffentliche Datenschutzerklärung (der Play Store verlangt eine URL) |
| `public/android.html` | Download-Seite für Mitglieder (Obtainium, APK, Web-App) |
| `scripts/releaseApk.ps1` | lädt die signierte APK als GitHub-Release hoch (für Obtainium) |
| `vite.config.js` | Service Worker liefert diese beiden Adressen nicht als App-Seite aus |

---

## 0. Vorher entscheiden

1. **Paketname** – steht in `android/twa-manifest.json` als `at.breakandrank`.
   **Er kann nach der ersten Veröffentlichung NIE mehr geändert werden.** Jetzt anpassen, falls gewünscht
   (nur Kleinbuchstaben, Ziffern, Punkte, z. B. `at.deinverein.breakandrank`).
2. **Adresse** – die App hängt fest an `billard-app.vercel.app`. Wechselt ihr später auf eine eigene
   Domain, braucht es eine neue Store-Version (und `assetlinks.json` muss auf der neuen Domain liegen).
   Wer ohnehin eine eigene Domain will: **vorher** umstellen.
3. **Datenschutzseite** – `public/datenschutz.html` bitte lesen. Sie entspricht der Erklärung in der App,
   ergänzt um Profilfoto, Telefonnummer, Push und Standort (wird nur auf dem Gerät genutzt). Ändert sich
   etwas, beide Stellen anpassen (`src/components/LegalModal.jsx`).

## 1. Werkzeuge installieren (einmalig, Windows)

```powershell
npm install -g @bubblewrap/cli
```

Beim ersten Aufruf fragt Bubblewrap, ob es das **Java-JDK 17** und das **Android SDK** selbst
herunterladen soll – mit „Ja“ beantworten (landet unter `%USERPROFILE%\.bubblewrap`).

## 2. Upload-Schlüssel erzeugen (einmalig)

Im Ordner `android`:

```powershell
cd android
```

```powershell
& "$env:USERPROFILE\.bubblewrap\jdk\jdk-17*\bin\keytool.exe" -genkeypair -v -keystore breakandrank-upload.keystore -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

(Falls der Pfad nicht passt: `keytool` aus irgendeinem installierten JDK nehmen.)

- Zwei Passwörter vergeben und **sicher aufbewahren** (Passwort-Manager).
- Die Datei `breakandrank-upload.keystore` **sichern** (nicht im Repo, `.gitignore` verhindert das).
  Mit „Play App Signing“ (Schritt 5) ist ein verlorener Upload-Schlüssel ersetzbar, aber mühsam.

## 3. Android-Projekt erzeugen und bauen

Weiter im Ordner `android`:

```powershell
bubblewrap update
```

```powershell
bubblewrap build
```

- `update` erzeugt das Android-Projekt aus `twa-manifest.json`. Klappt das nicht, stattdessen
  `bubblewrap init --manifest https://billard-app.vercel.app/manifest.webmanifest` aufrufen und die
  Fragen mit den Werten aus `twa-manifest.json` beantworten (Paketname, Schlüssel `./breakandrank-upload.keystore`, Alias `upload`).
- `build` fragt die beiden Passwörter und erzeugt:
  - `app-release-bundle.aab` → das lädst du in den Play Store hoch
  - `app-release-signed.apk` → zum direkten Ausprobieren am eigenen Handy

## 4. Google-Play-Entwicklerkonto

1. https://play.google.com/console – Konto anlegen (einmalig 25 $, Identitätsprüfung mit Ausweis).
2. **Achtung, neue Privatkonten:** Google verlangt vor der Veröffentlichung einen **geschlossenen Test mit
   mindestens 12 Testern über 14 Tage**. Ein Organisationskonto (z. B. für den Verein, braucht eine
   D-U-N-S-Nummer) ist davon befreit. Für einen Verein sind 12 Tester meist leicht zu finden.

## 5. App anlegen und erste Version hochladen

1. „App erstellen“: Name **Break & Rank**, Sprache Deutsch, App (nicht Spiel), kostenlos.
2. **Play App Signing** aktiviert lassen (Standard).
3. Unter „Testen → Geschlossener Test“ (bzw. „Interner Test“ zum Ausprobieren) einen Release anlegen
   und `app-release-bundle.aab` hochladen.

## 6. Verknüpfung Web ↔ App (sonst erscheint oben eine Browser-Adressleiste)

1. Play Console → **Test und Release → Einrichtung → App-Integrität → App-Signatur**:
   dort stehen zwei **SHA-256-Fingerabdrücke** (App-Signaturschlüssel und Upload-Schlüssel).
2. Im Projekt (auf `test`):

   ```powershell
   node scripts/makeAssetLinks.mjs AA:BB:...:FF 11:22:...:99
   ```

   (beide Fingerabdrücke, mit Leerzeichen getrennt) – das schreibt `public/.well-known/assetlinks.json`.
3. Committen, auf `test` und dann auf `main` bringen (die App öffnet die **Prod**-Adresse).
4. Prüfen: `https://billard-app.vercel.app/.well-known/assetlinks.json` muss die Datei zeigen, und
   https://developers.google.com/digital-asset-links/tools/generator mit Domain + Paketname + Fingerabdruck
   muss „Success“ melden.
5. App am Handy neu starten – die Adressleiste ist weg.

## 7. Store-Eintrag ausfüllen

| Feld | Inhalt |
|---|---|
| Kurzbeschreibung (80 Zeichen) | z. B. „Billard-Rangliste für deinen Verein: Matches, Ratings, Turniere, Erfolge.“ |
| Beschreibung | Matches eintragen und bestätigen, Elo-Rating je Disziplin, Turniere und Winner Stays, Live-Treffpunkte, Clubs, Regelkunde mit Animationen, Quiz, Erfolge |
| App-Symbol | 512 × 512 PNG – `public/icon-512.png` |
| Vorstellungsgrafik | 1024 × 500 PNG (muss neu gestaltet werden) |
| Screenshots | mind. 2 Handy-Screenshots (z. B. Statistik, Neues Match, Turnier, Live) |
| Kategorie | Sport |
| Datenschutzerklärung | `https://billard-app.vercel.app/datenschutz.html` |
| Konto löschen (URL) | `https://billard-app.vercel.app/datenschutz.html#loeschen` |
| Kontakt-E-Mail | dalaunge@gmx.at (oder eine Vereinsadresse) |

**Fragebögen in der Play Console:**

- *App-Zugriff:* Die App braucht ein Konto → Zugangsdaten eines **Test-Kontos auf Prod** für die Google-Prüfer
  angeben (nicht das Test-Admin-Konto des Test-Projekts).
- *Werbung:* Nein.
- *Inhaltseinstufung:* Fragebogen ausfüllen (keine Gewalt, kein Glücksspiel; Nutzer können miteinander
  interagieren / Texte teilen → „Ja“).
- *Zielgruppe:* ab 13 bzw. 16 (kein Kinderangebot).
- *Datensicherheit:* erhoben werden E-Mail, Name, Nutzerinhalte (Ergebnisse, Texte, Fotos),
  optional Telefonnummer, App-Interaktionen; **nicht** geteilt, **nicht** für Werbung,
  Übertragung verschlüsselt (HTTPS), Löschung möglich. Standort: nur ungefähr/genau **auf dem Gerät**,
  nicht erhoben → „nicht erhoben“.

## 8. Später: neue Store-Version

Nur nötig, wenn sich die Hülle ändert. Dann in `android/twa-manifest.json` **`appVersionCode` um 1 erhöhen**
(und `appVersionName` anpassen), `bubblewrap update`, `bubblewrap build`, neue `.aab` hochladen.
Ein neuer Signierschlüssel darf NIE verwendet werden – immer derselbe Upload-Schlüssel.

## 9. Ohne Play Store: GitHub-Release + Obtainium

Für Mitglieder ohne Google-Konto (oder bevor die App im Play Store ist). Dieselbe App, direkt aus den
GitHub-Releases dieses (öffentlichen) Repos; **Obtainium** erkennt neue Releases und aktualisiert automatisch.

**Download-Seite für Mitglieder:** `https://billard-app.vercel.app/android.html` (`public/android.html`, Deutsch/Englisch
nach Gerätesprache): Knopf „In Obtainium hinzufügen“, Direkt-Download der APK, Hinweis auf die Web-App.

**Veröffentlichen** (nach `bubblewrap build` in `android/`; die GitHub-CLI `gh` muss angemeldet sein):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/releaseApk.ps1 -Notes "Erste Version"
```

- legt den Release `android-v<appVersionCode>` an und hängt die APK immer als **`break-and-rank.apk`** an, damit
  `https://github.com/DaLaunge/billard-app/releases/latest/download/break-and-rank.apk` stets die neueste ist;
- bricht ab, wenn es den Tag schon gibt (dann wurde `appVersionCode` in `twa-manifest.json` nicht erhöht).

**Wichtig:**

- Die APK ist mit **deinem Upload-Schlüssel** signiert, die Play-Store-Version mit **Googles** Schlüssel
  (Play App Signing). Darum gehören **beide** Fingerabdrücke in `assetlinks.json`
  (`node scripts/makeAssetLinks.mjs <App-Signatur> <Upload>`; ohne Play-Konto den Upload-Fingerabdruck mit
  `keytool -list -v -keystore android/breakandrank-upload.keystore` auslesen), sonst zeigt die APK eine Adressleiste.
  Und Play- und GitHub-Version lassen sich **nicht übereinander** installieren: zum Wechseln erst deinstallieren
  (die Daten liegen im Konto, nichts geht verloren).
- Obtainium-Updates funktionieren nur, solange **immer derselbe Upload-Schlüssel** signiert.
- Andere GitHub-Releases in diesem Repo würden Obtainium verwirren; die Web-Versionen bekommen bewusst **keine** Releases.
  Falls doch: in Obtainium unter „Filter für Release-Titel“ `^Android` eintragen.

## 10. Eigenes F-Droid-Verzeichnis

Ins **offizielle** F-Droid kommt die App nicht ohne Weiteres (F-Droid baut selbst aus freiem Quellcode;
eine Hülle um eine Webseite, die Chrome braucht, wird dort meist abgelehnt). Darum gibt es ein **eigenes
Verzeichnis** unter `https://billard-app.vercel.app/fdroid/repo`: Nutzer fügen es einmal in F-Droid hinzu und
bekommen Updates darüber. Es enthält dieselbe APK wie der GitHub-Release (dein Upload-Schlüssel).

| Datei | Zweck |
|---|---|
| `fdroid/metadata/at.breakandrank.yml` | Store-Eintrag (Name, Beschreibung, Kategorie, Hinweise „braucht Server/Browser“) |
| `fdroid/config.example.yml` | Vorlage für `fdroid/config.yml` |
| `scripts/fdroidRepo.ps1` | APK übernehmen, Index bauen + signieren, nach `public/fdroid/repo` kopieren, Fingerabdruck in `android.html` eintragen |

**Einmalig einrichten**

1. **fdroidserver** installieren. Unter Windows am zuverlässigsten in WSL (Ubuntu):

   ```powershell
   wsl --install -d Ubuntu
   ```

   danach in Ubuntu: `sudo apt install fdroidserver`. (Alternativ `pip install fdroidserver` in Windows –
   braucht zusätzlich das Android-SDK aus Bubblewrap in `ANDROID_HOME`.)
2. Im Ordner `fdroid/` den Schlüssel des Verzeichnisses erzeugen:

   ```powershell
   wsl fdroid init
   ```

   Das legt `config.yml` und `keystore.p12` an (beide git-ignoriert). **Beide sichern** – geht der Schlüssel
   verloren, müssen alle Nutzer das Verzeichnis neu hinzufügen. Danach die Zeilen `repo_url`, `repo_name`,
   `repo_icon`, `repo_description` und `archive_older` aus `config.example.yml` in `config.yml` übernehmen.

**Jede neue APK** (nach `bubblewrap build`, gleiche Version wie im GitHub-Release):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/fdroidRepo.ps1 -Fdroid "wsl fdroid"
```

Dann `public/fdroid/` und `public/android.html` committen und auf `test` → `main` bringen. Beim ersten Mal trägt
das Skript den Fingerabdruck in die Download-Seite ein – erst dann erscheint dort die Karte „Mit F-Droid“.

**Wichtig:** Es wird nur die neueste APK aufgehoben (`archive_older: 0`), jede liegt sonst dauerhaft im Git-Repo
(~1–2 MB). F-Droid-, GitHub- und Play-Version: F-Droid und GitHub sind dieselbe Datei (gleicher Schlüssel,
gegenseitig updatebar), die Play-Version lässt sich wegen Googles Schlüssel nicht darüber installieren.
Der Service Worker cacht `/fdroid` nicht vor und liefert es immer vom Server.

## Gut zu wissen

- **Push** läuft in der TWA über die Benachrichtigungen von Chrome, angezeigt unter dem App-Namen
  (`enableNotifications: true`). Am Code muss nichts geändert werden.
- **Login-Links aus der Mail** öffnen die App, sobald `assetlinks.json` stimmt (sonst Chrome).
- Ohne Chrome (oder anderen TWA-fähigen Browser) auf dem Handy öffnet die Hülle die Seite als
  „Custom Tab“ (`fallbackType: customtabs`) – funktioniert, aber mit Leiste.
- Das iOS-spezifische Ziehen-zum-Aktualisieren bleibt aus (nur iPhone-Home-Bildschirm).
