import { useEffect, useState } from "react";

// Jubelndes Figuerchen (Podest): Kopf = Avatar, Koerperfarbe = gewaehlte Avatarfarbe.
// Bewegung = zufaellige Folge von Posen (Anlauf/Hocke -> Sprung -> Landung, ab und zu Tanzschritt); CSS-Transitions
// ueberblenden die Posen, daher gibt es keinen Sprung beim Wechsel. Winkel: linke Seite, rechts wird gespiegelt.
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const between = (a, b) => a + Math.random() * (b - a);
// [Oberarm links, Unterarm links, Oberarm rechts, Unterarm rechts]
const ARM_AIR = [[150, 6, 150, 6], [135, 12, 135, 12], [160, -4, 50, -100], [50, -100, 160, -4], [118, 60, 118, 60], [100, 70, 100, 70], [110, 5, 110, 5], [140, 30, 160, 0]];
const ARM_GROUND = [[25, 8, 25, 8], [40, -30, 40, -30], [60, 5, 60, 5], [20, 20, 55, -20]];
// [Oberschenkel l, Unterschenkel l, Oberschenkel r, Unterschenkel r]
const LEG_GROUND = [[10, -22, 10, -22], [14, -38, 14, -38], [8, -6, 8, -6], [12, -28, 8, -14]];
const LEG_AIR = [[20, -45, 20, -45], [20, -10, 20, -10], [24, -40, 6, 8], [14, -18, 26, -55], [16, -34, 16, -34]];
const LEG_DANCE = [[16, -50, 5, -6], [5, -6, 16, -50], [14, -22, 14, 4]];
function nextPose(kind) {
  const r = Math.random();
  if (kind !== "dance" && r < 0.15) {
    const side = rnd([-1, 1]);
    return { kind: "dance", y: -3, x: side * between(3, 6), r: -side * between(2, 5), sx: 1, sy: 1, arms: rnd(ARM_AIR), legs: rnd(LEG_DANCE), dur: between(420, 560), ease: "cubic-bezier(.4,0,.2,1)" };
  }
  if (kind === "air" || (kind === "dance" && r < 0.5)) {
    return { kind: "ground", y: 5, x: 0, r: rnd([-3, 0, 3]), sx: 1.03, sy: 0.95, arms: Math.random() < 0.3 ? rnd(ARM_AIR) : rnd(ARM_GROUND), legs: rnd(LEG_GROUND), dur: between(380, 480), ease: "cubic-bezier(.5,0,.9,.55)" };
  }
  return { kind: "air", y: -between(11, 19), x: between(-3, 3), r: between(-5, 5), sx: 1, sy: 1, arms: rnd(ARM_AIR), legs: rnd(LEG_AIR), dur: between(480, 620), ease: "cubic-bezier(.1,.7,.3,1)" };
}
// Tanz-Routinen ohne Springen: je eine Folge von Posen, die Reihenfolge der Routinen ist zufaellig
const B = (o) => ({ kind: "dance", y: 0, x: 0, r: 0, sx: 1, sy: 1, arms: [12, 6, 12, 6], legs: [6, -4, 6, -4], dur: 260, ease: "cubic-bezier(.4,0,.2,1)", ...o });
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const ROUTINES = [
  () => { const o = []; let k = "ground"; for (let i = 0; i < 4; i += 1) { const q = nextPose(k); k = q.kind; o.push(q); } return o; },
  // Irischer Stepptanz: Arme steif am Koerper, Beine kicken schnell im Wechsel, Oberkoerper ruhig
  () => rep(10, (i) => B({ arms: [6, 0, 6, 0], legs: i % 2 ? [4, -4, 38, -85] : [38, -85, 4, -4], y: i % 4 === 3 ? -5 : -2, r: i % 2 ? 1.5 : -1.5, dur: between(150, 190), ease: "cubic-bezier(.3,1.3,.5,1)" })),
  // Welle: Arme schwingen abwechselnd ueber den Kopf, Oberkoerper pendelt
  () => rep(6, (i) => B({ arms: i % 2 ? [165, 5, 70, -30] : [70, -30, 165, 5], x: i % 2 ? 6 : -6, r: i % 2 ? 5 : -5, legs: i % 2 ? [14, -20, 4, -4] : [4, -4, 14, -20], dur: between(420, 520) })),
  // Disco: ein Arm zeigt nach oben, die andere Hand an der Huefte, Hueftschwung
  () => rep(6, (i) => B({ arms: i % 2 ? [170, 0, 40, -110] : [40, -110, 170, 0], x: i % 2 ? 5 : -5, r: i % 2 ? -7 : 7, legs: i % 2 ? [14, -10, 2, -2] : [2, -2, 14, -10], dur: between(430, 520) })),
  // Roboter: rechtwinklige Arme, ruckartige Wechsel
  () => rep(6, (i) => B({ arms: [[90, 90, 90, 90], [90, -90, 90, -90], [45, 90, 135, -90], [135, -90, 45, 90]][i % 4], legs: [6, -4, 6, -4], r: 0, dur: between(260, 320), ease: "cubic-bezier(.8,0,.2,1)" })),
  // Hueftschwung / Polonaise: seitlich pendeln, Arme locker, Beine treten im Takt
  () => rep(6, (i) => B({ arms: i % 2 ? [55, 25, 20, 10] : [20, 10, 55, 25], x: i % 2 ? 8 : -8, r: i % 2 ? 8 : -8, legs: i % 2 ? [20, -40, 3, -3] : [3, -3, 20, -40], dur: between(380, 460) })),
  // Verbeugung: tief runter, dann Arme hoch zum Dank
  () => [B({ y: 9, sy: 0.82, sx: 1.06, arms: [30, 10, 30, 10], legs: [14, -30, 14, -30], dur: 520 }), B({ y: 9, sy: 0.82, sx: 1.06, arms: [30, 10, 30, 10], legs: [14, -30, 14, -30], dur: 300 }), B({ arms: [170, 5, 170, 5], dur: 480 })],
  // Klatschen ueber dem Kopf
  () => rep(8, (i) => B({ arms: i % 2 ? [176, 2, 176, 2] : [150, 12, 150, 12], legs: [6, -6, 6, -6], y: i % 2 ? -2 : 0, dur: between(180, 230) })),
  // Muskelmann: Bizeps zeigen, leicht wackeln
  () => rep(5, (i) => B({ arms: [90, 85, 90, 85], legs: [14, -8, 14, -8], r: i % 2 ? 3 : -3, sy: i % 2 ? 0.97 : 1, dur: between(380, 480) })),
  // Twist: schnelles Wackeln, Fauste seitlich
  () => rep(8, (i) => B({ arms: [60, 80, 60, 80], legs: [10, -20, 10, -20], r: i % 2 ? 8 : -8, x: i % 2 ? 3 : -3, dur: between(170, 220) })),
  // Moonwalk: gleitet seitlich, die Beine wechseln zwischen Zehenstand und flachem Fuss, Oberkoerper leicht nach hinten, am Ende Hutkrempe
  () => { const d = rnd([-1, 1]); return [...rep(9, (i) => B({ arms: [30, 65, 30, 65], legs: i % 2 ? [3, -3, 3, -36] : [3, -36, 3, -3], x: d * (-10 + i * 2.5), r: -d * 3, y: i % 2 ? -1 : 0, dur: 330, ease: "linear" })), B({ arms: [170, 0, 30, 65], legs: [4, -4, 4, -4], x: d * 10, r: -d * 3, dur: 420 })]; },
  // Luftgitarre: eine Hand am Hals, die andere schrubbt
  () => rep(8, (i) => B({ arms: [75, -30, i % 2 ? 25 : 60, i % 2 ? 20 : 5], legs: [14, -30, 14, -30], r: -6, y: i % 2 ? 1 : 3, dur: between(190, 240) })),
];
const POSE0 = { kind: "ground", y: 0, x: 0, r: 0, sx: 1, sy: 1, arms: ARM_AIR[0], legs: LEG_GROUND[2], dur: 300, ease: "ease-out" };
export default function PodFig({ head, big, color, animate }) {
  const [pose, setPose] = useState(POSE0);
  useEffect(() => {
    if (!animate) { setPose(POSE0); return undefined; }
    if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    let t; let dead = false; let queue = []; let last = -1;
    const step = () => {
      if (dead) return;
      if (!queue.length) {
        let n = last; while (n === last) n = Math.floor(Math.random() * ROUTINES.length);
        last = n; queue = ROUTINES[n]();
      }
      const np = queue.shift(); setPose(np);
      t = setTimeout(step, np.dur + 20);
    };
    t = setTimeout(step, between(0, 700));
    return () => { dead = true; clearTimeout(t); };
  }, [animate]);
  const [ual, fal, uar, far] = pose.arms; const [thl, shl, thr, shr] = pose.legs;
  const st = {
    color: color || undefined,
    "--dur": pose.dur + "ms", "--ease": pose.ease,
    "--bx": pose.x + "px", "--by": pose.y + "px", "--br": pose.r + "deg", "--sx": pose.sx, "--sy": pose.sy,
    "--ua-l": ual + "deg", "--fa-l": fal + "deg", "--ua-r": -uar + "deg", "--fa-r": -far + "deg",
    "--th-l": thl + "deg", "--sh-l": shl + "deg", "--th-r": -thr + "deg", "--sh-r": -shr + "deg",
  };
  return (
    <span className="lb-fig" aria-hidden="true" style={st}>
      {head}
      <svg className="lb-fig-body" viewBox="0 -14 60 70" width="60" height="70" fill="none" stroke="currentColor" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" style={big ? { width: 72, height: 84 } : undefined}>
        <path d="M22 3 Q30 -1 38 3 L36.5 29 Q30 33 23.5 29 Z" fill="currentColor" strokeWidth="2" />
        {["l", "r"].map((sd) => {
          const f = sd === "l" ? -1 : 1;
          return (
            <g key={sd}>
              <g transform="translate(30 6)"><g className={"lb-ua lb-ua-" + sd}><line x1="0" y1="0" x2="0" y2="12" /><g transform="translate(0 12)"><g className={"lb-fa lb-fa-" + sd}><line x1="0" y1="0" x2="0" y2="10" strokeWidth="4.5" /><circle cx="0" cy="11.5" r="3.2" fill="currentColor" stroke="none" /></g></g></g></g>
              <g transform="translate(30 30)"><g className={"lb-th lb-th-" + sd}><line x1="0" y1="0" x2="0" y2="13" /><g transform="translate(0 13)"><g className={"lb-sh lb-sh-" + sd}><line x1="0" y1="0" x2="0" y2="12" strokeWidth="4.5" /><line x1="0" y1="13" x2={f * 5.5} y2="13" strokeWidth="4.5" /></g></g></g></g>
            </g>
          );
        })}
      </svg>
    </span>
  );
}
