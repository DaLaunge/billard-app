import { isNewLayout } from "./uiLayout";
/* ============================================================
   ANZEIGE-EINSTELLUNGEN PRO GERAET (localStorage)

   Bewusst in localStorage und nicht im Profil (players-Tabelle):
   das sind Geraete-Eigenschaften, keine Kontoeinstellungen -
   dieselbe Logik wie beim Wachhalten des Bildschirms (wakeLock.js)
   und beim Update-Intervall. Wer am Handy jeden Pixel braucht,
   will am PC nicht dasselbe.
   ============================================================ */

/* Tabbar beim Runterscrollen ausblenden.

   Standard ist AUS: die untere Leiste ist die Hauptnavigation, und eine
   Navigation, die von selbst verschwindet, ueberrascht jeden, der sie
   nicht bestellt hat. Wer den Platz will (76px sind am Handy ueber 9%
   der Bildschirmhoehe), schaltet es im Profil unter "Bildschirm" ein.
   Nur ein ausdrueckliches "an" wird gespeichert, darum der Vergleich
   gegen "1" - umgekehrt zu getKeepAwake(), das standardmaessig an ist. */
const HIDE_TABBAR_KEY = "hideTabbarOnScroll";

export function getHideTabbar() {
  try { return localStorage.getItem(HIDE_TABBAR_KEY) === "1"; } catch { return false; }
}

export function storeHideTabbar(on) {
  try { localStorage.setItem(HIDE_TABBAR_KEY, on ? "1" : "0"); } catch { /* ignore */ }
}

/* Filter-Felder (Trichter-Symbol im Kartenkopf) beim Oeffnen eines Screens
   gleich aufgeklappt zeigen. Standard ist AUS (zu), nur ein ausdrueckliches
   "an" wird gespeichert. Ein- und Ausklappen per Trichter geht in beiden
   Faellen weiter - die Einstellung bestimmt nur den Anfangszustand. */
const FILTERS_OPEN_KEY = "filtersAlwaysOpen";

export function getFiltersOpen() {
  try { return localStorage.getItem(FILTERS_OPEN_KEY) === "1"; } catch { return false; }
}

export function storeFiltersOpen(on) {
  try { localStorage.setItem(FILTERS_OPEN_KEY, on ? "1" : "0"); } catch { /* ignore */ }
}

/* Statistik-Filter (Disziplin, Einzel/Doppel, Highscore/Meine Umgebung) merken (441.1, Nutzer 2026-12-05).
   AUS (Standard): beim Neustart der App wieder alles ungefiltert; solange die App offen ist, bleibt die Wahl beim
   Wechsel zwischen den Seiten erhalten (nur im Speicher). AN: die Wahl steht zusaetzlich in localStorage und gilt
   auch nach dem Neustart. Pro Geraet. */
const REMEMBER_FILTERS_KEY = "rememberFilters";
const STAT_FILTERS_KEY = "statFilters";
let sessionStatFilters = null;

export function getRememberFilters() {
  try { return localStorage.getItem(REMEMBER_FILTERS_KEY) === "1"; } catch { return false; }
}

export function storeRememberFilters(on) {
  try {
    localStorage.setItem(REMEMBER_FILTERS_KEY, on ? "1" : "0");
    if (!on) localStorage.removeItem(STAT_FILTERS_KEY);
    else if (sessionStatFilters) localStorage.setItem(STAT_FILTERS_KEY, JSON.stringify(sessionStatFilters));
  } catch { /* ignore */ }
}

// Liefert die zuletzt gewaehlten Filter ({disc, mode, nearby}) oder null (= Standard).
export function loadStatFilters() {
  if (sessionStatFilters) return sessionStatFilters;
  if (!getRememberFilters()) return null;
  try { const v = JSON.parse(localStorage.getItem(STAT_FILTERS_KEY) || "null"); return v && typeof v === "object" ? v : null; } catch { return null; }
}

export function saveStatFilters(f) {
  sessionStatFilters = f;
  if (!getRememberFilters()) return;
  try { localStorage.setItem(STAT_FILTERS_KEY, JSON.stringify(f)); } catch { /* ignore */ }
}

/* Kugel-Flug im Match: waehlt man einen Spieler, springt seine Kugel aus der
   Kachel in den freien Platz der Aufstellung, beim Entfernen zurueck (lib/flyBall.js).
   Standard ist AN - nur ein ausdrueckliches "aus" wird gespeichert, darum der
   Vergleich gegen "0" (wie bei getKeepAwake()). Einstellbar unter Profil ->
   Profil bearbeiten -> App-Verhalten. */
const MATCH_FLY_KEY = "matchFlyAnim";

export function getMatchFly() {
  try { return localStorage.getItem(MATCH_FLY_KEY) !== "0"; } catch { return true; }
}

export function storeMatchFly(on) {
  try { localStorage.setItem(MATCH_FLY_KEY, on ? "1" : "0"); } catch { /* ignore */ }
}

/* Stockerlplaetze (Siegerpodest) in den Ranglisten: Standard AN; aus = Platz 1-3 stehen als normale Zeilen in der Liste.
   Einstellbar unter Einstellungen -> App-Verhalten. */
export function getShowPodium() {
  try { return localStorage.getItem("showPodium") !== "0"; } catch { return true; }
}
export function storeShowPodium(on) {
  try { localStorage.setItem("showPodium", on ? "1" : "0"); } catch { /* ignore */ }
}

/* Rating-Rangliste wechselt von selbst zwischen Rating und 30 Tagen: Standard AN */
export function getRatingFlip() {
  try { return localStorage.getItem("ratingFlip") !== "0"; } catch { return true; }
}
export function storeRatingFlip(on) {
  try { localStorage.setItem("ratingFlip", on ? "1" : "0"); } catch { /* ignore */ }
}

/* Zuletzt gewaehlte Ansicht der Rangliste (rating, gain = 30 Tage, siege, quote, streak, tempo); null = noch nie gewaehlt */
export function getRatingView() {
  try { const v = localStorage.getItem("ratingView"); return ["rating", "gain", "siege", "quote", "streak", "tempo"].includes(v) ? v : null; } catch { return null; }
}
export function storeRatingView(v) {
  try { localStorage.setItem("ratingView", v); } catch { /* ignore */ }
}

/* Podest-Jubel in der Rangliste: Standard AN, nur ein ausdrueckliches Aus wird gespeichert */
export function getPodiumAnim() {
  try { return localStorage.getItem("podiumAnim") !== "0"; } catch { return true; }
}
export function storePodiumAnim(on) {
  try { localStorage.setItem("podiumAnim", on ? "1" : "0"); } catch { /* ignore */ }
}

/* Uhrzeit in Listen (Letzte Matches, Turnier-Spielverlauf): Standard AUS, dort steht nur das Datum - die Uhrzeit
   steht im Protokoll. Das Protokoll, PDFs, Chat- und Admin-Zeiten zeigen sie immer. */
const SHOW_TIMES_KEY = "showTimes";

export function getShowTimes() {
  try { return localStorage.getItem(SHOW_TIMES_KEY) === "1"; } catch { return false; }
}

export function storeShowTimes(on) {
  try { localStorage.setItem(SHOW_TIMES_KEY, on ? "1" : "0"); } catch { /* ignore */ }
}

/* Popup "Match wartet auf deine Bestaetigung" (App.jsx, showPendingPopup).
   Standard ist AN - nur ein ausdrueckliches "aus" wird gespeichert. Pro Geraet,
   unabhaengig von den Benachrichtigungen; die Bestaetigung im Profil bleibt
   in jedem Fall. */
const PENDING_POPUP_KEY = "pendingPopup";

export function getPendingPopup() {
  try { return localStorage.getItem(PENDING_POPUP_KEY) !== "0"; } catch { return true; }
}

export function storePendingPopup(on) {
  try { localStorage.setItem(PENDING_POPUP_KEY, on ? "1" : "0"); } catch { /* ignore */ }
}

/* Listen und Kapitel (Nutzer-Wunsch 2026-10-18), pro Geraet unter Profil -> Einstellungen -> App-Verhalten:
   - listMode: "chapters" (Standard, "Tab-Freak") = wie frueher, die Kapitel-Buttons oben schalten je ein Kapitel um;
     "stacked" ("Doomscroller") = alle Kapitel als EINE lange Liste untereinander.
   - stickyHeads (Standard an): Kapitelkoepfe bleiben beim Scrollen oben stehen. Nur ein ausdrueckliches "aus" wird gespeichert;
     applyListPrefs() setzt dafuer html[data-sticky-heads] (CSS in App.css schaltet position: sticky ab).
   Die Kapitel-Buttons oben gibt es nur im Modus "chapters" (Tab-Freak): ein Klick zeigt das Kapitel wie ein Tab. */
const LIST_MODE_KEY = "listMode";
const STICKY_HEADS_KEY = "stickyHeads";

// Im neuen Layout (lib/uiLayout.js) gibt es nur die Kapitel-Leiste - kein Doomscroller, keine Rueckfrage beim ersten Start.
export function getListMode() {
  if (isNewLayout()) return "chapters";
  try { return localStorage.getItem(LIST_MODE_KEY) === "stacked" ? "stacked" : "chapters"; } catch { return "chapters"; }
}
// true, solange auf diesem Geraet noch nie gewaehlt wurde (neues Geraet oder nach dem Zuruecksetzen) - dann fragt die App einmal.
export function hasListModeChoice() {
  if (isNewLayout()) return true;
  try { return localStorage.getItem(LIST_MODE_KEY) !== null; } catch { return true; }
}
export function clearListPrefs() {
  try { localStorage.removeItem(LIST_MODE_KEY); localStorage.removeItem(STICKY_HEADS_KEY); } catch { /* ignore */ }
  applyListPrefs();
}
export function storeListMode(mode) {
  try { localStorage.setItem(LIST_MODE_KEY, mode === "stacked" ? "stacked" : "chapters"); } catch { /* ignore */ }
}
export function getStickyHeads() {
  try { return localStorage.getItem(STICKY_HEADS_KEY) !== "0"; } catch { return true; }
}
export function storeStickyHeads(on) {
  try { localStorage.setItem(STICKY_HEADS_KEY, on ? "1" : "0"); } catch { /* ignore */ }
  applyListPrefs();
}
export function applyListPrefs() {
  try { document.documentElement.dataset.stickyHeads = getStickyHeads() ? "on" : "off"; } catch { /* ignore */ }
}

/* Schriftgroesse pro Geraet (Einstellungen -> Aussehen). Der Faktor (1 = Standard) steht in der CSS-Variable --fs;
   jede font-size in App.css rechnet damit (calc(Npx * var(--fs, 1))). Nur ein vom Standard abweichender Wert wird gespeichert,
   "Alle Einstellungen zuruecksetzen" ruft clearFontScale() auf. */
const FONT_SCALE_KEY = "fontScale";
export const FONT_SCALE_MIN = 0.8;
export const FONT_SCALE_MAX = 1.4;
export const FONT_SCALE_STEP = 0.05;

export function getFontScale() {
  try {
    const v = parseFloat(localStorage.getItem(FONT_SCALE_KEY));
    return Number.isFinite(v) ? Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, v)) : 1;
  } catch { return 1; }
}
export function applyFontScale(scale = getFontScale()) {
  try { document.documentElement.style.setProperty("--fs", String(scale)); } catch { /* ignore */ }
}
export function storeFontScale(scale) {
  try { if (Math.abs(scale - 1) < 0.001) localStorage.removeItem(FONT_SCALE_KEY); else localStorage.setItem(FONT_SCALE_KEY, String(scale)); } catch { /* ignore */ }
  applyFontScale(scale);
}
export function clearFontScale() {
  try { localStorage.removeItem(FONT_SCALE_KEY); } catch { /* ignore */ }
  applyFontScale(1);
}

// Bestenlisten als Karten oder als Liste (448.2, seit 456.1 in beiden Layouts, Nutzer: Karten als Standard, global in den Einstellungen waehlbar).
// Gilt fuer alle Bestenlisten der Statistik (Rating, Siege/Quote/Serie, Tempo). Nur "table" wird gespeichert, sonst Karten.
const LIST_VIEW_KEY = "listView";
export function getListView() {
  try { return localStorage.getItem(LIST_VIEW_KEY) === "table" ? "table" : "cards"; } catch { return "cards"; }
}
export function storeListView(v) {
  try { if (v === "table") localStorage.setItem(LIST_VIEW_KEY, "table"); else localStorage.removeItem(LIST_VIEW_KEY); } catch { /* Privatmodus */ }
}

/* Lesetempo der Regel-Animationen (Regelkunde + Quiz; 449.3 Lesezeit, seit 449.5
   Lesetempo in Woertern pro Minute, Nutzer: Pause dynamisch nach Textlaenge, aber
   das Tempo selbst waehlen). Pro Geraet; der Knopf im Player schaltet reihum durch
   RULE_READS. "manual" = nach jedem Schritt anhalten, weiter per Tipp.
   Alle offenen Player folgen ueber das Fenster-Ereignis "rule-read".
   Nur ein von "normal" abweichender Wert wird gespeichert. */
const RULE_READ_KEY = "ruleRead";
export const RULE_READS = ["normal", "fast", "manual", "slow"];
export const RULE_READ_WPM = { slow: 180, normal: 300, fast: 420 };
const RULE_READ_OLD = { short: "fast", long: "slow" }; // Werte aus 449.3/449.4
export function getRuleRead() {
  try {
    const raw = localStorage.getItem(RULE_READ_KEY);
    const v = RULE_READ_OLD[raw] || raw;
    return RULE_READS.includes(v) ? v : "normal";
  } catch { return "normal"; }
}
export function storeRuleRead(v) {
  try {
    localStorage.removeItem("ruleSpeed"); // Altlast aus 449.2
    if (v === "normal") localStorage.removeItem(RULE_READ_KEY);
    else localStorage.setItem(RULE_READ_KEY, v);
  } catch { /* ignore */ }
  try { window.dispatchEvent(new CustomEvent("rule-read", { detail: v })); } catch { /* ignore */ }
}
