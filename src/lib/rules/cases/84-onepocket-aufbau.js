import { cue, ball } from "../../ruleEngine.js";
import { DOP, SOURCE_ONEPOCKET } from "../meta.js";
import { R15, rack, FOOT } from "../racks.js";

/* One Pocket, Aufbau (WPA Rules of Play 12.2): 15 Kugeln, so dicht wie moeglich im Dreieck, Spitze auf dem Fusspunkt, ohne Muster. */
const W = [45, 60];
const hidden = () => rack(R15).map((b) => ({ id: String(b.n), n: b.n, x: b.p[0], y: b.p[1], hidden: true }));
const place = () => rack(R15).map((b, i) => ({ id: String(b.n), to: b.p, place: true, delay: i * 25 }));

const variants = [
  {
    label: "Aufbau", verdict: "ok", verdictLabel: "15 Kugeln im Dreieck",
    reason: "Alle 15 Kugeln werden dicht im Dreieck aufgebaut, die Spitzenkugel liegt auf dem Fußpunkt.",
    table: { headLine: true, triangle: true },
    balls: [cue(...W), ...hidden()],
    steps: [
      { text: "Ausgangslage: Der Tisch ist leer, die Weiße liegt im Kopffeld." },
      { text: "Die 15 Kugeln kommen so dicht wie möglich ins Dreieck, die Spitze auf den Fußpunkt – ohne Schablone und ohne Muster.", moves: place(), mark: { at: FOOT, kind: "ok", delay: 700 } },
    ],
  },
];

export default {
  id: "onepocket-aufbau",
  released: true,
  discs: DOP,
  src: SOURCE_ONEPOCKET,
  bookRef: "9.4",
  topic: "tisch",
  tags: ["aufbau", "tisch"],
  ref: "12.2",
  keywords: ["Aufbau", "Rack", "Dreieck", "One Pocket Aufbau", "15 Kugeln", "Fußpunkt", "ohne Schablone"],
  title: "One Pocket: Aufbau",
  rule: "Gespielt wird mit 15 Objektkugeln. Sie werden so dicht wie möglich im Dreieck aufgebaut, die Spitzenkugel auf dem Fußpunkt, ohne Absicht und ohne Muster. Eine Schablone wird nicht verwendet.",
  sets: [{ discs: DOP, variants }],
};

export const en = {
  "One Pocket: Aufbau": "One Pocket: racking",
  "Gespielt wird mit 15 Objektkugeln. Sie werden so dicht wie möglich im Dreieck aufgebaut, die Spitzenkugel auf dem Fußpunkt, ohne Absicht und ohne Muster. Eine Schablone wird nicht verwendet.": "Play uses 15 object balls. They are racked as tightly as possible in a triangle, the apex ball on the foot spot, without intentional pattern. A rack template is not used.",
  "Aufbau": "setup",
  "Rack": "Rack",
  "Dreieck": "triangle",
  "One Pocket Aufbau": "One Pocket rack",
  "15 Kugeln": "15 balls",
  "Fußpunkt": "foot spot",
  "ohne Schablone": "no template",
  "15 Kugeln im Dreieck": "15 balls in the triangle",
  "Alle 15 Kugeln werden dicht im Dreieck aufgebaut, die Spitzenkugel liegt auf dem Fußpunkt.": "All 15 balls are racked tightly in a triangle, the apex ball on the foot spot.",
  "Ausgangslage: Der Tisch ist leer, die Weiße liegt im Kopffeld.": "Starting position: the table is empty, the cue ball is in the head area.",
  "Die 15 Kugeln kommen so dicht wie möglich ins Dreieck, die Spitze auf den Fußpunkt – ohne Schablone und ohne Muster.": "The 15 balls go into the triangle as tightly as possible, the apex on the foot spot – no template and no pattern.",
};
