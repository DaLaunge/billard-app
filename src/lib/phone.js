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
   -> { missing: true } ohne Migration, sonst { phone, public, messengers } (phone null = keine/nicht sichtbar).
   Fehlt nur die Messenger-Spalte (2026-12-06_messenger_buttons.sql), wird ohne sie gelesen. */
export async function loadPhone(playerId) {
  if (!playerId) return { phone: null, public: false, messengers: [] };
  try {
    let { data, error } = await supabase.from("player_phones").select("phone, public, messengers").eq("player_id", playerId).maybeSingle();
    if (error) ({ data, error } = await supabase.from("player_phones").select("phone, public").eq("player_id", playerId).maybeSingle());
    if (error) return { missing: true, phone: null, public: false, messengers: [] };
    return { phone: data?.phone || null, public: !!data?.public, messengers: Array.isArray(data?.messengers) ? data.messengers : [] };
  } catch {
    return { missing: true, phone: null, public: false, messengers: [] };
  }
}

// Speichern/Loeschen (leer = loeschen). Wirft bei Fehlern, damit der Aufrufer einen Toast zeigen kann.
export async function saveMyPhone(phone, isPublic) {
  const { data, error } = await supabase.rpc("set_my_phone", { p_phone: cleanPhone(phone), p_public: !!isPublic });
  if (error) throw error;
  return data || null;
}

/* Messenger-Knoepfe (443.1, supabase/2026-12-06_messenger_buttons.sql). Der Admin schaltet die Funktion frei
   (app_settings.messenger_buttons); solange sie aus ist oder die Migration fehlt, liefert messengerFlag() false
   und kein Spieler sieht Auswahl oder Knoepfe. Kurzer Speicher (60 s), damit ein Profilwechsel nicht jedes Mal fragt. */
export const MESSENGERS = ["whatsapp", "signal", "telegram"];
export const MESSENGER_NAME = { whatsapp: "WhatsApp", signal: "Signal", telegram: "Telegram" };

let flagMemo = null;
export async function messengerFlag(force = false) {
  if (!force && flagMemo && Date.now() - flagMemo.at < 60000) return flagMemo.on;
  try {
    const { data, error } = await supabase.rpc("messenger_buttons_enabled");
    const on = !error && data === true;
    flagMemo = { on, at: Date.now(), missing: !!error };
    return on;
  } catch {
    return false;
  }
}
export const messengerFlagMissing = () => !!flagMemo?.missing;

export async function setMessengerFlag(on) {
  const { error } = await supabase.rpc("admin_set_messenger_buttons", { p_on: !!on });
  if (error) throw error;
  flagMemo = { on: !!on, at: Date.now(), missing: false };
  return !!on;
}

export async function saveMyMessengers(list) {
  const { data, error } = await supabase.rpc("set_my_messengers", { p_messengers: list });
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

/* Internationale Ziffern fuer die Messenger-Links: "+43 660 …" und "0043 660 …" -> 43660…, eine Nummer mit fuehrender 0
   ohne Laendervorwahl gilt als oesterreichisch ("0660 …" -> 43660…). null, wenn sich nichts Sinnvolles ergibt. */
export function intlDigits(p) {
  const s = String(p || "").trim();
  let d = s.replace(/[^0-9]/g, "");
  if (!d) return null;
  if (s.startsWith("+")) { /* schon international */ }
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "43" + d.slice(1);
  return d.length >= 8 && d.length <= 15 ? d : null;
}

// Link je Dienst; WhatsApp bekommt einen vorausgefuellten Text (Signal/Telegram koennen das ueber die Nummer nicht)
export function messengerHref(kind, phone, text = "") {
  const d = intlDigits(phone);
  if (!d) return null;
  if (kind === "whatsapp") return "https://wa.me/" + d + (text ? "?text=" + encodeURIComponent(text) : "");
  if (kind === "signal") return "https://signal.me/#p/+" + d;
  if (kind === "telegram") return "https://t.me/+" + d;
  return null;
}
