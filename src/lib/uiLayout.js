/* Altes oder neues Layout (445.4, Nutzer: "lass den User wählen, was er will"), pro Geraet in localStorage wie alle
   Anzeige-Einstellungen (lib/uiPrefs.js). Gewaehlt wird oben in den Einstellungen (widgets/LayoutPick.jsx).

   "new" = die vereinfachte Bedienung (nur wer sie oben in den Einstellungen waehlt):
     - EIN Bereich "Ich" (Identitaet, Zahlen, Erfolge als Kapitel), das Menue in Gruppen,
     - seltene Schalter unter "Erweitert", nur noch Kapitel-Leisten (kein Doomscroller),
     - beim Start hoechstens ein Popup, "Neu in dieser Version" als Punkt statt Popup (ausser wichtige Eintraege),
     - Karten nur auf Statistik, Live und Rekorde verschiebbar, Live mit EINER Karte "Was laeuft",
     - kein Kugel-Animation-Chip im Match (Schalter bleibt in den Einstellungen).
   "classic" (Standard seit 446, Nutzer: "belasse das alte Design als Standard") = alles wie bis 445.2.

   Die Bildschirme lesen den Wert beim Aufbau; ein Wechsel laedt die App neu und oeffnet danach wieder die Einstellungen
   (sessionStorage "pendingUpdateNav" = RESUME_NAV_KEY in App.jsx). */
const KEY = "uiLayout";

export function getUiLayout() {
  try { return localStorage.getItem(KEY) === "new" ? "new" : "classic"; } catch { return "classic"; }
}
export const isNewLayout = () => getUiLayout() === "new";

export function switchUiLayout(v) {
  try {
    localStorage.setItem(KEY, v === "classic" ? "classic" : "new");
    sessionStorage.setItem("pendingUpdateNav", JSON.stringify({ tab: "einstellungen" }));
  } catch { /* Privatmodus */ }
  window.location.reload();
}
