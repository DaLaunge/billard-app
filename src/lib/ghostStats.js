import { supabase } from "../supabase";
import { ALL_KEYS } from "./matchCounters";

/* Persoenliche Statistik der Ghost-Trainings (Tabelle ghost_games, gelesen ueber my_ghost_games(),
   supabase/2026-12-23_my_ghost_games.sql). Zaehlt weder fuers Rating noch fuer matches - die Angaben traegt der
   Spieler selbst ein. Fehlt die Migration, kommt null (der Reiter erscheint dann nicht). Kurz zwischengespeichert,
   damit das Umschalten zwischen Bildschirmen keine Anfrage ausloest. */
let last = null;
export async function loadGhostGames({ maxAgeMs = 60000 } = {}) {
  if (last && Date.now() - last.at < maxAgeMs) return last.rows;
  const { data, error } = await supabase.rpc("my_ghost_games");
  if (error) return null;
  last = { at: Date.now(), rows: data || [] };
  return last.rows;
}

// Spiele ohne Disziplin/Ergebnis (aus der Zeit vor den Zaehlern) zaehlen nur in der Gesamtzahl.
export function computeGhostStats(rows) {
  if (!rows || rows.length === 0) return null;
  const byDisc = {};
  const counters = Object.fromEntries(ALL_KEYS.map((k) => [k, 0]));
  let withCounters = 0;
  rows.forEach((r) => {
    if (r.discipline && r.score1 != null) {
      const d = (byDisc[r.discipline] ||= { games: 0, wins: 0, sum: 0, best: 0 });
      d.games += 1;
      d.sum += r.score1;
      d.best = Math.max(d.best, r.score1);
      if (r.score1 > (r.score2 ?? 0)) d.wins += 1;
    }
    if (r.counters) {
      withCounters += 1;
      ALL_KEYS.forEach((k) => { counters[k] += Number(r.counters?.[k]?.[0]) || 0; });
    }
  });
  return {
    total: rows.length,
    discs: Object.entries(byDisc).map(([name, d]) => ({ name, ...d, avg: d.sum / d.games })).sort((a, b) => b.games - a.games),
    counters, withCounters,
  };
}
