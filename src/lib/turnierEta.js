/* ============================================================
   "WANN BIN ICH DRAN?" (Paket 2, 2026-12-02)
   Schaetzt, wann das naechste Match eines Spielers in einem laufenden
   Turnier beginnt. Rein clientseitig, spielt die Tischvergabe des Servers
   (tournament_assign_free_tables: freier Tisch -> bereite Paarung mit dem
   aeltesten ready_at, kein Spieler an zwei Tischen) mit einer
   durchschnittlichen Spieldauer nach.
   Spieldauer: Median der bisherigen Partien dieses Turniers (Meldung minus
   Tischzuteilung bzw. "bereit"), sonst DEFAULT_MIN. Das ist eine grobe
   Schaetzung und wird in der App immer als "ca." gezeigt.
   ============================================================ */

const DEFAULT_MIN = 25;
const MIN_MS = 5 * 60000, MAX_MS = 3 * 3600000;

const open = (tm) => !tm.match_id && !tm.is_bye && !tm.void;
const hasBoth = (tm) => tm.player1_id && tm.player2_id;

export function avgMatchMs(tms) {
  const d = [];
  (tms || []).forEach((tm) => {
    const end = tm.match?.played_at && Date.parse(tm.match.played_at);
    const start = Date.parse(tm.table_assigned_at || tm.ready_at || "");
    if (!end || !start) return;
    const ms = end - start;
    if (ms >= MIN_MS && ms <= MAX_MS) d.push(ms);
  });
  if (!d.length) return { ms: DEFAULT_MIN * 60000, samples: 0 };
  d.sort((a, b) => a - b);
  return { ms: d[Math.floor(d.length / 2)], samples: d.length };
}

/**
 * @returns null (kein offenes Match) oder
 *   { tm, state: "table"|"queue"|"waiting", table?, startAt (ms), ahead (Paarungen davor), feeder?, avgMs, samples }
 */
export function estimateNext({ tour, tms, playerId, now = Date.now() }) {
  if (!tour || tour.status !== "running" || !tms) return null;
  const mine = tms
    .filter((tm) => open(tm) && (tm.player1_id === playerId || tm.player2_id === playerId))
    .sort((a, b) => (a.table_number != null ? -1 : 0) - (b.table_number != null ? -1 : 0) || (a.round - b.round) || ((a.bracket_position || 0) - (b.bracket_position || 0)));
  const next = mine[0];
  if (!next) return null;
  const { ms: D, samples } = avgMatchMs(tms);
  const base = { tm: next, avgMs: D, samples };
  if (next.table_number != null) return { ...base, state: "table", table: next.table_number, startAt: now, ahead: 0 };

  // Tische: wann wird jeder frei? Laufende Paarungen enden nach D ab Zuteilung, ueberzogene "bald" (in D/4).
  const tables = (tour.table_numbers || []).length ? tour.table_numbers : [1];
  const freeAt = new Map(tables.map((tn) => [tn, now]));
  const playerFree = new Map(); // Spieler -> Zeitpunkt, ab dem er wieder kann
  const endOf = new Map(); // tm.id -> geschaetztes Ende
  tms.filter((tm) => open(tm) && tm.table_number != null).forEach((tm) => {
    const since = Date.parse(tm.table_assigned_at || tm.ready_at || "") || now;
    const end = Math.max(since + D, now + D / 4);
    freeAt.set(tm.table_number, end);
    endOf.set(tm.id, end);
    [tm.player1_id, tm.player2_id].forEach((p) => p && playerFree.set(p, end));
  });

  // Warteschlange wie der Server: aelteste ready_at zuerst, dann Runde/Position.
  const queue = tms.filter((tm) => open(tm) && tm.table_number == null && hasBoth(tm))
    .sort((a, b) => (Date.parse(a.ready_at || "") || Infinity) - (Date.parse(b.ready_at || "") || Infinity) || a.round - b.round || (a.bracket_position || 0) - (b.bracket_position || 0));
  const startOf = new Map();
  let ahead = 0;
  for (const tm of queue) {
    // Tisch, der am fruehesten frei ist
    let bestT = null;
    freeAt.forEach((at, tn) => { if (bestT == null || at < freeAt.get(bestT)) bestT = tn; });
    const start = Math.max(freeAt.get(bestT), playerFree.get(tm.player1_id) || now, playerFree.get(tm.player2_id) || now);
    startOf.set(tm.id, start);
    endOf.set(tm.id, start + D);
    freeAt.set(bestT, start + D);
    playerFree.set(tm.player1_id, start + D);
    playerFree.set(tm.player2_id, start + D);
    if (tm.id === next.id) return { ...base, state: "queue", startAt: start, ahead };
    ahead++;
  }

  // Gegner steht noch nicht fest: auf das Match warten, dessen Sieger (oder Verlierer) hierher kommt.
  const feeder = tms.find((x) => open(x) && (x.next_match_id === next.id || x.loser_next_match_id === next.id));
  const feederEnd = feeder ? endOf.get(feeder.id) : null;
  let earliest = Infinity;
  freeAt.forEach((at) => { if (at < earliest) earliest = at; });
  const ready = Math.max(feederEnd ?? now + D, playerFree.get(playerId) || now);
  return { ...base, state: "waiting", feeder: feeder || null, startAt: Math.max(ready, earliest), ahead: queue.length, rough: !feederEnd };
}
