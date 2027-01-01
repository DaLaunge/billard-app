import { useState } from "react";
import { t } from "../../lib/i18n";
import { getRatingView, storeRatingView } from "../../lib/uiPrefs";
import useStatPrefs from "../../lib/useStatPrefs";
import InfoButton from "./InfoButton";

/* Einstellungen -> App-Verhalten: dieselben Schalter wie die Symbole bei der Rangliste (lib/useStatPrefs.js). */
export default function StatMotionSwitches() {
  const [prefs, set] = useStatPrefs();
  const [view, setView] = useState(() => getRatingView() || "rating");
  const row = (key, label, info, disabled) => (
    <div className="switch-row">
      <label className="settings-switch">
        <input type="checkbox" checked={prefs[key]} disabled={disabled} onChange={(e) => set(key, e.target.checked)} />
        <span className="settings-switch-track" aria-hidden="true"><span className="settings-switch-knob" /></span>
        <span className="settings-switch-label">{label}</span>
      </label>
      <InfoButton title={label}>{info}</InfoButton>
    </div>
  );
  return (
    <>
      {row("flip", t("Rangliste schaltet von selbst durch"),
        t("Die Rangliste zeigt wie eine Story nacheinander Rating, 30 Tage, Siege, Quote, Serie und Tempo. Ausgeschaltet bleibt sie stehen. Gilt nur auf diesem Gerät."))}
      {!prefs.flip && (
        <label className="stat-sort">
          <span>{t("Rangliste zeigt")}</span>
          <select value={view} onChange={(e) => { setView(e.target.value); storeRatingView(e.target.value); }}>
            <option value="rating">{t("Rating")}</option>
            <option value="gain">{t("30 Tage")}</option>
            <option value="siege">{t("Siege")}</option>
            <option value="quote">{t("Quote")}</option>
            <option value="streak">{t("Serie")}</option>
            <option value="tempo">{t("Tempo")}</option>
          </select>
        </label>
      )}
      {row("podium", t("Stockerlplätze in den Statistiken anzeigen"),
        t("Zeigt die ersten drei der Ranglisten auf einem Siegerpodest. Ausgeschaltet stehen sie als normale Zeilen in der Liste. Gilt nur auf diesem Gerät."))}
      {row("anim", t("Figuren auf dem Podest bewegen"),
        t("Die Figuren auf dem Siegerpodest tanzen und jubeln. Ausgeschaltet stehen sie still. Gilt nur auf diesem Gerät."), !prefs.podium)}
    </>
  );
}
