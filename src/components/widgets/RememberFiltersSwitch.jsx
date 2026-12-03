import { useState } from "react";
import { t } from "../../lib/i18n";
import { getRememberFilters, storeRememberFilters } from "../../lib/uiPrefs";
import InfoButton from "./InfoButton";

/* Schalter "Filter merken" (Einstellungen -> App-Verhalten, 441.1): aus = Statistik-Filter beim Neustart der App wieder
   auf Standard, an = sie bleiben, wie sie zuletzt eingestellt waren. Lebt nur in localStorage (lib/uiPrefs.js). */
export default function RememberFiltersSwitch() {
  const [on, setOn] = useState(getRememberFilters);
  const label = t("Filter merken");
  return (
    <div className="switch-row">
      <label className="settings-switch">
        <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); storeRememberFilters(e.target.checked); }} />
        <span className="settings-switch-track" aria-hidden="true"><span className="settings-switch-knob" /></span>
        <span className="settings-switch-label">{label}</span>
      </label>
      <InfoButton title={label}>
        {t("An: Die Filter der Statistik (Disziplin, Einzel/Doppel, Highscore/Meine Umgebung) bleiben so, wie du sie zuletzt eingestellt hast – auch nach dem Neustart der App. Aus: Beim nächsten Öffnen der App steht wieder alles auf Standard (alle Disziplinen, Einzel und Doppel). Gilt nur auf diesem Gerät.")}
      </InfoButton>
    </div>
  );
}
