import { useState } from "react";
import { ChevronDown, Flag, Undo2, CircleDot, ArrowLeftRight, Trophy } from "lucide-react";
import { t } from "../../lib/i18n";
import InfoButton from "./InfoButton";
import { OP_GOAL, OP_FOUL_LIMIT, lostByFouls } from "../../lib/onePocket";

/* Rack-Tracker fuer One Pocket (optional, zugeklappt): zaehlt je Seite die Kugeln in der eigenen Tasche bis 8, Fouls als
   Strafpunkt (Schuld, wenn nichts zum Abziehen da ist) und Fouls in Folge. Erreicht eine Seite 8, geht das Rack automatisch
   an sie (onRack) und ein neues beginnt. Das Match-Ergebnis bleiben die Racks im grossen Zaehler. Regeln: lib/onePocket.js. */
export default function OnePocketTracker({ op, names, onAction, onUndo, onResetFouls, onRackByFouls, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const lost = lostByFouls(op);
  const total = op.net[0] + op.net[1];
  return (
    <section className="extra-counters op-tracker">
      <div className="extra-head">
        <button type="button" className="extra-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span className="extra-title">{t("Rack-Tracker")}</span>
          <span className="extra-opt">{t("optional")}</span>
          {(total !== 0 || lost != null) && <span className="extra-total">{op.net[0]}:{op.net[1]}</span>}
          <ChevronDown size={16} className={"extra-chev" + (open ? " open" : "")} />
        </button>
        <InfoButton title={t("Rack-Tracker")}>
          {t("Optional: zählt im laufenden Rack die Kugeln in der eigenen Tasche (wer zuerst 8 hat, gewinnt das Rack). Ein Foul kostet einen Punkt – ohne Kugel zum Abziehen entsteht eine Schuld, die spätere Kugeln ausgleichen. Fällt bei einem Foul eine Kugel in die Gegnertasche, zählt sie für den Gegner. Drei Fouls in Folge verlieren das Rack. Das Match-Ergebnis sind die gewonnenen Racks im großen Zähler. (WPA Rules of Play, Kap. 12)")}
        </InfoButton>
      </div>
      <div className={"collapsible" + (open ? " open" : "")} inert={open ? undefined : ""}>
        <div className="collapsible-inner">
          <div className="op-grid">
            {[0, 1].map((side) => {
              const net = op.net[side];
              return (
                <div key={side} className="op-side">
                  <div className="op-name">{names[side]}</div>
                  <div className={"op-net" + (net < 0 ? " debt" : "")} aria-live="polite">
                    <b key={net}>{Math.max(net, 0)}</b><i>/ {OP_GOAL}</i>
                  </div>
                  {net < 0 && <div className="op-debt">{t("Schuld")} {-net}</div>}
                  <div className="op-btns">
                    <button type="button" className="op-btn" onClick={() => onAction("ball", side)} title={t("Kugel in der eigenen Tasche")} aria-label={`${names[side]}: ${t("Kugel in der eigenen Tasche")}`}><CircleDot size={15} /> {t("Kugel")}</button>
                    <button type="button" className="op-btn foul" onClick={() => onAction("foul", side)} title={t("Foul (−1 Punkt)")} aria-label={`${names[side]}: ${t("Foul (−1 Punkt)")}`}><Flag size={15} /> {t("Foul")}</button>
                    <button type="button" className="op-btn foul" onClick={() => onAction("foulOpp", side)} title={t("Foul – Kugel fällt in die Gegnertasche")} aria-label={`${names[side]}: ${t("Foul – Kugel fällt in die Gegnertasche")}`}><ArrowLeftRight size={15} /> {t("Foul + Gegner")}</button>
                  </div>
                  {op.fouls[side] > 0 && (
                    <button type="button" className={"op-fouls" + (op.fouls[side] >= OP_FOUL_LIMIT ? " max" : "")} onClick={() => onResetFouls(side)}
                      title={t("Zurücksetzen, wenn dazwischen ein regelgerechter Stoß war")}>
                      <Flag size={12} /> {t("Fouls in Folge")} {op.fouls[side]}/{OP_FOUL_LIMIT}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {lost != null && (
            <div className="op-lost" role="status">
              <span>{t("{name}: 3 Fouls in Folge – das Rack geht an den Gegner.", { name: names[lost] })}</span>
              <button type="button" className="btn primary small" onClick={() => onRackByFouls(1 - lost)}><Trophy size={14} /> {t("Rack an {name}", { name: names[1 - lost] })}</button>
            </div>
          )}
          <div className="op-foot">
            <button type="button" className="op-btn" onClick={onUndo} disabled={!op.hist.length}><Undo2 size={14} /> {t("Rückgängig")}</button>
          </div>
        </div>
      </div>
    </section>
  );
}
