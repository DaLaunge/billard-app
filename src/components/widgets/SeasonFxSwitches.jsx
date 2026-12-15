import { useState } from "react";
import { t } from "../../lib/i18n";
import { getSeasonFx, storeSeasonFx, getSeasonTilt, storeSeasonTilt, tiltNeedsPermission, requestTiltPermission, hasTiltSensor } from "../../lib/seasonFx";
import InfoButton from "./InfoButton";

const FX_NAME = { snowman: "Schneefall", newyear: "Feuerwerk", halloween: "Herbstlaub und Fledermäuse", valentine: "Herzen", easter: "Blüten" };

/* Schalter unter den Saison-Designs (Einstellungen -> Aussehen, nur solange ein Saison-Design gewaehlt ist und laeuft):
   Effekt an/aus und "folgt der Neigung". Auf dem iPhone fragt das Einschalten der Neigung die Sensor-Erlaubnis -
   das geht nur aus einem Tipp heraus, deshalb hier und nicht beim Start. */
export default function SeasonFxSwitches({ season }) {
  const [on, setOn] = useState(getSeasonFx);
  const [tilt, setTilt] = useState(getSeasonTilt);
  const sw = (checked, onChange, label, info, disabled) => (
    <div className="switch-row">
      <label className="settings-switch">
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="settings-switch-track" aria-hidden="true"><span className="settings-switch-knob" /></span>
        <span className="settings-switch-label">{label}</span>
      </label>
      <InfoButton title={label}>{info}</InfoButton>
    </div>
  );
  const pickTilt = async (v) => {
    if (v && tiltNeedsPermission() && !(await requestTiltPermission())) { setTilt(false); storeSeasonTilt(false); return; }
    setTilt(v); storeSeasonTilt(v);
  };
  return (
    <div className="season-fx-switches">
      {sw(on, (v) => { setOn(v); storeSeasonFx(v); }, t(FX_NAME[season] || "Effekte"),
        t("Ein kleiner Effekt über der App, passend zur Saison. Nie während eines Matches. Gilt nur auf diesem Gerät."))}
      {hasTiltSensor() && sw(on && tilt, pickTilt, t("Folgt der Lage des Handys"),
        t("Kippst du das Handy, fällt alles zur tieferen Seite – über Kopf schwebt es nach oben. Schütteln wirbelt alles auf."), !on)}
    </div>
  );
}
