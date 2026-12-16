import { useMemo } from "react";
import { Star, PartyPopper } from "lucide-react";
import { t } from "../lib/i18n";
import { computeClubRecords } from "../lib/clubRecords";
import { computeFunRecords } from "../lib/funStats";
import { useMatchCounters } from "../lib/useMatchCounters";
import { useCardLayout } from "../lib/useCardLayout";
import RecordsBoard from "./widgets/RecordsBoard";
import WeeklyAwardsCard from "./widgets/WeeklyAwardsCard";
import SortableCards, { CardItem } from "./widgets/SortableCards";
import ImprintFooter from "./widgets/ImprintFooter";
import InfoButton from "./widgets/InfoButton";

/* Eigener Menuepunkt "Rekorde" (445.1, Nutzer: die Statistik war mit 9 Kapiteln unuebersichtlich). Hier steht, wer welchen Titel haelt,
   unabhaengig vom Statistik-Filter: Allzeit-Rekorde, Fun-Rekorde (nur sobald jemand die Zusatzzaehler benutzt hat) und die
   Auszeichnungen des Monats. Die Karten-Ids rekordeClub/wochenAuszeichnungen kommen aus der Statistik und behalten ihren Namen. */
export default function RecordsScreen({ matches, players, challenges, snapshots, rangliste, me, colorOf, badgeOf, photoOf,
  onOpenProfile, onOpenProtokoll, onSetCardLayout, toast }) {
  const cards = useCardLayout("rekorde", me?.card_layout, onSetCardLayout, toast);
  const records = useMemo(() => computeClubRecords({ matches, players, challenges, snapshots, rangliste }),
    [matches, players, challenges, snapshots, rangliste]);
  const counterRows = useMatchCounters(matches.length);
  // Ohne FUN-Zeichen je Zeile: die ganze Karte ist ja schon "Fun".
  const funRecords = useMemo(() => computeFunRecords(matches, counterRows).map((r) => ({ ...r, fun: false })), [matches, counterRows]);
  const people = { colorOf, badgeOf, photoOf, onOpenProfile, onOpenProtokoll };
  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <h2>{t("Rekorde")}</h2>
          <span className="head-note">{t("Wer hält welchen Titel?")}
            {/* Punkt 9 der Vereinfachung (445.4): der Unterschied zu den Erfolgen in EINEM Satz, hinter dem Info-Knopf */}
            <InfoButton title={t("Rekorde")}>{t("Rekorde und Auszeichnungen hält immer nur einer – bis ihn jemand überbietet. Erfolge unter „Ich“ sammelst du selbst, und sie bleiben für immer.")}</InfoButton>
          </span>
        </div>
      </header>
      <div className="screen-stack">
        <SortableCards layout={cards} undoToast={toast}>
          <CardItem id="rekordeClub">
            <RecordsBoard records={records} title={t("Allzeit-Rekorde")} icon={<Star size={17} />} {...people}
              info={t("Aktuelle Bestwerte der gesamten Gruppe - wer hält gerade welchen Rekord? Jede Zeile hat rechts ihr eigenes Info-Symbol mit genauerer Erklärung (und, wenn vorhanden, dem zugehörigen Match-Protokoll).")} />
          </CardItem>
          <CardItem id="funRekorde">
            <RecordsBoard records={funRecords} title={t("Fun-Rekorde")} icon={<PartyPopper size={17} />} emptyHidden {...people}
              info={t("Aus den optionalen Zusatzzählern (Fluke, Runout, Scratch, Foul), die man beim Erfassen eines Matches aufklappen kann. Reiner Spaß, ohne Einfluss auf Rating und Erfolge.")} />
          </CardItem>
          <CardItem id="wochenAuszeichnungen">
            <WeeklyAwardsCard matches={matches} snapshots={snapshots} rangliste={rangliste} players={players} me={me} {...people} />
          </CardItem>
        </SortableCards>
      </div>
      <ImprintFooter />
    </div>
  );
}
