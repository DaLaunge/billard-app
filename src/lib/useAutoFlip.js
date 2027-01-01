import { useEffect, useRef, useState } from "react";

export const FLIP_MS = 6000;

/* Ansicht, die von selbst durchschaltet (Rangliste: alle Statistiken; oeffentliche Liste: Gesamt <-> 30 Tage). next(aktuell) liefert
   die naechste Ansicht. Waehlt jemand selbst (pick) oder wird angehalten (hold), bleibt es dabei. Im Hintergrund wird nicht
   weitergeschaltet. since = Beginn des laufenden Schritts, damit die Story-Striche (widgets/StoryBar.jsx) auch nach einem Neuaufbau passen. */
export default function useAutoFlip(next, initial, enabled) {
  const [value, setValue] = useState(initial);
  const [pinned, setPinned] = useState(false);
  const [since, setSince] = useState(Date.now);
  const nextRef = useRef(next);
  nextRef.current = next;
  useEffect(() => {
    if (!enabled || pinned) return undefined;
    let id;
    const start = () => {
      setSince(Date.now());
      id = setTimeout(() => { if (document.hidden) start(); else setValue((v) => nextRef.current(v)); }, FLIP_MS);
    };
    start();
    return () => clearTimeout(id);
  }, [enabled, pinned, value]);
  const pick = (v) => { setPinned(true); setValue(v); };
  const hold = () => setPinned(true);
  const resume = () => setPinned(false);
  return { value, pick, hold, resume, pinned, since };
}
