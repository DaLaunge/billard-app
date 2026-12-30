import { useEffect, useRef, useState } from "react";
import { supabase } from "../supabase";
import { t } from "../lib/i18n";
import { fmtRating, hashColor, initials } from "../lib/format";
import Ball from "./Ball";

const ORDER = ["Gesamt", "Einzel", "Doppel", "8 Ball", "9 Ball", "10 Ball", "14/1 Endlos", "Heyball", "One Pocket"];
const CACHE = "splashChampions";

/* Reihenfolge des Auftritts: Gesamt-Rating zuerst, dann die uebrigen Kategorien, dann die Disziplinen */
function sortChampions(rows) {
  const rank = (r) => (r.kategorie === "rating"
    ? (r.disziplin === "Gesamt" ? 0 : 10 + (ORDER.indexOf(r.disziplin) + 1 || 99))
    : { gewinn30: 1, siege: 2, quote: 3, serie: 4 }[r.kategorie] || 100);
  return [...rows].sort((a, b) => rank(a) - rank(b));
}

function describe(r) {
  if (r.kategorie === "rating") {
    const disc = r.disziplin === "Gesamt" ? t("Alle Disziplinen§Splash") : t(r.disziplin);
    return { title: `${t("Rating")} · ${disc}`, value: fmtRating(r.wert), unit: t("Punkte§Splash") };
  }
  if (r.kategorie === "gewinn30") return { title: t("Größter Aufstieg"), value: "+" + fmtRating(r.wert), unit: t("Punkte in 30 Tagen") };
  if (r.kategorie === "siege") return { title: t("Meiste Siege"), value: Number(r.wert), unit: t("Siege") };
  if (r.kategorie === "quote") return { title: t("Beste Siegquote"), value: `${Number(r.wert)} %`, unit: t("gewonnen") };
  return { title: t("Längste Serie"), value: Number(r.wert), unit: t("Siege in Folge") };
}

function Champion({ row, avatarOf }) {
  const d = describe(row);
  const a = avatarOf?.(row.name) || { color: hashColor(row.name), badge: null, photo: null };
  return (
    <>
      <Ball color={a.color} badge={a.badge} photo={a.photo} label={initials(row.name.replace("…", ""))} size={52} />
      <span className="splash-title">{d.title}</span>
      <span className="splash-name">{row.name}</span>
      <span className="splash-value">{d.value} <small>{d.unit}</small></span>
    </>
  );
}

const rnd = (a, b) => a + Math.random() * (b - a);
const SPEED = () => rnd(28, 52);   // px je Sekunde: langsam genug zum Lesen

/* Neue Flugbahn: auf dem Feld (Start) oder von einem Rand herein */
function launch(body, w, h, onField, i, n) {
  body.w = body.el.offsetWidth; body.h = body.el.offsetHeight;
  let angle;
  if (onField) {
    body.x = ((i % 2) + rnd(0.1, 0.9)) / 2 * Math.max(0, w - body.w);
    body.y = (i + rnd(0.2, 0.8)) / n * Math.max(0, h - body.h);
    angle = rnd(0, Math.PI * 2);
  } else {
    const side = Math.floor(rnd(0, 4));
    body.x = side === 0 ? -body.w : side === 1 ? w : rnd(0, Math.max(0, w - body.w));
    body.y = side === 2 ? -body.h : side === 3 ? h : rnd(0, Math.max(0, h - body.h));
    angle = Math.atan2(h / 2 - body.y - body.h / 2, w / 2 - body.x - body.w / 2) + rnd(-0.6, 0.6);
  }
  const s = SPEED();
  body.cx = Math.cos(angle) * s; body.cy = Math.sin(angle) * s;   // Reisegeschwindigkeit
  body.vx = body.cx; body.vy = body.cy;
  body.life = rnd(12, 20);   // so lange prallt die Karte an den Raendern ab, dann fliegt sie hinaus
  body.phase = rnd(0, 6.3); body.wobble = rnd(0.4, 0.9); body.tilt = rnd(-4, 4);
}

/* Die Karten treiben durch das Feld. Wer draussen ist, macht der naechsten Kategorie Platz. Ein Tipp stoesst sie weg. */
function Flight({ rows, avatarOf }) {
  const field = useRef(null);
  const bodies = useRef([]);
  const next = useRef(0);
  const [slots, setSlots] = useState([]);   // je Flugkoerper der Index der gezeigten Kategorie
  const [ripples, setRipples] = useState([]);

  useEffect(() => {
    const box = field.current;
    const n = Math.min(rows.length, Math.max(4, Math.min(8, Math.round((box.clientWidth * box.clientHeight) / 75000))));
    next.current = n % rows.length;
    bodies.current = [];
    setSlots(Array.from({ length: n }, (_, i) => i));
  }, [rows]);

  useEffect(() => {
    if (!slots.length) return undefined;
    let raf = 0, last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const w = field.current.clientWidth, h = field.current.clientHeight;
      const list = bodies.current;
      const gone = [];
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (!a?.el) continue;
        if (a.x === undefined) launch(a, w, h, true, i, list.length);
        // zurueck zur Reisegeschwindigkeit (nach einem Stoss), dazu ein leichtes Schlingern
        a.vx += (a.cx - a.vx) * 0.7 * dt + Math.sin(now / 1000 * a.wobble + a.phase) * 16 * dt;
        a.vy += (a.cy - a.vy) * 0.7 * dt + Math.cos(now / 1300 * a.wobble + a.phase) * 16 * dt;
        // Karten weichen einander aus, damit sie lesbar bleiben
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          if (!b?.el || b.x === undefined) continue;
          const dx = a.x + a.w / 2 - b.x - b.w / 2, dy = a.y + a.h / 2 - b.y - b.h / 2;
          const ox = 1 - Math.abs(dx) / ((a.w + b.w) / 2 + 8), oy = 1 - Math.abs(dy) / ((a.h + b.h) / 2 + 8);
          if (ox <= 0 || oy <= 0) continue;
          const d = Math.hypot(dx, dy) || 1, f = 260 * Math.min(ox, oy) * dt + 40 * dt;
          a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f;
        }
      }
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (!a?.el || a.x === undefined) continue;
        a.x += a.vx * dt; a.y += a.vy * dt;
        a.life -= dt;
        if (a.life > 0) {   // nur nach aussen Fliegende abprallen, hereinkommende Karten ziehen ungestoert ein
          if ((a.x < 0 && a.vx < 0) || (a.x > w - a.w && a.vx > 0)) { a.vx = -a.vx; a.cx = Math.sign(a.vx) * Math.abs(a.cx); }
          if ((a.y < 0 && a.vy < 0) || (a.y > h - a.h && a.vy > 0)) { a.vy = -a.vy; a.cy = Math.sign(a.vy) * Math.abs(a.cy); }
        }
        const out = (a.x < -a.w && a.vx <= 0) || (a.x > w && a.vx >= 0) || (a.y < -a.h && a.vy <= 0) || (a.y > h && a.vy >= 0);
        if (out) gone.push(i);
        a.el.style.transform = `translate3d(${a.x}px, ${a.y}px, 0) rotate(${a.tilt + Math.sin(now / 1700 + a.phase) * 3}deg)`;
        a.el.style.visibility = "visible";
      }
      if (gone.length) {
        // neue Bahn; bei mehr Kategorien als Karten kommt die naechste dran (die Bahn wird nach dem Rendern gemessen)
        gone.forEach((i) => launch(list[i], w, h, false));
        if (rows.length > list.length) {
          setSlots((cur) => cur.map((v, i) => {
            if (!gone.includes(i)) return v;
            let k = next.current;
            while (cur.includes(k)) k = (k + 1) % rows.length;
            next.current = (k + 1) % rows.length;
            return k;
          }));
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [slots.length, rows]);

  const kick = (e) => {
    const r = field.current.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    bodies.current.forEach((a) => {
      if (!a?.el || a.x === undefined) return;
      const dx = a.x + a.w / 2 - px, dy = a.y + a.h / 2 - py, d = Math.hypot(dx, dy) || 1;
      const power = 420 / (1 + d / 160);
      a.vx += dx / d * power; a.vy += dy / d * power;
      // auch die Reisebahn dreht sich vom Tipp weg
      const s = Math.hypot(a.cx, a.cy);
      a.cx = dx / d * s; a.cy = dy / d * s;
    });
    setRipples((cur) => [...cur.slice(-3), { id: e.timeStamp, x: px, y: py }]);
  };

  return (
    <div className="splash-field" ref={field} onPointerDown={kick}>
      {slots.map((k, i) => rows[k] && (
        <div key={i} className="splash-card" ref={(el) => { bodies.current[i] = bodies.current[i] || {}; bodies.current[i].el = el; }}>
          <Champion row={rows[k]} avatarOf={avatarOf} />
        </div>
      ))}
      {ripples.map((r) => <span key={r.id} className="splash-ripple" style={{ left: r.x, top: r.y }} />)}
    </div>
  );
}

/* Startbild fuer alle (452.6, Nutzer): die Ersten aller Bestenlisten aus public_champions(). Gemerkt vom letzten Mal, damit
   sofort etwas zu sehen ist; ohne Daten (Migration fehlt, offline ohne Stand) verschwindet es von selbst. */
export default function SplashScreen({ ready, userId, avatarOf, onDone }) {
  const [rows, setRows] = useState(() => {
    try { const c = JSON.parse(localStorage.getItem(CACHE) || "null"); return c?.rows?.length ? c : null; } catch { return null; }
  });
  const [still] = useState(() => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const done = useRef(onDone); done.current = onDone;

  useEffect(() => {
    if (!ready) return undefined;
    let alive = true;
    supabase.rpc("public_champions").then(({ data, error }) => {
      if (!alive) return;
      if (error || !data?.length) {
        if (!error) { try { localStorage.removeItem(CACHE); } catch { /* ignore */ } }
        setRows((cur) => { if (!cur || !error) done.current(); return cur; });
        return;
      }
      const next = { uid: userId, rows: sortChampions(data) };
      try { localStorage.setItem(CACHE, JSON.stringify(next)); } catch { /* ignore */ }
      setRows(next);
    });
    return () => { alive = false; };
  }, [ready, userId]);

  // Gemerkte volle Namen gehoeren nur der Person, die sie laden durfte
  const list = ready && rows && rows.uid === userId ? rows.rows : null;
  return (
    <div className="splash" role="dialog" aria-label={t("Die Besten")}>
      <div className="splash-head"><b>Break &amp; Rank</b><span>{t("Die Besten")}</span></div>
      {!list ? <div className="splash-field" />
        : still ? (
          <div className="splash-field still">
            {list.map((r) => <div key={r.kategorie + r.disziplin} className="splash-card"><Champion row={r} avatarOf={avatarOf} /></div>)}
          </div>
        ) : <Flight rows={list} avatarOf={avatarOf} />}
      <div className="splash-foot">
        {!still && <span className="hint">{t("Tipp auf den Bildschirm und wirbel die Karten durcheinander.")}</span>}
        <button type="button" className="btn primary" onClick={onDone}>{t("Los geht's")}</button>
      </div>
    </div>
  );
}
