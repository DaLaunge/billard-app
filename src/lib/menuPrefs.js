import { isNewLayout } from "./uiLayout";
import { FEATURES, FEATURE_BY_ID } from "./features";
/* Menue-Einstellungen dieses Geraets: Reihenfolge der Menuepunkte im Hamburger-Menue und welche davon
   in der Leiste unten angeheftet sind (immer genau MAX_PINNED, links und rechts vom runden "+").
   Wie die uebrigen Geraete-Einstellungen (lib/uiPrefs.js) nur lokal gespeichert. */
export const MENU_IDS = FEATURES.map((f) => f.id);
export const DEFAULT_PINNED = ["stats", "turnier", "live", "profil"];
export const MAX_PINNED = 4;
const KEY = "menuPrefs";

export function sanitizeMenuPrefs(raw) {
  const order = Array.isArray(raw?.order) ? raw.order.filter((id) => MENU_IDS.includes(id)) : [];
  MENU_IDS.forEach((id) => { if (!order.includes(id)) order.push(id); });
  let pinned = Array.isArray(raw?.pinned) ? raw.pinned.filter((id, i, a) => MENU_IDS.includes(id) && a.indexOf(id) === i) : DEFAULT_PINNED;
  pinned = pinned.slice(0, MAX_PINNED);
  // Die Leiste hat immer genau MAX_PINNED Plaetze: fehlende werden mit den Standard-Punkten, dann der Reihe nach aufgefuellt.
  [...DEFAULT_PINNED, ...order].forEach((id) => { if (pinned.length < MAX_PINNED && !pinned.includes(id)) pinned.push(id); });
  // Das Menue ist EINE Liste (Nutzer-Wunsch 2026-10-21): die obersten MAX_PINNED Punkte sind die Leiste unten. Gespeicherte Staende mit
  // anderer Anheft-Auswahl werden hier einmalig so umsortiert, dass die angehefteten oben stehen.
  const uniq = [...new Set(order)];
  const top = uniq.filter((id) => pinned.includes(id));
  const nextOrder = [...top, ...uniq.filter((id) => !top.includes(id))];
  // Anordnung der Kacheln auf der Menueseite (452.23), unabhaengig von der Leiste; neue Funktionen kommen hinten dazu
  const grid = [...new Set([...(Array.isArray(raw?.grid) ? raw.grid.filter((id) => MENU_IDS.includes(id)) : []), ...MENU_IDS])];
  return { order: nextOrder, pinned: nextOrder.slice(0, MAX_PINNED), grid };
}

export function loadMenuPrefs() {
  try { return sanitizeMenuPrefs(JSON.parse(localStorage.getItem(KEY) || "null")); } catch { return sanitizeMenuPrefs(null); }
}

export function storeMenuPrefs(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

/* Welche Menuepunkte eine Seite sind, die man als Startseite waehlen kann (Wert von players.start_tab = Seiten-Schluessel in App.jsx). */
export const START_TAB_OF = Object.fromEntries(FEATURES.filter((f) => f.start).map((f) => [f.id, f.start]));
export const START_TABS = Object.values(START_TAB_OF);
/* Die angehefteten Punkte in der Reihenfolge der Leiste (wie in App.jsx pinnedEntries). */
export const pinnedOrder = (prefs) => prefs.order.filter((id) => prefs.pinned.includes(id));
// Im neuen Layout (lib/uiLayout.js) ist "Meine Zahlen" ein Kapitel von "Ich" und kein Menuepunkt ("Meine Erfolge" ist seit 452.37 beides); es bleibt in der
// gespeicherten Reihenfolge, damit das alte Layout es unveraendert wiederfindet.
export const hiddenInLayout = (id) => isNewLayout() && !!FEATURE_BY_ID[id]?.chapter;
// Die Punkte der Leiste unten (Startseiten-Grafik): die obersten MAX_PINNED sichtbaren, (Grafik der Startseiten-Wahl)
export const barOrder = (prefs) => prefs.order.filter((id) => !hiddenInLayout(id)).slice(0, MAX_PINNED);
