import { Star } from "lucide-react";
import { t } from "../../lib/i18n";
import { initials } from "../../lib/format";
import { useRevealOnScroll } from "../../lib/useRevealOnScroll";
import Ball from "../Ball";
import CardMenuButton from "./CardMenuButton";
import InfoButton from "./InfoButton";
import NickClubTag from "./NickClubTag";

// Seit 445.1 (Menue "Rekorde") eine eigene Datei, benutzt fuer die Allzeit- und die Fun-Rekorde (title/info/icon/emptyHidden).
// Club-weite Rekorde statt der eigenen Zahlen (siehe RecordsCard.jsx im
// Profil) - fuer jede Kennzahl wird gezeigt, WER sie gerade haelt, nicht
// nur "wie viel". Als Tabelle statt gestapelter Karten-Zeilen (Nutzer-
// Feedback: "Alle Informationen in einer Zeile. Die Tabelle soll in der
// Breite immer gleich sein.") - feste Spaltenbreiten per <colgroup> plus
// table-layout:fixed halten die Tabellenbreite konstant, ein zu langer
// Name/Wert bricht per Zeilenvorschub INNERHALB seiner Zelle um (siehe
// .records-table in App.css) statt die Spalten zu verschieben. Bei type
// "match" (Schnellstes/Laengstes Match) stehen beide beteiligten Spieler
// in der Halter-Zelle, da so ein Rekord nicht EINER Person allein gehoert.
// Eintraege ohne Halter (noch keine Daten) werden ausgeblendet statt eine
// leere/falsche Zeile zu zeigen.
// Ergebnisse wie "658:258" haben keine Leerzeichen, an denen ein Zeilen-
// umbruch natuerlich ansetzen koennte - ohne Hilfe bricht der Browser
// mitten in der Zahl (z.B. "658:25" / "8"). Ein unsichtbares Zero-Width-
// Space nach dem Doppelpunkt gibt dem Browser dort einen sauberen, sonst
// visuell unsichtbaren Umbruchpunkt.
const breakableValue = (val) => (typeof val === "string" ? val.replace(/:/g, ":​") : val);

export default function RecordsBoard({ records, title, info, icon, emptyHidden, colorOf, badgeOf, photoOf, onOpenProfile, onOpenProtokoll, onHide }) {
  const shown = records.filter((r) => r.holder);
  const recordsRef = useRevealOnScroll([shown.map((r) => r.key).join()]);
  if (emptyHidden && shown.length === 0) return null;
  return (
    <section className="stat-block">
      <div className="stat-block-head">
        <h3>{icon || <Star size={17} />} <span className="stat-block-title-text">{title || t("Rekorde")}</span></h3>
        <div className="stat-block-head-actions">
          <CardMenuButton onHide={onHide} />
          <InfoButton title={title || t("Rekorde")}>
            {info}
          </InfoButton>
        </div>
      </div>
      {shown.length === 0 && <p className="hint">{t("Noch keine Rekorde.")}</p>}
      {shown.length > 0 && (
        <table className="records-table" ref={recordsRef}>
          <colgroup>
            <col className="rt-col-label" />
            <col className="rt-col-holder" />
            <col className="rt-col-value" />
            <col className="rt-col-info" />
          </colgroup>
          <tbody>
            {shown.map(({ key, label, holder, fmt, type, info, matchRef, fun }) => {
              const hasProtokoll = matchRef && (matchRef.run_log?.length > 0 || matchRef.tournament_id);
              return (
                <tr key={key} className="reveal">
                  <td className="rt-label">{label}{fun && <span className="fun-tag" title={t("Fun-Stat: aus den optionalen Zusatzzählern, ohne Einfluss auf Rating und Erfolge")}>FUN</span>}</td>
                  <td className="rt-holder">
                    {type === "match" ? (
                      <span className="rt-match">
                        <span className="rt-match-names">
                          <button className="name-link" onClick={() => onOpenProfile(holder.p1Name)}>{holder.p1Name}</button><NickClubTag nickname={holder.p1Name} />
                          {" vs. "}
                          <button className="name-link" onClick={() => onOpenProfile(holder.p2Name)}>{holder.p2Name}</button><NickClubTag nickname={holder.p2Name} />
                        </span>
                        <span className="rt-match-disc">{t(holder.discipline)}</span>
                      </span>
                    ) : (
                      <button className="rt-holder-btn" onClick={() => onOpenProfile(holder.name)}>
                        <Ball nick={holder.name} color={colorOf(holder.name)} label={initials(holder.name)} badge={badgeOf(holder.name)} photo={photoOf(holder.name)} size={26} />
                        <span className="rt-namebox"><span className="rt-name">{holder.name}</span><NickClubTag nickname={holder.name} /></span>
                      </button>
                    )}
                  </td>
                  <td className="rt-value">{breakableValue(fmt(holder))}</td>
                  <td className="rt-info">
                    {info && (
                      <InfoButton title={label}
                        actionLabel={hasProtokoll ? t("Protokoll ansehen") : undefined}
                        onAction={hasProtokoll ? () => onOpenProtokoll(matchRef) : undefined}>
                        {info}
                      </InfoButton>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
