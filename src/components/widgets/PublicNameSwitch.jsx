import { useEffect, useState } from "react";
import { supabase } from "../../supabase";
import { t } from "../../lib/i18n";
import InfoButton from "./InfoButton";

/* Zustimmung zur oeffentlichen Rangliste (Einstellungen -> Profil). Liest die Spalte selbst, damit eine fehlende
   Migration nur diesen Schalter ausblendet und nicht das Laden der App bricht. */
export default function PublicNameSwitch({ playerId, toast }) {
  const [on, setOn] = useState(null);
  useEffect(() => {
    let alive = true;
    supabase.from("players").select("public_name").eq("id", playerId).single()
      .then(({ data, error }) => { if (alive && !error) setOn(!!data?.public_name); });
    return () => { alive = false; };
  }, [playerId]);
  if (on === null) return null;
  const label = t("Meinen Namen öffentlich zeigen");
  const change = async (next) => {
    setOn(next);
    const { error } = await supabase.rpc("set_public_name", { p_on: next });
    if (error) { setOn(!next); toast?.(error.message); }
  };
  return (
    <div className="switch-row">
      <label className="settings-switch">
        <input type="checkbox" checked={on} onChange={(e) => change(e.target.checked)} />
        <span className="settings-switch-track" aria-hidden="true"><span className="settings-switch-knob" /></span>
        <span className="settings-switch-label">{label}</span>
      </label>
      <InfoButton title={label}>
        {t("Die Top 10 und die Ersten im Startbild sind auch ohne Konto sichtbar. Ausgeschaltet steht dort nur der Anfang deines Namens (z. B. „St…“), eingeschaltet dein ganzer Spitzname.")}
      </InfoButton>
    </div>
  );
}
