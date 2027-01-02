import { cue, ball, cut, along } from "../../ruleEngine.js";
import { DOP, SOURCE_ONEPOCKET } from "../meta.js";

/* One Pocket, Taschen (WPA Rules of Play 12.3, 12.5, 12.6): jeder Spieler hat EINE Fusstasche (hier: rechts oben).
   Fall A: die Kugel faellt in die eigene Tasche - ein Punkt, der Spieler bleibt am Tisch.
   Fall B: die Kugel faellt in die Mitteltasche - sie zaehlt nicht, wird zurueckgelegt, die Aufnahme ist zu Ende (kein Foul). */
const T = [140, 40], MID = [110, 8], CORNER = [207, 12.5], FOOT = [160, 60];
const WA = along(T, CORNER, -71), WB = along(T, MID, -71);
const a = cut(WA, { id: "4", at: T }, CORNER, { out: true });
const b = cut(WB, { id: "4", at: T }, MID, { out: true });

const variants = [
  {
    label: "Fall A", verdict: "ok", verdictLabel: "Punkt, Spieler bleibt am Tisch",
    reason: "Die Kugel fällt in die eigene Fußtasche: ein Punkt, der Spieler schießt weiter.",
    tag: "Deine Tasche: Fuß links",
    balls: [cue(...WA), ball(4, ...T), ball(9, 60, 95), ball(13, 100, 80)],
    steps: [
      { text: "Ausgangslage: Der Spieler hat die linke Fußtasche, sie gilt für das ganze Rack.", say: "Meine Tasche", sayIcon: "mouth", focus: ["4"] },
      { text: "Die Weiße spielt die 4 an.", aim: [WA, a.contact] },
      { text: "Die 4 fällt in die eigene Tasche – ein Punkt, der Spieler bleibt am Tisch.", expectRail: true, moves: [a.w, a.obj], mark: { at: [200, 19], kind: "ok", after: "w", delay: 400 } },
    ],
  },
  {
    label: "Fall B", verdict: "ok", verdictLabel: "Kein Punkt, Kugel zurück – kein Foul",
    reason: "Eine Kugel in der Mitteltasche zählt nicht und wird zurückgelegt. Es ist kein Foul, aber die Aufnahme ist zu Ende.",
    tag: "Deine Tasche: Fuß links",
    balls: [cue(...WB), ball(4, ...T), ball(9, 60, 95), ball(13, 100, 80)],
    steps: [
      { text: "Ausgangslage: Der Spieler hat die linke Fußtasche, sie gilt für das ganze Rack.", say: "Meine Tasche", sayIcon: "mouth", focus: ["4"] },
      { text: "Die Weiße spielt die 4 an.", aim: [WB, b.contact] },
      { quiz: "Die 4 fällt in die Mitteltasche, nicht in die eigene Tasche.", text: "Die 4 fällt in die Mitteltasche, nicht in die eigene Tasche – sie zählt nicht.", expectRail: true, moves: [b.w, b.obj] },
      { reveal: true, text: "Die Kugel wird zurückgelegt. Ein Foul ist das nicht, aber die Aufnahme ist zu Ende: Der Gegner ist dran.", moves: [{ id: "4", to: FOOT, place: true }] },
    ],
  },
];

export default {
  id: "onepocket-taschen",
  released: true,
  discs: DOP,
  src: SOURCE_ONEPOCKET,
  bookRef: "9.1",
  topic: "ablauf",
  tags: ["tasche", "ablauf"],
  ref: "12.3, 12.5, 12.6",
  keywords: ["Fußtasche", "eigene Tasche", "Tasche wählen", "Mitteltasche", "falsche Tasche", "Kugel zurücklegen", "Kugeln zählen", "One Pocket Tasche", "acht Kugeln"],
  title: "One Pocket: Die eigene Tasche",
  rule: "Jeder Spieler hat eine der beiden Fußtaschen, und wer zuerst acht Kugeln dort versenkt, gewinnt das Rack. Eine Kugel in der eigenen Fußtasche zählt einen Punkt, der Spieler bleibt am Tisch. Kugeln in einer Seiten- oder Kopftasche zählen nicht und werden zurückgelegt.",
  sets: [{ discs: DOP, variants }],
};

export const en = {
  "One Pocket: Die eigene Tasche": "One Pocket: your own pocket",
  "Jeder Spieler hat eine der beiden Fußtaschen, und wer zuerst acht Kugeln dort versenkt, gewinnt das Rack. Eine Kugel in der eigenen Fußtasche zählt einen Punkt, der Spieler bleibt am Tisch. Kugeln in einer Seiten- oder Kopftasche zählen nicht und werden zurückgelegt.": "Each player has one of the two foot pockets, and the first to pocket eight balls there wins the rack. A ball in your own foot pocket counts one point and the player stays at the table. Balls in a side or head pocket do not count and are re-spotted.",
  "Fußtasche": "foot pocket",
  "eigene Tasche": "own pocket",
  "Tasche wählen": "choose pocket",
  "Mitteltasche": "side pocket",
  "falsche Tasche": "wrong pocket",
  "Kugel zurücklegen": "re-spot a ball",
  "Kugeln zählen": "scoring",
  "One Pocket Tasche": "One Pocket pocket",
  "acht Kugeln": "eight balls",
  "Deine Tasche: Fuß links": "Your pocket: foot left",
  "Punkt, Spieler bleibt am Tisch": "Point, player stays at the table",
  "Kein Punkt, Kugel zurück – kein Foul": "No point, ball goes back – no foul",
  "Die Kugel fällt in die eigene Fußtasche: ein Punkt, der Spieler schießt weiter.": "The ball falls into your own foot pocket: one point, the player keeps shooting.",
  "Eine Kugel in der Mitteltasche zählt nicht und wird zurückgelegt. Es ist kein Foul, aber die Aufnahme ist zu Ende.": "A ball in the side pocket does not count and is re-spotted. It is not a foul, but the turn is over.",
  "Ausgangslage: Der Spieler hat die linke Fußtasche, sie gilt für das ganze Rack.": "Starting position: the player has the left foot pocket, it applies for the whole rack.",
  "Meine Tasche": "My pocket",
  "Die Weiße spielt die 4 an.": "The cue ball plays the 4.",
  "Die 4 fällt in die eigene Tasche – ein Punkt, der Spieler bleibt am Tisch.": "The 4 falls into the player's own pocket – one point, the player stays at the table.",
  "Die 4 fällt in die Mitteltasche, nicht in die eigene Tasche – sie zählt nicht.": "The 4 falls into the side pocket, not the player's own pocket – it does not count.",
  "Die Kugel wird zurückgelegt. Ein Foul ist das nicht, aber die Aufnahme ist zu Ende: Der Gegner ist dran.": "The ball is re-spotted. That is not a foul, but the turn is over: the opponent is next.",
  "Die 4 fällt in die Mitteltasche, nicht in die eigene Tasche.": "The 4 drops into the side pocket, not into the own pocket.",
};
