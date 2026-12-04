import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { t } from "../../lib/i18n";

/* Jackpot-Knopf (442.14, Nutzer 2026-12-04: nur "Jackpot" und die Punkte, der Rest erst nach dem Antippen,
   mit einer kleinen Animation wie beim Anstoss von "Neues Turnier"). Links eine Tasche mit Netz, in der ein paar
   Kugeln liegen; in Ruhe wackelt nur die Kugel am Rand. Ein Tipp zum Oeffnen laesst Kugeln wie bei einem
   Spielautomaten-Gewinn aus der Tasche springen (Wurfparabel, jedes Mal etwas anders, Web Animations API),
   die Punktzahl zaehlt hoch und die Details klappen auf. Zuklappen geht ohne Animation. Ohne
   "Bewegung reduzieren" ist alles still und klappt sofort. */
const COL = ["#f2c230", "#2f5fd0", "#d8392b", "#6a3fa0", "#ee7d1d", "#1f8a4c", "#8a2a2a", "#1b1b1b"];
const R = 7.5, PX = 60, PY = 64; // Kugelradius, Mitte der Taschenoeffnung
const REST = [{ x: 47, y: 62, c: 0, n: 1 }, { x: 62, y: 60, c: 7, n: 8 }, { x: 74, y: 63, c: 2, n: 3 }];
const FLY = 7, FLY_MS = 1100;

function BallG({ x, y, c, n, className, refFn }) {
  return (
    <g className={className} ref={refFn}>
      <circle cx={x} cy={y} r={R} fill={COL[c]} />
      <circle cx={x} cy={y} r="3.2" fill="#f6f2e8" />
      {n != null && <text x={x} y={y + 1.6} textAnchor="middle" fontSize="4.4" fontWeight="800" fill="#111">{n}</text>}
      <circle cx={x - 2.6} cy={y - 2.9} r="1.6" fill="#fff" opacity=".35" />
    </g>
  );
}

// Wurfparabel je Kugel: schraeg nach oben, faellt wieder und wird dabei durchsichtig
function arc() {
  const vx = (Math.random() - 0.5) * 150, vy = -(150 + Math.random() * 90), g = 420, T = FLY_MS / 1000, N = 24, spin = (Math.random() - 0.5) * 720;
  return Array.from({ length: N + 1 }, (_, i) => {
    const s = (i / N) * T, x = vx * s, y = vy * s + 0.5 * g * s * s;
    return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(spin * i / N).toFixed(0)}deg)`, opacity: i / N < 0.7 ? 1 : 1 - (i / N - 0.7) / 0.3, offset: i / N };
  });
}

export default function JackpotButton({ amount, label, open, onToggle }) {
  const [shown, setShown] = useState(null);   // null = echte Zahl, sonst Zwischenwert beim Hochzaehlen
  const [burst, setBurst] = useState(false);
  const els = useRef([]), anims = useRef([]), raf = useRef(0), timer = useRef(0);
  useEffect(() => () => { anims.current.forEach((a) => a.cancel()); cancelAnimationFrame(raf.current); clearTimeout(timer.current); }, []);

  const go = () => {
    if (open) { onToggle(false); return; }
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (still || amount == null) { onToggle(true); return; }
    anims.current.forEach((a) => a.cancel());
    anims.current = els.current.map((el, i) => el?.animate?.(arc(), { duration: FLY_MS, delay: i * 45, easing: "linear", fill: "both" })).filter(Boolean);
    setBurst(true); clearTimeout(timer.current);
    timer.current = setTimeout(() => { setBurst(false); anims.current.forEach((a) => a.cancel()); anims.current = []; }, FLY_MS + FLY * 45 + 50);
    // Hochzaehlen von 0 bis zum Betrag (ease-out)
    const t0 = performance.now(), D = 900;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / D), v = amount * (1 - Math.pow(1 - p, 3));
      setShown(p < 1 ? v : null);
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(step);
    // Die Details klappen schon waehrend der Kugelflug laeuft auf, warten muss niemand
    setTimeout(() => onToggle(true), 250);
  };

  return (
    <button type="button" className={"jp-btn" + (burst ? " burst" : "") + (open ? " open" : "")} onClick={go} aria-expanded={open}>
      <svg viewBox="24 44 72 40" className="jp-svg" aria-hidden="true" focusable="false">
        {/* Taschenoeffnung (hinten), Kugeln, Netz und vorderer Rand darueber */}
        <ellipse cx={PX} cy={PY} rx="27" ry="8" fill="#0b0b0b" />
        <path d={`M${PX - 27} ${PY}A27 8 0 0 1 ${PX + 27} ${PY}`} fill="none" stroke="#6b4a2b" strokeWidth="3.5" />
        {Array.from({ length: FLY }, (_, i) => (
          <BallG key={"f" + i} className="jp-fly" x={PX} y={PY - 2} c={(i * 3 + 1) % COL.length} refFn={(el) => { els.current[i] = el; }} />
        ))}
        {REST.map((b, i) => <BallG key={i} className={"jp-rest" + (i === 2 ? " wobble" : "")} {...b} />)}
        <path d={`M${PX - 27} ${PY}Q${PX - 25} ${PY + 18} ${PX} ${PY + 17}Q${PX + 25} ${PY + 18} ${PX + 27} ${PY}A27 8 0 0 1 ${PX - 27} ${PY}Z`} fill="#1a1410" />
        <path d={`M${PX - 20} ${PY + 6}L${PX - 8} ${PY + 16}M${PX - 8} ${PY + 7}L${PX + 6} ${PY + 17}M${PX + 6} ${PY + 7.5}L${PX + 18} ${PY + 15}M${PX + 20} ${PY + 6}L${PX + 8} ${PY + 16}M${PX + 8} ${PY + 7}L${PX - 6} ${PY + 17}M${PX - 6} ${PY + 7.5}L${PX - 18} ${PY + 15}`}
          stroke="#5a4634" strokeWidth=".9" fill="none" />
        <path d={`M${PX - 27} ${PY}A27 8 0 0 0 ${PX + 27} ${PY}`} fill="none" stroke="#8a6238" strokeWidth="3.5" />
      </svg>
      <span className="jp-text">
        <span className="jp-amount">{amount == null ? "…" : label(shown ?? amount)}</span>
        <span className="jp-sub">{t("Punkte im Jackpot")}</span>
      </span>
      <ChevronDown size={20} className={"jp-chev" + (open ? " open" : "")} />
    </button>
  );
}
