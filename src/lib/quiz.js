import { RULE_CASES, setsOf } from "./rules/index.js";
import { RULE_DISCS, HEYBALL } from "./rules/meta.js";

/* Regel-Quiz (446.x, Nutzer: "eine neue Rubrik Quiz, die die Regeln im Regelwerk aufgreift; der Spieler waehlt die
   Disziplinen"). Die Fragen kommen ausschliesslich aus dem Regelkatalog (rules/cases): jede Variante eines Falls ist
   eine Spielsituation mit eindeutigem Urteil. Die Frage zeigt die Animation OHNE Urteil (RuleScene quiz), die Antworten
   sind die moeglichen Urteile des Satzes - "Kein Foul"/"Foul" oder die eigenen Urteile des Falls (verdictLabel,
   z. B. "Versenkt"/"Nicht versenkt"). Ein neuer Regelfall ist damit automatisch auch eine Quizfrage. */

export const QUIZ_DISCS = RULE_DISCS;
export const QUIZ_COUNTS = [5, 10, 20];
export const OK_LABEL = "Kein Foul";
export const FOUL_LABEL = "Foul";

const answerOf = (v) => v.verdictLabel || (v.verdict === "foul" ? FOUL_LABEL : OK_LABEL);
const shuffle = (a) => {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
};

/* Alle moeglichen Fragen fuer die gewaehlten Disziplinen. Ein Fall mit mehreren Saetzen (gleiche Varianten, anderes
   Etikett je Disziplin) liefert je Satz einen Eintrag; pick() nimmt davon hoechstens einen je Variante. */
export function buildPool(discs, { onlyReleased = true } = {}) {
  const pool = [];
  for (const c of RULE_CASES) {
    if (onlyReleased && !c.released) continue;
    for (const set of setsOf(c)) {
      const ds = set.discs.filter((d) => discs.includes(d));
      if (!ds.length) continue;
      const labels = [...new Set(set.variants.map(answerOf))];
      // Nur ein moegliches Urteil im Satz: als Foul-Frage nur, wenn der Fall keine eigenen Urteile hat (sonst waere die Frage leer)
      let options = labels.length >= 2 ? labels : set.variants.every((v) => !v.verdictLabel) ? [OK_LABEL, FOUL_LABEL] : null;
      if (!options) continue;
      // set.wrong: zusaetzliche falsche Antworten, wo die Urteile des Satzes allein zu wenig Auswahl geben
      if (set.wrong) options = [...options, ...set.wrong];
      const foulPair = options.every((o) => o === OK_LABEL || o === FOUL_LABEL);
      for (const v of set.variants) {
        const answer = answerOf(v);
        let opts = options;
        if (opts.length > 4) opts = [answer, ...shuffle(opts.filter((o) => o !== answer)).slice(0, 3)];
        pool.push({
          key: `${c.id}|${set.discs.join(",")}|${v.label}`,
          caseId: c.id, variant: v.label, c, set, v, discs: ds, answer,
          options: foulPair ? [OK_LABEL, FOUL_LABEL] : shuffle(opts),
          heyball: ds.length === 1 && ds[0] === HEYBALL,
        });
      }
    }
  }
  return pool;
}

/* Wie viele verschiedene Situationen es gibt (fuer "n Fragen verfuegbar"). */
export const poolSize = (pool) => new Set(pool.map((q) => q.caseId + "|" + q.variant)).size;

/* n Fragen ziehen: zuerst aus moeglichst vielen VERSCHIEDENEN Faellen (je Fall eine zufaellige Variante), erst danach
   die zweite Variante eines Falls. Gleiche Varianten aus mehreren Saetzen zaehlen nur einmal. */
export function pick(pool, n) {
  const byCase = new Map();
  for (const q of shuffle(pool)) {
    const m = byCase.get(q.caseId) || new Map();
    if (!m.has(q.variant)) m.set(q.variant, q);
    byCase.set(q.caseId, m);
  }
  const rounds = shuffle([...byCase.values()].map((m) => shuffle([...m.values()])));
  const out = [];
  for (let r = 0; out.length < n; r++) {
    let any = false;
    for (const list of rounds) {
      if (list[r]) { out.push(list[r]); any = true; if (out.length >= n) break; }
    }
    if (!any) break;
  }
  return out;
}

/* Bestwerte je Geraet: Schluessel = gewaehlte Disziplinen + Fragenzahl. */
const BEST_KEY = "quizBest";
export const bestKey = (discs, n) => [...discs].sort().join(",") + "|" + n;
export function getBest(key) {
  try { return JSON.parse(localStorage.getItem(BEST_KEY) || "{}")[key] || null; } catch { return null; }
}
export function saveBest(key, right, of) {
  try {
    const all = JSON.parse(localStorage.getItem(BEST_KEY) || "{}");
    const old = all[key];
    if (old && old.right >= right) return false;
    all[key] = { right, of, at: Date.now() };
    localStorage.setItem(BEST_KEY, JSON.stringify(all));
    return true;
  } catch { return false; }
}
