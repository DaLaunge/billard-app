import { RotateCcw } from "lucide-react";
import { t } from "../../lib/i18n";
import { SORTABLE_SCREENS, CARD_SCREEN_BY_ID } from "../../lib/cardLayout";
import InfoButton from "./InfoButton";

/* Einstellungen -> Allgemein: Kartenreihenfolge je Bildschirm auf den Standard zuruecksetzen (442.17). Gezeigt werden nur Bildschirme,
   deren Reihenfolge vom Standard abweicht - ein Chip je Bildschirm; ist ueberall der Standard eingestellt, steht nur ein kurzer Hinweis da.
   Die Verwaltung erscheint nur, wenn ihr Layout ueberhaupt von jemandem geaendert wurde (also bei Admins). */
export default function CardOrderReset({ layouts, onReset }) {
  const changed = SORTABLE_SCREENS.filter((s) => layouts[s] && layouts[s].sortable !== false && !layouts[s].isDefault);
  return (
    <>
      <div className="field-label">
        <span>{t("Kartenreihenfolge")}</span>
        <InfoButton title={t("Kartenreihenfolge")}>
          {t("Karten lassen sich auf jedem Bildschirm verschieben: Karte kurz gedrückt halten und ziehen. Hier stellst du die Standard-Reihenfolge eines Bildschirms wieder her.")}
        </InfoButton>
      </div>
      {changed.length === 0 ? (
        <p className="hint card-order-hint">{t("Überall die Standard-Reihenfolge.")}</p>
      ) : (
        <div className="chip-row card-order-reset">
          {changed.map((s) => (
            <button key={s} type="button" className="chip-btn" onClick={() => onReset(s)}
              title={t("Standard-Reihenfolge: {name}", { name: t(CARD_SCREEN_BY_ID[s].label) })}>
              <RotateCcw size={14} /> {t(CARD_SCREEN_BY_ID[s].label)}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
