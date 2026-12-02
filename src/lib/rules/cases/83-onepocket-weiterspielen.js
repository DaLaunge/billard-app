import { cue, ball, cut, along } from "../../ruleEngine.js";
import { DOP, SOURCE_ONEPOCKET } from "../meta.js";

/* One Pocket, wer ist am Tisch (WPA Rules of Play 12.4): Der Spieler bleibt dran, solange er Kugeln in SEINE Tasche spielt.
   Fall A: zwei Kugeln hintereinander in die eigene Tasche (zwei Stoesse, zwei Punkte).
   Fall B: der Stoss verfehlt die Tasche - die Aufnahme ist zu Ende, der Gegner spielt von der Lage, die er vorfindet. */
const CORNER = [207, 12.5];
const T1 = [140, 40], T2 = [120, 85];
const WA = along(T1, CORNER, -71);
const a1 = cut(WA, { id: "4", at: T1 }, CORNER, { out: true });
const W2 = [100, 100];
const a2 = cut(W2, { id: "9", at: T2 }, [170, 105], { hand: true });
const TB = [140, 40], OB = [150, 90];
const b = cut(WA, { id: "4", at: TB }, OB);

const variants = [
  {
    label: "Fall A", verdict: "ok", verdictLabel: "Zwei Punkte, Spieler bleibt am Tisch",
    reason: "Solange der Spieler Kugeln in seine Tasche spielt, bleibt er am Tisch.",
    tag: "Deine Tasche: rechts oben",
    balls: [cue(...WA), ball(4, ...T1), ball(9, ...T2), ball(13, 70, 40)],
    steps: [
      { text: "Ausgangslage: Der Spieler hat die Fußtasche rechts oben.", count: { label: "Punkte", n: 0, of: 8, good: true }, shot: { n: 1, of: 2 }, focus: ["4"] },
      { text: "Stoß 1: Die 4 fällt in seine Tasche – ein Punkt.", count: { label: "Punkte", n: 1, of: 8, good: true }, shot: { n: 1, of: 2 }, expectRail: true, moves: [a1.w, a1.obj], mark: { at: [200, 19], kind: "ok", after: "w", delay: 400 } },
      { text: "Er bleibt am Tisch und spielt weiter.", count: { label: "Punkte", n: 1, of: 8, good: true }, shot: { n: 2, of: 2 }, focus: ["9"] },
      { text: "Stoß 2: Auch die 9 fällt in seine Tasche – der zweite Punkt, er bleibt weiter am Tisch.", count: { label: "Punkte", n: 2, of: 8, good: true }, shot: { n: 2, of: 2 }, expectRail: true, moves: [a2.w, a2.obj] },
    ],
  },
  {
    label: "Fall B", verdict: "ok", verdictLabel: "Aufnahme zu Ende, Gegner ist dran",
    reason: "Fällt keine Kugel in die Tasche des Spielers, ist die Aufnahme zu Ende. Kein Foul: Der Gegner spielt von der Lage, die er vorfindet.",
    tag: "Deine Tasche: rechts oben",
    balls: [cue(...WA), ball(4, ...TB), ball(9, ...T2), ball(13, 70, 40)],
    steps: [
      { text: "Ausgangslage: Der Spieler hat die Fußtasche rechts oben.", focus: ["4"] },
      { text: "Die 4 wird getroffen, fällt aber nicht in die Tasche – an der Bande bleibt sie liegen.", expectRail: true, moves: [b.w, b.obj] },
      { text: "Die Aufnahme ist zu Ende, ohne Foul. Der Gegner spielt von der Lage, die der Spieler hinterlassen hat – die Weiße wird nicht verlegt.", say: "Gegner ist dran", sayIcon: "mouth" },
    ],
  },
];

export default {
  id: "onepocket-weiterspielen",
  released: true,
  discs: DOP,
  src: SOURCE_ONEPOCKET,
  bookRef: "9.2",
  topic: "ablauf",
  tags: ["ablauf", "tasche"],
  ref: "12.4",
  keywords: ["Wer ist am Tisch", "weiterspielen", "Aufnahme", "Spieler bleibt am Tisch", "One Pocket Aufnahme", "Gegner ist dran"],
  title: "One Pocket: Wer ist am Tisch?",
  rule: "Der Spieler bleibt am Tisch, solange er Kugeln in seine Tasche spielt. Verfehlt er, ist die Aufnahme zu Ende, und der Gegner spielt von der Lage, die er vorfindet. Das Rack gewinnt, wer als Erster acht Kugeln in seiner Tasche hat.",
  sets: [{ discs: DOP, variants }],
};

export const en = {
  "One Pocket: Wer ist am Tisch?": "One Pocket: who is at the table?",
  "Der Spieler bleibt am Tisch, solange er Kugeln in seine Tasche spielt. Verfehlt er, ist die Aufnahme zu Ende, und der Gegner spielt von der Lage, die er vorfindet. Das Rack gewinnt, wer als Erster acht Kugeln in seiner Tasche hat.": "The shooter stays at the table as long as they pocket balls in their pocket. If they miss, the turn is over and the opponent shoots from the position they find. The first to have eight balls in their pocket wins the rack.",
  "Wer ist am Tisch": "who is at the table",
  "weiterspielen": "keep shooting",
  "Aufnahme": "turn",
  "Spieler bleibt am Tisch": "shooter stays at the table",
  "One Pocket Aufnahme": "One Pocket turn",
  "Gegner ist dran": "Opponent is next",
  "Zwei Punkte, Spieler bleibt am Tisch": "Two points, shooter stays at the table",
  "Aufnahme zu Ende, Gegner ist dran": "Turn over, opponent is next",
  "Solange der Spieler Kugeln in seine Tasche spielt, bleibt er am Tisch.": "As long as the player pockets balls in their pocket, they stay at the table.",
  "Fällt keine Kugel in die Tasche des Spielers, ist die Aufnahme zu Ende. Kein Foul: Der Gegner spielt von der Lage, die er vorfindet.": "If no ball falls in the player's pocket, the turn is over. No foul: the opponent shoots from the position they find.",
  "Deine Tasche: rechts oben": "Your pocket: top right",
  "Ausgangslage: Der Spieler hat die Fußtasche rechts oben.": "Starting position: the player has the foot pocket at the top right.",
  "Punkte": "Points",
  "Stoß 1: Die 4 fällt in seine Tasche – ein Punkt.": "Shot 1: the 4 falls in their pocket – one point.",
  "Er bleibt am Tisch und spielt weiter.": "They stay at the table and keep shooting.",
  "Stoß 2: Auch die 9 fällt in seine Tasche – der zweite Punkt, er bleibt weiter am Tisch.": "Shot 2: the 9 also falls in their pocket – the second point, they stay at the table.",
  "Die 4 wird getroffen, fällt aber nicht in die Tasche – an der Bande bleibt sie liegen.": "The 4 is hit but does not fall in the pocket – it stays near the rail.",
  "Die Aufnahme ist zu Ende, ohne Foul. Der Gegner spielt von der Lage, die der Spieler hinterlassen hat – die Weiße wird nicht verlegt.": "The turn is over, without a foul. The opponent shoots from the position the player left – the cue ball is not moved.",
};
