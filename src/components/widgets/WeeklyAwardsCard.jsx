import { useMemo, useState } from "react";
import { Award, ChevronLeft, ChevronRight } from "lucide-react";
import { t, getLang } from "../../lib/i18n";
import { initials, fmtRating } from "../../lib/format";
import { computeWeeklyAwards, weekRange, dayOf } from "../../lib/weeklyAwards";
import { useRevealOnScroll } from "../../lib/useRevealOnScroll";
import Ball from "../Ball";
import Emoji from "../Emoji";
import CardMenuButton from "./CardMenuButton";
import InfoButton from "./InfoButton";
import NickClubTag from "./NickClubTag";
import ClubScopePick, { useClubScope } from "./ClubScopePick";

// Wie weit man zurueckblaettern kann (Wochen). Mehr bringt wenig und kostet nur Rechenzeit.
const MAX_BACK = 12;

const AWARD_META = {
  wins: { label: "Siegeskönig", val: (a) => (a.value === 1 ? t("1 Sieg") : t("{n} Siege", { n: a.value })), info: "Die meisten gewonnenen Matches dieser Woche (Einzel und Doppel)." },
  jump: { label: "Größter Sprung", val: (a) => `+${fmtRating(a.value)}`, info: "Der größte Zuwachs im Gesamt-Rating seit Montag. Zählt nur, wer in dieser Woche gespielt hat." },
  giant: { label: "Riesentöter", val: (a) => `+${fmtRating(a.value)}`, info: "Einzel-Sieg gegen den Gegner mit dem größten Rating-Vorsprung (Gesamt-Rating am Tag vor dem Match). Die Zahl ist der Vorsprung des Gegners." },
  streak: { label: "Heißeste Serie", val: (a) => t("{n} in Folge", { n: a.value }), info: "Die längste Siegesserie innerhalb dieser Woche (ab 2 Siegen in Folge)." },
  shutout: { label: "Zu-Null-König", val: (a) => t("{n}× zu null", { n: a.value }), info: "Die meisten Siege, bei denen der Gegner keinen Punkt bzw. kein Rack geholt hat." },
  games: { label: "Dauerbrenner", val: (a) => t("{n} Matches", { n: a.value }), info: "Die meisten gespielten Matches dieser Woche, egal ob gewonnen oder verloren." },
  social: { label: "Geselligster", val: (a) => t("{n} Gegner", { n: a.value }), info: "Gegen die meisten verschiedenen Gegner gespielt." },
  thriller: { label: "Krimi der Woche", val: (a) => a.value, info: "Das knappste Einzel-Match der Woche: mit einem Punkt bzw. Rack Abstand entschieden, bei Gleichstand das längste Rennen." },
};

const shortDay = (day) => new Date(day + "T12:00:00Z").toLocaleDateString(getLang() === "en" ? "en-US" : "de-AT", { day: "numeric", month: "numeric", timeZone: "UTC" });

/* Auszeichnungen der Woche (Statistik). Am Montag beginnt alles von vorn; mit den Pfeilen
   blaettert man zu den vergangenen Wochen. Berechnung: lib/weeklyAwards.js. */
export default function WeeklyAwardsCard({ matches, snapshots, rangliste, players, me, colorOf, badgeOf, photoOf, onOpenProfile, onOpenProtokoll, onHide }) {
  const [offset, setOffset] = useState(0);
  const scope = useClubScope("weeklyAwardsClub", me);
  const awards = useMemo(
    () => computeWeeklyAwards({ matches, snapshots, rangliste, players, members: scope.members, offset }),
    [matches, snapshots, rangliste, players, scope.members, offset],
  );
  const { start, end } = weekRange(offset);
  const daysLeft = offset === 0 ? Math.round((new Date(end + "T12:00:00Z") - new Date(dayOf(Date.now()) + "T12:00:00Z")) / 86400000) + 1 : 0;
  const weekLabel = offset === 0 ? t("Diese Woche") : offset === -1 ? t("Letzte Woche") : t("Vor {n} Wochen", { n: -offset });
  const listRef = useRevealOnScroll([offset, awards.length, scope.club?.id || ""]);
  const mine = awards.filter((a) => a.names.includes(me?.nickname)).length;

  const person = (n) => (
    <button key={n} type="button" className="rt-holder-btn wa-person" onClick={() => onOpenProfile(n)}>
      <Ball nick={n} color={colorOf(n)} label={initials(n)} badge={badgeOf(n)} photo={photoOf(n)} size={24} />
      <span className="rt-namebox"><span className="rt-name">{n}</span><NickClubTag nickname={n} /></span>
    </button>
  );

  return (
    <section className="stat-block" data-tour="weekly-awards">
      <div className="stat-block-head">
        <h3><Award size={17} /> <span className="stat-block-title-text">{t("Auszeichnungen der Woche")}</span></h3>
        <div className="stat-block-head-actions">
          <CardMenuButton onHide={onHide} />
          <InfoButton title={t("Auszeichnungen der Woche")}>
            {t("Jede Woche (Montag bis Sonntag) gibt es neue Auszeichnungen, berechnet aus allen bestätigten Matches ohne Gäste, über alle Disziplinen. Am Montag beginnt alles von vorn, so hat jeder jede Woche eine neue Chance. Bei Gleichstand wird geteilt. Mit den Pfeilen siehst du die vergangenen Wochen.")}
            {" "}{t("Bist du in einem Club, kannst du oben auf deinen Club umschalten: dann bekommen nur seine Mitglieder Auszeichnungen, gezählt werden aber alle ihre Matches.")}
          </InfoButton>
        </div>
      </div>
      <ClubScopePick scope={scope} />
      <div className="wa-week">
        <button type="button" className="icon-btn small" disabled={offset <= -MAX_BACK} onClick={() => setOffset(offset - 1)}
          aria-label={t("Vorige Woche")} title={t("Vorige Woche")}><ChevronLeft size={16} /></button>
        <div className="wa-week-label">
          <b>{weekLabel}</b>
          <span>{shortDay(start)} – {shortDay(end)}{offset === 0 && daysLeft > 0 ? " · " + (daysLeft === 1 ? t("letzter Tag") : t("noch {n} Tage", { n: daysLeft })) : ""}</span>
        </div>
        <button type="button" className="icon-btn small" disabled={offset >= 0} onClick={() => setOffset(offset + 1)}
          aria-label={t("Nächste Woche")} title={t("Nächste Woche")}><ChevronRight size={16} /></button>
      </div>
      {mine > 0 && (
        <p className="wa-mine"><Emoji e="🎉" /> {mine === 1 ? t("Eine Auszeichnung gehört dir!") : t("{n} Auszeichnungen gehören dir!", { n: mine })}</p>
      )}
      {awards.length === 0 ? (
        <p className="hint">{offset === 0 ? t("Diese Woche noch keine Auszeichnungen. Das erste Match bringt die ersten!") : t("In dieser Woche wurde nicht gespielt.")}</p>
      ) : (
        <ul className="wa-list" ref={listRef}>
          {awards.map((a) => {
            const meta = AWARD_META[a.key];
            const isMine = a.names.includes(me?.nickname);
            return (
              <li key={a.key + offset + (scope.club?.id || "")} className={"wa-row reveal" + (isMine ? " mine" : "")}>
                <span className="wa-emoji" aria-hidden="true"><Emoji e={a.emoji} /></span>
                <div className="wa-main">
                  <div className="wa-title">{t(meta.label)}</div>
                  <div className="wa-people">
                    {a.key === "thriller" ? (
                      <>{person(a.names[0])}<span className="wa-vs">vs.</span>{person(a.names[1])}</>
                    ) : a.names.slice(0, 3).map(person)}
                    {a.key !== "thriller" && a.names.length > 3 && <span className="wa-more">+{a.names.length - 3}</span>}
                    {a.key === "giant" && <span className="wa-sub">{t("gegen {name}", { name: a.beaten })}</span>}
                  </div>
                </div>
                <span className="wa-val">{meta.val(a)}</span>
                <span className="rt-info">
                  <InfoButton title={t(meta.label)}
                    actionLabel={a.match && (a.match.run_log?.length > 0 || a.match.tournament_id) ? t("Protokoll ansehen") : undefined}
                    onAction={a.match && (a.match.run_log?.length > 0 || a.match.tournament_id) ? () => onOpenProtokoll(a.match) : undefined}>
                    {t(meta.info)}
                  </InfoButton>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
