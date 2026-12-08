/* ============================================================
   AUSZEICHNUNGEN DES MONATS (Idee 2026-12-02, bis 444.0 je Woche - Nutzer:
   eine Woche ist zu kurz)
   Jeden Kalendermonat (Wiener Kalendertag wie bei den Aktivitaets-Erfolgen)
   werden aus den bestaetigten Matches ein paar Auszeichnungen vergeben - am
   Monatsersten beginnt alles von vorn, so hat auch ein schwaecherer Spieler
   regelmaessig eine Chance, irgendwo oben zu stehen.
   Rein clientseitig aus bereits geladenen Daten (matches, snapshots,
   rangliste), keine Abfrage, nichts wird gespeichert.
   Regeln: nur Matches ohne Gast/Ghost; Einzel UND Doppel zaehlen (ein Doppel
   zaehlt fuer beide Partner mit dem Ergebnis der eigenen Seite, wie
   computeStats "both"), ausser bei "Riesentoeter" und "Krimi" (nur Einzel).
   Gleichstand: die Auszeichnung wird geteilt (alle Gleichen werden genannt).
   Clubs: mit `members` (Set der Nicknames eines Clubs) koennen nur Mitglieder eine
   Auszeichnung bekommen; gezaehlt werden alle ihre Matches, auch gegen Spieler
   ausserhalb des Clubs (sonst bliebe in kleinen Clubs kaum etwas uebrig).
   Riesentoeter: der Sieger muss Mitglied sein, Krimi: mindestens einer der beiden.
   ============================================================ */

const viennaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" });
/** "YYYY-MM-DD" des Wiener Kalendertags. */
export const dayOf = (d) => viennaDay.format(new Date(d));

const addDays = (day, n) => {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** Montag der Woche, in der der Tag liegt. */
export const mondayOf = (day) => {
  const wd = new Date(day + "T12:00:00Z").getUTCDay(); // 0 = So
  return addDays(day, -((wd + 6) % 7));
};
/** Kalendermonat relativ zu heute: offset 0 = dieser Monat, -1 = letzter Monat ... */
export function monthRange(offset = 0, now = Date.now()) {
  const [y, m] = dayOf(now).split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + offset, 1, 12));
  const last = new Date(Date.UTC(y, m + offset, 0, 12));
  return { start: first.toISOString().slice(0, 10), end: last.toISOString().slice(0, 10) };
}

/** Woche relativ zu heute: offset 0 = diese Woche, -1 = letzte Woche ... */
export function weekRange(offset = 0, now = Date.now()) {
  const start = addDays(mondayOf(dayOf(now)), 7 * offset);
  return { start, end: addDays(start, 6) };
}

// Namen der Auszeichnungen (deutsche i18n-Schluessel; Anzeige mit t()). Geteilt von WeeklyAwardsCard und BeamerView.
export const AWARD_LABEL = {
  wins: "Siegeskönig", jump: "Größter Sprung", giant: "Riesentöter", streak: "Heißeste Serie",
  shutout: "Zu-Null-König", games: "Dauerbrenner", social: "Geselligster", thriller: "Krimi des Monats",
};

const okPlayer = (p) => p && !p.is_guest && !p.is_ghost;

// Index fuer "Rating am Tag X": je Spieler die Gesamt-Snapshots nach Datum sortiert.
function snapshotIndex(snapshots, disc = "Gesamt") {
  const idx = new Map();
  (snapshots || []).forEach((s) => {
    if (s.discipline !== disc) return;
    let arr = idx.get(s.player_id);
    if (!arr) idx.set(s.player_id, (arr = []));
    arr.push([s.snap_date, Number(s.rating)]);
  });
  idx.forEach((arr) => arr.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)));
  // letzter Snapshot am oder vor `day`
  return (pid, day) => {
    const arr = idx.get(pid);
    if (!arr) return null;
    let lo = 0, hi = arr.length - 1, res = null;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid][0] <= day) { res = arr[mid][1]; lo = mid + 1; } else hi = mid - 1;
    }
    return res;
  };
}

// Die eine Bestenliste: hoechster Wert gewinnt, Gleichstand wird geteilt.
function top(map, minValue = 1) {
  let best = -Infinity;
  map.forEach((v) => { if (v > best) best = v; });
  if (!(best >= minValue)) return null;
  const names = [];
  map.forEach((v, n) => { if (v === best) names.push(n); });
  names.sort((a, b) => a.localeCompare(b));
  return { names, value: best };
}

/**
 * @returns {Array<{key, emoji, names: string[], value, match?}>} - nur vergebene Auszeichnungen
 *   (eine ohne Traeger fehlt), in fester Reihenfolge.
 */
export function computeWeeklyAwards({ matches, snapshots, rangliste, players, members = null, offset = 0, now = Date.now() }) {
  const isIn = (n) => !members || members.has(n);
  const { start, end } = monthRange(offset, now);
  const week = (matches || [])
    .filter((m) => { const d = dayOf(m.played_at); return d >= start && d <= end; })
    .filter((m) => [m.p1, m.p2, ...(m.player1b_id ? [m.p1b, m.p2b] : [])].every(okPlayer))
    .sort((a, b) => new Date(a.played_at) - new Date(b.played_at));

  const wins = new Map(), games = new Map(), shutouts = new Map(), opps = new Map(), streakBest = new Map();
  const streakCur = new Map();
  const inc = (map, n, by = 1) => map.set(n, (map.get(n) || 0) + by);

  week.forEach((m) => {
    const dbl = !!m.player1b_id;
    const s1 = dbl ? [m.p1, m.p1b] : [m.p1];
    const s2 = dbl ? [m.p2, m.p2b] : [m.p2];
    const side1Won = m.score1 > m.score2;
    const sides = [[s1, s2, side1Won, m.score2], [s2, s1, !side1Won, m.score1]];
    sides.forEach(([mine, theirs, won, oppScore]) => {
      mine.forEach((p) => {
        const n = p.nickname;
        if (!isIn(n)) return;
        inc(games, n);
        if (won) {
          inc(wins, n);
          if (oppScore === 0) inc(shutouts, n);
          const c = (streakCur.get(n) || 0) + 1;
          streakCur.set(n, c);
          if (c > (streakBest.get(n) || 0)) streakBest.set(n, c);
        } else streakCur.set(n, 0);
        let set = opps.get(n);
        if (!set) opps.set(n, (set = new Set()));
        theirs.forEach((o) => set.add(o.nickname));
      });
    });
  });
  const oppCount = new Map();
  opps.forEach((set, n) => oppCount.set(n, set.size));

  // Groesster Sprung: Gesamt-Rating am Monatsende (dieser Monat: aktueller Stand) minus Stand vor dem Monatsersten.
  // Nur wer im Monat gespielt hat - Verfall allein ist kein Sprung.
  const ratingOn = snapshotIndex(snapshots);
  const idByNick = new Map((players || []).map((p) => [p.nickname, p.id]));
  const nowRating = new Map((rangliste || []).filter((r) => r.discipline === "Gesamt").map((r) => [r.nickname, Number(r.rating)]));
  const jump = new Map();
  games.forEach((_, n) => {
    const pid = idByNick.get(n);
    const before = pid != null ? ratingOn(pid, addDays(start, -1)) : null;
    const after = offset === 0 ? nowRating.get(n) : (pid != null ? ratingOn(pid, end) : null);
    if (before == null || after == null) return;
    const g = Math.round((after - before) * 10) / 10;
    if (g > 0) jump.set(n, g);
  });

  // Riesentoeter: Einzel-Sieg gegen den Gegner mit dem groessten Rating-Vorsprung (Gesamt, Stand am Vortag des Matches).
  let giant = null;
  week.forEach((m) => {
    if (m.player1b_id || m.score1 === m.score2) return;
    const w = m.score1 > m.score2 ? m.p1 : m.p2;
    const l = m.score1 > m.score2 ? m.p2 : m.p1;
    if (!isIn(w.nickname)) return;
    const day = addDays(dayOf(m.played_at), -1);
    const rw = ratingOn(w.id, day), rl = ratingOn(l.id, day);
    if (rw == null || rl == null) return;
    const gap = Math.round((rl - rw) * 10) / 10;
    if (gap <= 0) return;
    if (!giant || gap > giant.value) giant = { names: [w.nickname], value: gap, beaten: l.nickname, match: m };
  });

  // Krimi des Monats: knappster Einzel-Sieg (1 Punkt/Rack Abstand) mit dem laengsten Rennen; 14/1 nur mit 1 Punkt Abstand.
  let thriller = null;
  week.forEach((m) => {
    if (m.player1b_id) return;
    const diff = Math.abs(m.score1 - m.score2);
    const race = Math.max(m.score1, m.score2);
    if (diff !== 1 || race < 2) return;
    if (!isIn(m.p1.nickname) && !isIn(m.p2.nickname)) return;
    if (!thriller || race > thriller.race) thriller = { names: [m.p1.nickname, m.p2.nickname], value: `${m.score1}:${m.score2}`, race, match: m };
  });

  const out = [];
  const push = (key, emoji, r, extra) => { if (r) out.push({ key, emoji, ...r, ...extra }); };
  push("wins", "🏆", top(wins));
  push("jump", "🚀", top(jump, 0.1));
  push("giant", "🗡️", giant);
  push("streak", "🔥", top(streakBest, 2));
  push("shutout", "🧱", top(shutouts));
  push("games", "🎱", top(games, 2));
  push("social", "🤝", top(oppCount, 2));
  push("thriller", "🎢", thriller);
  return out;
}
