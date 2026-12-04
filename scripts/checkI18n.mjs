// Sprachpruefung (Deutsch = Schluessel, Englisch in src/lib/i18n.js).
// Aufruf: node scripts/checkI18n.mjs            -> ganze App
//         node scripts/checkI18n.mjs datei ...  -> nur diese Dateien (fehlende Uebersetzungen)
// Prueft: (1) jedes t("…")-Literal hat einen englischen Eintrag, (2) doppelte Schluessel in i18n.js
// (im Objektliteral gewinnt der LETZTE, der erste ist dann still wirkungslos), (3) {platzhalter} in
// Schluessel und Wert gleich, (4) englische Werte ohne deutsche Reste (Umlaute/ß) und nicht leer.
// Uebersetzungen, die andere Module per addTranslations() anmelden (Erfolge, Regelkunde), werden mitgeladen.
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SRC = path.join(ROOT, "src");
const i18nPath = path.join(SRC, "lib", "i18n.js");
const i18nSrc = fs.readFileSync(i18nPath, "utf8");

// --- Schluessel aus i18n.js laden (Kopie mit Export) ---
const tmp = path.join(path.dirname(i18nPath), `.i18n-check-${process.pid}.mjs`);
fs.writeFileSync(tmp, i18nSrc.replace(/localStorage\./g, "globalThis.__ls?.") + "\nexport { TRANSLATIONS };\n");
let EN;
try { EN = { ...(await import(pathToFileURL(tmp).href)).TRANSLATIONS.en }; } finally { fs.unlinkSync(tmp); }

// Weitere Anmeldungen: addTranslations("en", {...}) aus Modulen mit statischem Objekt (Erfolge, Disziplin-Erfolge)
for (const f of walk(SRC)) {
  if (f === i18nPath) continue;
  const s = fs.readFileSync(f, "utf8");
  if (!s.includes("addTranslations")) continue;
  // Regelkunde-Faelle: export const en = {...}
  if (/rules[\\/]cases[\\/]/.test(f)) {
    const m = s.match(/export const en\s*=\s*(\{[\s\S]*?\n\});/);
    if (m) try { Object.assign(EN, Function(`return (${m[1]})`)()); } catch { /* dynamisch */ }
  }
}
const dynamicKeys = new Set();
try {
  // Erfolge je Disziplin: Texte entstehen aus der Datenquelle
  const mod = await import(pathToFileURL(path.join(SRC, "lib", "disciplineBadgesI18n.js")).href).catch(() => null);
  if (mod?.DISCIPLINE_BADGE_EN) Object.assign(EN, mod.DISCIPLINE_BADGE_EN);
} catch { /* egal */ }

// --- t("…")-Literale einsammeln ---
const only = process.argv.slice(2).map((a) => path.resolve(ROOT, a));
const files = only.length ? only : walk(SRC).filter((f) => /\.(jsx?|mjs)$/.test(f) && !/[\\/]emoji[\\/]/.test(f));
const RX = /\bt\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1\s*[,)]/g;
const missing = new Map();
let literals = 0;
for (const f of files) {
  const s = fs.readFileSync(f, "utf8");
  for (const m of s.matchAll(RX)) {
    if (m[1] === "`" && m[2].includes("${")) continue;   // zusammengesetzt, nicht pruefbar
    const key = m[2].replace(/\\(["'`\\])/g, "$1").replace(/\\n/g, "\n");
    literals++;
    if (!(key in EN)) {
      const line = s.slice(0, m.index).split("\n").length;
      if (!missing.has(key)) missing.set(key, []);
      missing.get(key).push(`${path.relative(ROOT, f)}:${line}`);
    }
  }
}

// --- doppelte Schluessel im Quelltext von i18n.js ---
const seen = new Map(), dups = [];
const enBlock = i18nSrc.slice(i18nSrc.indexOf("en: {"));
for (const m of enBlock.matchAll(/^\s{4}"((?:\\.|[^"\\])*)":/gm)) {
  const k = m[1];
  if (seen.has(k)) dups.push(k); else seen.set(k, 1);
}

// --- Platzhalter und deutsche Reste ---
const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(",");
const badPh = [], german = [], empty = [];
for (const [k, v] of Object.entries(EN)) {
  if (typeof v !== "string") continue;
  if (!v.trim()) empty.push(k);
  if (ph(k.split("§")[0]) !== ph(v)) badPh.push(`${k}  ->  ${v}`);
  if (/[äöüÄÖÜß]/.test(v)) german.push(`${k}  ->  ${v}`);
}

const out = (title, list, fmt = (x) => x) => {
  if (!list.length) return;
  console.log(`\n${title} (${list.length}):`);
  for (const x of list.slice(0, 200)) console.log("  " + fmt(x));
};
out("FEHLT auf Englisch", [...missing], ([k, where]) => `${JSON.stringify(k)}  @ ${where.join(", ")}`);
if (!only.length) {
  out("Doppelter Schluessel (der erste ist wirkungslos)", dups);
  out("Platzhalter verschieden", badPh);
  out("Englischer Wert mit Umlaut/ß", german);
  out("Englischer Wert leer", empty);
}
const problems = missing.size + (only.length ? 0 : dups.length + badPh.length + empty.length);
console.log(`\n${literals} t()-Literale in ${files.length} Dateien, ${Object.keys(EN).length} englische Eintraege. ` +
  (problems ? `${problems} Problem(e).` : "Alles uebersetzt."));
process.exit(problems ? 1 : 0);

function walk(dir) {
  const r = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) r.push(...walk(p)); else r.push(p);
  }
  return r;
}
