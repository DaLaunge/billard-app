import { supabase } from "../supabase";

/* Telefonnummer im Profil (442.16, supabase/2026-12-05e_player_phone.sql).
   Eigene Tabelle `player_phones` mit RLS: lesen duerfen der Spieler selbst, Admins und - wenn `public` -
   alle angemeldeten Mitspieler. Bewusst NICHT im Haupt-Select von loadData(): fehlt die Migration, liefern
   diese Funktionen { missing: true } und die App laeuft normal weiter (das Feld blendet sich aus). */

// Gleiche Regel wie in set_my_phone(): optional +, Ziffern, Leerzeichen ( ) / . -, 5–15 Ziffern, max. 24 Zeichen.
export const cleanPhone = (s) => String(s || "").trim().replace(/\s+/g, " ");
export const phoneValid = (s) => {
  const p = cleanPhone(s);
  if (p === "") return true;
  const digits = p.replace(/[^0-9]/g, "").length;
  return p.length <= 24 && /^\+?[0-9][0-9 ()/.-]*[0-9]$/.test(p) && digits >= 5 && digits <= 15;
};
// Fuer tel:-Links nur + und Ziffern
export const telHref = (p) => "tel:" + String(p || "").replace(/[^0-9+]/g, "");

/* Nummer eines Spielers lesen. RLS liefert sie nur, wenn der Aufrufer sie sehen darf.
   -> { missing: true } ohne Migration, sonst { phone, public } (phone null = keine/nicht sichtbar). */
export async function loadPhone(playerId) {
  if (!playerId) return { phone: null, public: false };
  try {
    const { data, error } = await supabase.from("player_phones").select("phone, public").eq("player_id", playerId).maybeSingle();
    if (error) return { missing: true, phone: null, public: false };
    return { phone: data?.phone || null, public: !!data?.public };
  } catch {
    return { missing: true, phone: null, public: false };
  }
}

// Speichern/Loeschen (leer = loeschen). Wirft bei Fehlern, damit der Aufrufer einen Toast zeigen kann.
export async function saveMyPhone(phone, isPublic) {
  const { data, error } = await supabase.rpc("set_my_phone", { p_phone: cleanPhone(phone), p_public: !!isPublic });
  if (error) throw error;
  return data || null;
}
