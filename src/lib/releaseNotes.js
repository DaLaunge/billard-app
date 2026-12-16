import { addTranslations } from "./i18n";
import { APP_VERSION } from "./constants";

/* "Neu in dieser Version": ein Popup nach einem Update, das die Neuerungen seit der
   zuletzt gesehenen Version auflistet. Der Katalog ist die einzige Quelle:

   - NEUER EINTRAG OBEN, `version` = APP_VERSION des Pushes, `items` = kurze Saetze fuer
     Spieler (keine Technik), `en` = englische Texte in gleicher Reihenfolge.
   - Pro Geraet merkt sich localStorage `releaseNotesSeen` die zuletzt gesehene Version.
     Gezeigt werden alle Eintraege mit seen < version <= APP_VERSION, zusammengefasst.
   - Fehlt der Wert (erster Start nach diesem Feature), gilt BASELINE als gesehen: so
     erscheinen nur Neuerungen ab jetzt, nicht die ganze Vorgeschichte.
   - Neue Nutzer (die volle Tutorial-Tour bekommen) sehen das Popup nicht; fuer sie wird
     die aktuelle Version still als gesehen markiert.
   - `popup: false`: nur im Changelog, nicht im Popup (ueberholte Eintraege, deren Aussage ein neuerer Eintrag
     ersetzt - 440.2/440.3/440.5 Rating, ersetzt durch den Hinweis in 441.1).
   - `important: true` hebt einen Eintrag hervor: im Popup steht er GANZ OBEN in einem farbigen Kasten
     (fett, `.news-important`), im Changelog ebenso. Nur fuer Aenderungen, die Spieler unbedingt wissen muessen.
   Ein Eintrag ohne spuerbare Neuerung (Fehlerbehebung, Technik) wird gar nicht erst
   aufgenommen. */
const BASELINE = "410.2";
const KEY = "releaseNotesSeen";

export const RELEASE_NOTES = [
  { version: "448.3", icon: "🃏",
    items: ["Neues Layout: Auch „Letzte Matches“ zeigt jedes Match als Karte – beide Seiten mit Kugel, das Ergebnis groß in der Mitte."],
    en: ["New layout: “Recent matches” also shows every match as a card – both sides with their ball, the score large in the middle."] },
  { version: "448.2", icon: "🃏",
    items: ["Neues Layout: Alle Bestenlisten der Statistik (Rating, Siege, Quote, Serie, Tempo) zeigen jetzt jeden Spieler als eigene Karte. Lieber die kompakte Liste? Einstellungen → App-Verhalten → Bestenlisten als Karten."],
    en: ["New layout: all statistics leaderboards (rating, wins, rate, streak, pace) now show every player as a card of their own. Prefer the compact list? Settings → App behavior → Leaderboards as cards."] },
  { popup: false, version: "448.1", icon: "🃏",
    items: ["Neues Layout: Siege, Quote und Serie lassen sich auch als Karten ansehen – je Spieler eine Karte mit allen Werten. Umschalten links über der Liste."],
    en: ["New layout: wins, rate and streak can also be shown as cards – one card per player with all values. Switch on the left above the list."] },
  { version: "445.13", icon: "🧭",
    items: ["Quiz und Regelkunde: Die Banden sind mit oben, unten, links und rechts beschriftet, und eine angesagte Tasche wird markiert – so ist „rechts oben“ immer eindeutig."],
    en: ["Quiz and rules: the rails are labeled top, bottom, left and right, and a called pocket is marked – so “top right” is always clear."] },
  { version: "445.12", icon: "🏆",
    items: ["Quiz: neun neue Erfolge in der Kategorie „Quiz“ und eine Bestenliste für 5, 10 und 20 Fragen."],
    en: ["Quiz: nine new achievements in the “Quiz” category and a leaderboard for 5, 10 and 20 questions."] },
  { version: "445.11", icon: "🧠",
    items: ["Neu im Menü: das Regel-Quiz. Wähle die Disziplinen, in denen du gefragt werden willst, sieh dir die Spielsituation an und entscheide – danach gibt es die Auflösung mit der Regel. Dein Bestwert wird gemerkt."],
    en: ["New in the menu: the rules quiz. Pick the disciplines you want to be asked about, watch the situation and make your call – then you get the answer with the rule. Your best score is saved."] },
  { version: "445.10", icon: "🖱️",
    items: ["Am PC folgen Schnee, Herzen, Laub, Blüten und Funken jetzt deiner Maus: sie sammeln sich um den Zeiger, kreisen um ihn und lassen sich mitziehen."],
    en: ["On a computer, snow, hearts, leaves, blossoms and sparks now follow your mouse: they gather around the pointer, swirl around it and can be dragged along."] },
  { version: "445.8", icon: "📱",
    items: ["Saison-Effekte reagieren jetzt deutlich auf dein Handy: schon leichtes Kippen fegt den Schnee mit Schlieren zur Seite. Ein kurzer Hinweis zeigt beim ersten Mal, dass du kippen kannst."],
    en: ["Seasonal effects now react clearly to your phone: even a slight tilt sweeps the snow sideways with streaks. A short hint shows the first time that you can tilt."] },
  { version: "445.7", icon: "🎁",
    items: ["Beginnt eine Saison, bietet dir die App das passende Design einmal an – mit Vorschau. Du entscheidest, ob du es verwenden willst; ändern kannst du es jederzeit unter Einstellungen → Aussehen."],
    en: ["When a season starts, the app offers you the matching design once – with a preview. You decide whether to use it; you can change it anytime under Settings → Appearance."] },
  { version: "445.6", icon: "❄️",
    items: ["Saison-Designs mit Effekt: Beim Schneemann schneit es – kipp das Handy und der Schnee fällt zur Seite, über Kopf schwebt er nach oben, Schütteln macht ein Gestöber. Zu Silvester steigt Feuerwerk auf (Tipp auf eine freie Stelle zündet eine Rakete), zu Halloween fallen Blätter und Fledermäuse fliegen vorbei, zum Valentinstag steigen Herzen, zu Ostern fallen Blüten. Abschaltbar unter Einstellungen → Aussehen."],
    en: ["Seasonal designs with effects: the snowman brings snowfall – tilt the phone and the snow drifts sideways, upside down it floats up, shake for a flurry. New Year’s Eve has fireworks (tap an empty spot to launch a rocket), Halloween falling leaves and passing bats, Valentine’s Day rising hearts, Easter falling blossoms. Can be switched off under Settings → Appearance."] },
  { version: "445.5", icon: "⛄",
    items: ["Saison-Designs: im Advent der Schneemann, zu Silvester, Valentinstag, Ostern und Halloween eigene Farben – und alle sehen das Symbol auf deiner Kugel. Es gibt sie nur zur passenden Zeit, danach kommt dein bisheriges Design von selbst zurück (Einstellungen → Aussehen)."],
    en: ["Seasonal designs: a snowman during Advent, plus New Year’s Eve, Valentine’s Day, Easter and Halloween with their own colors – and everyone sees the symbol on your ball. They are only available at the right time; afterwards your previous design returns by itself (Settings → Appearance)."] },
  { version: "445.4", icon: "✨", important: true,
    items: ["Neu zum Ausprobieren: ein aufgeräumtes Layout. „Ich“ bündelt Identität, Zahlen und Erfolge, das Menü ist in Gruppen sortiert, seltene Schalter stehen unter „Erweitert“ und beim Start kommt höchstens ein Popup.",
      "Die App bleibt wie gewohnt – oben in den Einstellungen wählst du zwischen „Altes Layout“ und „Neues Layout“."],
    en: ["New to try out: a tidier layout. “Me” combines identity, numbers and achievements, the menu is grouped, rarely used switches sit under “Advanced”, and at most one popup appears at startup.",
      "The app stays as you know it – choose between “Old layout” and “New layout” at the top of Settings."] },
  { version: "445.3", icon: "📡",
    items: ["Live ist aufgeräumt: Duelle, wer gerade live ist und die Planungen stehen in einer Karte „Was läuft“, die Suche liegt hinter der Lupe.",
      "Karten verschieben geht nur noch in Statistik, Live und Rekorde – die übrigen Seiten haben wieder eine feste Reihenfolge."],
    en: ["Live is tidier: duels, who is live and plans now share one “What’s on” card, and search sits behind the magnifier.",
      "Cards can now only be moved on Statistics, Live and Records – the other pages have a fixed order again."] },
  { version: "445.1", icon: "🏅",
    items: ["Neues Menü „Rekorde“: Allzeit-Rekorde, Fun-Rekorde und die Auszeichnungen des Monats an einem Ort.",
      "Die Statistik ist aufgeräumt: nur noch Rating, Siege, Tempo, Verlauf und Matches. Der Jackpot steht über der Rangliste, und die Spalte „30 Tage“ zeigt die Aufsteiger – zum Sortieren antippen."],
    en: ["New “Records” menu: all-time records, fun records and the awards of the month in one place.",
      "Statistics are tidier: just rating, wins, pace, history and matches. The jackpot sits above the ranking, and the “30 days” column shows the climbers – tap it to sort."] },
  { version: "444.1", icon: "🏅",
    items: ["Aus den Auszeichnungen der Woche werden Auszeichnungen des Monats: Siegeskönig, größter Sprung, Krimi des Monats und alle anderen laufen jetzt einen ganzen Monat lang. Am Monatsersten beginnt alles von vorn."],
    en: ["The awards of the week are now awards of the month: win leader, biggest jump, thriller of the month and all the others now run for a whole month. Everything starts over on the first of the month."] },
  { version: "443.3", icon: "🎛️",
    items: ["Statistik: Die Filterleiste ist jetzt eine Zeile mit drei Knöpfen – Disziplin, Einzel/Doppel und Spieler. Ein Tipp klappt die Auswahl auf.",
      "Neuer Spieler-Filter: Wähle deine Clubs, suche andere Clubs oder einzelne Spieler. Er gilt für Bestenlisten, Verlauf und Letzte Matches und bleibt gespeichert."],
    en: ["Statistics: the filter bar is now one row with three buttons – discipline, singles/doubles and players. A tap opens the choices.",
      "New player filter: pick your clubs, search for other clubs or individual players. It applies to the leaderboards, history and recent matches and stays saved."] },
  { version: "442.17", icon: "↕️",
    items: ["Neu: Karten lassen sich jetzt in allen Menüs verschieben – Live, Meine Identität, Clubs, Einstellungen und Verwaltung, wie schon in der Statistik: Karte kurz gedrückt halten und ziehen. Die Standard-Reihenfolge holst du unter Einstellungen → Allgemein → Kartenreihenfolge zurück."],
    en: ["New: cards can now be rearranged in every menu – Live, My identity, Clubs, Settings and Admin, just like in the statistics: press and hold a card, then drag it. You can restore the default order under Settings → General → Card order."] },
  { version: "442.16", icon: "📞",
    items: ["Neu: Unter Einstellungen → Profil kannst du freiwillig deine Telefonnummer hinterlegen. Du entscheidest selbst, ob deine Mitspieler sie auf deinem Profil sehen und dich direkt anrufen können."],
    en: ["New: under Settings → Profile you can optionally add your phone number. You decide whether other players can see it on your profile and call you directly."] },
  { version: "442.1", icon: "🐷",
    items: ["Neu: der Jackpot. Punkte, die durch Pausen verfallen, verschwinden nicht mehr, sondern werden am Monatsersten an alle verteilt, die im Monat mindestens 3 Matches gespielt haben – wer mehr spielt, bekommt mehr (höchstens 5 Punkte im Monat). Ganz oben in der Statistik siehst du, wie voll der Jackpot ist und wer gerade dabei ist.",
      "Dafür wurden alle Ratings und der Verlauf neu berechnet; die Zahlen können sich deshalb leicht verändern."],
    en: ["New: the jackpot. Points lost through inactivity no longer disappear; on the 1st of each month they are shared among everyone who played at least 3 matches that month – the more you play, the more you get (at most 5 points a month). At the top of the statistics you can see how full the jackpot is and who is in right now.",
      "All ratings and the history were recalculated for this, so your numbers may shift slightly."] },
  { version: "441.1", icon: "⚠️", important: true,
    items: ["Wichtig: Die Rangliste hat sich geändert! Die Rating-Punkte werden nach einer neuen Methode gezählt: Jeder Sieg bringt Punkte, jede Niederlage kostet welche, und jedes Rating zählt ab dem ersten Spiel voll. Der Punkteverfall bleibt, ist aber nur noch halb so schnell (erst nach 30 Tagen ohne Match, nur über 500). Alle Ratings und der gesamte Verlauf wurden neu berechnet – deine Punkte und dein Platz können deshalb anders sein als vorher."],
    en: ["Important: the ranking has changed! Rating points are counted with a new method: every win earns points, every loss costs some, and every rating counts fully from the first game. Rating decay stays, but is only half as fast (only after 30 days without a match, only above 500). All ratings and the entire history were recalculated – your points and your position may therefore differ from before."] },
  { version: "441.1", icon: "🎛️",
    items: ["Neuer Schalter „Filter merken“ unter Einstellungen → App-Verhalten: Die Filter der Statistik bleiben auf Wunsch auch nach dem Neustart der App so, wie du sie eingestellt hast."],
    en: ["New switch \"Remember filters\" under Settings → App behavior: if you like, the statistics filters stay as you set them, even after restarting the app."] },
  { version: "440.5", popup: false, icon: "⚠️", important: true,
    items: ["Wichtig: Die Rangliste hat sich geändert! Die Rating-Punkte werden jetzt nach einer neuen Methode gezählt – jeder Sieg bringt Punkte, es gibt keinen Punkteverfall mehr, und jedes Rating zählt ab dem ersten Spiel. Alle Ratings und der gesamte Verlauf wurden damit komplett neu berechnet. Deine Punkte und dein Platz können deshalb anders sein als vorher."],
    en: ["Important: the ranking has changed! Rating points are now counted with a new method – every win earns points, there is no more rating decay, and every rating counts from the first game. All ratings and the entire history were recalculated from scratch. Your points and your position may therefore differ from before."] },
  { version: "440.3", popup: false, icon: "⚖️",
    items: ["Kein Punkteverfall mehr: Dein Rating bleibt stehen, auch wenn du länger nicht spielst.",
      "Dein Rating zählt ab dem ersten Spiel voll: Neue stehen gleich an ihrem Platz in der Rangliste, ohne „vorläufig“-Zeichen, und können auch Medaillen holen."],
    en: ["No more rating decay: your rating stays put even if you don't play for a while.",
      "Your rating counts fully from your first game: newcomers appear at their real place in the ranking, without a \"provisional\" mark, and can win medals too."] },
  { version: "440.2", popup: false, icon: "📈",
    items: ["Fairere Rating-Punkte: Jeder Sieg bringt jetzt Punkte und jede Niederlage kostet welche – auch ein knapper Sieg gegen einen Schwächeren. Ein Sieg gegen Stärkere und ein deutliches Ergebnis zählen mehr. Die Ratings wurden dafür mit allen bisherigen Matches neu berechnet."],
    en: ["Fairer rating points: every win now earns points and every loss costs some – even a narrow win against a weaker player. Winning against stronger players and by a clear score counts more. All ratings were recalculated from every past match."] },
  { version: "440.1", icon: "📺",
    items: ["Live-Ansicht im Turnier: Das Fernseher-Symbol zeigt Tische, nächste Paarungen, letzte Ergebnisse und Tabelle groß für Beamer oder TV."],
    en: ["Live view for tournaments: the TV icon shows tables, upcoming matches, latest results and standings in large format for projector or TV."] },
  { version: "439", icon: "📺",
    items: ["Beamer-Ansicht: Das Fernseher-Symbol oben in der Statistik zeigt die Rangliste groß für Beamer oder TV – mit Veränderung seit einer Woche, Auszeichnungen der Woche und Club-Auswahl, aktualisiert sich von selbst.",
      "„Wann bin ich dran?“ im laufenden Turnier: dein nächstes Match mit geschätzter Uhrzeit und wie viele Paarungen noch vor dir warten.",
      "Nach dem Match kannst du das Ergebnis als Bild teilen – mit Kugeln, Namen, Ergebnis und Datum.",
      "In der Rating-Rangliste forderst du andere direkt mit dem Schwerter-Symbol heraus.",
      "Auszeichnungen der Woche gibt es jetzt auch nur für deinen Club."],
    en: ["Projector view: the TV icon at the top of statistics shows the ranking in large type for a projector or TV – with the change over the last week, awards of the week and club selection, and it refreshes by itself.",
      "“When am I up?” in a running tournament: your next match with an estimated time and how many pairings are still waiting ahead of you.",
      "After a match you can share the result as an image – with balls, names, score and date.",
      "In the rating ranking you can challenge others directly with the swords icon.",
      "Awards of the week are now also available for just your club."] },
  { version: "439", icon: "🏅",
    items: ["Neu in der Statistik: Auszeichnungen der Woche – Siegeskönig, größter Sprung, Riesentöter, heißeste Serie, Krimi der Woche und mehr. Am Montag beginnt alles von vorn, mit den Pfeilen siehst du vergangene Wochen.",
      "Turniere, Winner-Stays-Runden und Planungen lassen sich mit einem Tipp in den eigenen Kalender übernehmen, mit Ort und Erinnerung eine Stunde vorher.",
      "Bei der Registrierung siehst du deine Kugel schon beim Tippen des Namens entstehen."],
    en: ["New in statistics: awards of the week – win leader, biggest jump, giant slayer, hottest streak, thriller of the week and more. On Monday everything starts over; use the arrows to see past weeks.",
      "Tournaments, Winner Stays rounds and plannings can be added to your own calendar with one tap, with place and a reminder one hour before.",
      "When registering, you see your ball taking shape while you type your name."] },
  { version: "438", icon: "🎱",
    items: ["Neue Disziplin One Pocket (Kugel „1“): Match eintragen, Turniere, Statistik, Rating und 18 eigene Erfolge – dazu die Regeln aus dem offiziellen WPA-Regelwerk in der Regelkunde, mit Animationen.",
      "Im One-Pocket-Match gibt es einen optionalen Rack-Tracker: Kugeln in der eigenen Tasche bis 8, Fouls als Strafpunkt (mit Schuld) und drei Fouls in Folge. Das gewonnene Rack landet automatisch im Zähler."],
    en: ["New discipline One Pocket (ball “1”): enter matches, tournaments, statistics, rating and 18 achievements of its own – plus the rules from the official WPA rulebook in the rule guide, with animations.",
      "One-Pocket matches have an optional rack tracker: balls in your own pocket up to 8, fouls as a penalty point (with debt) and three fouls in a row. The won rack goes into the counter automatically."] },
  { version: "435", icon: "🚪",
    items: ["Winner Stays: Teilnehmer lassen sich jederzeit aus der Runde nehmen – auch wer am Tisch steht oder schon gespielt hat, und jeder selbst für sich. Seine bisherigen Spiele bleiben in der Wertung. Sind nur noch zwei übrig, läuft die Runde weiter, bis jemand dazukommt oder sie beendet wird."],
    en: ["Winner Stays: participants can be taken out of the round at any time – even someone at the table or who has already played, and everyone for themselves. Their games so far stay in the results. With only two left the round keeps going until someone joins or it is ended."] },
  { version: "434.10", icon: "🙋",
    items: ["Gäste: Wer als Gast gespielt hat, kann sich danach registrieren und behält alle seine Matches – sie zählen für Rangliste und Erfolge. Nach dem Speichern eines Matches zeigt die App dem Gast dafür einen QR-Code.",
      "Gäste sind keine festen Personen mehr: Jeder Auftritt ist ein neuer Gast, bei gleichem Namen heißt er automatisch „David 2“."],
    en: ["Guests: after playing as a guest you can register and keep all your matches – they count for the ranking and achievements. After saving a match the app shows the guest a QR code for this.",
      "Guests are no longer fixed persons: every appearance is a new guest, with the same name it is automatically called “David 2”."] },
  { version: "434", icon: "🎱",
    items: ["„Neues Turnier“ ist ein großer Knopf: ein Klick löst einen Anstoß aus, dann öffnet sich das Anlege-Fenster mit Name, Disziplin, Ort und Zeitpunkt, danach der Modus.",
      "Die Turnierleitung steht gut sichtbar im Turnier-Kopf, mit Name und ob sie mitspielt (beim Anlegen standardmäßig).",
      "Den Ort eines Turniers kannst du jederzeit ändern – Lokal, Standort, Karte oder Text.",
      "Neues Lokal: Dein bestimmter Standort wird direkt übernommen, als Name schlägt die App Orte in der Nähe vor. Auch aus getippten Koordinaten oder einem Kartenpunkt lässt sich ein Lokal speichern.",
      "Bereits vorhandene Gäste lassen sich in Turniere und Winner Stays (auch im Doppel) hinzufügen."],
    en: ["“New tournament” is a big button: one tap triggers a break shot, then the creation window opens with name, discipline, place and time, then the mode.",
      "The organizer is clearly shown in the tournament header, with name and whether they play along (by default when creating).",
      "You can change a tournament's place at any time – venue, location, map or text.",
      "New venue: your determined location is taken over directly, and the app suggests nearby places as the name. A venue can also be saved from typed coordinates or a map point.",
      "Existing guests can be added to tournaments and Winner Stays (also in doubles)."] },
  { version: "430.1", icon: "🗂️",
    items: ["Neues Turnier in zwei Schritten, für jeden Modus gleich: erst Allgemein (Disziplin, Anstoß, Name, Ort, Zeitpunkt, spielt die Leitung mit?), dann der Modus. Die Angaben stehen in jedem Turnier oben; die Leitung ändert Disziplin, Anstoß und Zeitpunkt, Name und Ort bleiben fest."],
    en: ["New tournament in two steps, the same for every mode: first General (discipline, break rule, name, place, time, does the organizer play along?), then the mode. The details are shown at the top of every tournament; the organizer can change discipline, break rule and time, name and place stay fixed."] },
  { version: "430", icon: "📍",
    items: ["„Online gehen“ und „Planung erstellen“ öffnen als Popup mit großem Haken. Dein Standort wird automatisch übernommen, dazu gibt es Karte und Suche nach Lokal oder Adresse. Auch Planungen können einen eigenen Ort tragen.",
      "Live-Einträge zeigen „seit <Uhrzeit>“, Planungen ihre Uhrzeit (vorgegeben 18:00) – beide mit der Gruppengröße (Alleine, zu zweit, zu dritt …)."],
    en: ["“Go online” and “Create plan” open as a popup with a big check mark. Your location is picked up automatically, with a map and search by venue or address. Plans can also carry their own place.",
      "Live entries show “since <time>”, plans show their time (preset 18:00) – both with the group size (Alone, two of us, three of us …)."] },
  { version: "429", icon: "🔔",
    items: ["Wird der Zeitpunkt einer Planung aktuell, fragt dich die App, ob du live gehen willst. Wie lange vorher, stellst du in den Einstellungen ein – wie bei Outlook-Erinnerungen oder mit eigener Zeit. Planungen können jetzt auch eine Uhrzeit haben."],
    en: ["When the time of a plan comes up, the app asks whether you want to go live. Set how long before in Settings – like Outlook reminders or with your own time. Plans can now have a time of day."] },
  { version: "427.31", icon: "📄",
    items: ["Ist ein Winner-Stays-Turnier beendet, zeigt es nur noch das Ergebnis und das Protokoll aller Spiele – ohne Zähler. Beides gibt es auch als PDF zum Herunterladen."],
    en: ["Once a Winner Stays tournament has ended it shows only the result and the log of all games – no counter any more. Both are also available as a PDF download."] },
  { version: "427.2", icon: "🕐",
    items: ["In „Letzte Matches“ und im Turnier-Spielverlauf steht jetzt nur noch das Datum. Die Uhrzeit kannst du in den Einstellungen unter „App-Verhalten“ wieder einschalten."],
    en: ["“Recent matches” and the tournament match log now show only the date. You can turn the time back on in Settings under “App behavior”."] },
  { version: "427", icon: "🔗",
    items: [
      "Turniere haben einen Einladungslink mit QR-Code (solange die Anmeldung offen ist): Mitglieder sind damit sofort angemeldet, Neue melden sich an oder spielen nur mit ihrem Namen als Gast mit. Gäste sehen, wann sie dran sind, zählen ihr Match mit und melden und bestätigen es selbst.",
      "Auch Winner Stays hat einen QR-Code: Mitglieder und Gäste reihen sich damit jederzeit selbst in die Warteschlange ein, Gäste am Tisch melden ihr Spiel selbst.",
      "Neues Turnier: Namensvorschläge, ein Würfel für Zufallsnamen und ein Ort (Lokal oder Text). Der Ort ist in der Übersicht und im Turnier anklickbar und öffnet die Route.",
      "Orte tragen überall den Kartenstift, im Live-Screen steht er als Route-Knopf links vom Ortsnamen.",
    ],
    en: [
      "Tournaments have an invitation link with a QR code (while registration is open): members are registered at once, new people sign up or join as a guest with just their name. Guests see when they are up, track their match and report and confirm it themselves.",
      "Winner Stays has a QR code too: members and guests join the queue themselves at any time, guests at the table report their game themselves.",
      "New tournament: name suggestions, a dice for random names and a place (venue or text). The place is clickable in the overview and in the tournament and opens the route.",
      "Places carry the map pin everywhere; in the Live screen it is the route button to the left of the place name.",
    ] },
  { version: "421.1", icon: "🧮",
    items: ["Jedes Match-Protokoll zeigt jetzt eine kleine Tabelle: wer wie viele Rating-Punkte gewonnen oder verloren hat – und warum."],
    en: ["Every match protocol now shows a small table: who won or lost how many rating points – and why."] },
  { version: "420.4", icon: "🎯",
    items: ["Neues Einzel-Rating: In der Statistik zeigt „Einzel“ bei „Alle Disziplinen“ jetzt eine Rangliste nur aus Einzelmatches, ohne Doppel."],
    en: ["New singles rating: in Statistics, “Singles” with “All disciplines” now shows a leaderboard based on singles matches only, without doubles."] },
  { version: "420.1", icon: "📜",
    items: ["Meine Zahlen hat einen neuen Reiter „Historie“: alle deine Matches mit Ausgang und den Rating-Punkten, die jedes Match gebracht oder gekostet hat."],
    en: ["My numbers has a new “History” tab: all your matches with the result and the rating points each match won or cost."] },
  { version: "420", icon: "🖼️",
    items: ["Dein Profilbild: Die Kugel steht oben groß in der Mitte und schrumpft beim Scrollen, ein gewählter Erfolg fliegt sanft in die Kugel, und dein Foto kannst du in voller Größe ansehen."],
    en: ["Your profile picture: the ball sits large in the center and shrinks as you scroll, a chosen achievement glides smoothly into the ball, and you can view your photo at full size."] },
  { version: "419", icon: "🔤",
    items: ["Neu in den Einstellungen unter Aussehen: ein Regler macht die Schrift der ganzen App größer oder kleiner."],
    en: ["New in Settings under Appearance: a slider makes the text of the whole app larger or smaller."] },
  { version: "415.5", icon: "📑",
    items: ["Tab-Freak und Doomscroller gelten jetzt in allen Menüs: Statistik, Einstellungen, Verwaltung, Regelkunde, Erfolge und Bestenlisten zeigen entweder Kapitel-Tabs oder eine lange Liste mit angepinnten Überschriften.", "Am PC haben alle Seiten eine einheitliche, mittige Spalte."],
    en: ["Tab freak and Doomscroller now apply in every menu: Statistics, Settings, Admin, Rules, Achievements and the leaderboards show either chapter tabs or one long list with pinned headings.", "On desktop all pages now share one centered column."] },
  { version: "415.4", icon: "🧲",
    items: ["Neue Erfolge fürs Werben: bei 10, 15 und 20 geworbenen Mitgliedern gibt es jetzt Magnet, Gemeinschaft und Großfamilie."],
    en: ["New achievements for recruiting: at 10, 15 and 20 recruited members you now earn Magnet, Community and Big family."] },
  { version: "412.27", icon: "🔬",
    items: ["Ratings werden jetzt mit einer Nachkommastelle angezeigt (z. B. 503,4 statt 503) – so siehst du auch kleine Bewegungen."],
    en: ["Ratings now show one decimal place (e.g. 503.4 instead of 503) – so you can see even small movements."] },
  { version: "412.26", icon: "📈",
    items: ["Das Club-Profil zeigt jetzt gleich die Statistik des Clubs: Mitglieder, Durchschnitts-Rating, Matches, Siegquote gegen andere und das stärkste Mitglied – die Mitglieder stehen als Club-Rangliste mit Rating."],
    en: ["The club profile now shows the club's stats right away: members, average rating, matches, win rate against others and the strongest member – members are listed as a club ranking with their rating."] },
  { version: "412.19", icon: "📊",
    items: ["„Auf einen Blick“ in deiner Identität zeigt jetzt deine wichtigsten Rekorde (beste Serie, Zu-Null-Siege, Höchstserie …) und den Angstgegner. Ein Tipp darauf öffnet „Meine Zahlen“."],
    en: ["\"At a glance\" in your identity now shows your key records (best streak, shutout wins, high run …) and your nemesis. Tap it to open \"My stats\"."] },
  { version: "412.18", icon: "🏛️",
    items: ["Club-Profile: Unter „Clubs entdecken“ (und per Klick auf einen Club-Tag) siehst du zu jedem Club Logo, Motto, Gründer, Mitglieder und das Durchschnitts-Rating. Die Club-Leitung kann ein Motto setzen."],
    en: ["Club profiles: under \"Discover clubs\" (and by tapping a club tag) you see each club's logo, motto, founder, members and average rating. Club leaders can set a motto."] },
  { version: "412.15", icon: "👥",
    items: ["In Listen steht neben Spielern jetzt das Tag ihres Clubs. Ein Tipp darauf zeigt alle Mitglieder des Clubs – und wenn du noch nicht dabei bist, kannst du gleich Beitritt anfragen."],
    en: ["Lists now show the tag of a player's club next to their name. Tap it to see all members of the club – and if you are not in yet, you can request to join right away."] },
  { version: "412.14", icon: "🛡️",
    items: ["Neu auf deiner Identitätskarte: eine Kachel mit deinem Club (Tipp = Logo groß, bei mehreren Clubs mit Wechsel) und deine stärkste Disziplin samt Punkten in der Zahlenreihe. Club-Logos sind jetzt schärfer."],
    en: ["New on your identity card: a tile with your club (tap = big logo, with a switch if you have several clubs) and your strongest discipline with its points in the numbers row. Club logos are now sharper."] },
  { version: "412.9", icon: "🖼️",
    items: ["Clubs können ein Logo bekommen: Die Club-Leitung wählt ein Bild, und es erscheint im Club-Tag."],
    en: ["Clubs can have a logo: the club leader picks an image and it shows in the club tag."] },
  { version: "412.8", icon: "🍇",
    items: ["Neue Farbdesigns: „Pink“ mit knalligem Rosa und „Indigo“ (blauviolett, vorher „Lila“). „Petrol“ ist weggefallen, weil es Grün zu ähnlich sah – wer Petrol hatte, bekommt Grün."],
    en: ["New color themes: \"Pink\" with a vivid pink accent and \"Indigo\" (blue-violet, formerly \"Purple\"). \"Teal\" is gone because it looked too much like Green – if you had Teal you now get Green."] },
  { version: "412.6", icon: "💌",
    items: [
      "Club-Einladungen: Die Club-Leitung kann Spieler einladen – du entscheidest per Zusage. Oder du fragst selbst bei einem Club an, dann bestätigt ihn die Leitung.",
      "Neu auf deiner Profilseite: „Clubs“ führt dich zu allen Club-Einstellungen, und „Club-Post“ zeigt offene Einladungen und Anfragen. QR-Codes zum Beitreten gibt es weiterhin.",
    ],
    en: [
      "Club invitations: club leaders can invite players – you decide with a yes. Or request to join a club yourself and the leader confirms.",
      "New on your profile page: \"Clubs\" takes you to all club settings, and \"Club mail\" shows open invitations and requests. QR codes to join are still there.",
    ] },
  { version: "412.5", icon: "🏷️",
    items: [
      "Clubs: Gründe deinen eigenen Club mit Kürzel und Farbe – er erscheint als Tag in deinem Profil. Du wirst Club-Leiter, kannst weitere Admins ernennen und die Leitung übergeben.",
      "Mitglieder treten per Einladungs-Code oder Link bei. Spieler ohne Club sind ganz normal – nichts ändert sich für dich, wenn du keinem Club angehörst.",
    ],
    en: [
      "Clubs: found your own club with a tag and color – it shows as a tag in your profile. You become club leader, can appoint more admins and hand over the leadership.",
      "Members join with an invite code or link. Players without a club are perfectly normal – nothing changes for you if you are not in a club.",
    ] },
  { version: "412.4", icon: "🌱",
    items: [
      "Anfänger-Bonus: In den ersten 10 Spielen zählt jedes Match doppelt so stark – dein Rating findet schneller seinen Platz.",
      "Du erscheinst schon nach deinem ersten Spiel in der Rangliste (unter den gefestigten Ratings, mit „vorläufig“-Zeichen). Nach dem 10. Spiel verschwindet das Zeichen.",
    ],
    en: [
      "Beginner bonus: in your first 10 games every match counts twice as much – your rating finds its place faster.",
      "You show up in the ranking after your very first game (below the settled ratings, with a \"provisional\" mark). The mark disappears after your 10th game.",
    ] },
  { version: "412.3", icon: "📈",
    items: [
      "Neue Liste „Aufsteiger“ bei den Bestenlisten: wer in den letzten 30 Tagen die meisten Rating-Punkte gewonnen hat – so kann auch ganz oben stehen, wer von unten aufholt.",
      "12 neue Aktivitäts-Erfolge: Wochen in Folge gespielt, Spieltage insgesamt und Rückkehr nach einer Pause.",
    ],
    en: [
      "New \"Climbers\" list in the leaderboards: who gained the most rating points in the last 30 days – so players catching up from below can top the list.",
      "12 new activity achievements: weeks played in a row, days played in total and coming back after time off.",
    ] },
  { version: "412.1", icon: "⚖️",
    items: [
      "Fairere Rangliste: Pausieren bringt keine Punkte mehr – ein Rating unter 500 bleibt in der Pause unverändert, nur Ratings über 500 sinken Richtung 500.",
      "Wer 60 Tage nicht gespielt hat, gilt als „ruhend“ und steht nicht mehr in der Rating-Rangliste, bis er wieder ein Match spielt.",
    ],
    en: [
      "Fairer ranking: pausing no longer earns points – a rating below 500 stays unchanged during time off, only ratings above 500 drop toward 500.",
      "After 60 days without a match a player counts as \"dormant\" and is left out of the rating ranking until they play again.",
    ] },
  { version: "412", icon: "✨",
    items: [
      "Neues Menü: Über den Hamburger-Knopf erreichst du alle Bereiche (am PC steht es links). Die Punkte in der Leiste unten wählst du selbst – ziehen zum Ordnen, mit der Nadel anheften.",
      "Das Profil ist jetzt in drei Seiten geteilt: Meine Identität, Meine Zahlen und Meine Erfolge – mit „So sehen dich andere“ und „Auf einen Blick“ (beste Disziplin, Angstgegner).",
      "Tippe auf deine Kugel: Foto aufnehmen oder wählen und einen freigeschalteten Erfolg als Avatar nehmen – mit Suche und fliegender Kugel.",
      "Listen nach Geschmack (Einstellungen): „Tab-Freak“ zeigt Kapitel als Tabs, „Doomscroller“ eine lange Liste mit angepinnten Überschriften.",
      "Schmalere Ränder, rundere Karten und Wischen von Menüpunkt zu Menüpunkt in der Reihenfolge deiner Leiste.",
    ],
    en: [
      "New menu: the hamburger button reaches every section (on a computer it stays on the left). You choose the items in the bar at the bottom – drag to reorder, pin to add.",
      "Your profile is now split into three pages: My identity, My numbers and My achievements – with \"How others see you\" and \"At a glance\" (best discipline, nemesis).",
      "Tap your ball: take or pick a photo and use an unlocked achievement as your avatar – with search and a flying ball.",
      "Lists your way (Settings): \"Tab freak\" shows chapters as tabs, \"Doomscroller\" one long list with pinned headings.",
      "Slimmer margins, rounder cards and swiping from item to item in the order of your bar.",
    ] },
  { version: "410.9", icon: "🪃",
    items: ["Zwei neue Turnier-Erfolge: „Bumerang“ (Verliererbaum gewonnen) und „Comeback-Sieger“ (Turnier gewonnen, obwohl du im Gewinnerbaum verloren hast)."],
    en: ["Two new tournament achievements: \"Boomerang\" (won the losers bracket) and \"Comeback winner\" (won the tournament despite losing in the winners bracket)."] },
  { version: "410.8", icon: "⏸️",
    items: ["Match: Der Pause-Knopf (Timeout) ist jetzt gut sichtbar. Während der Pause ist die Eingabe gesperrt, die Zeit läuft nicht weiter."],
    en: ["Match: the pause button (timeout) is now easy to see. While paused, input is locked and the clock stops."] },
  { version: "410.7", icon: "📜",
    items: ["Unter Profil bearbeiten → Konto & Hilfe findest du jetzt alle Neuerungen im Überblick („Was ist neu?“)."],
    en: ["Under Edit profile → Account & help you now find all new features at a glance (\"What's new?\")."] },
  { version: "410.5", icon: "🧭",
    items: ["Turnierbaum: Mit dem Weg-Symbol siehst du deinen eigenen Turnierweg – deine Partien und die Linien dazwischen leuchten."],
    en: ["Tournament bracket: the route icon shows your own path – your matches and the lines between them light up."] },
  { version: "410.4", icon: "✨",
    items: ["Nach einem Update zeigt dir ein Hinweis, was neu dazugekommen ist."],
    en: ["After an update, a notice shows you what's new."] },
  { version: "410.3", icon: "🎱",
    items: ["8 Ball: Merke dir, wer Volle und wer Halbe spielt – ein Tipp unter den Punkten genügt."],
    en: ["8 Ball: remember who plays solids and who plays stripes – one tap below the score."] },
];

for (const n of RELEASE_NOTES) {
  addTranslations("en", Object.fromEntries(n.items.map((de, i) => [de, n.en[i]])));
}

const parse = (v) => String(v).split(".").map((x) => parseInt(x, 10) || 0);
export function cmpVersion(a, b) {
  // Ganze Prod-Versionen ("440") haben keinen Minor-Teil: fehlt er, gilt 0 (sonst NaN -> das Popup blieb nach jedem
  // Prod-Release stumm, sobald "440" als gesehen gespeichert war).
  const [a1 = 0, a2 = 0] = parse(a), [b1 = 0, b2 = 0] = parse(b);
  return a1 - b1 || a2 - b2;
}

export function loadReleaseSeen() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
export function markReleaseSeen() {
  try { localStorage.setItem(KEY, String(APP_VERSION)); } catch { /* Privatmodus */ }
}

// Neuerungen seit der zuletzt gesehenen Version ([] = nichts zu zeigen).
export function pendingReleaseItems() {
  const seen = loadReleaseSeen() || BASELINE;
  return RELEASE_NOTES.filter((n) => n.popup !== false && cmpVersion(n.version, seen) > 0 && cmpVersion(n.version, APP_VERSION) <= 0)
    .flatMap((n) => n.items.map((text) => ({ text, icon: n.icon, important: !!n.important })))
    .sort((a, b) => b.important - a.important);   // Wichtiges zuerst (sort ist stabil)
}
