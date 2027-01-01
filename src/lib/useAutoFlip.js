import { useEffect, useState } from "react";

export const FLIP_MS = 6000;

/* Ansicht, die von selbst zwischen zwei Werten wechselt (Rating-Liste: Gesamt <-> 30 Tage). Waehlt jemand selbst, bleibt
   es dabei, bis die Seite neu geoeffnet wird. Im Hintergrund (App nicht sichtbar) wird nicht weitergeschaltet. */
export default function useAutoFlip(a, b, initial, enabled) {
  const [value, setValue] = useState(initial);
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    if (!enabled || pinned) return undefined;
    const id = setInterval(() => { if (!document.hidden) setValue((v) => (v === a ? b : a)); }, FLIP_MS);
    return () => clearInterval(id);
  }, [a, b, enabled, pinned]);
  const pick = (v) => { setPinned(true); setValue(v); };
  // resume: wieder von selbst wechseln, obwohl schon einmal gewaehlt wurde (Schalter bei der Rangliste)
  const resume = () => setPinned(false);
  return [value, pick, pinned, resume];
}
