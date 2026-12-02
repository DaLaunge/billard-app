import { cue, ball } from "../../ruleEngine.js";
import { DOP, SOURCE_ONEPOCKET } from "../meta.js";
import { R15, rack, W, FOOT } from "../racks.js";

/* One Pocket, Patt (WPA Rules of Play 12.10, 1.13): Kommt keiner mehr weiter, werden alle 15 Kugeln neu aufgebaut und neu
   ausgelagt; Marker und Zwischenstand bleiben erhalten. */
const start = { 1: [70, 30], 6: [95, 90], 9: [125, 45], 12: [150, 100], 15: [180, 25] };
const R = rack(R15);
const balls = R.map((b) => start[b.n]
  ? { id: String(b.n), n: b.n, x: start[b.n][0], y: start[b.n][1] }
  : { id: String(b.n), n: b.n, x: b.p[0], y: b.p[1], hidden: true });
const rerack = R.map((b, i) => ({ id: String(b.n), to: b.p, place: true, delay: i * 25 }));
const score = { label: "Stand", n: 3, of: 8, good: true };

const variants = [
  {
    label: "Patt", verdict: "ok", verdictLabel: "Neuaufbau, Stand bleibt",
    reason: "Bei einem Patt werden alle 15 Kugeln neu aufgebaut und neu ausgelagt. Marker und Zwischenstand bleiben erhalten.",
    table: { headLine: true, triangle: true },
    balls: [cue(...W), ...balls],
    steps: [
      { text: "Ausgangslage: Mitten im Rack kommt keiner mehr weiter, die Spieler spielen sich im Kreis – ein Patt.", count: score, say: "Patt", sayIcon: "mouth" },
      { text: "Alle 15 Kugeln werden neu im Dreieck aufgebaut, die Spitze auf dem Fußpunkt.", count: score, moves: rerack, mark: { at: FOOT, kind: "ok", delay: 700 } },
      { text: "Danach wird neu ausgelagt und angestoßen. Der Zwischenstand und alle Marker (geschuldete Kugeln) bleiben bestehen.", count: score },
    ],
  },
];

export default {
  id: "onepocket-patt",
  released: true,
  discs: DOP,
  src: SOURCE_ONEPOCKET,
  bookRef: "9.5",
  topic: "ablauf",
  tags: ["aufbau", "ablauf"],
  ref: "12.10, 1.13",
  keywords: ["Patt", "Stalemate", "neu aufbauen", "Re-Rack", "kein Fortschritt", "One Pocket Patt", "neu auslagen"],
  title: "One Pocket: Patt",
  rule: "Ist das Spiel festgefahren (Patt), baut der Schiedsrichter alle 15 Kugeln neu auf, und es wird neu ausgelagt und angestoßen. Der Zwischenstand und die Marker bleiben erhalten.",
  sets: [{ discs: DOP, variants }],
};

export const en = {
  "One Pocket: Patt": "One Pocket: stalemate",
  "Ist das Spiel festgefahren (Patt), baut der Schiedsrichter alle 15 Kugeln neu auf, und es wird neu ausgelagt und angestoßen. Der Zwischenstand und die Marker bleiben erhalten.": "If the game is deadlocked (stalemate), the referee re-racks all 15 balls, and the players lag and break again. The score and markers carry over.",
  "Patt": "Deadlock",
  "Stalemate": "stalemate",
  "neu aufbauen": "re-rack",
  "Re-Rack": "re-rack",
  "kein Fortschritt": "no progress",
  "One Pocket Patt": "One Pocket stalemate",
  "neu auslagen": "lag again",
  "Neuaufbau, Stand bleibt": "Re-rack, score stays",
  "Bei einem Patt werden alle 15 Kugeln neu aufgebaut und neu ausgelagt. Marker und Zwischenstand bleiben erhalten.": "In a stalemate all 15 balls are re-racked and lagged again. Markers and score carry over.",
  "Ausgangslage: Mitten im Rack kommt keiner mehr weiter, die Spieler spielen sich im Kreis – ein Patt.": "Starting position: in mid-rack neither player can make progress, they just go around in circles – a stalemate.",
  "Stand": "Score",
  "Alle 15 Kugeln werden neu im Dreieck aufgebaut, die Spitze auf dem Fußpunkt.": "All 15 balls are racked again in the triangle, the apex on the foot spot.",
  "Danach wird neu ausgelagt und angestoßen. Der Zwischenstand und alle Marker (geschuldete Kugeln) bleiben bestehen.": "Then the players lag and break again. The score and all markers (owed balls) stay.",
};
