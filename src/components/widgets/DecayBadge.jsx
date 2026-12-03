import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { t } from "../../lib/i18n";
import { playerBadgeStatus } from "../../lib/format";

const LABEL = {
  inactive: () => t("Laenger inaktiv - mehr erfahren"),
  dormant: () => t("Ruhend - mehr erfahren"),
};

/* Gemeinsames Hinweis-Symbol + Erklaerungs-Popup fuer alles, was am Rating
   eines Spielers "dranhaengt" und sonst nirgends erklaert wird: laengere
   Inaktivitaet bzw. ruhend (Punkteverfall und "vorlaeufig" gibt es seit 440.3 nicht mehr; siehe
   playerBadgeStatus() in lib/format.js fuer die Prioritaet - immer nur
   EIN Status gleichzeitig, da nur ein Icon-Platz zur Verfuegung steht).
   Von der Identitaets-Karte und der Rangliste gemeinsam genutzt, damit
   Schwellen und Erklaertexte an einer einzigen Stelle gepflegt werden.
   Bewusst ein <span role="button">, kein <button> - beide Einsatzorte
   liegen selbst schon in anklickbaren Bereichen (id-card-head-Button bzw.
   rank-row-Button), ein verschachteltes <button> waere ungueltiges HTML
   (siehe Kommentar in IdentityCard.jsx). stopPropagation verhindert, dass
   ein Klick zusaetzlich den umgebenden Button ausloest (Profil oeffnen).
   "player" ist eine Zeile der rangliste-View (oder das "Gesamt"-Aequivalent
   davon) - bringt alle noetigen Felder (aktiv, letzte_partie, vorlaeufig,
   rating, spiele) schon mit. */
export default function DecayBadge({ player, className, iconSize = 20 }) {
  const [open, setOpen] = useState(false);
  const status = playerBadgeStatus(player);
  if (!status) return null;
  const Icon = AlertTriangle;
  const cls = [className, "warn-info"].filter(Boolean).join(" ");
  const activate = (e) => { e.stopPropagation(); setOpen(true); };
  const close = (e) => { e.stopPropagation(); setOpen(false); };
  return (
    <>
      <span className={cls} role="button" tabIndex={0} onClick={activate}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(e); } }}
        aria-label={LABEL[status]()} title={LABEL[status]()}>
        <Icon size={iconSize} />
      </span>
      {open && (
        <div className="modal-overlay" onClick={close}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            {status === "inactive" && (
              <>
                <h3><AlertTriangle size={18} /> {t("Laenger inaktiv")}</h3>
                <p>{t("Seit ueber 180 Tagen kein bestaetigtes Match - dieser Spieler wird in der Rangliste standardmaessig ausgeblendet.")}</p>
                <p>{t("Ein neues Match holt den Spieler zurueck in die aktive Rangliste.")}</p>
              </>
            )}
            {status === "dormant" && (
              <>
                <h3><AlertTriangle size={18} /> {t("Ruhend")}</h3>
                <p>{t("Seit ueber 60 Tagen kein bestaetigtes Match - dieser Spieler steht nicht in der Rating-Rangliste, sein Rating bleibt aber erhalten.")}</p>
                <p>{t("Ein neues Match holt den Spieler zurueck in die Rangliste.")}</p>
              </>
            )}
            <div className="sp-controls">
              <button className="btn primary" onClick={close}>{t("Verstanden")}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
