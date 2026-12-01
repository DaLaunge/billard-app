import { cue, ball, cut, along } from "../../ruleEngine.js";
import { DOP, SOURCE_ONEPOCKET } from "../meta.js";

/* One Pocket, Gegnertasche (WPA Rules of Play 12.5): Faellt eine Kugel in die Tasche des GEGNERS, zaehlt sie fuer ihn.
   Fall A: regelgerechter Stoss - die Kugel zaehlt fuer den Gegner, die Aufnahme ist zu Ende.
   Fall B: Foul, bei dem auch die Weisse faellt (einziges Foul) - die Kugel wird zurueckgelegt und zaehlt nicht. */
const T = [140, 80], POCKET = [207, 107.5], FOOT = [160, 60];
const W = along(T, POCKET, -71);
const a = cut(W, { id: "4", at: T }, POCKET, { out: true });
// Fall B: die Objektkugel laeuft in die Gegnertasche, die Weisse nach dem duennen Treffer tangential in die Seitentasche unten (Scratch).
const TB = [125, 85], WB = [90, 60], SIDE = [110, 112];
const b = cut(WB, { id: "4", at: TB }, POCKET, { out: true });
b.w.to = SIDE;
b.w.out = true;

const variants = [
  {
    label: "Fall A", verdict: "ok", verdictLabel: "Punkt für den Gegner",
    reason: "Die Kugel fällt regelgerecht in die Tasche des Gegners: sie zählt für ihn, die Aufnahme ist zu Ende.",
    tag: "Deine Tasche: rechts oben",
    balls: [cue(...W), ball(4, ...T), ball(9, 60, 30), ball(13, 100, 50)],
    steps: [
      { text: "Ausgangslage: Der Spieler hat die Tasche rechts oben, der Gegner die Tasche rechts unten.", focus: ["4"] },
      { text: "Die Weiße spielt die 4 an.", aim: [W, a.contact] },
      { text: "Die 4 fällt in die Tasche des Gegners – sie zählt einen Punkt für ihn, die Aufnahme ist zu Ende.", expectRail: true, moves: [a.w, a.obj], mark: { at: [200, 101], kind: "ok", after: "w", delay: 400 } },
    ],
  },
  {
    label: "Fall B", verdict: "foul", verdictLabel: "Foul – Kugel zurück, kein Punkt",
    reason: "Die Weiße fällt in eine Tasche – Scratch. Das ist das einzige Foul, deshalb wird die Kugel zurückgelegt und zählt nicht für den Gegner.",
    tag: "Deine Tasche: rechts oben",
    balls: [cue(...WB), ball(4, ...TB), ball(9, 60, 30), ball(13, 150, 40)],
    steps: [
      { text: "Ausgangslage: Der Spieler hat die Tasche rechts oben, der Gegner die Tasche rechts unten.", focus: ["4"] },
      { text: "Die Weiße spielt die 4 an.", aim: [WB, b.contact] },
      { text: "Die 4 fällt in die Tasche des Gegners, die Weiße rollt in die Seitentasche – Scratch.", expectRail: true, moves: [b.w, b.obj], mark: { at: [112, 105], kind: "foul", afterEnd: "w", delay: -250 } },
      { text: "Das Scratch ist das einzige Foul: Die 4 wird zurückgelegt und zählt nicht für den Gegner. Der Spieler verliert einen Punkt, der Gegner hat Ball in Hand hinter der Kopflinie.", moves: [{ id: "4", to: FOOT, place: true }] },
    ],
  },
];

export default {
  id: "onepocket-gegnertasche",
  released: true,
  discs: DOP,
  src: SOURCE_ONEPOCKET,
  bookRef: "9.2",
  topic: "ablauf",
  tags: ["tasche", "foul", "weisse"],
  ref: "12.5, 12.6",
  keywords: ["Gegnertasche", "Kugel in Tasche des Gegners", "Punkt für den Gegner", "Scratch One Pocket", "Weiße und Kugel versenkt", "Kugel zurücklegen", "Foul Kugel Gegnertasche"],
  title: "One Pocket: Kugel in der Gegnertasche",
  rule: "Fällt eine Kugel in die Tasche des Gegners, zählt sie für ihn – auch bei einem Foul, und sie wird dann nicht zurückgelegt. Die Ausnahme: Das einzige Foul ist, dass die Weiße ebenfalls versenkt wurde. Dann wird die Kugel zurückgelegt.",
  sets: [{ discs: DOP, variants }],
};

export const en = {
  "One Pocket: Kugel in der Gegnertasche": "One Pocket: ball in the opponent's pocket",
  "Fällt eine Kugel in die Tasche des Gegners, zählt sie für ihn – auch bei einem Foul, und sie wird dann nicht zurückgelegt. Die Ausnahme: Das einzige Foul ist, dass die Weiße ebenfalls versenkt wurde. Dann wird die Kugel zurückgelegt.": "If a ball falls into the opponent's pocket it counts for them – also on a foul, and it is then not re-spotted. The exception: the only foul is that the cue ball was pocketed too. Then the ball is re-spotted.",
  "Gegnertasche": "opponent's pocket",
  "Kugel in Tasche des Gegners": "ball in the opponent's pocket",
  "Punkt für den Gegner": "Point for the opponent",
  "Scratch One Pocket": "One Pocket scratch",
  "Weiße und Kugel versenkt": "cue ball and ball pocketed",
  "Foul Kugel Gegnertasche": "foul ball opponent pocket",
  "Kugel zurücklegen": "re-spot a ball",
  "Deine Tasche: rechts oben": "Your pocket: top right",
  "Die Weiße spielt die 4 an.": "The cue ball plays the 4.",
  "Foul – Kugel zurück, kein Punkt": "Foul – ball goes back, no point",
  "Die Kugel fällt regelgerecht in die Tasche des Gegners: sie zählt für ihn, die Aufnahme ist zu Ende.": "The ball falls legally into the opponent's pocket: it counts for them, the turn is over.",
  "Die Weiße fällt in eine Tasche – Scratch. Das ist das einzige Foul, deshalb wird die Kugel zurückgelegt und zählt nicht für den Gegner.": "The cue ball falls into the same pocket right after – scratch. That is the only foul, so the ball is re-spotted and does not count for the opponent.",
  "Ausgangslage: Der Spieler hat die Tasche rechts oben, der Gegner die Tasche rechts unten.": "Starting position: the player has the top right pocket, the opponent the bottom right pocket.",
  "Die 4 fällt in die Tasche des Gegners – sie zählt einen Punkt für ihn, die Aufnahme ist zu Ende.": "The 4 falls into the opponent's pocket – it counts one point for them, the turn is over.",
  "Die 4 fällt in die Tasche des Gegners, die Weiße rollt in die Seitentasche – Scratch.": "The 4 falls into the opponent's pocket, the cue ball rolls into the side pocket – scratch.",
  "Das Scratch ist das einzige Foul: Die 4 wird zurückgelegt und zählt nicht für den Gegner. Der Spieler verliert einen Punkt, der Gegner hat Ball in Hand hinter der Kopflinie.": "The scratch is the only foul: the 4 is re-spotted and does not count for the opponent. The player loses a point, the opponent has ball in hand behind the head string.",
};
