/* ============================================================
   TUTORIAL-KATALOG - die EINE Stelle, an der Schritte stehen.

   Neues Feature gebaut? Hier einen Schritt ans ENDE der Liste haengen - mehr
   ist nicht noetig. Wer das Tutorial schon kennt, bekommt beim naechsten
   Start automatisch nur die Schritte gezeigt, die er noch nicht gesehen hat
   ("Neu in dieser Version"); neue Nutzer bekommen alle. Das Erkennen laeuft
   ueber die ids (siehe tutorialState.js), nicht ueber Versionsnummern - die
   zaehlen auf test als 391.x und waeren dafuer zu grob.

   Regeln:
   - id: stabil und eindeutig, wird auf dem Geraet gemerkt. NIE umbenennen oder
     wiederverwenden (sonst sehen alle den Schritt erneut bzw. nie). Soll ein
     Schritt inhaltlich neu erscheinen, bekommt er eine NEUE id (z.B. "match-2").
   - Reihenfolge = Reihenfolge in der Tour; neue Schritte ans Ende (Neu-Anzeige
     zeigt nur die ungesehenen, in dieser Reihenfolge).
   - tab: Hauptbildschirm, auf dem der Schritt spielt ("stats" | "turnier" |
     "live" | "profil"); die Tour wechselt dorthin. Ohne tab bleibt man, wo man ist.
   - target: CSS-Selektor des Elements, das hervorgehoben wird (z.B.
     '[data-tour="tab-live"]'). Fehlt es oder wird es nicht gefunden, erscheint
     der Schritt mittig ohne Hervorhebung - ein kaputter Selektor bricht also nie.
   - icon: Schluessel aus ICONS in TutorialOverlay.jsx.
   - title/body: deutsche Texte wie ueberall (t()-Schluessel); englische
     Uebersetzung in lib/i18n.js nachtragen. Kurz halten: ein Gedanke pro Schritt.
   - Nicht hier aufnehmen: Bildschirme mit unbestaetigter Eingabe (Match,
     Winner Stays) - die Tour zeigt nur Hauptbildschirme.
   ============================================================ */
export const TUTORIAL_STEPS = [
  {
    id: "welcome", icon: "welcome",
    title: "Willkommen bei Break & Rank",
    body: "Hier hältst du eure Billard-Matches fest, siehst dein Rating und misst dich mit dem Club. Die kurze Tour zeigt dir das Wichtigste. Du findest sie jederzeit wieder im Menü unter „Tutorial“ – dort kannst du auch einzelne Schritte gezielt ansehen.",
  },
  {
    id: "match", icon: "match", tab: "stats", target: '[data-tour="tab-fab"]',
    title: "Neues Match eintragen",
    body: "Mit dem großen Plus startest du ein Match: Disziplin wählen, Gegner antippen, Match starten und Punkte zählen. Dein Gegner bestätigt das Ergebnis – erst dann zählt es fürs Rating.",
  },
  {
    id: "stats", icon: "stats", tab: "stats", target: '[data-tour="tab-stats"]',
    title: "Statistik",
    body: "Bestenlisten, Rating-Verlauf, Rekorde und deine letzten Matches. Hinter dem Trichter-Symbol filterst du nach Disziplin, Einzel oder Doppel.",
  },
  {
    id: "turnier", icon: "turnier", tab: "stats", target: '[data-tour="tab-turnier"]',
    title: "Turniere",
    body: "Lege Turniere an (Gruppen, K.-o., Winner Stays …) und spiele sie direkt in der App. Wenn du am Tisch dran bist, meldet sich die App.",
  },
  {
    id: "live", icon: "live", tab: "live", target: '[data-tour="tab-live"]',
    title: "Live: Mitspieler finden",
    body: "Zeig mit „Ich bin am Tisch“, dass du spielen willst, fordere jemanden heraus oder plane einen Termin. Die Zahl am Symbol sagt dir, ob etwas auf dich wartet.",
  },
  {
    id: "profil", icon: "profil", tab: "profil", target: '[data-tour="tab-profil"]',
    title: "Deine Identität",
    body: "Deine Visitenkarte: Kugel, Name, Motto und Rating. Mit „So sehen dich andere“ prüfst du dein Profil aus Sicht der anderen, über „Einladen“ holst du Freunde ins Spiel. Zahlen und Erfolge haben eigene Seiten im Menü.",
  },
  {
    id: "achievements", icon: "achievements", tab: "erfolge", target: "#pf-achievements-full",
    title: "Erfolge",
    body: "Ganz oben stehen die drei Erfolge, die dir am nächsten sind – tippe einen an, um die genaue Bedingung zu lesen. Freigeschaltete Erfolge kannst du als Avatar zeigen.",
  },
  {
    id: "customize", icon: "customize", tab: "profil",
    title: "Passe die App an dich an",
    body: "Im Menü hältst du eine Kachel gedrückt, um sie anzuordnen oder unten in die Leiste zu ziehen. Unter „Einstellungen“ wählst du Farben und Design und stellst z. B. ein, dass Filter immer offen sind.",
  },
  {
    id: "match-extras", icon: "extras", tab: "stats",
    title: "Zusatzzähler und Spieluhr",
    body: "Beim Zählen im Match läuft eine Uhr mit Pause-Knopf, und optional zählst du Fluke, Runout, Scratch und Foul mit. Die App weist dich darauf hin, wenn eine Eingabe nicht stimmen kann.",
  },
  {
    id: "menu", icon: "menu", target: '[data-tour="burger"]',
    title: "Das Menü",
    body: "Hier findest du alle Funktionen, auch über die Suche, und startest dieses Tutorial – ganz oder nur einzelne Schritte. Am PC steht das Menü dauerhaft links.",
  },
  {
    id: "clubs", icon: "profil", tab: "profil", target: '[data-tour="clubs-entry"]',
    title: "Clubs",
    body: "Gründe deinen eigenen Club mit Kürzel und Farbe – er erscheint als Tag in deinem Profil. Als Leiter lädst du Spieler ein, nimmst Anfragen an und kannst die Leitung weitergeben. Du kannst auch einem Club beitreten oder anfragen. Spieler ohne Club sind ganz normal.",
  },
  {
    id: "weekly-awards", icon: "achievements", tab: "stats",
    title: "Auszeichnungen des Monats",
    body: "Jeden Monat gibt es neue Auszeichnungen: Siegeskönig, größter Sprung, Riesentöter, Krimi des Monats und mehr. Am Monatsersten beginnt alles von vorn – jeder hat jeden Monat eine neue Chance.",
  },
  {
    id: "beamer", icon: "stats", tab: "stats", target: '[data-tour="beamer"]',
    title: "Rangliste auf dem Beamer",
    body: "Das Fernseher-Symbol oben in der Statistik zeigt die Rangliste groß für Beamer oder TV im Lokal – mit Wochenveränderung, Auszeichnungen des Monats und Club-Auswahl. Sie aktualisiert sich von selbst.",
  },
  {
    id: "fleisstopf", icon: "stats", tab: "stats", target: '[data-tour="bonus-pot"]',
    title: "Jackpot",
    body: "Punkte, die durch Pausen verfallen, landen im Jackpot. Am Monatsersten wird er an alle verteilt, die im Monat mindestens 3 Matches gespielt haben – wer mehr spielt, bekommt mehr. Hier siehst du, wie voll der Jackpot ist und wer gerade dabei ist.",
  },
  {
    id: "records-menu", icon: "achievements", tab: "stats", target: '[data-tour="burger"]',
    title: "Rekorde",
    body: "Im Menü gibt es jetzt den Punkt „Rekorde“: Allzeit-Rekorde, Fun-Rekorde und die Auszeichnungen des Monats an einem Ort. Die Statistik ist dafür schlanker – die Spalte „30 Tage“ in der Rating-Liste zeigt die Aufsteiger, der Jackpot steht über der Rangliste.",
  },
  {
    id: "quiz", icon: "rules", tab: "stats", target: '[data-tour="burger"]',
    title: "Quiz",
    body: "Neu im Menü: das Regel-Quiz. Wähle die Disziplinen, sieh dir die Spielsituation an und entscheide, was gilt – danach gibt es die Auflösung mit der Regel dazu.",
  },
  {
    id: "news", icon: "stats", tab: "stats", target: '[data-tour="burger"]',
    title: "Aktuell",
    body: "Neu im Menü: „Aktuell“ zeigt Tag für Tag, was passiert ist – neue Rekorde, Aufsteiger, Überraschungen und alle Matches. Ganz oben steht, was dich betrifft.",
  },
];
