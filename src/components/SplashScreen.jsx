import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { supabase } from "../supabase";
import { t } from "../lib/i18n";
import { fmtRating, hashColor, initials } from "../lib/format";
import Ball from "./Ball";
import Emoji from "./Emoji";
import PodFig from "./widgets/PodFig";
import { splashFlag, splashRemembered } from "../lib/splashFlag";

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
    return { title: `${t("Rating")} · ${disc}`, value: fmtRating(r.wert) };
  }
  if (r.kategorie === "gewinn30") return { title: t("Größter Aufstieg"), value: "+" + fmtRating(r.wert) };
  if (r.kategorie === "siege") return { title: t("Meiste Siege"), value: Number(r.wert) };
  if (r.kategorie === "quote") return { title: t("Beste Siegquote"), value: `${Number(r.wert)} %` };
  return { title: t("Längste Serie"), value: Number(r.wert) };
}

function Champion({ row, avatarOf }) {
  const size = window.innerWidth < 600 ? 52 : 68;   // am Handy kleiner, damit 6 Platz haben
  const d = describe(row);
  const a = avatarOf?.(row.name) || { color: hashColor(row.name), badge: null, photo: null };
  return (
    <>
      <span className="splash-title">{d.title}</span>
      <Ball color={a.color} badge={a.badge} photo={a.photo} label={initials(row.name.replace("…", ""))} size={size} />
      <span className="splash-value">{d.value}</span>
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

/* Folie "Rekorde": die Karten treiben durch das Feld. Wer draussen ist, macht der naechsten Kategorie Platz. */
function Flight({ rows, avatarOf, paused }) {
  const field = useRef(null);
  const bodies = useRef([]);
  const next = useRef(0);
  const [slots, setSlots] = useState([]);   // je Flugkoerper der Index der gezeigten Kategorie

  const hold = useRef(paused); hold.current = paused;
  useEffect(() => {
    const box = field.current;
    const n = Math.min(rows.length, Math.max(6, Math.min(8, Math.round((box.clientWidth * box.clientHeight) / 75000))));
    next.current = n % rows.length;
    bodies.current = [];
    setSlots(Array.from({ length: n }, (_, i) => i));
  }, [rows]);

  useEffect(() => {
    if (!slots.length) return undefined;
    let raf = 0, last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (hold.current) { raf = requestAnimationFrame(step); return; }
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

  return (
    <div className="splash-field" ref={field}>
      {slots.map((k, i) => rows[k] && (
        <div key={i} className="splash-card" ref={(el) => { bodies.current[i] = bodies.current[i] || {}; bodies.current[i].el = el; }}>
          <Champion row={rows[k]} avatarOf={avatarOf} />
        </div>
      ))}
    </div>
  );
}

/* Zahl, die beim Erscheinen hochzaehlt */
function CountUp({ to, format, still }) {
  const [v, setV] = useState(still ? to : 0);
  useEffect(() => {
    if (still) { setV(to); return undefined; }
    let raf = 0; const start = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - start) / 1400);
      setV(to * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, still]);
  return format(v);
}

/* Grosse Kugel mit Name, fuer die Folien mit EINER Person */
function Star({ name, avatarOf }) {
  const a = avatarOf?.(name) || { color: hashColor(name), badge: null, photo: null };
  return (
    <span className="story-star">
      <Ball color={a.color} badge={a.badge} photo={a.photo} label={initials(name.replace("…", ""))} size={120} />
      <b>{name}</b>
    </span>
  );
}

/* Folie "Du": der Abstand zum Podest (nur angemeldet), sonst die Einladung */
function mineText(me, third, first) {
  if (!me) return { head: t("Spiel dein erstes Match"), sub: t("Dann stehst du in der Rangliste.") };
  if (me.place === 1) return { head: t("Du führst!"), sub: t("Verteidige deinen Platz.") };
  if (me.place <= 3) return { head: t("Du bist auf Platz {n}", { n: me.place }), sub: t("Noch {x} Punkte bis Platz 1.", { x: fmtRating(Math.max(0, first - me.rating)) }) };
  return { head: t("Du bist auf Platz {n}", { n: me.place }), sub: t("Noch {x} Punkte bis Platz 3.", { x: fmtRating(Math.max(0, third - me.rating)) }) };
}

const DURATION = { hook: 4500, podium: 5000, climber: 4000, records: 7000 };   // ms je Folie; die letzte bleibt stehen

/* Startbild fuer alle als Story (452.11, Nutzer: "wie bei Instagram"). Daten: public_champions() fuer alle, das Podest
   angemeldet aus der geladenen Rangliste (volle Namen), ohne Konto aus public_ranking(). Tipp rechts weiter, links zurueck,
   gedrueckt halten pausiert, nach unten wischen oder X schliesst. Ohne Daten verschwindet sie von selbst. */
export default function SplashScreen({ ready, userId, avatarOf, standings, onDone, onOff, onJoin, onLook }) {
  const [on, setOn] = useState(splashRemembered);   // Admin-Schalter
  const [rows, setRows] = useState(() => {
    try { const c = JSON.parse(localStorage.getItem(CACHE) || "null"); return c?.rows?.length ? c : null; } catch { return null; }
  });
  const [anonTop, setAnonTop] = useState(null);
  const [waited, setWaited] = useState(false);
  const [still] = useState(() => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const done = useRef(onDone); done.current = onDone;
  const press = useRef(null);
  const fill = useRef(null);
  const elapsed = useRef(0);

  useEffect(() => {
    let alive = true;
    splashFlag().then((f) => {
      if (!alive) return;
      if (f.on === true) setOn(true);
      else if (f.on === false || !splashRemembered()) onOff();   // nicht als "gesehen" merken
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!ready || !on) return undefined;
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
    if (!userId) {
      supabase.rpc("public_ranking").then(({ data, error }) => {
        if (alive) setAnonTop(error || !data ? [] : data.filter((r) => r.ansicht === "gesamt").slice(0, 3));
      });
    }
    // nicht ewig auf die Rangliste warten (z. B. Konto ohne Spielerprofil)
    const timer = setTimeout(() => { if (alive) setWaited(true); }, 4000);
    return () => { alive = false; clearTimeout(timer); };
  }, [ready, userId, on]);

  // Gemerkte volle Namen gehoeren nur der Person, die sie laden durfte
  const list = ready && rows && rows.uid === userId ? rows.rows : null;
  const top = userId ? standings?.top ?? null : anonTop;
  const loaded = !!list && (top !== null || waited);

  // Die Folien stehen fest, sobald die Daten da sind: spaetere Aenderungen duerfen nichts verschieben
  const fixed = useRef(null);
  if (loaded && !fixed.current) {
    const leader = list.find((r) => r.kategorie === "rating" && r.disziplin === "Gesamt");
    const climber = list.find((r) => r.kategorie === "gewinn30");
    const records = list.filter((r) => r !== leader && r !== climber);
    fixed.current = {
      leader, climber, records, top: top || [], me: standings?.me ?? null,
      slides: [leader && "hook", top?.length === 3 && "podium", climber && "climber", records.length && "records", "you"].filter(Boolean),
    };
  }
  const data = fixed.current;
  const count = data?.slides.length || 0;
  const slide = data?.slides[at];
  const next = () => setAt((i) => Math.min(count - 1, i + 1));
  const prev = () => setAt((i) => Math.max(0, i - 1));

  // Fortschrittsbalken; bei "Bewegung reduzieren" wird nicht von selbst weitergeblaettert
  useEffect(() => { elapsed.current = 0; }, [at]);
  useEffect(() => {
    if (!slide || !DURATION[slide] || still || paused) return undefined;
    let raf = 0, last = performance.now();
    const step = (now) => {
      elapsed.current += Math.min(100, now - last); last = now;
      const k = elapsed.current / DURATION[slide];
      if (fill.current) fill.current.style.transform = `scaleX(${Math.min(1, k)})`;
      if (k >= 1) { next(); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [slide, paused, still, count]);

  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") done.current();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [count]);

  const down = (e) => {
    if (e.target.closest("button")) return;
    press.current = { x: e.clientX, y: e.clientY, at: e.timeStamp };
    setPaused(true);
  };
  const up = (e) => {
    const p = press.current; press.current = null;
    if (!p) return;
    setPaused(false);
    if (e.type === "pointercancel") return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (dy > 80 && dy > Math.abs(dx)) { done.current(); return; }
    if (Math.abs(dx) > 50) { if (dx < 0) next(); else prev(); return; }
    if (e.timeStamp - p.at > 300 || Math.abs(dy) > 20) return;   // gehalten: nur pausiert
    if (e.clientX < window.innerWidth / 3) prev(); else next();
  };

  const ball = (name, size) => {
    const a = avatarOf?.(name) || { color: hashColor(name), badge: null, photo: null };
    return <Ball color={a.color} badge={a.badge} photo={a.photo} label={initials(name.replace("…", ""))} size={size} />;
  };

  let body = null;
  if (slide === "hook") {
    body = (<>
      <h2>{t("Wer ist gerade die Nummer 1?")}</h2>
      <div className="story-reveal">
        <Star name={data.leader.name} avatarOf={avatarOf} />
        <strong>{fmtRating(data.leader.wert)}</strong>
        <small>{t("Rating")} · {t("Alle Disziplinen§Splash")}</small>
      </div>
    </>);
  } else if (slide === "podium") {
    body = (<>
      <h2>{t("Das Podest")}</h2>
      <div className="lb-podium story-podium">
        {[1, 0, 2].map((i) => {
          const r = data.top[i];
          const color = avatarOf?.(r.name)?.color || hashColor(r.name);
          return (
            <div key={i} className={"lb-pod lb-pod-" + (i + 1)}>
              <PodFig animate={!still && !paused} color={color} big={i === 0} head={ball(r.name, i === 0 ? 64 : 50)} />
              <span className="lb-pod-step"><Emoji e={["🥇", "🥈", "🥉"][i]} /><span className="lb-pod-name">{r.name}</span><span className="lb-pod-val">{fmtRating(r.rating)}</span></span>
            </div>
          );
        })}
      </div>
    </>);
  } else if (slide === "climber") {
    body = (<>
      <h2>{t("Größter Aufstieg")}</h2>
      <Star name={data.climber.name} avatarOf={avatarOf} />
      <strong><CountUp to={Number(data.climber.wert)} still={still} format={(v) => "+" + fmtRating(v)} /></strong>
      <small>{t("in 30 Tagen")}</small>
    </>);
  } else if (slide === "records") {
    body = (<>
      <h2>{t("Die Rekorde")}</h2>
      {still ? (
        <div className="splash-field still">
          {data.records.map((r) => <div key={r.kategorie + r.disziplin} className="splash-card"><Champion row={r} avatarOf={avatarOf} /></div>)}
        </div>
      ) : <Flight rows={data.records} avatarOf={avatarOf} paused={paused} />}
    </>);
  } else if (slide === "you") {
    const m = userId ? mineText(data.me, data.top[2]?.rating, data.top[0]?.rating) : null;
    body = (<>
      <h2>{m ? m.head : t("Holst du dir ihren Platz?")}</h2>
      <p>{m ? m.sub : t("Spiel mit, sammle Punkte und steig auf.")}</p>
      <div className="story-actions">
        {userId
          ? <button type="button" className="btn primary" onClick={onDone}>{t("Los geht's")}</button>
          : (<>
            <button type="button" className="btn primary" onClick={onJoin}>{t("Mitmachen")}</button>
            <button type="button" className="btn ghost" onClick={onLook}>{t("Nur umschauen")}</button>
          </>)}
      </div>
    </>);
  }

  if (!on) return null;

  return (
    <div className="splash" role="dialog" aria-label={t("Die Besten")} onPointerDown={down} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
      <div className="story-bars" aria-hidden="true">
        {data?.slides.map((s, i) => (
          <span key={s}><i key={i === at ? "now" : "idle"} ref={i === at ? fill : null} style={{ transform: `scaleX(${i < at || (i === at && (still || !DURATION[s])) ? 1 : 0})` }} /></span>
        ))}
      </div>
      <div className="splash-head">
        <b>Break &amp; Rank</b>
        <button type="button" className="story-close" onClick={onDone} aria-label={t("Schließen")} title={t("Schließen")}><X size={22} /></button>
      </div>
      <div className={"story-slide story-" + slide} key={slide || "load"}>{body}</div>
    </div>
  );
}
