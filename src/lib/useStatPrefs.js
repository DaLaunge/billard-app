import { useEffect, useState } from "react";
import { getShowPodium, storeShowPodium, getPodiumAnim, storePodiumAnim, getRatingFlip, storeRatingFlip } from "./uiPrefs";

const EVENT = "stat-prefs";
const read = () => ({ flip: getRatingFlip(), podium: getShowPodium(), anim: getPodiumAnim() });
const STORE = { flip: storeRatingFlip, podium: storeShowPodium, anim: storePodiumAnim };

/* Die drei Anzeige-Schalter der Rangliste (Wechsel Rating/30 Tage, Podest, Podest-Animation). Sie stehen bei der Rangliste UND in den
   Einstellungen; ueber das Fenster-Ereignis bleiben alle Stellen gleich. */
export default function useStatPrefs() {
  const [prefs, setPrefs] = useState(read);
  useEffect(() => {
    const sync = () => setPrefs(read());
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  const set = (key, on) => { STORE[key](on); setPrefs((p) => ({ ...p, [key]: on })); window.dispatchEvent(new Event(EVENT)); };
  return [prefs, set];
}
