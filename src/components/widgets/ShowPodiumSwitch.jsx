import { useState } from "react";
import { t } from "../../lib/i18n";
import { getShowPodium, storeShowPodium } from "../../lib/uiPrefs";
import InfoButton from "./InfoButton";

/* Schalter "Stockerlplaetze anzeigen" (Einstellungen -> App-Verhalten). Haelt seinen Zustand selbst, weil er nur in
   localStorage lebt (lib/uiPrefs.js); die Ranglisten lesen ihn beim Rendern. */
export default function ShowPodiumSwitch() {
  const [on, setOn] = useState(getShowPodium);
  const label = t("Stockerlplätze in den Statistiken anzeigen");
  return (
    <div className="switch-row">
      <label className="settings-switch">
        <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); storeShowPodium(e.target.checked); }} />
        <span className="settings-switch-track" aria-hidden="true"><span className="settings-switch-knob" /></span>
        <span className="settings-switch-label">{label}</span>
      </label>
      <InfoButton title={label}>
        {t("Zeigt die ersten drei der Ranglisten auf einem Siegerpodest. Ausgeschaltet stehen sie als normale Zeilen in der Liste. Gilt nur auf diesem Gerät.")}
      </InfoButton>
    </div>
  );
}
