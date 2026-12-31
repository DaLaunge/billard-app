import { supabase } from "../supabase";

/* Erfolge mit Datum fuer die Seite "Aktuell" (supabase/2026-12-31b_badge_awards.sql), nur die letzten 60 Tage, 60 s gemerkt.
   Ohne Migration: leere Liste, die Seite zeigt dann keine Erfolge. */
let memo = { at: 0, rows: [] };
export async function loadBadgeAwards() {
  if (Date.now() - memo.at < 60000) return memo.rows;
  const { data, error } = await supabase.from("badge_awards").select("player_id, badge_key, awarded_at")
    .gte("awarded_at", new Date(Date.now() - 60 * 86400000).toISOString()).order("awarded_at", { ascending: false }).limit(500);
  if (error) return [];
  memo = { at: Date.now(), rows: data || [] };
  return memo.rows;
}
