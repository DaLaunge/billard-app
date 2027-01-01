import { useEffect, useState } from "react";

export const FLIP_MS = 6000;

/* Ansicht, die von selbst zwischen zwei Werten wechselt (Rating-Liste: Gesamt <-> 30 Tage). Waehlt jemand selbst, bleibt
   es dabei, bis die Seite neu geoeffnet wird. Im Hintergrund (App nicht sichtbar) wird nicht weitergeschaltet.
   since = Beginn des laufenden Schritts, damit die Story-Striche (widgets/StoryBar.jsx) auch nach einem Neuaufbau passen. */
export default function useAutoFlip(a, b, initial, enabled) {
  const [value, setValue] = useState(initial);
  const [pinned, setPinned] = useState(false);
  const [since, setSince] = useState(Date.now);
  useEffect(() => {
    if (!enabled || pinned) return undefined;
    let id;
    const start = () => {
      setSince(Date.now());
      id = setTimeout(() => { if (document.hidden) start(); else setValue((v) => (v === a ? b : a)); }, FLIP_MS);
    };
    start();
    return () => clearTimeout(id);
  }, [a, b, enabled, pinned, value]);
  const pick = (v) => { setPinned(true); setValue(v); };
  // resume: wieder von selbst wechseln, obwohl schon einmal gewaehlt wurde (Schalter bei der Rangliste)
  const resume = () => setPinned(false);
  return [value, pick, pinned, resume, since];
}
