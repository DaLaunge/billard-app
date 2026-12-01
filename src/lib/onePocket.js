/* One-Pocket-Rack-Tracker (WPA Rules of Play, Kapitel 12, gueltig ab 2026-10-21). Reine Rechnung, ohne React.
   Stand je Seite: net = Kugeln in der eigenen Tasche MINUS Strafpunkte (12.5: ein Foul kostet einen Punkt; wer nichts zum
   Zurueckspielen hat, schuldet eine Kugel - eine negative Zahl ist genau diese Schuld, spaeter eingespielte Kugeln gleichen
   sie aus), fouls = Fouls in Folge (12.9: das dritte beendet das Rack fuer den Fouler, 3.13).
   Das Rack gewinnt, wer 8 Punkte erreicht (12.0). Das Ergebnis des Matches bleiben die gewonnenen Racks (Zaehler im Match). */
export const OP_GOAL = 8;
export const OP_FOUL_LIMIT = 3;
const HIST_MAX = 40;

export const emptyOp = () => ({ net: [0, 0], fouls: [0, 0], hist: [] });

export function normalizeOp(o) {
  const pair = (a) => (Array.isArray(a) && a.length === 2 && a.every((n) => Number.isFinite(n)) ? [a[0], a[1]] : [0, 0]);
  if (!o || typeof o !== "object") return emptyOp();
  return { net: pair(o.net), fouls: pair(o.fouls), hist: Array.isArray(o.hist) ? o.hist.slice(-HIST_MAX) : [] };
}

/* action: "ball" (Kugel in der eigenen Tasche, Punkt), "foul" (Foul, -1 Punkt),
           "foulOpp" (Foul, dabei faellt eine Kugel in die Gegnertasche: -1 fuer den Fouler, +1 fuer den Gegner, 12.5).
   Rueckgabe: { state, winner } - winner = Seite mit 8 Punkten oder null. Beim Gewinn beginnt ein neues Rack (Stand 0:0). */
export function applyOp(state, action, side) {
  const s = normalizeOp(state);
  const net = [...s.net], fouls = [...s.fouls];
  if (action === "ball") { net[side] += 1; fouls[side] = 0; }
  else if (action === "foul" || action === "foulOpp") {
    net[side] -= 1; fouls[side] += 1;
    if (action === "foulOpp") net[1 - side] += 1;
  } else return { state: s, winner: null };
  const hist = [...s.hist, { net: s.net, fouls: s.fouls }].slice(-HIST_MAX);
  // Gleichzeitiger Sieg: gewinnt der Schuetze (12.11); sonst die Seite mit 8 Punkten.
  const winner = net[side] >= OP_GOAL ? side : net[1 - side] >= OP_GOAL ? 1 - side : null;
  if (winner != null) return { state: { net: [0, 0], fouls: [0, 0], hist: [] }, winner };
  return { state: { net, fouls, hist }, winner: null };
}

export function undoOp(state) {
  const s = normalizeOp(state);
  if (!s.hist.length) return s;
  const last = s.hist[s.hist.length - 1];
  return { net: last.net, fouls: last.fouls, hist: s.hist.slice(0, -1) };
}

/* Die Seite, die das Rack durch drei Fouls in Folge verloren hat (oder null). */
export const lostByFouls = (s) => (s.fouls[0] >= OP_FOUL_LIMIT ? 0 : s.fouls[1] >= OP_FOUL_LIMIT ? 1 : null);
export const resetFouls = (state, side) => { const s = normalizeOp(state); const fouls = [...s.fouls]; fouls[side] = 0; return { ...s, fouls }; };
export const newRack = () => emptyOp();
