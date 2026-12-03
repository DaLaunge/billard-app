/* ============================================================
   HELFER
   ============================================================ */
import { t, getLang } from "./i18n";
import { getShowTimes } from "./uiPrefs";

export const BALL_PALETTE = ["#E8B321", "#2B5DA8", "#C0392B", "#6C4AB0", "#E07B2F", "#2E7D4F", "#8B3A2E", "#B0578D"];
export const hashColor = (name = "") => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return BALL_PALETTE[h % BALL_PALETTE.length];
};
export const initials = (name = "?") => {
  const parts = String(name).trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : String(name).slice(0, 2)).toUpperCase();
};
/* Rating mit EINER Nachkommastelle ("503,4" auf Deutsch, "503.4" auf Englisch) - damit auch kleine Bewegungen sichtbar sind. null/undefined -> "–".
   Gerundet wird hier nicht fuer die Rechnung (die laeuft mit dem vollen Wert), nur fuer die Anzeige. */
const RATING_FMT = {};
export const fmtRating = (n) => {
  if (n == null || n === "" || Number.isNaN(Number(n))) return "–";
  const loc = getLang() === "en" ? "en-US" : "de-AT";
  const f = (RATING_FMT[loc] ||= new Intl.NumberFormat(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false }));
  return f.format(Number(n));
};
/* Zeilen der View rangliste: rating_dec (eine Nachkommastelle) ersetzt rating (ganze Zahl), sobald die Migration 2026-10-19g da ist. */
export const withRatingDecimals = (rows) => (rows || []).map((r) => (r.rating_dec != null ? { ...r, rating: Number(r.rating_dec) } : r));
export const winProb = (ra, rb) => 1 / (1 + Math.pow(2, (rb - ra) / 100));
export const fmtDate = (d) => {
  if (!d) return "-";
  const x = new Date(d);
  return `${String(x.getDate()).padStart(2, "0")}.${String(x.getMonth() + 1).padStart(2, "0")}.${x.getFullYear()}`;
};
export const fmtDateTime = (d) => {
  if (!d) return "-";
  const x = new Date(d);
  const hh = String(x.getHours()).padStart(2, "0");
  const mm = String(x.getMinutes()).padStart(2, "0");
  return `${fmtDate(x)} ${hh}:${mm}`;
};
// Datum + Uhrzeit fuer LISTEN: die Uhrzeit nur, wenn das Geraet sie eingeschaltet hat (uiPrefs getShowTimes).
export const fmtListDateTime = (d) => (getShowTimes() ? fmtDateTime(d) : fmtDate(d));
export const fmtTime = (ms) => {
  if (typeof ms !== "number") return "-";
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
// Dauer in ms als lesbaren Text ("1 Std 12 Min", "8 Min 34 Sek", "42 Sek").
export const fmtDuration = (ms) => {
  if (typeof ms !== "number" || !isFinite(ms) || ms < 0) return "–";
  const totalSec = Math.round(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return t("{h} Std {m} Min", { h, m });
  if (m > 0) return t("{m} Min {s} Sek", { m, s });
  return t("{s} Sek", { s });
};
export const fmtAgo = (d) => {
  if (!d) return t("nie");
  const days = Math.floor((Date.now() - new Date(d)) / 86400000);
  if (days <= 0) return t("heute");
  if (days === 1) return t("gestern");
  if (days === 2) return t("vorgestern");
  return t("vor {n} Tagen", { n: days });
};
// Ein einziger Hinweis-Status pro Spieler (widgets/DecayBadge.jsx). Seit 440.3 (Abstimmung der Spieler 2026-12-03)
// gibt es keinen Punkteverfall mehr und "vorlaeufig" (unter 10 Spielen) wird nicht mehr gekennzeichnet - jedes Rating
// zaehlt ab dem ersten Spiel voll (supabase/2026-12-04b_no_decay.sql). Uebrig bleiben die beiden Abwesenheits-Hinweise:
// "inactive" = seit 180 Tagen kein Match, "dormant" = seit 60 Tagen (Spalte "ruhend": steht nicht in der Rating-Rangliste,
// das Rating selbst aendert sich dadurch nicht).
export const playerBadgeStatus = ({ aktiv, ruhend } = {}) => {
  if (aktiv === false) return "inactive";
  if (ruhend === true) return "dormant";
  return null;
};
export const isDoubles = (m) => !!m.player1b_id;
// Wie mSide, aber als Namens-Array statt fertigem String - fuer Stellen, an
// denen jeder Name einzeln anklickbar sein soll (z. B. Letzte Matches).
export const sideNames = (m, s) => {
  const a = s === 1 ? m.p1?.nickname : m.p2?.nickname;
  const b = s === 1 ? m.p1b?.nickname : m.p2b?.nickname;
  return [a, b].filter(Boolean);
};
export const mSide = (m, s) => {
  const a = s === 1 ? m.p1?.nickname : m.p2?.nickname;
  const b = s === 1 ? m.p1b?.nickname : m.p2b?.nickname;
  return b ? `${a} & ${b}` : (a || "?");
};
export const timeAgo = (d) => {
  const m = Math.round((Date.now() - new Date(d)) / 60000);
  if (m < 1) return t("gerade eben");
  if (m < 60) return t("vor {n} Min", { n: m });
  return t("vor {n} Std", { n: Math.round(m / 60) });
};
export const timeLeft = (d) => {
  const m = Math.max(0, Math.round((new Date(d) - Date.now()) / 60000));
  if (m < 60) return t("noch {n} Min", { n: m });
  const h = Math.round(m / 60);
  if (h < 48) return t("noch ca. {n} Std", { n: h });
  return t("noch ca. {n} Tage", { n: Math.round(h / 24) });
};

/* Wahrgenommene Helligkeit einer Hex-Farbe (0 = dunkel, 1 = hell).
   Nach WCAG-Luminanz-Näherung. */
export function luminance(hex) {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex)) return 0.5;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/* Textfarbe fuer eine Ballfarbe auf dem (immer dunklen, siehe lib/themes.js)
   App-Hintergrund: dunkle Ballfarben (z.B. #8B3A2E) sind als Text kaum zu
   lesen. Statt wie Ball.jsx auf eine neutrale Farbe zu wechseln (dort geht
   das, weil die Kugel selbst schon die Farbe zeigt), wird Richtung Weiss
   aufgehellt - der Farbton bleibt dadurch erkennbar derselbe wie die
   zugehoerige Linie im Graphen (siehe DevChart.jsx, die Linie selbst bleibt
   unveraendert und bekommt dort stattdessen einen hellen Hof), nur heller
   und damit lesbar. Helle Farben bleiben unveraendert. */
export function readableColor(hex) {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex) || luminance(hex) >= 0.45) return hex;
  const mix = 0.55;
  const lighten = (channel) => Math.round(channel + (255 - channel) * mix);
  const r = lighten(parseInt(hex.slice(1, 3), 16));
  const g = lighten(parseInt(hex.slice(3, 5), 16));
  const b = lighten(parseInt(hex.slice(5, 7), 16));
  const toHex = (n) => n.toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
