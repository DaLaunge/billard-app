/* Effekte der Saison-Designs (445.6, Nutzer: "spezielle Gimmicks, z. B. beim Schneemann Schneefall, der auf die Lage des Handys reagiert").
   Reine Zeichnung auf einem Canvas (components/SeasonFx.jsx), keine Bibliothek. Pro Geraet abschaltbar (Einstellungen -> Aussehen),
   ebenso die Neigung (Lagesensor). Bei "Bewegung reduzieren" laeuft nichts.

   Physik in Bildschirm-Pixeln pro Sekunde. Die Lage liefert einen Schwerkraft-Vektor (gx, gy):
   aufrecht gehalten = nach unten, seitlich gekippt = Flocken/Funken wandern zur tiefer liegenden Seite, Handy nach hinten gekippt
   (Bildschirm zeigt zur Decke) = langsamer, ueber Kopf = sie steigen. Schuetteln (devicemotion) = Boe / Feuerwerk. Ohne Sensor
   (PC) lenkt die Mausposition sanft den Wind. */

const FX_KEY = "seasonFx", TILT_KEY = "seasonFxTilt";
export const getSeasonFx = () => { try { return localStorage.getItem(FX_KEY) !== "off"; } catch { return true; } };
export const storeSeasonFx = (on) => { try { if (on) localStorage.removeItem(FX_KEY); else localStorage.setItem(FX_KEY, "off"); } catch { /* */ } window.dispatchEvent(new Event("season-fx")); };
/* Neigen/Schuetteln ist abgeschaltet (452.14, Nutzer: funktioniert am Handy nicht; erst mit einer vollstaendigen Android-App
   wieder). Aus heisst: kein Sensor, keine Erlaubnis-Abfrage, kein Hinweis, kein Schalter. Zum Einschalten TILT_AVAILABLE = true. */
const TILT_AVAILABLE = false;
export const getSeasonTilt = () => { if (!TILT_AVAILABLE) return false; try { return localStorage.getItem(TILT_KEY) !== "off"; } catch { return true; } };
export const storeSeasonTilt = (on) => { try { if (on) localStorage.removeItem(TILT_KEY); else localStorage.setItem(TILT_KEY, "off"); } catch { /* */ } window.dispatchEvent(new Event("season-fx")); };

// iOS (Safari 13+) verlangt fuer Lage- und Bewegungssensor eine Erlaubnis, die NUR aus einem Tipp heraus gefragt werden darf
export const tiltNeedsPermission = () => TILT_AVAILABLE && typeof window !== "undefined" && typeof window.DeviceOrientationEvent?.requestPermission === "function";
// Beide Abfragen SOFORT im selben Tipp starten (445.9): nach einem await zaehlt der Tipp auf iOS nicht mehr als Nutzeraktion,
// die zweite Abfrage scheiterte dann. Ergebnis nur "granted" oder nicht - ein "denied" merkt sich iOS bis zum Neustart der App.
export async function requestTiltPermission() {
  try {
    const o = window.DeviceOrientationEvent.requestPermission();
    const m = typeof window.DeviceMotionEvent?.requestPermission === "function" ? window.DeviceMotionEvent.requestPermission().catch(() => null) : null;
    const [a] = await Promise.all([o, m]);
    return a === "granted";
  } catch { return false; }
}
// Nur Handy/Tablet (Finger als Hauptbedienung): ein PC mit Touchscreen hat zwar Touchpunkte, aber keinen Lagesensor - dort folgt der Effekt der Maus
export const hasTiltSensor = () => TILT_AVAILABLE && typeof window !== "undefined" && "DeviceOrientationEvent" in window && (navigator.maxTouchPoints || 0) > 0
  && !!window.matchMedia?.("(pointer: coarse)").matches;

const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

/* ---------- Zeichen-Helfer ---------- */
function heart(ctx, x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s / 16, s / 16);
  ctx.beginPath(); ctx.moveTo(0, 5);
  ctx.bezierCurveTo(-14, -4, -6, -14, 0, -6); ctx.bezierCurveTo(6, -14, 14, -4, 0, 5);
  ctx.fill(); ctx.restore();
}
function leaf(ctx, x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.45, 0, 0, TAU); ctx.fill();
  ctx.globalAlpha *= 0.5; ctx.fillRect(-s, -0.5, s * 2, 1); ctx.restore();
}
function bat(ctx, x, y, s, flap) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 20, s / 20);
  const w = 6 + flap * 6;
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-8, -w, -20, -2); ctx.quadraticCurveTo(-14, 0, -12, 4); ctx.quadraticCurveTo(-6, 1, 0, 5);
  ctx.quadraticCurveTo(6, 1, 12, 4); ctx.quadraticCurveTo(14, 0, 20, -2); ctx.quadraticCurveTo(8, -w, 0, 0);
  ctx.fill(); ctx.beginPath(); ctx.arc(0, 1, 3, 0, TAU); ctx.fill(); ctx.restore();
}

/* ---------- Saison-Modi ---------- */
// Jeder Modus: init(w,h) -> state, step(state, dt, env), draw(ctx, state), gust(state, env, power)
const MODES = {
  // Schnee: Flocken in drei Groessen (Parallaxe: kleine = weit weg, langsamer, schwaecher von der Neigung bewegt)
  snowman: {
    count: (w, h) => Math.min(170, Math.round((w * h) / 6500)),
    make(w, h, fresh) {
      const z = Math.random();
      return { x: rnd(-20, w + 20), y: fresh ? rnd(-h, h) : rnd(-40, -5), z, r: 0.8 + z * 2.6, vx: 0, vy: 0, ph: rnd(0, TAU), a: 0.35 + z * 0.55 };
    },
    step(p, dt, env) {
      const g = 38 + p.z * 50;
      // 445.8 (Nutzer: man merkte die Neigung kaum): seitlich fast doppelt so stark und doppelt so schnell nachgefuehrt
      p.vx += (env.gx * g * 2.8 + env.wind * 30 - p.vx) * Math.min(1, dt * 3);
      p.vy += (env.gy * g * 1.3 - p.vy) * Math.min(1, dt * 3);
      p.ph += dt * (0.8 + p.z);
      p.x += (p.vx + Math.sin(p.ph) * (6 + p.z * 8)) * dt;
      p.y += p.vy * dt;
    },
    // Schnelle Flocken ziehen eine Schliere in Flugrichtung - so sieht man sofort, wohin die Neigung sie treibt
    draw(ctx, p) {
      ctx.globalAlpha = p.a; ctx.fillStyle = "#FFFFFF";
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 70) {
        const k = Math.min(0.09, (sp - 70) / 2200 + 0.02);
        ctx.strokeStyle = "#FFFFFF"; ctx.lineCap = "round"; ctx.lineWidth = p.r * 1.6;
        ctx.beginPath(); ctx.moveTo(p.x - p.vx * k, p.y - p.vy * k); ctx.lineTo(p.x, p.y); ctx.stroke();
      } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); }
    },
    gust(p, power) { p.vx += rnd(-1, 1) * 260 * power; p.vy += rnd(-1.2, 0.4) * 220 * power; },
  },
  // Ostern: Bluetenblaetter in Pastell
  easter: {
    count: (w, h) => Math.min(45, Math.round((w * h) / 22000)),
    make(w, h, fresh) {
      return { x: rnd(0, w), y: fresh ? rnd(-h, h) : rnd(-40, -5), z: Math.random(), s: rnd(3, 6), rot: rnd(0, TAU), vr: rnd(-2, 2),
        vx: 0, vy: 0, ph: rnd(0, TAU), c: ["#FFD1E8", "#FFF3B0", "#D7F5C9", "#FFFFFF"][Math.floor(Math.random() * 4)], a: rnd(0.5, 0.85) };
    },
    step(p, dt, env) {
      const g = 30 + p.z * 25;
      p.vx += (env.gx * g * 2.6 + env.wind * 25 - p.vx) * Math.min(1, dt * 2.5);
      p.vy += (env.gy * g * 1.3 - p.vy) * Math.min(1, dt * 2.5);
      p.ph += dt * 1.6; p.rot += p.vr * dt;
      p.x += (p.vx + Math.sin(p.ph) * 18) * dt; p.y += p.vy * dt;
    },
    draw(ctx, p) { ctx.globalAlpha = p.a; ctx.fillStyle = p.c; leaf(ctx, p.x, p.y, p.s, p.rot); },
    gust(p, power) { p.vx += rnd(-1, 1) * 220 * power; p.vy -= rnd(0, 160) * power; p.vr += rnd(-6, 6) * power; },
  },
  // Halloween: fallendes Herbstlaub + ab und zu eine Fledermaus quer ueber den Bildschirm
  halloween: {
    count: (w, h) => Math.min(30, Math.round((w * h) / 30000)),
    make(w, h, fresh) {
      return { x: rnd(0, w), y: fresh ? rnd(-h, h) : rnd(-40, -5), z: Math.random(), s: rnd(4, 8), rot: rnd(0, TAU), vr: rnd(-2.5, 2.5),
        vx: 0, vy: 0, ph: rnd(0, TAU), c: ["#FF8C1A", "#C85F00", "#8E3B12", "#E3B23C"][Math.floor(Math.random() * 4)], a: rnd(0.5, 0.85) };
    },
    step: (p, dt, env) => MODES.easter.step(p, dt, env),
    draw(ctx, p) { ctx.globalAlpha = p.a; ctx.fillStyle = p.c; leaf(ctx, p.x, p.y, p.s, p.rot); },
    gust: (p, power) => MODES.easter.gust(p, power),
    extra: "bats",
  },
  // Valentinstag: Herzen steigen auf (Schwerkraft umgekehrt), die Neigung lenkt sie seitlich
  valentine: {
    count: (w, h) => Math.min(26, Math.round((w * h) / 34000)),
    make(w, h, fresh) {
      return { x: rnd(0, w), y: fresh ? rnd(0, h * 2) : h + rnd(5, 40), z: Math.random(), s: rnd(8, 16), rot: rnd(-0.3, 0.3),
        vx: 0, vy: 0, ph: rnd(0, TAU), c: ["#FF7A9A", "#FF4D6D", "#FFB3C6"][Math.floor(Math.random() * 3)], a: rnd(0.35, 0.7) };
    },
    rising: true,
    step(p, dt, env) {
      const g = 22 + p.z * 20;
      p.vx += (env.gx * g * 2.6 + env.wind * 20 - p.vx) * Math.min(1, dt * 2.5);
      p.vy += (-env.gy * g * 1.3 - p.vy) * Math.min(1, dt * 2.5);
      p.ph += dt * 1.4;
      p.x += (p.vx + Math.sin(p.ph) * 14) * dt; p.y += p.vy * dt; p.rot = Math.sin(p.ph) * 0.25;
    },
    draw(ctx, p) { ctx.globalAlpha = p.a; ctx.fillStyle = p.c; heart(ctx, p.x, p.y, p.s, p.rot); },
    gust(p, power) { p.vx += rnd(-1, 1) * 200 * power; p.vy -= rnd(40, 200) * power; },
  },
  // Silvester: einzelne Raketen, die in goldenen Funken zerplatzen; die Funken fallen nach der Neigung
  newyear: { count: () => 0, fireworks: true },
};

export function makeFx(season) {
  const mode = MODES[season];
  if (!mode) return null;
  let w = 0, h = 0, parts = [], sparks = [], rockets = [], bats = [], nextRocket = 1.2, nextBat = rnd(6, 14);
  // mx/my/mvx/mvy/mOn: Mauszeiger am PC (446.0) - Teilchen in der Naehe werden angezogen, kreisen um ihn und werden von seiner Bewegung mitgerissen
  const env = { gx: 0, gy: 1, wind: 0, mx: 0, my: 0, mvx: 0, mvy: 0, mOn: false };
  // 445.12 (Nutzer: "die Schneeflocken kleben zu sehr am Mauszeiger"): schwaecher und quadratisch abfallend - die Anziehung bleibt unter
  // der Fallgeschwindigkeit, die Teilchen biegen zum Zeiger hin ab und fallen weiter, statt dort haengen zu bleiben; nah am Zeiger
  // ein groesserer Freiraum (55 px), der sie sanft wegdrueckt.
  const R = 240;
  const follow = (p, dt) => {
    const dx = env.mx - p.x, dy = env.my - p.y, d = Math.hypot(dx, dy);
    if (d > R || d < 0.5) return;
    const f = 1 - d / R, ux = dx / d, uy = dy / d;
    const pull = d < 55 ? -110 * (1 - d / 55) : 85 * f * f;
    const swirl = 80 * f * f;
    p.x += (ux * pull - uy * swirl + env.mvx * 0.45 * f) * dt;
    p.y += (uy * pull + ux * swirl + env.mvy * 0.45 * f) * dt;
  };

  const burst = (x, y, power = 1) => {
    const hue = ["#F2C14E", "#FFE08A", "#FFFFFF", "#7CC1E8", "#FF7A9A"][Math.floor(Math.random() * 5)];
    const n = Math.round(46 * power);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd(-0.08, 0.08), sp = rnd(70, 190) * (0.6 + power * 0.4);
      sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(1.1, 1.8), t: 0, c: Math.random() < 0.75 ? hue : "#FFFFFF" });
    }
  };
  const launch = () => rockets.push({ x: rnd(w * 0.15, w * 0.85), y: h + 6, vx: rnd(-25, 25), vy: -rnd(h * 0.75, h * 1.05), fuse: rnd(0.8, 1.2), t: 0 });

  return {
    env,
    resize(nw, nh) {
      const first = w === 0; w = nw; h = nh;
      const n = mode.count ? mode.count(w, h) : 0;
      if (first) parts = Array.from({ length: n }, () => mode.make(w, h, true));
      else if (parts.length < n) parts.push(...Array.from({ length: n - parts.length }, () => mode.make(w, h, true)));
      else parts.length = n;
    },
    // power 0..1: Schuetteln bzw. Tipp
    gust(power = 1, x, y) {
      if (mode.fireworks) { burst(x ?? rnd(w * 0.2, w * 0.8), y ?? rnd(h * 0.15, h * 0.45), Math.min(1.4, 0.7 + power)); return; }
      parts.forEach((p) => mode.gust(p, power));
    },
    step(dt) {
      if (mode.fireworks) {
        nextRocket -= dt;
        if (nextRocket <= 0) { launch(); nextRocket = rnd(2.2, 5.5); }
        rockets = rockets.filter((r) => {
          r.t += dt; r.x += r.vx * dt; r.y += r.vy * dt; r.vy += 260 * dt;
          if (r.t >= r.fuse || r.vy > -40) { burst(r.x, r.y); return false; }
          return true;
        });
        sparks = sparks.filter((s) => {
          s.t += dt; s.vx += (env.gx * 220 - s.vx * 0.9) * dt; s.vy += (env.gy * 160 - s.vy * 0.9) * dt;
          s.x += s.vx * dt; s.y += s.vy * dt; if (env.mOn) follow(s, dt); return s.t < s.life;
        });
        return;
      }
      // Wer den Bildschirm oben oder unten verlaesst, kommt am "stromaufwaerts" liegenden Rand neu herein - bei normaler Lage
      // oben (Herzen: unten), ueber Kopf gehalten umgekehrt. Seitlich laufen sie einfach herum.
      const m = 40;
      const flowDown = (mode.rising ? -env.gy : env.gy) >= 0;
      for (const p of parts) {
        mode.step(p, dt, env);
        if (env.mOn) follow(p, dt);
        if (p.x < -m) p.x = w + m * 0.5; else if (p.x > w + m) p.x = -m * 0.5;
        const outBottom = p.y > h + m, outTop = p.y < -m;
        // mit dem Strom hinaus - oder von einer Boe weit auf die falsche Seite geblasen
        if ((flowDown && outBottom) || (!flowDown && outTop) || p.y < -h || p.y > 2 * h) {
          Object.assign(p, mode.make(w, h, false), { vx: 0, vy: 0 });
          p.x = rnd(0, w);
          p.y = flowDown ? -m * 0.5 : h + m * 0.5;
        }
      }
      if (mode.extra === "bats") {
        nextBat -= dt;
        if (nextBat <= 0) { const ltr = Math.random() < 0.5; bats.push({ x: ltr ? -30 : w + 30, y: rnd(h * 0.12, h * 0.5), vx: (ltr ? 1 : -1) * rnd(110, 170), ph: 0, s: rnd(16, 24) }); nextBat = rnd(9, 18); }
        bats = bats.filter((b) => { b.ph += dt * 14; b.x += b.vx * dt; b.y += Math.sin(b.ph * 0.25) * 20 * dt; return b.x > -60 && b.x < w + 60; });
      }
    },
    draw(ctx) {
      ctx.clearRect(0, 0, w, h);
      if (mode.fireworks) {
        ctx.globalAlpha = 0.9; ctx.fillStyle = "#FFE08A";
        rockets.forEach((r) => { ctx.beginPath(); ctx.arc(r.x, r.y, 1.8, 0, TAU); ctx.fill(); });
        sparks.forEach((s) => { ctx.globalAlpha = Math.max(0, 1 - s.t / s.life) * 0.9; ctx.fillStyle = s.c; ctx.beginPath(); ctx.arc(s.x, s.y, 1.6, 0, TAU); ctx.fill(); });
      } else {
        parts.forEach((p) => mode.draw(ctx, p));
        if (bats.length) { ctx.globalAlpha = 0.75; ctx.fillStyle = "#0B0710"; bats.forEach((b) => bat(ctx, b.x, b.y, b.s, (Math.sin(b.ph) + 1) / 2)); }
      }
      ctx.globalAlpha = 1;
    },
  };
}
