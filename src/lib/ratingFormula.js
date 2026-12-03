/* Die Rating-Formel je Match, im Client. EINZIGE Stelle dafuer (Historie, Match-Protokoll, Punkte-Vorschau);
   sie muss zu elo_anchor_rows() in supabase/2026-12-04_match_elo.sql passen.

   Match-Elo seit 440.2 (Nutzer 2026-12-03: "ein Sieg muss immer Punkte bringen"): gewertet wird das MATCH
   (Sieg 1, Niederlage 0, Gleichstand bei Winner Stays 0,5) gegen die Siegchance, der Abstand macht nur das
   Gewicht groesser. Vorher zaehlte der Punkteanteil gegen einen erwarteten Anteil - ein knapper Sieg des
   Favoriten (z. B. 52:48 bei 129 Punkten Vorsprung) kostete Punkte.

   delta = SCALE * sqrt(min(Punkte gesamt, 16)) * (1 + Abstand) * (Ergebnis - Siegchance)
   Abstand = |a1 - a2| / (a1 + a2) (0 = knapp, 1 = zu null), Aenderung = K * delta (K 4, Anfaenger 8).
   SCALE 0.9 haelt die mittlere Punktbewegung auf dem Niveau der alten Formel (Simulation 2026-12-03). */

export const MATCH_ELO_SCALE = 0.9;

export const winChance = (ra, rb) => 1 / (1 + Math.pow(2, (rb - ra) / 100));

/* a1/a2 = Punkte der eigenen/anderen Seite (14/1 schon um negative Werte verschoben), ea = Siegchance der
   eigenen Seite. Liefert die Teile der Rechnung, delta ohne K. */
export function matchDelta(a1, a2, ea) {
  const n = a1 + a2;
  const nf = Math.min(n, 16);
  const result = a1 > a2 ? 1 : a1 < a2 ? 0 : 0.5;
  const margin = n > 0 ? Math.abs(a1 - a2) / n : 0;
  const weight = MATCH_ELO_SCALE * Math.sqrt(nf) * (1 + margin);
  return { delta: weight * (result - ea), weight, result, margin, nf };
}
