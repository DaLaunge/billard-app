import { LayoutGrid, Sparkles } from "lucide-react";
import { t } from "../../lib/i18n";
import { getUiLayout, switchUiLayout } from "../../lib/uiLayout";
import { appConfirm } from "../../lib/confirmDialog";
import InfoButton from "./InfoButton";

/* Wahl "Altes Layout" / "Neues Layout" oben in den Einstellungen (445.4, lib/uiLayout.js). Pro Geraet; ein Wechsel laedt die App neu
   und oeffnet danach wieder die Einstellungen. Dieselbe Kachel-Optik wie die Listen-Ansicht (.list-opt). */
export default function LayoutPick() {
  const cur = getUiLayout();
  const pick = async (v) => {
    if (v === cur) return;
    const ok = await appConfirm(v === "new" ? t("Auf das neue Layout umstellen? Die App lädt dafür kurz neu.") : t("Zurück zum alten Layout? Die App lädt dafür kurz neu."));
    if (ok) switchUiLayout(v);
  };
  const opt = (v, Icon, title, text) => (
    <button type="button" className={"list-opt layout-opt" + (cur === v ? " active" : "")} aria-pressed={cur === v} onClick={() => pick(v)}>
      <span className="layout-opt-ico" aria-hidden="true"><Icon size={22} /></span>
      <span className="list-opt-text"><strong>{title}</strong><small>{text}</small></span>
    </button>
  );
  return (
    <div className="layout-pick">
      <span className="list-prefs-label">{t("Layout")}
        <InfoButton title={t("Layout")}>
          {t("Neues Layout: „Ich“ bündelt Identität, Zahlen und Erfolge, das Menü ist in Gruppen sortiert, seltene Schalter stehen unter „Erweitert“, Listen zeigen immer Kapitel, beim Start kommt höchstens ein Popup, Live zeigt alles in einer Karte „Was läuft“ und Karten lassen sich nur in Statistik, Live und Rekorde verschieben.")}
          {" "}{t("Altes Layout: alles wie bisher. Die Wahl gilt nur auf diesem Gerät.")}
        </InfoButton>
      </span>
      <div className="layout-pick-opts" role="group" aria-label={t("Layout")}>
        {opt("classic", LayoutGrid, t("Altes Layout"), t("Alles wie bisher"))}
        {opt("new", Sparkles, t("Neues Layout"), t("Aufgeräumt, weniger Menüs"))}
      </div>
    </div>
  );
}
