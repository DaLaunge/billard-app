import { t } from "../../lib/i18n";
import { fmtRating, hashColor, initials } from "../../lib/format";
import useAutoFlip from "../../lib/useAutoFlip";
import StoryBar from "./StoryBar";
import Ball from "../Ball";
import Emoji from "../Emoji";
import ImprintFooter from "./ImprintFooter";

const MEDALS = ["🥇", "🥈", "🥉"];
const signed = (g) => (g > 0 ? "+" : "") + fmtRating(g);

/* Oeffentliche Top 10 im Schnupperbereich. Die Daten kommen fertig aus public_ranking(): zwei Listen (ansicht "gesamt" und
   "30t" = Gewinn/Verlust in 30 Tagen), Namen ohne Zustimmung sind schon in der Datenbank gekuerzt. Die Anzeige wechselt
   von selbst zwischen beiden, ein Tipp auf einen der Knoepfe haelt sie an. */
export default function PublicRanking({ rows }) {
  const month = (rows || []).filter((r) => r.ansicht === "30t");
  const { value: view, pick, pinned, since } = useAutoFlip((v) => (v === "gesamt" ? "30t" : "gesamt"), "gesamt", month.length > 0);
  const list = view === "30t" ? month : (rows || []).filter((r) => r.ansicht === "gesamt");
  return (
    <div className="screen">
      <header className="screen-head">
        <h2>{t("Rangliste")}</h2>
        <span className="head-note">{view === "30t" ? t("Punkte der letzten 30 Tage") : t("Die Top 10 über alle Disziplinen")}</span>
      </header>
      {rows === null ? <p className="hint">{t("Lädt …")}</p> : (
        <section className="stat-block">
          {month.length > 0 && (
            <div className="stat-colhead" role="group" aria-label={t("Sortieren nach")}>
              {[["gesamt", t("Rating")], ["30t", t("30 Tage")]].map(([id, label]) => (
                <button key={id} type="button" className={"stat-colbtn" + (view === id ? " active" : "")} aria-pressed={view === id} onClick={() => pick(id)}>{label}</button>
              ))}
            </div>
          )}
          {month.length > 0 && !pinned && (
            <StoryBar steps={[{ id: "gesamt", label: t("Rating") }, { id: "30t", label: t("30 Tage") }]} active={view} since={since} onPick={pick} />
          )}
          <div className="stat-list flip-in" key={view}>
            {list.map((r, i) => (
              <div key={r.platz} className={"stat-row public-row" + (i < 3 ? " top" : "")}>
                <span className="medal">{i < 3 ? <Emoji e={MEDALS[i]} /> : `${r.platz}.`}</span>
                <Ball color={hashColor(r.name)} label={initials(r.name.replace("…", ""))} size={i < 3 ? 42 : 32} />
                <span className="stat-name">{r.name}</span>
                <span className="stat-val">{view === "30t" ? signed(r.gewinn) : fmtRating(r.rating)}</span>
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
