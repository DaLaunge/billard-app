import { useSyncExternalStore } from "react";
import { supabase, DB_REF } from "../supabase";
import { fetchAllRows } from "./data";

/* Jackpot (supabase/2026-12-05b_fleisstopf.sql, seit 2026-12-05d EIN Topf fuer alle): Punkte aus dem Verfall gehen am Monatsersten an die,
   die im Monat fleissig gespielt haben. Die Datenbank rechnet alles (rebuild_elo() schreibt
   activity_bonus und activity_bonus_pool), hier wird nur gelesen:

   - loadBonusPot(): laufender und letzter Monat (Topf je Wertung + wer wie viel bekommt) fuer die Statistik-Karte.
     Klein (zwei Monate), mit 60-s-Speicher gegen Mehrfach-Anfragen.
   - Ledger: alle ausgezahlten Boni der Wertungen, die ratingHistory.js nachrechnet (Gesamt, Doppel, Einzel-
     Disziplinen). Ohne sie stimmten "vorher/nachher" im Match-Protokoll nach einer Auszahlung nicht mehr.
     Lokal gespeichert (Egress-Limit): ein abgeschlossener Monat aendert sich praktisch nie, also nur neue Monate
     nachladen, alle 7 Tage einmal komplett.
   Fehlen die Tabellen (Migration nicht eingespielt), kommt einfach nichts. */

export const BONUS_CAP = 5;       // wie BCAP in der Migration
export const BONUS_MIN = 3;       // wie BMIN
export const BONUS_PER_OPP = 3;   // wie PEROPP
export const BONUS_WEIGHT_CAP = 20;

const TZ = "Europe/Vienna";
const ymFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" });

// "YYYY-MM-01" des Wiener Monats, in dem der Zeitpunkt liegt (offset = Monate dazu)
export function monthOf(ms = Date.now(), offset = 0) {
  const [y, m] = ymFmt.format(new Date(ms)).split("-").map(Number);
  const k = y * 12 + (m - 1) + offset;
  return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}-01`;
}
// Zeitpunkt (ms) des Monatsersten 0:00 Wiener Zeit. Der 1. April bis 1. Oktober liegt in der Sommerzeit.
export function monthStartMs(monthStr, offset = 0) {
  const [y, m] = monthStr.split("-").map(Number);
  const k = y * 12 + (m - 1) + offset;
  const yy = Math.floor(k / 12), mm = k % 12;
  return Date.UTC(yy, mm, 1) - (mm >= 3 && mm <= 9 ? 2 : 1) * 3600000;
}

// ---------- Topf (Statistik-Karte) ----------
let potLast = null, potInflight = null;
export function loadBonusPot({ maxAgeMs = 60000 } = {}) {
  if (maxAgeMs > 0 && potLast && Date.now() - potLast.at < maxAgeMs) return Promise.resolve(potLast.data);
  if (potInflight) return potInflight;
  const from = monthOf(Date.now(), -1);
  potInflight = (async () => {
    const [pools, rows] = await Promise.all([
      supabase.from("activity_bonus_pool").select("month, discipline, pool, paid, final, computed_at").gte("month", from),
      supabase.from("activity_bonus").select("month, discipline, player_id, weight, amount, final").gte("month", from),
    ]);
    if (pools.error || rows.error) return null;
    const data = { pools: pools.data || [], rows: rows.data || [] };
    potLast = { at: Date.now(), data };
    return data;
  })().finally(() => { potInflight = null; });
  return potInflight;
}

// ---------- Ledger (fuer ratingHistory.js) ----------
const LEDGER_VERSION = 2;   // 2: ein Jackpot fuer alle, Anteile je Wertung neu (2026-12-05d)
const LEDGER_KEY = `activityBonus:${DB_REF}`;
const FULL_DAYS = 7;
let ledger = [];          // [{ month, discipline, player_id, amount }] nach Monat sortiert
let ledgerVersion = 0;
const listeners = new Set();
const emit = () => { ledgerVersion++; listeners.forEach((f) => f()); };

const readCache = () => {
  try { const c = JSON.parse(localStorage.getItem(LEDGER_KEY) || "null"); return c && c.v === LEDGER_VERSION ? c : null; } catch { return null; }
};
const writeCache = (c) => { try { localStorage.setItem(LEDGER_KEY, JSON.stringify(c)); } catch { /* Speicher voll */ } };
const setLedger = (rows) => {
  ledger = rows.map(([month, discipline, player_id, amount]) => ({ month, discipline, player_id, amount }))
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
  emit();
};

// Nur die Wertungen, die ratingHistory.js nachrechnet: Gesamt, Doppel und die Einzel-Disziplinen
const clientSlot = (d) => d === "Gesamt" || d === "Doppel" || (d !== "Einzel" && !d.includes(":"));

let ledgerInflight = null;
export function loadBonusLedger() {
  if (ledgerInflight) return ledgerInflight;
  ledgerInflight = (async () => {
    const cache = readCache();
    if (cache && !ledger.length) setLedger(cache.rows);
    const lastClosed = monthOf(Date.now(), -1);
    const newest = cache?.rows?.length ? cache.rows[cache.rows.length - 1][0] : null;
    const full = !cache || Date.now() - (cache.fullAt || 0) > FULL_DAYS * 86400000;
    // Den letzten abgeschlossenen Monat schon da, oder vor kurzem nachgesehen (ein Monat ohne Auszahlung hat keine
    // Zeilen; ausgezahlt wird erst in der Nacht auf den Ersten) -> nichts laden
    if (!full && ((newest && newest >= lastClosed) || Date.now() - (cache.checkedAt || 0) < 6 * 3600000)) return;
    const { data, error } = await fetchAllRows((from, to) => {
      let q = supabase.from("activity_bonus").select("month, discipline, player_id, amount")
        .eq("final", true).order("month").order("discipline").order("player_id");
      if (!full && newest) q = q.gt("month", newest);
      return q.range(from, to);
    });
    if (error) return;
    const fresh = (data || []).filter((r) => clientSlot(r.discipline)).map((r) => [r.month, r.discipline, r.player_id, Number(r.amount)]);
    const rows = full ? fresh : [...(cache?.rows || []), ...fresh];
    writeCache({ v: LEDGER_VERSION, rows, fullAt: full ? Date.now() : cache.fullAt, checkedAt: Date.now() });
    setLedger(rows);
  })().catch(() => {}).finally(() => { ledgerInflight = null; });
  return ledgerInflight;
}

export const getBonusLedger = () => ledger;
// Fuer useMemo-Abhaengigkeiten: aendert sich, sobald der Ledger (neu) geladen ist
export function useBonusLedgerVersion() {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => ledgerVersion);
}
