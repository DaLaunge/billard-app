import { useEffect, useMemo, useRef, useState } from "react";
import { X, Maximize2 } from "lucide-react";
import { t } from "../lib/i18n";
import { initials, fmtRating } from "../lib/format";
import { useWakeLock } from "../lib/wakeLock";
import { computeWeeklyAwards, AWARD_LABEL } from "../lib/weeklyAwards";
import { toTimeInput } from "../lib/turnierTime";
import Ball from "./Ball";
import Emoji from "./Emoji";
import DiscBall, { DiscAll } from "./widgets/DiscBall";
import ClubScopePick, { useClubScope } from "./widgets/ClubScopePick";
import NickClubTag from "./widgets/NickClubTag";

/* Beamer-/TV-Ansicht (Paket 2, 2026-12-02): die Rangliste gross fuer den Bildschirm im Clublokal.
   Vollbild (wenn der Browser es erlaubt), Bildschirm bleibt an, laedt alle 3 Minuten neu (onReload = loadData; Matches,
   Verlauf und Katalog kommen dabei aus den Geraete-Caches, das schont das Datenvolumen). Mit Club-Auswahl nur dessen Mitglieder.
   Rechts (breite Bildschirme) bzw. darunter die Auszeichnungen der Woche. Die Disziplin kommt aus der Statistik-Auswahl. */
const RELOAD_MS = 3 * 60000;
const WEEK_MS = 7 * 86400000;

const discOf = (ratingDisc) => (ratingDisc.includes(":") ? ratingDisc.split(":")[1] : ratingDisc);
const modeLabel = (ratingDisc) => (ratingDisc.startsWith("Doppel") ? t("Doppel") : ratingDisc === "Einzel" || !/^(Gesamt|Doppel)/.test(ratingDisc) ? t("Einzel") : null);

export default function BeamerView({ rangliste, snapshots, players, matches, me, ratingDisc, colorOf, badgeOf, photoOf, onReload, onClose }) {
  const rootRef = useRef(null);
  const [now, setNow] = useState(Date.now());
  const [isFull, setIsFull] = useState(false);
  const scope = useClubScope("beamerClub", me);
  useWakeLock(true);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15000);
    const reload = setInterval(() => { onReload?.(); }, RELOAD_MS);
    const onKey = (e) => { if (e.key === "Escape" && !document.fullscreenElement) onClose(); };
    const onFs = () => setIsFull(!!document.fullscreenElement);
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => { clearInterval(tick); clearInterval(reload); window.removeEventListener("keydown", onKey); document.removeEventListener("fullscreenchange", onFs); };
  }, [onReload, onClose]);

  const goFull = () => { rootRef.current?.requestFullscreen?.().catch(() => {}); };
  const close = () => { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); onClose(); };

  // Rangliste wie in der Statistik (aktiv, nicht ruhend, gefestigte vor vorlaeufigen), optional nur Club-Mitglieder.
  const rows = useMemo(() => rangliste
    .filter((r) => r.discipline === ratingDisc && r.aktiv && !r.ruhend && (!scope.members || scope.members.has(r.nickname)))
    .sort((x, y) => (x.vorlaeufig - y.vorlaeufig) || (y.rating - x.rating)), [rangliste, ratingDisc, scope.members]);

  // Veraenderung seit einer Woche: aktuelles Rating minus juengster Snapshot vor 7 Tagen.
  const weekDelta = useMemo(() => {
    const cutoff = new Date(Date.now() - WEEK_MS).toISOString().slice(0, 10);
    const idByNick = new Map(players.map((p) => [p.nickname, p.id]));
    const base = new Map();
    snapshots.forEach((s) => {
      if (s.discipline !== ratingDisc || s.snap_date > cutoff) return;
      const cur = base.get(s.player_id);
      if (!cur || s.snap_date >= cur.day) base.set(s.player_id, { day: s.snap_date, rating: Number(s.rating) });
    });
    const out = new Map();
    rows.forEach((r) => {
      const b = base.get(idByNick.get(r.nickname));
      if (b) out.set(r.nickname, Math.round((r.rating - b.rating) * 10) / 10);
    });
    return out;
  }, [snapshots, players, rows, ratingDisc]);

  const awards = useMemo(() => computeWeeklyAwards({ matches, snapshots, rangliste, players, members: scope.members }),
    [matches, snapshots, rangliste, players, scope.members]);

  const disc = discOf(ratingDisc);
  const mode = modeLabel(ratingDisc);
  const settled = rows.filter((r) => !r.vorlaeufig);

  return (
    <div className="beamer" ref={rootRef} role="dialog" aria-modal="true" aria-label={t("Beamer-Ansicht")}>
      <header className="beamer-head">
        <div className="beamer-title">
          {disc === "Gesamt" || disc === "Einzel" || disc === "Doppel" ? <DiscAll size={34} /> : <DiscBall disc={disc} size={34} />}
          <div>
            <h1>{scope.club ? scope.club.name : t("Rangliste")}</h1>
            <span>{["Gesamt", "Einzel", "Doppel"].includes(disc) ? t("Alle Disziplinen") : t(disc)}{mode ? " · " + mode : ""}</span>
          </div>
        </div>
        <div className="beamer-tools">
          <ClubScopePick scope={scope} />
          <span className="beamer-clock">{toTimeInput(new Date(now))}</span>
          {!isFull && document.fullscreenEnabled && (
            <button type="button" className="icon-btn" onClick={goFull} aria-label={t("Vollbild")} title={t("Vollbild")}><Maximize2 size={20} /></button>
          )}
          <button type="button" className="icon-btn" onClick={close} aria-label={t("Schließen")} title={t("Schließen")}><X size={20} /></button>
        </div>
      </header>
      <div className="beamer-body">
        <ol className={"beamer-list" + (rows.length > 12 ? " two" : "")} style={{ "--rows": Math.ceil(rows.length / 2) }}>
          {rows.map((r, i) => {
            const d = weekDelta.get(r.nickname);
            const rank = r.vorlaeufig ? null : settled.indexOf(r) + 1;
            return (
              <li key={r.nickname} className={"beamer-row" + (r.vorlaeufig ? " prov" : "") + (rank && rank <= 3 ? " medal-" + rank : "") + (r.nickname === me?.nickname ? " me" : "")}
                style={{ "--i": i }}>
                <span className="beamer-rank">{rank ?? "·"}</span>
                <Ball nick={r.nickname} color={colorOf(r.nickname)} label={initials(r.nickname)} badge={badgeOf(r.nickname)} photo={photoOf(r.nickname)} size={44} />
                <span className="beamer-name"><span className="beamer-name-txt">{r.nickname}</span><NickClubTag nickname={r.nickname} /></span>
                <span className="beamer-score">
                  <span className="beamer-rating">{fmtRating(r.rating)}</span>
                  {d != null && d !== 0 && <span className={"beamer-delta " + (d > 0 ? "up" : "down")}>{d > 0 ? "▲" : "▼"} {fmtRating(Math.abs(d))}</span>}
                </span>
              </li>
            );
          })}
          {rows.length === 0 && <li className="beamer-empty">{t("Noch keine Ratings in dieser Disziplin.")}</li>}
        </ol>
        {awards.length > 0 && (
          <aside className="beamer-awards">
            <h2><Emoji e="🏅" /> {t("Auszeichnungen der Woche")}</h2>
            {awards.slice(0, 6).map((a) => (
              <div key={a.key} className="beamer-award">
                <span className="beamer-award-emoji"><Emoji e={a.emoji} /></span>
                <span className="beamer-award-label">{t(AWARD_LABEL[a.key])}</span>
                <span className="beamer-award-names">{a.names.slice(0, 2).join(a.key === "thriller" ? " vs. " : ", ")}{a.key !== "thriller" && a.names.length > 2 ? ` +${a.names.length - 2}` : ""}</span>
              </div>
            ))}
          </aside>
        )}
      </div>
      <footer className="beamer-foot">{t("▲▼ = Veränderung seit einer Woche · aktualisiert sich alle 3 Minuten")}</footer>
    </div>
  );
}
