import { useEffect, useMemo, useRef, useState } from "react";
import { X, Maximize2, Trophy } from "lucide-react";
import { t } from "../lib/i18n";
import { initials } from "../lib/format";
import { toTimeInput } from "../lib/turnierTime";
import { useWakeLock } from "../lib/wakeLock";
import { bracketLabel, formatLabel } from "../lib/turnierLayout";
import { tmScores } from "./TurnierMatchActions";
import Ball from "./Ball";
import DiscBall from "./widgets/DiscBall";

/* Live-Ansicht eines laufenden Turniers fuer den Beamer/Fernseher (gleiche Bauart wie BeamerView, Klassen .beamer-*).
   Zeigt, was die Spieler im Lokal wissen wollen: wer spielt jetzt an welchem Tisch, wer ist als Naechstes dran,
   die letzten Ergebnisse und - je nach Format - die Tabelle (Jeder gegen jeden) bzw. die Endplatzierung.
   Alle Daten kommen vom Turnier-Screen (er pollt ohnehin alle 8 s); diese Ansicht ladet nichts selbst nach, haelt den
   Bildschirm wach und schliesst per Esc/X. Reine Anzeige: nichts darin veraendert das Turnier. */
const isOpen = (tm) => !tm.void && !tm.is_bye && tm.player1_id && tm.player2_id && !tm.match_id && !tm.winner_id;

export default function TurnierLiveView({ tour, tms, roster, finalStandingsGrouped, standings, nameOf, colorOf, badgeOf, photoOf, onClose }) {
  const rootRef = useRef(null);
  const [now, setNow] = useState(Date.now());
  const [isFull, setIsFull] = useState(false);
  useWakeLock(true);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15000);
    const onKey = (e) => { if (e.key === "Escape" && !document.fullscreenElement) onClose(); };
    const onFs = () => setIsFull(!!document.fullscreenElement);
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => { clearInterval(tick); window.removeEventListener("keydown", onKey); document.removeEventListener("fullscreenchange", onFs); };
  }, [onClose]);
  const goFull = () => { rootRef.current?.requestFullscreen?.().catch(() => {}); };
  const close = () => { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); onClose(); };

  const open = useMemo(() => tms.filter(isOpen), [tms]);
  const atTable = useMemo(() => open.filter((tm) => tm.table_number).sort((a, b) => a.table_number - b.table_number), [open]);
  const queue = useMemo(() => open.filter((tm) => !tm.table_number).sort((a, b) => new Date(a.ready_at || 0) - new Date(b.ready_at || 0)), [open]);
  const waiting = useMemo(() => tms.filter((tm) => !tm.void && !tm.is_bye && !tm.winner_id && !tm.match_id && !(tm.player1_id && tm.player2_id) && (tm.player1_id || tm.player2_id)).length, [tms]);
  const recent = useMemo(() => tms.filter((tm) => tm.match?.played_at && tm.winner_id)
    .sort((a, b) => new Date(b.match.played_at) - new Date(a.match.played_at)).slice(0, 8), [tms]);
  const done = tms.filter((tm) => tm.winner_id && !tm.is_bye && !tm.void).length;
  const total = tms.filter((tm) => !tm.is_bye && !tm.void).length;
  const finished = tour.status === "finished";

  const who = (id, size) => {
    const n = nameOf(id) || "?";
    return <Ball nick={n} color={colorOf(n)} label={initials(n)} badge={badgeOf(n)} photo={photoOf(n)} size={size} />;
  };
  const side = (id) => (
    <span className="tlv-side">{who(id, 44)}<span className="tlv-name">{nameOf(id) || "?"}</span></span>
  );

  return (
    <div className="beamer tlv" ref={rootRef} role="dialog" aria-modal="true" aria-label={t("Live-Ansicht")}>
      <header className="beamer-head">
        <div className="beamer-title">
          <DiscBall disc={tour.discipline} size={38} />
          <div>
            <h1>{tour.name}</h1>
            <span>{formatLabel(tour.format)} · {t(tour.discipline)} · {finished ? t("Beendet") : `${done} / ${total} ${t("Partien")}`}</span>
          </div>
        </div>
        <div className="beamer-tools">
          <span className="beamer-clock">{toTimeInput(new Date(now))}</span>
          {!isFull && document.fullscreenEnabled && (
            <button type="button" className="icon-btn" onClick={goFull} aria-label={t("Vollbild")} title={t("Vollbild")}><Maximize2 size={20} /></button>
          )}
          <button type="button" className="icon-btn" onClick={close} aria-label={t("Schließen")} title={t("Schließen")}><X size={20} /></button>
        </div>
      </header>

      <div className="beamer-body tlv-body">
        <div className="tlv-main">
          {finished && finalStandingsGrouped ? (
            <section className="tlv-block">
              <h2><Trophy size={22} /> {t("Endplatzierung")}</h2>
              <ol className="tlv-podium">
                {finalStandingsGrouped.slice(0, 8).map((g) => (
                  <li key={g.placement} className={"beamer-row medal-" + g.placement}>
                    <span className="beamer-rank">{g.placement}</span>
                    <span className="tlv-names">{g.playerIds.map((id) => <span key={id} className="tlv-side">{who(id, 40)}<span className="tlv-name">{nameOf(id)}</span></span>)}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : (
            <>
              <section className="tlv-block">
                <h2>{t("Am Tisch")}</h2>
                {atTable.length === 0 && <p className="beamer-empty">{open.length ? t("Alle Tische frei – gleich geht es los.") : t("Gerade läuft keine Partie.")}</p>}
                <div className="tlv-tables">
                  {atTable.map((tm) => (
                    <div key={tm.id} className="tlv-table">
                      <span className="tlv-table-no">{t("Tisch")} {tm.table_number}</span>
                      <div className="tlv-vs">{side(tm.player1_id)}<span className="tlv-vs-x">{t("gegen")}</span>{side(tm.player2_id)}</div>
                      <span className="tlv-stage">{bracketLabel(tm.bracket)}</span>
                    </div>
                  ))}
                </div>
              </section>
              {(queue.length > 0 || waiting > 0) && (
                <section className="tlv-block">
                  <h2>{t("Als Nächstes")}</h2>
                  <ul className="tlv-queue">
                    {queue.slice(0, 6).map((tm, i) => (
                      <li key={tm.id} className="beamer-row"><span className="beamer-rank">{i + 1}</span>{side(tm.player1_id)}<span className="tlv-vs-x">{t("gegen")}</span>{side(tm.player2_id)}</li>
                    ))}
                    {queue.length > 6 && <li className="beamer-empty">+{queue.length - 6} {t("weitere")}</li>}
                  </ul>
                  {waiting > 0 && <p className="beamer-empty">{waiting} {t("Partien warten auf ein Vorrundenergebnis.")}</p>}
                </section>
              )}
            </>
          )}
        </div>

        <aside className="tlv-side-col">
          {tour.format === "round_robin" && standings && (
            <section className="tlv-block">
              <h2>{t("Tabelle")}</h2>
              <ol className="beamer-list">
                {standings.map((s, i) => (
                  <li key={s.id} className={"beamer-row" + (i < 3 ? " medal-" + (i + 1) : "")}>
                    <span className="beamer-rank">{i + 1}</span>
                    {who(s.id, 36)}<span className="beamer-name"><span className="beamer-name-txt">{s.name}</span></span>
                    <span className="beamer-rating">{s.wins}:{s.losses}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <section className="tlv-block">
            <h2>{t("Letzte Ergebnisse")}</h2>
            {recent.length === 0 && <p className="beamer-empty">{t("Noch kein Ergebnis.")}</p>}
            <ul className="tlv-results">
              {recent.map((tm) => {
                const sc = tmScores(tm);
                const w1 = tm.winner_id === tm.player1_id;
                return (
                  <li key={tm.id} className="tlv-result">
                    <span className={"tlv-rn" + (w1 ? " win" : "")}>{nameOf(tm.player1_id) || "?"}</span>
                    <span className="tlv-score">{sc ? `${sc.s1} : ${sc.s2}` : "–"}</span>
                    <span className={"tlv-rn r" + (w1 ? "" : " win")}>{nameOf(tm.player2_id) || "?"}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </div>
      <footer className="beamer-foot">{t("Live-Ansicht · aktualisiert sich alle paar Sekunden von selbst")}</footer>
    </div>
  );
}
