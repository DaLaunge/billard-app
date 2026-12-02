import { useMemo, useState } from "react";
import { Users } from "lucide-react";
import { t } from "../../lib/i18n";
import { useClubData, clubsOfPlayer } from "../../lib/clubStore";
import ClubTag from "./ClubTag";

/* Auswahl "Alle Spieler" oder einer der eigenen Clubs (Auszeichnungen der Woche, Beamer-Ansicht).
   Spieler ohne Club sind der Normalfall: dann gibt es nichts zu waehlen und der Hook liefert members = null (= alle).
   Die Wahl merkt sich das Geraet je Ort (`storageKey`); ein inzwischen verlassener Club faellt still auf "Alle" zurueck. */
export function useClubScope(storageKey, me) {
  const d = useClubData();
  const myClubs = useMemo(() => clubsOfPlayer(d, me?.id), [d, me?.id]);
  const [pick, setPick] = useState(() => { try { return localStorage.getItem(storageKey) || ""; } catch { return ""; } });
  const club = myClubs.find((c) => c.id === pick) || null;
  const members = useMemo(() => {
    if (!club) return null;
    const set = new Set();
    d.members.filter((m) => m.club_id === club.id).forEach((m) => { const n = d.nickById?.[m.player_id]; if (n) set.add(n); });
    return set;
  }, [club, d]);
  const choose = (id) => { setPick(id); try { localStorage.setItem(storageKey, id); } catch { /* ignore */ } };
  return { myClubs, club, members, choose };
}

export default function ClubScopePick({ scope }) {
  if (!scope.myClubs.length) return null;
  return (
    <div className="club-scope" role="group" aria-label={t("Auswahl: alle Spieler oder ein Club")}>
      <button type="button" className={"chip-btn" + (!scope.club ? " sel" : "")} aria-pressed={!scope.club} onClick={() => scope.choose("")}
        title={t("Alle Spieler")}><Users size={14} /> {t("Alle")}</button>
      {scope.myClubs.map((c) => (
        <button key={c.id} type="button" className={"chip-btn club-scope-btn" + (scope.club?.id === c.id ? " sel" : "")} aria-pressed={scope.club?.id === c.id}
          onClick={() => scope.choose(c.id)} title={c.name}><ClubTag club={c} compact /></button>
      ))}
    </div>
  );
}
