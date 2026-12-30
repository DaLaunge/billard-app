import { t } from "../../lib/i18n";
import { fmtRating, hashColor, initials } from "../../lib/format";
import Ball from "../Ball";
import Emoji from "../Emoji";
import ImprintFooter from "./ImprintFooter";

const MEDALS = ["🥇", "🥈", "🥉"];

/* Oeffentliche Top 10 im Schnupperbereich. Die Daten kommen fertig aus public_ranking(): Namen ohne Zustimmung sind
   schon in der Datenbank gekuerzt. Die Kugelfarbe wird hier aus dem angezeigten Namen abgeleitet. */
export default function PublicRanking({ rows }) {
  return (
    <div className="screen">
      <header className="screen-head">
        <h2>{t("Rangliste")}</h2>
        <span className="head-note">{t("Die Top 10 über alle Disziplinen")}</span>
      </header>
      {rows === null ? <p className="hint">{t("Lädt …")}</p> : (
        <section className="stat-block">
          <div className="stat-list">
            {rows.map((r, i) => (
              <div key={r.platz} className={"stat-row public-row" + (i < 3 ? " top" : "")}>
                <span className="medal">{i < 3 ? <Emoji e={MEDALS[i]} /> : `${r.platz}.`}</span>
                <Ball color={hashColor(r.name)} label={initials(r.name.replace("…", ""))} size={i < 3 ? 42 : 32} />
                <span className="stat-name">{r.name}</span>
                <span className="stat-val">{fmtRating(r.rating)}</span>
              </div>
            ))}
          </div>
          <p className="hint">{t("Namen sind gekürzt, außer die Person hat der Anzeige zugestimmt.")}</p>
        </section>
      )}
      <ImprintFooter />
    </div>
  );
}
