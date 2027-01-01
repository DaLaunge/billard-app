import { t } from "../../lib/i18n";
import useStatPrefs from "../../lib/useStatPrefs";
import InfoButton from "./InfoButton";

/* Einstellungen -> App-Verhalten: dieselben Schalter wie die Symbole bei der Rangliste (lib/useStatPrefs.js). */
export default function StatMotionSwitches() {
  const [prefs, set] = useStatPrefs();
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
      {row("flip", t("Rangliste wechselt von selbst (Rating / 30 Tage)"),
        t("Die Rating-Rangliste schaltet alle paar Sekunden zwischen Rating und 30 Tagen um. Ausgeschaltet bleibt sie stehen. Gilt nur auf diesem Gerät."))}
      {row("podium", t("Stockerlplätze in den Statistiken anzeigen"),
        t("Zeigt die ersten drei der Ranglisten auf einem Siegerpodest. Ausgeschaltet stehen sie als normale Zeilen in der Liste. Gilt nur auf diesem Gerät."))}
      {row("anim", t("Figuren auf dem Podest bewegen"),
        t("Die Figuren auf dem Siegerpodest tanzen und jubeln. Ausgeschaltet stehen sie still. Gilt nur auf diesem Gerät."), !prefs.podium)}
    </>
  );
}
