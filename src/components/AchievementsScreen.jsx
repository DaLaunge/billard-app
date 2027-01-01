import { useRef } from "react";
import SubPageSlide from "./widgets/SubPageSlide";
import { t } from "../lib/i18n";
import { initials } from "../lib/format";
import { useProfileExtras } from "../lib/useProfileExtras";
import Ball from "./Ball";
import InfoButton from "./widgets/InfoButton";
import { SubHead } from "./widgets/SubList";
import AchievementsBrowser from "./widgets/AchievementsBrowser";
import ImprintFooter from "./widgets/ImprintFooter";

/* MEINE ERFOLGE als eigener Bildschirm (Tab "erfolge", 417.5; vorher ein Modus von ProfilScreen): die naechsten Erfolge, Suche/Filter und die
   Kategorien (lib/uiPrefs Tab-Freak/Doomscroller). Oben rechts haengt die Profilkugel - ein angetippter Erfolg fliegt dorthin (flyBall). */
export default function AchievementsScreen({ chapterBar, nickname, matches, players, challenges, achievementCounters, catalog, earnedBadges, meRow,
  onSelectBadge, colorOf, badgeOf, photoOf, page, onPage }) {
  const { extendedExtras } = useProfileExtras(nickname, matches, players, challenges, achievementCounters);
  const rootRef = useRef(null);
  return (
    <div className="screen" ref={rootRef}>
      <SubPageSlide pageKey={page || ""} rootRef={rootRef} />
      <div className="pf-head-avatar-sticky">
        <span className="pf-head-avatar">
          <Ball nick={nickname} color={colorOf(nickname)} label={initials(nickname)} badge={badgeOf(nickname)} photo={photoOf(nickname)} size={44} />
        </span>
      </div>
      {page ? (
        <SubHead title={t(page)}><InfoButton title={t("Erfolge")}>{t("Tippe einen freigeschalteten Erfolg an, um ihn als Avatar zu zeigen.")}</InfoButton></SubHead>
      ) : (
        <>
          <header className="screen-head">
            <div>
              <h2>{chapterBar ? t("Ich") : t("Meine Erfolge")}</h2>
              <span className="head-note">{`${earnedBadges.size} / ${catalog.length} · ${t("Fortschritt und Sammlung")}`}</span>
            </div>
          </header>
          {chapterBar}
        </>
      )}
      <div id="pf-achievements-full" className={"screen-stack ach-paged" + (page ? " ach-page stat-block" : "")}>
        <AchievementsBrowser isMe nickname={nickname} catalog={catalog} earnedBadges={earnedBadges}
          extendedExtras={extendedExtras} meRow={meRow} onSelectBadge={onSelectBadge} badgeOf={badgeOf} page={page} onPage={onPage} />
      </div>
      <ImprintFooter />
    </div>
  );
}
