import { useState } from "react";
import { LayoutGrid, Rows3 } from "lucide-react";
import { t } from "../../lib/i18n";
import { getListView, storeListView } from "../../lib/uiPrefs";
import InfoButton from "./InfoButton";

/* Bestenlisten als Karten oder Liste (448.2, seit 456.1 in beiden Layouts, Einstellungen -> App-Verhalten). Standard Karten, gilt fuer
   alle Bestenlisten der Statistik und nur auf diesem Geraet (lib/uiPrefs.js). Die Statistik liest den Wert beim Oeffnen. */
export default function ListViewPick() {
  const [view, setView] = useState(getListView);
  const pick = (v) => { setView(v); storeListView(v); };
  const label = t("Bestenlisten als Karten");
  const opt = (v, Icon, text) => (
    <button type="button" className={"chip-btn" + (view === v ? " sel" : "")} aria-pressed={view === v} onClick={() => pick(v)}>
      <Icon size={15} /> {text}
    </button>
  );
  return (
    <div className="switch-row list-view-pick">
      <span className="settings-switch-label">{label}</span>
      <span className="list-view-opts" role="group" aria-label={label}>
        {opt("cards", LayoutGrid, t("Karten§Ansicht"))}
        {opt("table", Rows3, t("Liste§Ansicht"))}
      </span>
      <InfoButton title={label}>
        {t("Karten: In den Bestenlisten der Statistik (Rating, Siege, Quote, Serie, Tempo) bekommt jeder Spieler eine eigene Karte mit allen Werten, unter „Letzte Matches“ jedes Match. Liste: kompakte Tabelle, eine Zeile pro Spieler bzw. Match. Gilt nur auf diesem Gerät.")}
      </InfoButton>
    </div>
  );
}
