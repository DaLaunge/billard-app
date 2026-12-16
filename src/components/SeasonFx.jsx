import { useEffect, useRef, useState } from "react";
import { Smartphone } from "lucide-react";
import { t } from "../lib/i18n";
import Emoji from "./Emoji";
import { makeFx, getSeasonTilt, hasTiltSensor, tiltNeedsPermission, requestTiltPermission } from "../lib/seasonFx";

/* Effekt-Ebene der Saison-Designs (lib/seasonFx.js): ein Canvas ueber der ganzen App, faengt keine Klicks ab (pointer-events: none),
   liegt unter Menue und Dialogen (z-index 50). App.jsx haengt sie nur ein, solange das eigene Saison-Design laeuft, der Schalter an ist
   und KEIN Match eingegeben wird. Bei "Bewegung reduzieren" zeichnet sie nichts.

   Lage: aus beta/gamma wird der Schwerkraft-Vektor im Geraet berechnet (Reihenfolge Z-X'-Y'' wie in der Spezifikation:
   g = (cos b * sin g, sin b)) und nach der Bildschirmdrehung (screen.orientation.angle) gedreht.
   445.8 (Nutzer: "man merkt kaum, dass die Bewegung die Grafik beeinflusst"): wer das Handy aufrecht haelt und seitlich kippt, aendert
   die echte Schwerkraft auf dem Bildschirm kaum. Deshalb zaehlt jetzt vor allem die AENDERUNG gegenueber der gewohnten Haltung
   (neutral = langsam nachgefuehrter Mittelwert, ~3 s) - stark verstaerkt -, dazu das seitliche Kippen (gamma) direkt. Haelt man die
   neue Lage, kehrt der Schnee langsam zum normalen Fallen zurueck; jede Bewegung sieht man sofort.
   Schuetteln = devicemotion ohne Schwerkraft. Silvester: Tippen auf eine freie Stelle zuendet eine Rakete an dieser Stelle.

   Hinweis "Kipp dein Handy": auf Geraeten mit Lagesensor, bis zum ersten deutlichen Kippen (danach nie wieder, localStorage
   seasonTiltHint), sonst nach 9 s ausgeblendet. Kommen auf dem iPhone keine Lagedaten (Erlaubnis fehlt), ist er ein Knopf, der
   die Erlaubnis fragt - das darf iOS nur aus einem Tipp heraus. */
const HINT_KEY = "seasonTiltHint";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// preview: ueber einem Popup (Saison-Angebot) - liegt dann ueber dem abgedunkelten Hintergrund, ohne Sensor/Tipp/Hinweis
export default function SeasonFx({ season, preview = false }) {
  const ref = useRef(null);
  const [hint, setHint] = useState(null);   // null | "tilt" | "permission" | "done"
  const [reTry, setReTry] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const canvas = ref.current;
    const fx = makeFx(season);
    if (!canvas || !fx) return undefined;
    const ctx = canvas.getContext("2d");
    const target = { gx: 0, gy: 1, wind: 0 };
    const phys = { x: 0, y: 1, side: 0, got: false };
    const neutral = { x: 0, y: 1, ready: false };
    let raf = 0, last = performance.now(), lastShake = 0;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = window.innerWidth, h = window.innerHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fx.resize(w, h);
    };
    resize();

    const tilt = getSeasonTilt() && !preview;
    const sensor = tilt && hasTiltSensor();
    let hintState = null;
    const hintSeen = () => { try { return localStorage.getItem(HINT_KEY) === "done"; } catch { return true; } };
    const showHint = (v) => { hintState = v; setHint(v); };

    const onOrient = (e) => {
      if (e.beta == null || e.gamma == null) return;
      const b = (e.beta * Math.PI) / 180, g = (e.gamma * Math.PI) / 180;
      const sx = Math.cos(b) * Math.sin(g), sy = Math.sin(b);
      const angle = ((screen.orientation?.angle ?? window.orientation ?? 0) % 360 + 360) % 360;
      const a = (angle * Math.PI) / 180;
      phys.x = sx * Math.cos(a) - sy * Math.sin(a);
      phys.y = sx * Math.sin(a) + sy * Math.cos(a);
      // seitliches Kippen so, wie Menschen es meinen (gamma) - nur im Hochformat eindeutig
      phys.side = angle === 0 ? Math.sin(g) : angle === 180 ? -Math.sin(g) : 0;
      phys.got = true;
      if (!neutral.ready) { neutral.x = phys.x; neutral.y = phys.y; neutral.ready = true; }
      if (hintState === "permission") showHint(hintSeen() ? null : "tilt");
    };
    const onMotion = (e) => {
      const m = e.acceleration;
      if (!m || m.x == null) return;
      const mag = Math.hypot(m.x, m.y, m.z);
      const now = performance.now();
      if (mag > 12 && now - lastShake > 450) { lastShake = now; fx.gust(Math.min(1.4, (mag - 8) / 12)); }
    };
    // PC: die Maus lenkt sanft den Wind
    // PC (446.0, Nutzer: die Effekte sollen der Maus folgen): Teilchen um den Zeiger werden angezogen und kreisen um ihn,
    // schnelle Mausbewegungen reissen sie mit; dazu neigt sich der ganze Fall zur Mausseite. Verlaesst die Maus das Fenster, endet es.
    let lastMove = 0;
    const onMouse = (e) => {
      if (e.pointerType !== "mouse" || preview) return;
      const now = performance.now(), dtm = Math.max(0.008, (now - lastMove) / 1000);
      if (fx.env.mOn && now - lastMove < 120) {
        fx.env.mvx = clamp((e.clientX - fx.env.mx) / dtm, -1600, 1600);
        fx.env.mvy = clamp((e.clientY - fx.env.my) / dtm, -1600, 1600);
      }
      lastMove = now;
      fx.env.mx = e.clientX; fx.env.my = e.clientY; fx.env.mOn = true;
      target.wind = (e.clientX / window.innerWidth - 0.5) * 2.4;
    };
    const onLeave = (e) => { if (!e.relatedTarget) { fx.env.mOn = false; target.wind = 0; } };
    const onTap = (e) => {
      if (season !== "newyear" || preview) return;
      if (e.target.closest?.("button, a, input, textarea, select, label, [role=button], .card, .stat-block, .app-drawer, .season-tilt-hint")) return;
      fx.gust(0.6, e.clientX, e.clientY);
    };
    if (tilt) {
      window.addEventListener("deviceorientation", onOrient);
      window.addEventListener("devicemotion", onMotion);
    }
    window.addEventListener("pointermove", onMouse, { passive: true });
    document.addEventListener("mouseout", onLeave);
    window.addEventListener("pointerdown", onTap, { passive: true });
    window.addEventListener("resize", resize);

    // Hinweis: kurz nach dem Start entscheiden, ob Lagedaten kommen
    let hintTimer = 0, hideTimer = 0;
    // Der Erlaubnis-Knopf kommt IMMER, wenn keine Lagedaten ankommen (445.9: iOS fragt nach jedem App-Neustart neu, und er war
    // hinter "Hinweis schon gesehen" versteckt); der reine Kipp-Hinweis nur bis zum ersten Kippen.
    if (sensor) {
      hintTimer = setTimeout(() => {
        if (!phys.got && tiltNeedsPermission()) showHint("permission");
        else if (!hintSeen()) showHint("tilt");
        else return;
        hideTimer = setTimeout(() => { if (hintState === "tilt" || hintState === "permission") showHint(null); }, 9000);
      }, 1200);
    }

    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (phys.got) {
        // gewohnte Haltung langsam nachfuehren (Zeitkonstante ~3 s)
        const kn = Math.min(1, dt / 3);
        neutral.x += (phys.x - neutral.x) * kn;
        neutral.y += (phys.y - neutral.y) * kn;
        const dx = phys.x - neutral.x, dy = phys.y - neutral.y;
        target.gx = clamp(phys.x * 1.2 + phys.side * 0.9 + dx * 3.2, -2.4, 2.4);
        let gy = clamp(phys.y + dy * 2.6, -1.8, 2.4);
        if (Math.abs(gy) < 0.15) gy = 0.15;   // flach liegend: ganz leicht weiter fallen statt still zu stehen
        target.gy = gy;
        // erstes deutliches Kippen: Hinweis quittieren und nie wieder zeigen
        if (hintState === "tilt" && (Math.abs(dx) > 0.22 || Math.abs(phys.side) > 0.35 || Math.abs(dy) > 0.3)) {
          try { localStorage.setItem(HINT_KEY, "done"); } catch { /* */ }
          showHint("done");
          clearTimeout(hideTimer);
          hideTimer = setTimeout(() => showHint(null), 1600);
        }
      }
      const k = Math.min(1, dt * 6);   // weich, aber schnell nachziehen (Sensorrauschen)
      fx.env.gx += (target.gx - fx.env.gx) * k;
      fx.env.gy += (target.gy - fx.env.gy) * k;
      fx.env.wind += (target.wind - fx.env.wind) * k;
      const kd = Math.min(1, dt * 5);   // Mausschwung klingt ab, wenn die Maus stillsteht
      fx.env.mvx -= fx.env.mvx * kd; fx.env.mvy -= fx.env.mvy * kd;
      fx.step(dt);
      fx.draw(ctx);
      raf = requestAnimationFrame(frame);
    };
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
    };
    document.addEventListener("visibilitychange", onVis);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(hintTimer); clearTimeout(hideTimer);
      window.removeEventListener("deviceorientation", onOrient);
      window.removeEventListener("devicemotion", onMotion);
      window.removeEventListener("pointermove", onMouse);
      document.removeEventListener("mouseout", onLeave);
      window.removeEventListener("pointerdown", onTap);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [season, preview, reTry]);

  const askPermission = async () => {
    const ok = await requestTiltPermission();
    setHint(ok ? "tilt" : null);
    if (ok) setReTry((n) => n + 1);   // Listener neu anmelden, damit die jetzt erlaubten Daten ankommen
  };
  return (
    <>
      <canvas ref={ref} className={"season-fx" + (preview ? " preview" : "")} aria-hidden="true" />
      {hint === "permission" && (
        <button type="button" className="season-tilt-hint ask" onClick={askPermission}>
          <Smartphone size={18} className="tilt-phone" /> {t("Antippen: Effekt folgt deinem Handy")}
        </button>
      )}
      {hint === "tilt" && (
        <div className="season-tilt-hint" role="status"><Smartphone size={18} className="tilt-phone" /> {t("Kipp dein Handy!")}</div>
      )}
      {hint === "done" && <div className="season-tilt-hint done" role="status"><Emoji e="👍" /></div>}
    </>
  );
}
