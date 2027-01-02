import { cue, ball, cutAngle } from "../../ruleEngine.js";
import { DOP, SOURCE_ONEPOCKET } from "../meta.js";

/* One Pocket, Foul = ein Punkt weniger (WPA Rules of Play 12.5, 12.8): Nach dem Treffer beruehrt keine Kugel die Bande (3.3).
   Der Fouler verliert einen Punkt: Fall A - er hat Kugeln, eine davon wird als Strafkugel zurueckgelegt;
   Fall B - er hat keine, er schuldet eine Kugel (Marker). Die Weisse bleibt liegen, der Gegner ist dran. */
const W0 = [60, 60], P1 = [100, 86], FOOT = [160, 60];
const s = cutAngle(W0, { id: "4", at: P1 }, 10, 14);

const base = (hasScored) => [cue(...W0), ball(4, ...P1), ball(9, 70, 30), ...(hasScored ? [{ ...ball(7, ...FOOT), hidden: true }] : [])];

const variants = [
  {
    label: "Fall A", verdict: "foul", verdictLabel: "Foul – 1 Punkt weniger",
    reason: "Nach dem Treffer berührt keine Kugel die Bande (Foul 3.3). Der Spieler verliert einen Punkt: Eine seiner Kugeln wird als Strafkugel zurückgelegt.",
    balls: base(true),
    steps: [
      { text: "Ausgangslage: Der Spieler hat schon drei Kugeln in seiner Tasche, die Weiße liegt auf dem Kopfpunkt.", count: { label: "Punkte", n: 3, of: 8, good: true }, focus: ["4"] },
      { text: "Die Weiße trifft die 4 nur weich: Keine Kugel berührt danach eine Bande – Foul.", count: { label: "Punkte", n: 3, of: 8, good: true }, wrongFirst: false, expectRail: false, moves: [s.w, s.obj], mark: { at: P1, kind: "foul", after: "w" } },
      { reveal: true, text: "Strafe: Eine Kugel des Spielers wird zurückgelegt, er hat jetzt zwei Punkte. Der Gegner ist dran, die Weiße bleibt liegen.", count: { label: "Punkte", n: 2, of: 8, good: true }, moves: [{ id: "7", to: FOOT, place: true }] },
    ],
  },
  {
    label: "Fall B", verdict: "foul", verdictLabel: "Foul – eine Kugel Schuld",
    reason: "Nach dem Treffer berührt keine Kugel die Bande (Foul 3.3). Der Spieler hat keine Kugel zum Zurücklegen: Er schuldet eine, ein Marker zeigt das an.",
    balls: base(false),
    steps: [
      { text: "Ausgangslage: Der Spieler hat noch keine Kugel in seiner Tasche, die Weiße liegt auf dem Kopfpunkt.", count: { label: "Punkte", n: 0, of: 8, good: true }, focus: ["4"] },
      { text: "Die Weiße trifft die 4 nur weich: Keine Kugel berührt danach eine Bande – Foul.", count: { label: "Punkte", n: 0, of: 8, good: true }, expectRail: false, moves: [s.w, s.obj], mark: { at: P1, kind: "foul", after: "w" } },
      { reveal: true, text: "Strafe: Er hat keine Kugel zum Zurücklegen und schuldet deshalb eine. Die nächste Kugel, die er versenkt, wird zurückgelegt und gleicht die Schuld aus.", count: { label: "Schuld", n: 1, of: 8 }, say: "Schuld: 1 Kugel", sayIcon: "mouth" },
    ],
  },
];

export default {
  id: "onepocket-foul-punkt",
  released: true,
  discs: DOP,
  src: SOURCE_ONEPOCKET,
  bookRef: "9.3",
  topic: "ablauf",
  tags: ["foul", "ablauf"],
  ref: "12.5, 12.8, 3.3",
  keywords: ["Foul Strafpunkt", "Punkt abziehen", "Schuld", "Kugel schulden", "Strafkugel", "Marker", "keine Bande nach Kontakt", "One Pocket Foul", "Standardfoul"],
  title: "One Pocket: Foul kostet einen Punkt",
  rule: "Jedes Standard-Foul kostet einen Punkt: Eine der Kugeln des Foulers wird zurückgelegt. Hat er keine, schuldet er eine Kugel (Marker); spätere Kugeln werden zurückgelegt, bis die Schuld bezahlt ist. Die Weiße bleibt liegen, der Gegner ist dran – nur bei Scratch oder Kugel vom Tisch hat er Ball in Hand hinter der Kopflinie.",
  sets: [{ discs: DOP, variants }],
};

export const en = {
  "One Pocket: Foul kostet einen Punkt": "One Pocket: a foul costs one point",
  "Jedes Standard-Foul kostet einen Punkt: Eine der Kugeln des Foulers wird zurückgelegt. Hat er keine, schuldet er eine Kugel (Marker); spätere Kugeln werden zurückgelegt, bis die Schuld bezahlt ist. Die Weiße bleibt liegen, der Gegner ist dran – nur bei Scratch oder Kugel vom Tisch hat er Ball in Hand hinter der Kopflinie.": "Every standard foul costs one point: one of the fouler's balls is re-spotted. If they have none, they owe a ball (marker); later balls are re-spotted until the debt is paid. The cue ball stays where it is and the opponent is next – only after a scratch or a ball off the table do they have ball in hand behind the head string.",
  "Foul Strafpunkt": "foul penalty point",
  "Punkt abziehen": "deduct a point",
  "Schuld": "debt",
  "Kugel schulden": "owe a ball",
  "Strafkugel": "penalty ball",
  "Marker": "marker",
  "keine Bande nach Kontakt": "no rail after contact",
  "One Pocket Foul": "One Pocket foul",
  "Standardfoul": "standard foul",
  "Foul – 1 Punkt weniger": "Foul – one point less",
  "Foul – eine Kugel Schuld": "Foul – one ball owed",
  "Nach dem Treffer berührt keine Kugel die Bande (Foul 3.3). Der Spieler verliert einen Punkt: Eine seiner Kugeln wird als Strafkugel zurückgelegt.": "After contact no ball touches a rail (foul 3.3). The player loses a point: one of their balls is re-spotted as the penalty ball.",
  "Nach dem Treffer berührt keine Kugel die Bande (Foul 3.3). Der Spieler hat keine Kugel zum Zurücklegen: Er schuldet eine, ein Marker zeigt das an.": "After contact no ball touches a rail (foul 3.3). The player has no ball to re-spot: they owe one, a marker shows this.",
  "Ausgangslage: Der Spieler hat schon drei Kugeln in seiner Tasche, die Weiße liegt auf dem Kopfpunkt.": "Starting position: the player already has three balls in their pocket, the cue ball is on the head spot.",
  "Ausgangslage: Der Spieler hat noch keine Kugel in seiner Tasche, die Weiße liegt auf dem Kopfpunkt.": "Starting position: the player has no ball in their pocket yet, the cue ball is on the head spot.",
  "Punkte": "Points",
  "Die Weiße trifft die 4 nur weich: Keine Kugel berührt danach eine Bande – Foul.": "The cue ball hits the 4 only softly: no ball touches a rail afterwards – foul.",
  "Strafe: Eine Kugel des Spielers wird zurückgelegt, er hat jetzt zwei Punkte. Der Gegner ist dran, die Weiße bleibt liegen.": "Penalty: one of the player's balls is re-spotted, they now have two points. The opponent is next, the cue ball stays where it is.",
  "Strafe: Er hat keine Kugel zum Zurücklegen und schuldet deshalb eine. Die nächste Kugel, die er versenkt, wird zurückgelegt und gleicht die Schuld aus.": "Penalty: they have no ball to re-spot and therefore owe one. The next ball they pocket is re-spotted and pays the debt.",
  "Schuld: 1 Kugel": "Debt: 1 ball",
};
