/* Saison-Designs (445.5, Nutzer: "Skins, die abhaengig vom Zeitpunkt im Jahr sind ... nur dann, wenn die Zeit wirklich passt,
   mit ein wenig Toleranz, Halloween etwas laenger").

   Ein Saison-Design ist ein Farbthema (players.theme_key = key) plus ein Symbol auf der Kugel, das auch die anderen sehen
   (App.jsx badgeOf: solange das Design laeuft, ersetzt das Symbol den gewaehlten Erfolg auf der Kugel).
   Waehlbar ist es nur im Zeitfenster; danach faellt die App von selbst auf das vorher gewaehlte Design zurueck
   (theme_custom = { back, backCustom }, siehe resolveTheme in themes.js) - es wird nichts in der Datenbank umgeschrieben.
   Die Fenster rechnen in lokaler Zeit (Kalendertag), Ende einschliesslich.

   Neues Saison-Design = Eintrag hier + Schluessel in der Liste von set_theme / players_theme_key_check (Migration)
   + englischer Name in i18n.js; danach node scripts/buildEmojiSprite.mjs fuer das Symbol. */

// Ostersonntag (gregorianisch, Algorithmus von Meeus/Jones/Butcher)
function easterSunday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const md = (y, m, d) => new Date(y, m - 1, d);

// window(y) = [erster Tag, letzter Tag] des Fensters, das im Jahr y BEGINNT
export const SEASONS = [
  { key: "valentine", name: "Valentinstag", emoji: "💘", window: (y) => [md(y, 2, 7), md(y, 2, 21)],
    theme: { felt: "#2A0D18", felt2: "#381422", felt3: "#4A1C2F", line: "#5E2A3E60", accent: "#FF7A9A", accentDeep: "#D6456A", ivory: "#F2EDE0", ivoryDim: "#D3AFBB" } },
  // Ostern wandert: zwei Wochen vor bis zwei Wochen nach Ostersonntag
  { key: "easter", name: "Ostern", emoji: "🐣", window: (y) => { const e = easterSunday(y); return [addDays(e, -14), addDays(e, 14)]; },
    theme: { felt: "#16261A", felt2: "#1E3223", felt3: "#2A412F", line: "#3A563F60", accent: "#FFD966", accentDeep: "#C9A42E", ivory: "#F2EDE0", ivoryDim: "#B7C7AE" } },
  // Halloween bewusst grosszuegig (Nutzer): den ganzen Oktober und bis Mitte November
  { key: "halloween", name: "Halloween", emoji: "🎃", window: (y) => [md(y, 10, 1), md(y, 11, 15)],
    theme: { felt: "#170D22", felt2: "#21142F", felt3: "#301F42", line: "#422C5860", accent: "#FF8C1A", accentDeep: "#C85F00", ivory: "#F2EDE0", ivoryDim: "#BEA9CC" } },
  // Winter vor Weihnachten: Schneemann ab Ende November bis zum Stefanitag
  { key: "snowman", name: "Schneemann", emoji: "⛄", window: (y) => [md(y, 11, 20), md(y, 12, 26)],
    theme: { felt: "#0D1D2D", felt2: "#14283C", felt3: "#1E3750", line: "#2C4A6660", accent: "#BFE6FF", accentDeep: "#6FAEDB", ivory: "#F2EDE0", ivoryDim: "#A9BDD0" } },
  // Silvester: ab dem Stefanitag bis in die zweite Jännerwoche (Fenster ueber den Jahreswechsel)
  { key: "newyear", name: "Silvester", emoji: "🎆", window: (y) => [md(y, 12, 26), md(y + 1, 1, 10)],
    theme: { felt: "#0C0C14", felt2: "#16161F", felt3: "#22222E", line: "#34344460", accent: "#F2C14E", accentDeep: "#B88E2A", ivory: "#F2EDE0", ivoryDim: "#B3AFA3" } },
];
export const SEASON_KEYS = SEASONS.map((s) => s.key);
export const seasonOf = (key) => SEASONS.find((s) => s.key === key) || null;
export const isSeasonKey = (key) => SEASON_KEYS.includes(key);

const dayOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// Das laufende Fenster dieses Designs ([start, end]) oder null
export function currentWindow(key, now = new Date()) {
  const s = seasonOf(key);
  if (!s) return null;
  const today = dayOf(now);
  for (const y of [today.getFullYear(), today.getFullYear() - 1]) {
    const [a, b] = s.window(y);
    if (today >= a && today <= b) return [a, b];
  }
  return null;
}
export const isSeasonActive = (key, now = new Date()) => !!currentWindow(key, now);

// Alle gerade waehlbaren Saison-Designs (mit Ende des Fensters)
export function activeSeasons(now = new Date()) {
  return SEASONS.map((s) => ({ ...s, until: currentWindow(s.key, now)?.[1] })).filter((s) => s.until);
}

// Kugel-Symbol: nur solange das Fenster laeuft. Schluessel fuer BADGE_INFO (App.jsx meldet sie an).
export const seasonBadgeKey = (key) => "season_" + key;
export function registerSeasonBadges(BADGE_INFO) {
  SEASONS.forEach((s) => { BADGE_INFO[seasonBadgeKey(s.key)] = { emoji: s.emoji, name: s.name, description: s.name }; });
}
