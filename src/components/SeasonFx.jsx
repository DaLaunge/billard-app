import { useEffect, useRef } from "react";
import { makeFx, getSeasonTilt } from "../lib/seasonFx";

/* Effekt-Ebene der Saison-Designs (lib/seasonFx.js): ein Canvas ueber der ganzen App, faengt keine Klicks ab (pointer-events: none),
   liegt unter Menue und Dialogen (z-index 50). App.jsx haengt sie nur ein, solange das eigene Saison-Design laeuft, der Schalter an ist
   und KEIN Match eingegeben wird. Bei "Bewegung reduzieren" zeichnet sie nichts.

   Lage: aus beta/gamma wird der Schwerkraft-Vektor im Geraet berechnet (Reihenfolge Z-X'-Y'' wie in der Spezifikation:
   g = (cos b * sin g, sin b)) und nach der Bildschirmdrehung (screen.orientation.angle) gedreht. Schuetteln = devicemotion
   ohne Schwerkraft. Silvester: Tippen auf eine freie Stelle zuendet eine Rakete an dieser Stelle. */
// preview: ueber einem Popup (Saison-Angebot) - liegt dann ueber dem abgedunkelten Hintergrund, ohne Sensor/Tipp
export default function SeasonFx({ season, preview = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const canvas = ref.current;
    const fx = makeFx(season);
    if (!canvas || !fx) return undefined;
    const ctx = canvas.getContext("2d");
    const target = { gx: 0, gy: 1, wind: 0 };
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
    const onOrient = (e) => {
      if (e.beta == null || e.gamma == null) return;
      const b = (e.beta * Math.PI) / 180, g = (e.gamma * Math.PI) / 180;
      const sx = Math.cos(b) * Math.sin(g), sy = Math.sin(b);
      const a = (((screen.orientation?.angle ?? window.orientation ?? 0) % 360) * Math.PI) / 180;
      target.gx = sx * Math.cos(a) - sy * Math.sin(a);
      let gy = sx * Math.sin(a) + sy * Math.cos(a);
      if (Math.abs(gy) < 0.12) gy = 0.12;   // flach liegend: ganz leicht weiter fallen statt still zu stehen
      target.gy = gy;
    };
    const onMotion = (e) => {
      const m = e.acceleration;
      if (!m || m.x == null) return;
      const mag = Math.hypot(m.x, m.y, m.z);
      const now = performance.now();
      if (mag > 13 && now - lastShake > 500) { lastShake = now; fx.gust(Math.min(1.2, (mag - 9) / 14)); }
    };
    // PC: die Maus lenkt sanft den Wind (nur wenn es keinen Lagesensor gibt, sonst bliebe ein Rest von der letzten Tipp-Position)
    const onMouse = (e) => { if (e.pointerType === "mouse") target.wind = (e.clientX / window.innerWidth - 0.5) * 1.4; };
    const onTap = (e) => {
      if (season !== "newyear" || preview) return;
      if (e.target.closest?.("button, a, input, textarea, select, label, [role=button], .card, .stat-block, .app-drawer")) return;
      fx.gust(0.6, e.clientX, e.clientY);
    };
    if (tilt) {
      window.addEventListener("deviceorientation", onOrient);
      window.addEventListener("devicemotion", onMotion);
    }
    window.addEventListener("pointermove", onMouse, { passive: true });
    window.addEventListener("pointerdown", onTap, { passive: true });
    window.addEventListener("resize", resize);

    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const k = Math.min(1, dt * 4);   // weich nachziehen, sonst zittern die Flocken mit dem Sensorrauschen
      fx.env.gx += (target.gx - fx.env.gx) * k;
      fx.env.gy += (target.gy - fx.env.gy) * k;
      fx.env.wind += (target.wind - fx.env.wind) * k;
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
      window.removeEventListener("deviceorientation", onOrient);
      window.removeEventListener("devicemotion", onMotion);
      window.removeEventListener("pointermove", onMouse);
      window.removeEventListener("pointerdown", onTap);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [season, preview]);
  return <canvas ref={ref} className={"season-fx" + (preview ? " preview" : "")} aria-hidden="true" />;
}
