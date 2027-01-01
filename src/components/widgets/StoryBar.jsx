import { useMemo } from "react";
import { FLIP_MS } from "../../lib/useAutoFlip";

/* Fortschritt beim automatischen Durchschalten, wie bei einer Story (454.3, Nutzer): je Ansicht ein Strich, der laufende fuellt sich.
   Ein Tipp auf einen Strich waehlt die Ansicht. Ohne Bewegung ("Bewegung reduzieren") ist der laufende Strich einfach voll. */
export default function StoryBar({ steps, active, since, onPick }) {
  const at = steps.findIndex((s) => s.id === active);
  // Schon vergangene Zeit dieses Schritts (auch wenn die Striche erst spaeter eingehaengt werden)
  const delay = useMemo(() => -Math.min(Date.now() - since, FLIP_MS), [since, active]);
  return (
    <div className="story-bar">
      {steps.map((s, i) => (
        <button key={s.id} type="button" className={"story-step" + (i < at ? " done" : "") + (i === at ? " now" : "")}
          onClick={() => onPick(s.id)} aria-current={i === at ? "step" : undefined} aria-label={s.label} title={s.label}>
          <span className="story-track">
            <span key={i === at ? since : "rest"} className="story-fill" style={i === at ? { animationDuration: FLIP_MS + "ms", animationDelay: delay + "ms" } : undefined} />
          </span>
        </button>
      ))}
    </div>
  );
}
