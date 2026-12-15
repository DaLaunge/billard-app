# Testkatalog Break & Rank

Stand: 2026-11-01, Version 428, Testprojekt (`hadamdvpnwslztsxmwdr`), Login `test@test.at` (Admin).
Ziel: Alles läuft **vollautomatisch** (Browser-Pane, JavaScript im Seitenkontext, keine Handgriffe).
**Ausgenommen (braucht Nutzerhandlung):** Speichern/Teilen von PDFs und CSV in eine Datei, System-Teilen-Menü, Push-Berechtigung, Kamera/QR-Scan. Der PDF-Bau selbst wird nur als Blob (Typ + Größe) geprüft.

**Sprachprüfung gehört zu JEDEM Test (Stefan 2026-12-04: „Die App muss immer auf Deutsch und Englisch gleich gut bedienbar bleiben“):** vor dem Test `node scripts/checkI18n.mjs` (muss „Alles uebersetzt.“ melden), und jeden geprüften Ablauf zusätzlich auf Englisch ansehen (`localStorage.lang = "en"`, neu laden): keine deutschen Reste, keine abgeschnittenen Texte/Knöpfe (Englisch ist oft länger), Sinn der Übersetzung stimmt. Danach `lang` zurück auf `de`.

Ergebnis: ✅ bestanden · ⚠️ Beobachtung (kein Fehler) · 🔧 Fehler gefunden und behoben · ⏭️ bewusst nicht automatisiert

## 0. Vorbereitung und Messwerkzeuge
- Dev-Server `billard-app` (Port 5173), Fenster per `resize_window`.
- Animationen für Messungen abschalten (`*{animation:none!important;transition:none!important}`): das Browser-Pane spielt Animationen nicht ab, ein Seitenübergang bleibt sonst bei +56 px stehen und täuscht Überstand vor.
- Fetch-Hook für Antworten ungleich 2xx (`__bad`), Konsole auf Fehler lesen.
- Menü: am PC fest links, am Handy über `.burger-btn`. Eingabe-Screens (Match, Zähler) blenden das Menü aus, Rückweg nur über „Zurück/Zur Rangliste/Zurück zum Turnier“.
- Größen: 1280×800, 1024×768, 768×1024, 375×812, 812×375, 667×375.

## 1. Layout-Rundlauf (jedes Menü × jede Größe)
Prüfung je Menü: kein horizontaler Überstand (`scrollWidth - clientWidth = 0`), Karten gleich breit und bündig (Handy hoch: x=12, Breite 351), keine Konsolenfehler.
Menüs: Statistik, Turniere, Live, Identität, Meine Erfolge, Meine Zahlen, Einstellungen, Clubs, Spieler einladen, Verwaltung, Regelkunde, Neues Match.

| ID | Größe | Ergebnis |
|---|---|---|
| L-01 | 1024×768 (alle 11 Menüs) | ✅ |
| L-02 | 375×812 (alle 12) | ✅ Karten x=12/351 |
| L-03 | 812×375 (alle 11) | ✅ Karten x=12/778 |
| L-04 | 1280×800 | ✅ |
| L-05 | 768×1024, 667×375 | ✅ (Turnierscreens, frühere Läufe) |
| L-06 | Segmentleisten (>4 Einträge) | ⚠️ scrollen waagrecht, gewollt |

## 2. Neues Match
| ID | Test | Ergebnis |
|---|---|---|
| M-01 | Einzel 8 Ball: Gegner wählen, Match starten, 4:2, Beenden, Prüfen, Speichern | ✅ „Wartet auf Bestätigung“ |
| M-02 | Protokoll ansehen (Stände, Zeiten, Dauer) | ✅ ⚠️ „Spielzeit 9 Sek“ > „Gesamtdauer 8 Sek“ (Rundung, harmlos) |
| M-03 | Doppel: Partner + 2 Gegner, 3:5, speichern | ✅ „wartet auf drei andere“ |
| M-04 | 14/1: Ziel 50, Anstoß, Rack ausgeschossen, Fehler (Dialog Kugelzahl), Safe, Foul, Rückgängig, vorzeitig beenden | ✅ Serien/Fouls/Durchschnitt stimmen |
| M-05 | Disziplinwechsel mit Zählstand → Rückfrage „Disziplin wechseln?“ | ✅ |
| M-06 | Zusatzzähler (Fluke, Foul) zählen und speichern | 🔧 siehe 12.1 |
| M-07 | Siegchance im Zähler vs. Erwartung im Prüfschritt (60 % / 65 %) | ⚠️ zwei verschiedene Rechnungen (Disziplin- vs. Gesamt-Rating), erklärbar |
| M-08 | Turnier-Match über „Melden“ (feste Disziplin), speichern, „Jetzt direkt bestätigen“ | ✅ „Bestätigt!“ |
| M-10 | Anstoß-Queue im Zähler: nur bei der Seite mit Anstoß sichtbar, die andere Seite leer; solange tauschbar ist die Queue ein Knopf (Antippen gibt den Anstoß der anderen Seite); Winner Stays ebenso | ✅ 427.62 |
| M-11 | Zähler (Winner Stays, Neues Match): die Plus/Minus-Kapseln sitzen mittig unter dem Avatar ihrer Person (Mittelpunkte gleich bei 1280, 812×375, 375), Tasten mindestens 44 px hoch/breit, Haken bleibt in der Mitte, kein Überstand | ✅ 427.63 |
| M-09 | Ghost-Match, Gast anlegen, QR-Panel, Sortierung/Anzahl, Ballanimation | ⏭️ nicht in diesem Lauf (Kamera/Handgriffe) bzw. früher geprüft |

## 3. Turniere
| ID | Test | Ergebnis |
|---|---|---|
| T-01 | Anlegen K.o. mit Tischen von–bis | ✅ |
| T-02 | Anmeldung: Vorschläge antippen, „n Spieler hinzufügen“, Vorschlagsliste füllt nach | ✅ |
| T-03 | Selbst anmelden/abmelden (Anmelden ↔ Abmelden) | ✅ |
| T-04 | Starten mit Bestätigungsdialog | ✅ |
| T-05 | Jeder gegen jeden (4 Spieler): Tabelle, Ergebnis eintragen, Nichterscheinen (Spieler scheidet für alle Partien aus), Rundenabschluss, „Korrekturen noch möglich“, „Turnier bestätigen“ | ✅ ⚠️ Walkover erscheinen in „Längste Wartezeiten“ |
| T-06 | Doppel-K.o. (Gewinner-/Verliererbaum, Finale, Rückspiel) bis zum Ende | ✅ 6 Spiele, Sieger Odko |
| T-07 | K.o. mit eigener Teilnahme: „Melden“ → Match-Screen → zurück | ✅ |
| T-08 | Turnierbericht (kompakt, vollständig), PDF-Blob (application/pdf, 6,5 KB) | ✅ |
| T-09 | PDF/CSV auf Datenträger speichern | ⏭️ braucht Nutzerhandlung |
| T-10 | Winner Stays Einzel und Doppel (laufend/beendet), Pause, Hinzufügen, QR-Panel | ✅ (Lauf vor 427.48) |
| T-13 | Winner Stays Doppel: Spieler hinzufügen → Avatar-Kacheln, zwei antippen bilden das Team (Paar-Vorschau, dritte Wahl ersetzt die älteste, Button erst bei genau 2 aktiv), „Team hinzufügen“, Warteschlange zeigt „Adrian & Din“ | ✅ 427.50 |
| T-14 | Turniergrafik: passt sich beim Öffnen automatisch in Breite und Höhe ein (kein Scrollen), Knopf „An Bildschirm anpassen“ nach manuellem Zoom/100 %, auch nach Maximieren und Größenänderung (1280, 1024, 375) | ✅ 427.52 |
| T-15 | Turnier mit Baum startet immer in der Grafik (auch wenn es in der Anmeldung noch keinen Baum gab); eigene Wahl „Liste“/„Teilnehmer“ bleibt | ✅ 427.52 |
| T-16 | Turnier beenden (Raster-Formate): EIN Flaggen-Knopf, EIN Klick: Rückfrage mit Hinweis „keine Änderungen und Korrekturen mehr möglich“, beendet und sperrt in einem Zug; Knopf danach weg (Turnier das von selbst endet: derselbe Knopf sperrt nur noch); Zoomgruppe ohne „Zurücksetzen“ | ✅ 427.54 |
| T-17 | Turniergrafik: Kopfzeile mit Knöpfen hat 12 px Abstand zum Baum; Tisch-Labels liegen vollständig im Rahmen (auch oberste Box im einfachen K.o.) und überdecken keine Box | ✅ 427.55 |
| T-18 | Zoom-Knöpfe der Turniergrafik erscheinen am PC auch auf Geräten, die „coarse pointer“ melden (Touch-Laptop); nur ≤ 640 px Breite ersetzt der Einpassen-Knopf rechts die Gruppe | ✅ 427.56 |
| T-19 | Kopfzeilen-Konsistenz über alle Modi und Zustände (K.o., Doppel-K.o., Jeder gegen jeden, Winner Stays Einzel/Doppel × Anmeldung/laufend/beendet/gesperrt) in 4 Größen (1280, 1024, 375, 812×375): feste Reihenfolge Bildschirm-an → QR → Spieler hinzufügen → Start/Start rückgängig/Beenden → Bericht → Löschen; Bildschirm-an-Knopf in jedem Screen an derselben Stelle; Info-Zeile nur aus Symbolen (Format, Disziplin, Modus, Status, Schloss/Stift, Turnierleitung) und einzeilig; kein Überstand | ✅ 427.59 |
| T-20 | Panels QR und Spieler hinzufügen: gleiche Reihenfolge, unabhängig auf-/zuklappbar, in Anmeldung und Winner Stays | ✅ 427.59 |
| T-21 | Winner Stays beendet: Bericht-Knopf in der Kopfzeile springt zum Protokoll; Turnierliste: Turnierleitung als Pfeifen-Symbol | ✅ 427.59 |
| T-22 | Turniergrafik: Abschnittsnamen (Gewinnerbaum, Verliererbaum, Finale) und Tisch-Labels überlappen sich nicht untereinander und keine Box (gemessen an K.o., Doppel-K.o. mit 4 und 8 Spielern) | ✅ 427.60 |
| T-11 | Kopfzeile: Info + Turnierleitung eine Zeile, Umbruch nur bei Platzmangel, Glühbirne | ✅ |
| T-12 | Gast über Turnier-QR (`?turnier=`), Gast-Screens | ⏭️ Fremd-Login/QR nötig |

## 4. Statistik
| ID | Test | Ergebnis |
|---|---|---|
| S-01 | Alle Kapitel (seit 445.1 fünf): Rating (Jackpot oben, Spalte „30 Tage“ sortierbar), Siege, Tempo, Verlauf, Matches; Leiste passt auf 375 px in eine Zeile, auch auf Englisch | ✅ 445.1 |
| S-02 | Filter Alle/8/9/10/14-1/Heyball × Einzel/Doppel | ✅ keine Fehler |
| S-03 | Spielerprofil aus der Rangliste öffnen (Erfolge, Zahlen, Angstgegner) | ✅ |
| S-04 | Hinweis „4 gemeldete Matches warten auf Bestätigung“ | ✅ |
| S-05 | Auszeichnungen des Monats (seit 445.1 im Menü „Rekorde“): Pfeile zurück/vor, Werte plausibel gegen Rating-Verlauf, Einzahl „1 Sieg“ (438.1) | ✅ |
| S-06 | Rating-Verlauf vollständig: `snapCache` hat so viele Zeilen wie `rating_snapshots`, jüngster Tag = heute, keine Duplikate (438.1) | ✅ |
| S-07 | Rating-Reiter: Schwerter-Icon bei jedem anderen Spieler, nicht in der eigenen Zeile; Tipp → Rückfrage (438.2) | ✅ |
| S-08 | Beamer-Ansicht: Fernseher-Icon öffnet Vollbild-Rangliste, 2 Spalten ab 13 Zeilen, kein waagrechtes Scrollen, Club-Auswahl (438.2) | ✅ |
| S-09 | Auszeichnungen der Woche / Beamer mit Club-Auswahl zeigen nur Mitglieder (438.2) | ✅ |

## 5. Weitere Menüs
| ID | Test | Ergebnis |
|---|---|---|
| X-01 | Meine Zahlen: Ratings, Rekorde, Gegner, Historie, Fun | ✅ |
| X-01b | Menü „Rekorde“: Allzeit-Rekorde, Fun-Rekorde (nur mit Zähler-Daten), Auszeichnungen des Monats; Burger-Knopf sichtbar, Karten ziehbar, als Startseite wählbar (braucht `2026-12-08_records_menu.sql`) | ✅ 445.1 (ohne Startseite) |
| X-02 | Meine Erfolge: 10 Kategorien (inkl. Disziplinen, Ghost, Regelkunde) | ✅ |
| X-03 | Einstellungen: 5 Kapitel, Sprache DE↔EN und zurück | ✅ |
| X-04 | Verwaltung: Matches, Feedback, Mitglieder, Clubs, Standorte, System | ✅ |
| X-05d | Saison-Designs (445.5, `lib/seasonSkins.js`): Einstellungen → Aussehen zeigt NUR die gerade laufenden (Schneemann 20.11.–26.12., Silvester 26.12.–10.1., Valentinstag 7.–21.2., Ostern ±14 Tage, Halloween 1.10.–15.11.) mit „bis …“; Antippen färbt die App sofort und setzt das Symbol auf die eigene Kugel (auch in Listen bei anderen); nach dem Fenster kommt das vorige Design (auch „Eigenes“) zurück. Fenster prüfen: `activeSeasons(new Date(...))` per `import("/src/lib/seasonSkins.js")`. Ohne Migration `2026-12-15_season_skins.sql`: Hinweis „noch nicht freigeschaltet“ | |
| X-05e | Saison-Effekte (445.6, `lib/seasonFx.js`, `SeasonFx.jsx`): mit laufendem Saison-Design (eigenes theme_key) liegt ein Canvas `.season-fx` über der App (z 50, keine Klicks), NICHT im Match/Winner Stays, nicht bei „Bewegung reduzieren“; Schalter Effekt + „Folgt der Lage“ unter Aussehen (iPhone fragt die Sensor-Erlaubnis beim Einschalten). Handy: kippen = Schnee zur tieferen Seite, über Kopf = nach oben, schütteln = Gestöber; Silvester: Tipp auf freie Fläche = Rakete. Ohne Sensor: `deviceorientation`-Events mit beta/gamma per Skript auslösen | |
| X-05f | Saison-Angebot (445.7): Spieler OHNE laufendes Saison-Design bekommt ~3 s nach dem Start (Hauptseite, kein Tutorial/Neuigkeiten/Entwurf; im neuen Layout nur, wenn noch kein anderes Start-Popup kam) ein Popup in Saisonfarben mit laufendem Effekt als Vorschau. „Verwenden“ speichert das Design (vorheriges als Rückfall), „Nein danke“ zeigt den Hinweis auf Aussehen; beide werden je Fenster gemerkt (`localStorage` `seasonOffer:<playerId>`, z. B. `snowman:2026`), nach Neuladen kein zweites Angebot. Erneut testen: Schlüssel löschen und Design auf ein normales stellen | |
| X-05g | Neigung deutlich (445.8): Handy aufrecht halten, leicht zur Seite kippen = Schnee fegt sofort sichtbar (Schlieren) zur Seite und kommt bei gehaltener Lage langsam wieder ins normale Fallen; Hinweis „Kipp dein Handy!“ (wackelndes Handy) erscheint ~1 s nach dem Start bis zum ersten Kippen (dann 👍, nie wieder, `localStorage` `seasonTiltHint`), sonst nach 9 s weg; iPhone ohne Erlaubnis: Hinweis ist ein Knopf „Antippen: Effekt folgt deinem Handy“. Browser: `deviceorientation`-Events mit beta 80 / gamma 0 → 30 | |
| X-05h | Neigungs-Schalter (445.9): „Folgt der Lage des Handys“ aus- und wieder einschalten - bleibt an, auch wenn die Sensor-Erlaubnis abgelehnt ist (dann Hinweis in Orange: App neu öffnen und Hinweis antippen); nach jedem App-Start ohne Lagedaten erscheint auf dem iPhone wieder der Knopf „Antippen: Effekt folgt deinem Handy“. Browser-Fenster: requestPermission antwortet dort „denied“ | |
| X-05j | Quiz (445.11): Menü → Quiz. Disziplin-Kugeln an/ab (Alle/Keine; ohne Auswahl ist „Quiz starten“ gesperrt), 5/10/20 Fragen. Frage: Animation spielt von selbst, am Ende „Wie entscheidest du?“ OHNE Urteil/Siegel; Antwort tippen → richtig grün/falsch rot, Titel, Info mit Regel, „Nächste Frage“. Ergebnis: Ring, Bestwert (bei Verbesserung „Neuer Bestwert!“), Liste „Zum Nachlesen“. Neuladen mitten im Quiz behält den Stand. Heyball-Fragen auf dem blauen Tisch. Einmal auf Englisch durchspielen | |
| X-05k | Quiz-Erfolge und Bestenliste (445.12, Migration 2026-12-15b): Quiz beenden → genau EINE Zeile in `quiz_results`, erstes Quiz = Erfolg „Quiz-Neuling“ mit Popup; Bestenliste unter der Auswahl (5/10/20 Fragen, eigene Zeile hervorgehoben, Tipp öffnet Profil); zweites Quiz innerhalb 10 s wird ignoriert; Maus-Flocken am PC fallen am Zeiger vorbei statt daran zu kleben | |
| X-05l | Tisch-Ausrichtung (445.13): im Quiz immer, in der Regelkunde bei Fällen mit Richtungswörtern stehen „oben/unten/links/rechts“ lesbar in den Banden (auf Englisch top/bottom/left/right); Fall „Falsche Tasche“: bei „Ansage: 4 → rechts oben“ pulsiert ein gestrichelter Ring um die Ecktasche rechts oben | |
| X-05i | Maus am PC (445.10): mit Saison-Effekt die Maus über die App bewegen - Teilchen sammeln sich um den Zeiger und kreisen um ihn, schnelles Ziehen reißt sie mit, der ganze Fall neigt sich zur Mausseite; Maus aus dem Fenster = normales Fallen. PC mit Touchscreen zeigt KEINEN Hinweis „Kipp dein Handy“. Ohne sichtbares Browser-Fenster läuft die Animation nicht: dann `makeFx()` direkt mit `env.mOn/mx/my` schrittweise rechnen | |
| X-05c | Layout-Wahl (445.4): Einstellungen oben „Altes Layout“/„Neues Layout“, Rückfrage, Neuladen landet wieder in den Einstellungen. NEU: Menü „Ich“ (Leiste) mit Kapitelleiste Überblick/Zahlen/Erfolge, keine Punkte „Meine Erfolge/Zahlen“, „Weitere Menüs“ als Gruppen Spielen/Gemeinschaft/App; Zahlen → Ratings mit Link zur Statistik; App-Verhalten zeigt nur Bildschirm, Planungs-Erinnerung, Benachrichtigungen, Rest unter „Erweitert“; keine Listen-Ansicht-Wahl; Neuigkeiten ohne „wichtig“ als Punkt am Menü + „Neu“ bei „Was ist neu?“ statt Popup; Rekorde-Info erklärt Rekorde vs. Erfolge. ALT: alles wie 445.2 (Live mit Duelle/Jetzt live/Planungen/Lokale bestätigen, Suche offen, alle Seiten ziehbar). Beides auf Deutsch und Englisch | |
| X-05b | Live (445.3): Ping, EINE Zeile „Online gehen · Planen · Lupe“ (375 px einzeilig), Lupe klappt Suche auf und leert sie beim Zuklappen; Karte „Was läuft“ mit Abschnitten Duelle (offen, wenn dich jemand fordert) / Jetzt live / Planungen je Tag; darunter Orte. Identität, Clubs, Einstellungen, Verwaltung: Karten NICHT ziehbar | |
| X-05 | Live: Ping-Karte, Duelle, Planung sichtbar | ✅ ⚠️ Herausforderung „Duell am 29.10.“ liegt in der Vergangenheit, zeigt „noch ca. 9 Tage“ (Ablauf, kein Fehler) |
| X-06 | Regelkunde: Suche „Anstoß“, Kapitel | ✅ |
| X-07 | Tutorial „Ganze Tour“ (11 Schritte) | ✅ |
| X-08 | „Du bist dran!“-Popup blockiert Tutorial, bis „Später“ | ✅ gewollt |
| X-09 | Clubs gründen/beitreten, Avatar-Sheet, Menü neu anordnen (Ziehen), Start-Seite | ⏭️ Drag & Drop/Foto brauchen Zeigerereignisse, bisher manuell |
| X-10 | „In den Kalender“: Planung/Turnier/Winner Stays mit künftigem Zeitpunkt, .ics-Datei (Name `JJJJMMDD_…`, Maskierung, Faltung, Erinnerung 60 Min) (438.1) | ✅ Planung mit Testdaten; Turnier ⏭️ kein künftiges auf Test |
| X-11 | Registrierung: Kugel, Name und Checkliste entstehen beim Tippen (438.1) | ✅ im Test-Einbau |
| X-12 | Turnier läuft: Karte „Wann bin ich dran?“ zeigt Tisch / Uhrzeit + Paarungen davor / Gegner offen (438.2) | ✅ im Test-Einbau |
| X-13 | Nach dem Speichern: „Ergebnis als Bild teilen“ erzeugt PNG (Einzel und Doppel, SIEG-Pille beim Sieger) (438.2) | ✅ im Test-Einbau |

## 6. Technik
| ID | Test | Ergebnis |
|---|---|---|
| Z-01 | Netzwerk: keine Antworten ≠ 2xx in allen obigen Abläufen | ✅ |
| Z-02 | Konsole: keine Fehler außer 12.1 | ✅ |
| Z-03 | Seitenübergänge | ⚠️ nicht prüfbar, Pane spielt keine Animationen |
| Z-05 | Sprache: `node scripts/checkI18n.mjs` sauber, geprüfte Abläufe auch auf Englisch angesehen | ✅ 445.1 (Menü Rekorde, Statistik-Kapitel, Spalte 30 Tage DE+EN); 443.3 (Statistik-Filterpillen + Spieler/Club-Filter DE+EN); 442.15 (Jackpot mit Balken DE+EN, „Telegram-Kanal“ im Impressum übersetzt); 442.14 (Jackpot zugeklappt/aufgeklappt DE+EN); 442.3 (Jackpot-Karte, Info, Tutorial, Neuigkeiten; vorher 9 fehlende Übersetzungen und 11 doppelte Schlüssel behoben) |
| Z-04 | Update-Mechanik, Service Worker, Push, Wake Lock | ⏭️ Produktionsbuild/Gerät nötig |

## 12. Gefundene Fehler
1. 🔧 **Zusatzzähler gingen verloren** (behoben in 427.49): `saveMatchCounters` schickte alle neun Schlüssel, auch auf 0. Eine Datenbank ohne `supabase/2026-10-25_ghost_counters.sql` kennt `bank` nicht und lehnte die ganze Anfrage ab („Unbekannter Zusatzzähler: bank“, HTTP 400). Jetzt gehen nur Zähler > 0 raus; auf dem Testsystem verifiziert (`{"fluke":[1,0]}` gespeichert).
   **Offen für Stefan:** Migration `2026-10-25_ghost_counters.sql` auf Test und Prod einspielen, falls noch nicht geschehen (Ghost-Zähler).

## 13. Wiederholen
Messskripte siehe Abschnitt 0; Reihenfolge: Sprachprüfung (`checkI18n.mjs`) → Layout-Rundlauf → Match (3 Disziplinen) → Turniere (K.o., Doppel-K.o., Raster, WS) → Statistik/Menüs → Konsole/Netzwerk. Testdaten heißen „ZZ Claude …“ und lassen sich im Turnier-Screen über das Papierkorb-Symbol löschen.

## 14. Turnier-Testset (440.1)
Skript `scripts/turnierTestset.browser.js` (im Browser-Fenster, eingeloggt als TestClaudeAdmin auf Test): `const T = await import("/scripts/turnierTestset.browser.js"); await T.runAll();` bzw. `T.runOne("ko-5")`, `T.runList([...])`, danach `T.cleanup()`.
Abgedeckt (~60 Szenarien): K.o. (3–14 Spieler, Freilose), Doppel-K.o. (mit/ohne Playoff 2/4/8), Raster (einfach/doppelt, Playoff), Winner Stays (Einzel, Doppel mit Teams, Gast-QR), Anmeldung ueber QR (Mitglieder + Gaeste, auch parallel), Nichterscheinen/Abbruch (einer/beide), Falschmeldungen, Leitung korrigiert/erzwingt/beendet frueh, Hänger-Erkennung in `playOut`.
Menues: alle Burger-Eintraege bei 375x812 und Desktop erreichbar, kein horizontaler Ueberlauf (Animationen aus messen).
**Funde:** (1) Doppel-K.o. hing bei doppeltem Nichterscheinen, (2) Statement-Timeout bei Nichterscheinen im Raster, (3) Leitung konnte vertauschten Sieger nicht korrigieren -> `supabase/2026-12-03_tournament_noshow_fixes.sql` (auf Test, dann Prod einspielen; danach noshow-dko-beide, noshow-rr-einer, noshow-rr-beide, leitung-korrigiert wiederholen).
Beabsichtigt: Gast kann nach Start nicht zurueckziehen; Leitung kann waehrend des Laufs keine Spieler hinzufuegen/entfernen; Leitung als Spieler braucht Bestaetigung des Gegners; nach vorzeitigem K.o.-Ende keine Endplatzierung; global max. 40 neue Gaeste je 10 Min.

