import { Fragment, useState, useEffect, useRef, useCallback } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { t } from "../../lib/i18n";
import CheckeredFlag from "./CheckeredFlag";

/* DAS Zaehlermodul (Nutzer 2026-11-01: "Counter moeglichst ueberall genau gleich, als ein einziges Modul"). Zwei Seiten, der
   Spielstand gross in der Mitte, je Seite eine Kapsel "- | +", dazwischen die Hauptaktion. Alles Aussehen steckt in den
   .ws-board-Regeln (App.css); die Modi liefern nur Inhalt:

   sides[i] = { id, person (Knoten ODER Funktion(avatarGroesse) -> Knoten: Avatar + Name im .ws-b-person), score, onBump(d), label (aria), breakMark? (Knoten in der
                Randspalte, nur wenn hasBreak) }
   tapScore  Tipp auf die Zahl zaehlt einen Punkt hoch (452.50); beim 14/1 aus
   counters  false -> keine Kapseln, in der Mitte steht "vs" (Teilnehmer ohne Eingabe-Recht)
   note      Knoten im reservierten Streifen unter den Zahlen (blendet nur ein/aus, verschiebt nichts)
   action    { onClick, busy, label, flag?, hint? }   Abschluss-Knopf (Haken bzw. mit flag die Fahne): gesperrt bei Gleichstand, "ready" sobald ein Ergebnis feststeht
   emptyAction { onClick, label, disabled? }  nur wenn gegeben UND beide Seiten 0 sind: statt des Hakens die karierte Fahne
             (gleiche Stelle, gleiche Groesse). Bei 0:0 gibt es kein gueltiges Ergebnis - der Haken waere ohnehin tot, und die
             Fahne schlaegt den einzigen sinnvollen Schritt vor. Ohne emptyAction bleibt es beim gesperrten Haken. */
const PHI = 1.618;
// Gleiche Formel wie --ws-u in der CSS: clamp(11px, 7px + 1,25 % der Tafelbreite, 18px).
const wsUnit = (w) => Math.min(18, Math.max(11, 7 + 0.0125 * w));
// Im flachen Querformat (Handy quer) wird der Avatar zusaetzlich nach der Hoehe begrenzt, damit die Tafel samt Haken ohne Scrollen passt.
const avatarFor = (boardWidth, winH) => {
  const base = Math.round(wsUnit(boardWidth) * PHI ** 4);
  return winH && winH < 520 ? Math.min(base, Math.round(winH * 0.13)) : base;
};

// Weiche Umbruchstellen in Namen vor Grossbuchstaben ("TestClaudeAdmin" -> "TestClaude / Admin"): so bricht ein langer Name an einer
// sinnvollen Stelle um statt mitten im Wort. Nur fuer die Anzeige (aria-label u. a. bleiben der echte Name).
export const softName = (s) => String(s ?? "").replace(/([a-zäöüß])([A-ZÄÖÜ])/g, "$1\u200B$2");

// Namensgroesse: so gross wie moeglich, aber der Name soll in HOECHSTENS zwei Zeilen in die Spalte der Person passen (sonst staende ein Name in
// drei Zeilen oder ragte in die Nachbarspalte). Untergrenze 12px, erst darunter bricht er weiter um. colW = Breite der Personenspalte in px.
// Zwei Zeilen: die Stuecke (an Leerzeichen und weichen Umbruechen getrennt) werden so auf zwei Zeilen verteilt, dass die laengere Zeile kuerzest ist.
const widestOfTwoLines = (parts) => {
  const lens = parts.map((w) => w.length);
  if (lens.length < 2) return lens[0] || 4;
  let best = Infinity;
  for (let i = 1; i < lens.length; i += 1) {
    const l1 = lens.slice(0, i).reduce((x, y) => x + y, 0), l2 = lens.slice(i).reduce((x, y) => x + y, 0);
    best = Math.min(best, Math.max(l1, l2));
  }
  return Math.max(best, ...lens);
};
const nameFont = (label, colW, boardW) => {
  if (!colW || !boardW) return undefined;
  const chars = Math.max(4, widestOfTwoLines(softName(label).split(/[\s\u200B]+/).filter(Boolean)));
  const base = wsUnit(boardW) * PHI;
  return Math.floor(Math.max(12, Math.min(base, colW / (chars * 0.62))));
};

// Rollenzeile ("HERAUSFORDERER", 14 Grossbuchstaben mit Sperrung): soll in der Spalte in EINER Zeile bleiben, statt mitten im Wort umzubrechen.
const roleFont = (colW, boardW) => (!colW || !boardW ? undefined : Math.floor(Math.max(8, Math.min(wsUnit(boardW) * 0.8, colW / 10.2))));

export default function ScoreBoard({ sides, counters = true, hasBreak = false, note = null, action, emptyAction = null, className = "", tapScore = true }) {
  // Die Avatargroesse richtet sich nach der Breite der TAFEL (nicht des Fensters): am PC steht links noch das Menue, am Tablet ist die App
  // schmaler als das Fenster. person(size) bekommt sie als Zahl.
  const [avatar, setAvatar] = useState(56);
  const [colW, setColW] = useState([0, 0]); // Breite der beiden Personenspalten (px)
  const roRef = useRef(null);
  const wRef = useRef(0);
  const wrapRef = useCallback((node) => {
    if (roRef.current) { roRef.current.disconnect(); roRef.current = null; }
    if (!node || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      entries.forEach((e) => {
        if (e.target === node) { wRef.current = e.contentRect.width; setAvatar(avatarFor(wRef.current, window.innerHeight)); return; }
        const i = e.target.classList.contains("pb") ? 1 : 0;
        const w = Math.round(e.contentRect.width);
        setColW((c) => (c[i] === w ? c : (i ? [c[0], w] : [w, c[1]])));
      });
    });
    ro.observe(node);
    node.querySelectorAll(".ws-b-person").forEach((el) => ro.observe(el));
    roRef.current = ro;
  }, []);
  useEffect(() => {
    const onResize = () => { if (wRef.current) setAvatar(avatarFor(wRef.current, window.innerHeight)); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const [a, b] = sides;
  const digits = Math.max(String(a.score).length, String(b.score).length);
  const empty = counters && a.score === 0 && b.score === 0;
  const showFlag = empty && !!emptyAction;
  return (
    <div className="ws-board-wrap" ref={wrapRef}>
      <section className={"stat-block ws-board" + (hasBreak ? " has-break" : "") + (className ? " " + className : "")}>
        {sides.map((s, i) => {
          const k = i === 0 ? "a" : "b";
          return (
            <Fragment key={s.id}>
              <div className={"ws-b-person p" + k + (s.paused ? " is-paused" : "")} style={{ "--nfs": nameFont(s.label, colW[i], wRef.current) ? nameFont(s.label, colW[i], wRef.current) + "px" : undefined, "--rfs": roleFont(colW[i], wRef.current) ? roleFont(colW[i], wRef.current) + "px" : undefined }}>{typeof s.person === "function" ? s.person(avatar) : s.person}</div>
              {hasBreak && s.breakMark}
              {counters && (
                <div className={"ws-b-cap c" + k} role="group" aria-label={s.label}>
                  <button type="button" disabled={s.score === 0} onClick={() => s.onBump(-1)} aria-label="minus"><Minus size={20} /></button>
                  <button type="button" onClick={() => s.onBump(1)} aria-label="plus"><Plus size={20} /></button>
                </div>
              )}
            </Fragment>
          );
        })}
        {/* Beide Zahlen haben eine feste Breite fuer mindestens zwei Stellen (--d): die linke waechst nach links, die rechte nach
            rechts, der Doppelpunkt bleibt in der Mitte der Karte. Ab drei Stellen wird die Schrift kleiner (--sc). */}
        <div className="ws-b-score" aria-live="polite" style={{ "--d": Math.max(2, digits), "--sc": digits > 2 ? 2 / digits : 1 }}>
          {counters ? (
            <>
              {tapScore
                ? <button type="button" className="score-num score-tap sc-a" key={"a" + a.score} onClick={() => a.onBump(1)} aria-label={`${a.label}: ${a.score} (+1)`}>{a.score}</button>
                : <span className="score-num sc-a" key={"a" + a.score}>{a.score}</span>}
              <span className="ws-b-colon">:</span>
              {tapScore
                ? <button type="button" className="score-num score-tap sc-b" key={"b" + b.score} onClick={() => b.onBump(1)} aria-label={`${b.label}: ${b.score} (+1)`}>{b.score}</button>
                : <span className="score-num sc-b" key={"b" + b.score}>{b.score}</span>}
            </>
          ) : <span className="ws-b-colon">vs</span>}
          <span className="ws-b-note" role="status" aria-live="polite">{note}</span>
        </div>
        {/* Wie "Turnier beenden" (452.51, Nutzer): ruhige Flaeche mit Zeichen, dazu der Name und ggf. was danach kommt. */}
        {counters && (showFlag ? (
          <button type="button" key="flag" className="ws-ok ws-b-ok flag" disabled={emptyAction.disabled} onClick={emptyAction.onClick}
            aria-label={emptyAction.label}>
            <span className="ws-ok-main"><CheckeredFlag size={22} /><span>{emptyAction.label}</span></span>
          </button>
        ) : (
          <button type="button" key="check" className={"ws-ok ws-b-ok" + (a.score !== b.score ? " ready" : "")}
            disabled={action.busy || a.score === b.score} onClick={action.onClick}
            aria-label={action.label || t("Eintragen")}>
            <span className="ws-ok-main">{action.flag ? <CheckeredFlag size={22} /> : <Check size={22} />}<span>{action.label || t("Eintragen")}</span></span>
            {action.hint && <span className="ws-ok-hint">{action.hint}</span>}
          </button>
        ))}
      </section>
    </div>
  );
}
