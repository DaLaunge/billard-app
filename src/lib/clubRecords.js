import { t } from "./i18n";
import { computeStats } from "./stats";
import { computeAchievementExtras } from "./achievements";
import { fmtDuration, fmtRating } from "./format";
import { matchDurationMs, matchPlayTimeMs } from "./runLog";

/* Allzeit-Rekorde der ganzen Gruppe (wer haelt welchen Bestwert?). Bis 444.1 stand die Berechnung direkt in
   StatistikScreen.jsx; seit dem Menue "Rekorde" (445.1) liegt sie hier und wird von RecordsScreen benutzt.
   Rein clientseitig aus bereits geladenen Daten. Rueckgabe: Zeilen fuer widgets/RecordsBoard.jsx
   ({key, label, holder, fmt, type?, matchRef?, info}); Zeilen ohne holder blendet die Karte aus.
   Die Fun-Rekorde aus den Zusatzzaehlern kommen getrennt aus lib/funStats.js (computeFunRecords). */
export function computeClubRecords({ matches, players, challenges, snapshots, rangliste }) {
  // Rekorde: dieselbe computeAchievementExtras()-Berechnung wie im eigenen
  // Profil (RecordsCard.jsx), hier aber fuer JEDEN Spieler durchgefuehrt, um
  // je Kennzahl den aktuellen Rekordhalter zu finden statt nur die eigene
  // Zahl zu zeigen. Ergaenzt um drei bisher nirgends gezeigte Kennzahlen
  // (Hoechster Sieg, Rating-Rekord, meiste Matches gesamt).
  const extrasAll = players.map((p) => ({ name: p.nickname, ...computeAchievementExtras(p.nickname, matches, players, challenges) }));

  const topExtra = (metric) => extrasAll.filter((p) => p[metric] > 0).sort((a, b) => b[metric] - a[metric])[0] || null;

  // Groesster Punkteabstand in einem Einzel-Match (wie computeStats/
  // computeAchievementExtras nur Einzel - bei Doppel gaebe es zwei Namen
  // statt eines eindeutigen Rekordhalters). 14/1 Endlos zaehlt in Punkten
  // statt Racks (typisch dreistellig, siehe "658:258" im Testdatensatz)
  // und wuerde in einer gemeinsamen Rangliste jede andere Disziplin immer
  // haushoch schlagen - daher zwei getrennte Rekorde statt einem: "Höchster
  // Sieg" fuer 8/9/10-Ball, "Höchster Sieg (14/1)" separat fuer 14/1.
  // Bei Gleichstand (z.B. mehrere 5:0-Ergebnisse in einer kurzen Disziplin)
  // gewinnt der/die Erste, der/die diesen Wert erreicht hat - nicht wer im
  // (neueste-zuerst sortierten) matches-Array zuerst auftaucht (Nutzer-
  // Feedback: "zählt der Rekord der Person, die dieses Ergebnis als erstes
  // erreicht hat"). match wird mitgefuehrt, damit die Info-Zeile bei
  // vorhandenem Protokoll einen "Protokoll ansehen"-Button anbieten kann.
  const biggestWinBy = (disciplineFilter) => {
    let best = null;
    matches.forEach((m) => {
      if (m.player1b_id) return;
      if (m.p1.is_guest || m.p2.is_guest) return;
      if (!disciplineFilter(m.discipline)) return;
      const diff = Math.abs(m.score1 - m.score2);
      if (diff === 0) return;
      const better = !best || diff > best.diff ||
        (diff === best.diff && new Date(m.played_at) < new Date(best.match.played_at));
      if (better) {
        const p1Won = m.score1 > m.score2;
        best = { name: p1Won ? m.p1.nickname : m.p2.nickname, diff,
          score: `${Math.max(m.score1, m.score2)}:${Math.min(m.score1, m.score2)}`, match: m };
      }
    });
    return best;
  };
  const biggestWin = biggestWinBy((d) => d !== "14/1 Endlos");
  const biggestWin141 = biggestWinBy((d) => d === "14/1 Endlos");

  // Hoechste 14/1-Serie mitsamt Quellmatch (topExtra("highRun") kannte nur
  // den Wert, nicht welches Match dazu gehoert - fuer den Protokoll-Link
  // hier direkt aus high_run1/high_run2 neu berechnet). Gleicher Gleichstand-
  // Grundsatz wie oben: wer zuerst so weit kam, haelt den Rekord.
  const highRunRecord = (() => {
    let best = null;
    matches.forEach((m) => {
      if (m.player1b_id) return;
      if (m.p1.is_guest || m.p2.is_guest) return;
      [[m.high_run1, m.p1?.nickname], [m.high_run2, m.p2?.nickname]].forEach(([run, name]) => {
        if (run == null || run <= 0 || !name) return;
        const better = !best || run > best.highRun ||
          (run === best.highRun && new Date(m.played_at) < new Date(best.match.played_at));
        if (better) best = { name, highRun: run, match: m };
      });
    });
    return best;
  })();

  // Hoechstes je erreichtes Gesamt-Rating: sowohl aus dem taeglichen
  // Snapshot-Verlauf als auch dem aktuellen Stand (falls das heutige
  // Hoch noch nicht als Snapshot vorliegt).
  const peakRating = (() => {
    let best = null;
    snapshots.forEach((s) => {
      if (s.discipline !== "Gesamt") return;
      if (!best || s.rating > best.rating) {
        const p = players.find((pl) => pl.id === s.player_id);
        if (p) best = { name: p.nickname, rating: s.rating };
      }
    });
    rangliste.forEach((r) => {
      if (r.discipline !== "Gesamt") return;
      if (!best || r.rating > best.rating) best = { name: r.nickname, rating: r.rating };
    });
    return best ? { name: best.name, rating: Number(best.rating) } : null;
  })();

  const mostGames = (() => {
    const arr = Object.values(computeStats(matches)).filter((p) => p.spiele > 0).sort((a, b) => b.spiele - a.spiele);
    return arr[0] || null;
  })();

  // Schnellstes/Laengstes Match: Gesamtdauer (erster bis letzter Zeitstempel
  // im Protokoll), nur Einzel-Matches (bei Doppel waeren es vier statt zwei
  // Namen - passt nicht in die Zwei-Spieler-Zeile). Bei Winner-Stays-Matches
  // zaehlt stattdessen die reine Spielzeit (matchPlayTimeMs): der Zeitraum
  // enthaelt dort die Racks anderer Paarungen am selben Tisch und waere mit
  // der Dauer eines normalen Matches nicht vergleichbar. matchDurationMs()
  // prueft keine Plausibilitaet (anders als ballSpeedSums/gameSpeedSums in
  // lib/runLog.js) - Grenzen hier daher separat: unter 1 Minute ist fuer ein
  // echtes Match praktisch unmoeglich (gleiche Idee wie MIN_MS_PER_BALL, nur
  // aufs ganze Match bezogen) und schliesst dieselben zu schnell durch-
  // geklickten Alt-/Testdaten aus, die schon bei der Spielgeschwindigkeit
  // aufgefallen sind. Ueber 4 Stunden ist eher ein liegen gelassenes,
  // verspaetet fertig erfasstes Match als echte durchgehende Spielzeit.
  const MIN_MATCH_MS = 60 * 1000;
  const MAX_MATCH_MS = 4 * 60 * 60 * 1000;
  const matchDurations = (() => {
    const list = [];
    matches.forEach((m) => {
      if (m.player1b_id) return;
      if (m.p1.is_guest || m.p2.is_guest) return;
      const ms = matchPlayTimeMs(m.run_log) ?? matchDurationMs(m.run_log);
      if (ms == null || ms < MIN_MATCH_MS || ms > MAX_MATCH_MS) return;
      list.push({ p1Name: m.p1.nickname, p2Name: m.p2.nickname, discipline: m.discipline, ms, match: m });
    });
    return list;
  })();
  // Gleichstand-Faelle (auf die Sekunde selten, aber moeglich): frueheres
  // Match gewinnt, gleicher Grundsatz wie bei biggestWinBy/highRunRecord.
  const pickExtreme = (list, isBetter) => list.reduce((best, cur) => {
    if (!best) return cur;
    if (isBetter(cur.ms, best.ms)) return cur;
    if (cur.ms === best.ms && new Date(cur.match.played_at) < new Date(best.match.played_at)) return cur;
    return best;
  }, null);
  const fastestMatch = pickExtreme(matchDurations, (a, b) => a < b);
  const longestMatch = pickExtreme(matchDurations, (a, b) => a > b);

  // info: Erklaerungstext im per-Zeile Info-Button (Nutzer-Feedback: "füge
  // bei jedem einzelnen Rekord einen Info-Badge ganz rechts hinzu"). matchRef
  // ist, wo vorhanden, das konkrete Match, aus dem der Rekord stammt - hat es
  // ein gespeichertes Zeit-Protokoll, bietet RecordsBoard dort automatisch
  // "Protokoll ansehen" an. Kennzahlen ohne einzelnes Quellmatch (Serien,
  // Zaehler ueber mehrere Matches hinweg) haben nur einen Erklaerungstext.
  return [
    { key: "highRun", label: t("Höchstserie 14/1"), holder: highRunRecord, fmt: (h) => h.highRun, matchRef: highRunRecord?.match,
      info: t("Höchste ununterbrochene Serie in einer Partie 14/1 Endlos. Bei Gleichstand zählt, wer diese Serie zuerst erreicht hat.") },
    { key: "longestStreak", label: t("Beste Serie"), holder: topExtra("longestStreak"), fmt: (h) => h.longestStreak,
      info: t("Längste ununterbrochene Siegesserie (aufeinanderfolgende gewonnene Matches, unabhängig vom Gegner).") },
    { key: "shutoutWins", label: t("Zu-Null-Siege"), holder: topExtra("shutoutWins"), fmt: (h) => h.shutoutWins,
      info: t("Anzahl gewonnener Matches, bei denen der Gegner 0 Punkte bzw. Racks erzielt hat.") },
    { key: "maxVsOpponent", label: t("Rekord geg. 1 Gegner"), holder: topExtra("maxVsOpponent"), fmt: (h) => h.maxVsOpponent,
      info: t("Meiste Matches, die eine Person gegen ein und denselben Gegner gewonnen hat.") },
    { key: "maxPerDay", label: t("Meiste an 1 Tag"), holder: topExtra("maxPerDay"), fmt: (h) => h.maxPerDay,
      info: t("Meiste an einem einzigen Kalendertag gewonnene Matches.") },
    { key: "recruitedCount", label: t("Geworben"), holder: topExtra("recruitedCount"), fmt: (h) => h.recruitedCount,
      info: t("Anzahl neuer Mitglieder, die über den eigenen Einladungslink beigetreten sind.") },
    { key: "biggestWin", label: t("Höchster Sieg"), holder: biggestWin, fmt: (h) => h.score, matchRef: biggestWin?.match,
      info: t("Größter Punkte- bzw. Rack-Abstand in einem Einzel-Match (alle Disziplinen außer 14/1 Endlos). Bei Gleichstand zählt, wer dieses Ergebnis zuerst erreicht hat.") },
    { key: "biggestWin141", label: t("Höchster Sieg (14/1)"), holder: biggestWin141, fmt: (h) => h.score, matchRef: biggestWin141?.match,
      info: t("Größter Punkteabstand in einem Einzel-Match der Disziplin 14/1 Endlos (zählt in Punkten, daher meist deutlich höhere Werte als in anderen Disziplinen). Bei Gleichstand zählt, wer dieses Ergebnis zuerst erreicht hat.") },
    { key: "peakRating", label: t("Höchstes Rating erreicht"), holder: peakRating, fmt: (h) => fmtRating(h.rating),
      info: t("Höchstes je erreichtes Gesamt-Rating, aus dem täglichen Verlauf oder dem aktuellen Stand.") },
    { key: "mostGames", label: t("Meiste Matches gesamt"), holder: mostGames, fmt: (h) => h.spiele,
      info: t("Meiste bestätigte Matches insgesamt, über alle Disziplinen.") },
    { key: "fastestMatch", label: t("Schnellstes Match"), holder: fastestMatch, fmt: (h) => fmtDuration(h.ms), type: "match", matchRef: fastestMatch?.match,
      info: t("Kürzeste Gesamtdauer eines Matches (erster bis letzter Zeitstempel im gespeicherten Zeit-Protokoll; bei Winner Stays die reine Spielzeit dieser Paarung), unabhängig von der Disziplin. Nur Matches mit digitalem Zähler-Protokoll zählen.") },
    { key: "longestMatch", label: t("Längstes Match"), holder: longestMatch, fmt: (h) => fmtDuration(h.ms), type: "match", matchRef: longestMatch?.match,
      info: t("Längste Gesamtdauer eines Matches (erster bis letzter Zeitstempel im gespeicherten Zeit-Protokoll; bei Winner Stays die reine Spielzeit dieser Paarung), unabhängig von der Disziplin. Nur Matches mit digitalem Zähler-Protokoll zählen.") },
  ];
}
