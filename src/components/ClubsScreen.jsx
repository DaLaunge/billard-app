import { t } from "../lib/i18n";
import ClubsCard from "./widgets/ClubsCard";
import ClubInbox from "./widgets/ClubInbox";
import ImprintFooter from "./widgets/ImprintFooter";
import SortableCards, { CardItem } from "./widgets/SortableCards";
import { useCardLayout } from "../lib/useCardLayout";

/* Eigener Menuepunkt "Clubs" (415.17, Nutzer: Clubs gehoeren nicht mehr in die Einstellungen): Club-Post (offene Einladungen/Anfragen, nur wenn
   etwas offen ist) und die Club-Verwaltung - Clubs gruenden, beitreten, entdecken, Mitglieder einladen, Logo, Motto. */
export default function ClubsScreen({ meRow, cardLayout, players, toast, onSetCardLayout }) {
  // Club-Post und Club-Verwaltung per Ziehen sortierbar (442.17); Club-Post rendert nichts, solange nichts offen ist
  const cards = useCardLayout("clubs", cardLayout ?? meRow?.card_layout, onSetCardLayout, toast);
  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <h2>{t("Clubs")}</h2>
          <span className="head-note">{t("Gründen, beitreten, einladen")}</span>
        </div>
      </header>
      <div className="clubs-screen">
        <SortableCards layout={cards} undoToast={toast}>
          <CardItem id="clubPost"><ClubInbox meRow={meRow} players={players} toast={toast} /></CardItem>
          <CardItem id="clubVerwaltung"><ClubsCard meRow={meRow} players={players} toast={toast} /></CardItem>
        </SortableCards>
      </div>
      <ImprintFooter />
    </div>
  );
}
