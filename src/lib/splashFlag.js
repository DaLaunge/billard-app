import { supabase } from "../supabase";

/* Admin-Schalter "Startbild als Story" (452.12, supabase/2026-12-31_splash_switch.sql). Aus oder ohne Migration: keine Story.
   localStorage splashOn merkt sich nur ein "an", damit das Startbild dann ohne Aufblitzen der App sofort dasteht. */
const KEY = "splashOn";
export const splashRemembered = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
const remember = (on) => { try { if (on) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* ignore */ } };

/* { on, missing }; on ist null, wenn die Abfrage nicht durchkam (offline) - dann gilt der gemerkte Stand */
export async function splashFlag() {
  try {
    const { data, error } = await supabase.rpc("splash_story_enabled");
    if (error) {
      const missing = error.code === "PGRST202";
      if (missing) remember(false);
      return { on: missing ? false : null, missing };
    }
    remember(data === true);
    return { on: data === true, missing: false };
  } catch {
    return { on: null, missing: false };
  }
}

export async function setSplashFlag(on) {
  const { error } = await supabase.rpc("admin_set_splash_story", { p_on: !!on });
  if (error) throw error;
  remember(!!on);
}

/* Fuer die Verwaltung: die Story noch einmal zeigen, obwohl sie heute schon lief */
export function replaySplash() {
  try { sessionStorage.removeItem("splashSeen"); localStorage.removeItem("splashDay"); } catch { /* ignore */ }
  window.location.reload();
}
