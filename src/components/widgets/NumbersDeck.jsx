import { Fragment, useEffect, useMemo, useState, cloneElement } from "react";
import SegmentBar from "./SegmentBar";
import SubList, { SubHead } from "./SubList";
import InfoButton from "./InfoButton";
import { BarChart3, History, Trophy, Star, Swords, Clock, PartyPopper, Ghost } from "lucide-react";
import { t } from "../../lib/i18n";
import { fmtDuration, fmtRating } from "../../lib/format";
import { computeAchievementExtras } from "../../lib/achievements";
import { computeSpeedStats } from "../../lib/runLog";
import { computeFunForPlayer } from "../../lib/funStats";
import { useMatchCounters } from "../../lib/useMatchCounters";
import { ALL_KEYS, COUNTER_KEYS } from "../../lib/matchCounters";
import { loadGhostGames, computeGhostStats } from "../../lib/ghostStats";
import { META as COUNTER_META } from "./ExtraCounters";
import CardDeck from "./CardDeck";
import RecordsCard from "./RecordsCard";
import HeadToHeadCard from "./HeadToHeadCard";
import MyMatchHistory from "./MyMatchHistory";

/* "Meine Zahlen": Ratings, Rekorde, Head-to-Head und Spielgeschwindigkeit als
   EINE Karte mit Reitern - die linke Spalte am PC, auf jedem Bildschirm
   dieselbe (Nutzer-Feedback 2026-09-30: "In der PC-Version ist auf der
   linken Spalte immer dieselbe Ansicht. Diese variiert nun.").

   Warum es diese Komponente gibt: Statistik und Live zeigten links ihre
   eigene Zusammenstellung (Statistik ohne Ratings, Live mit vier gestapelten
   Karten), das Profil dagegen die Reiter-Karte - dieselbe Spalte in drei
   Varianten. Jetzt bauen alle drei sie aus genau diesem Baustein.

   Was hier bewusst NICHT liegt: welche Reiter es gibt und in welcher
   Reihenfolge. Das entscheidet das Profil (Profil bearbeiten -> Karten),
   deshalb kommt "parts" von aussen (siehe numbersParts() in cardLayout.js).
   So sieht man am PC ueberall dasselbe, auch wenn man dort einen Reiter
   ausgeblendet hat.

   Der offene Reiter gilt ebenfalls fuer alle Bildschirme (ein gemeinsamer
   localStorage-Schluessel): wer auf Statistik "Rekorde" aufgeschlagen hat,
   findet auf Live und im Profil dieselbe Ansicht wieder.

   onHidePart nur dort setzen, wo das Ausblenden hingehoert (Profil) - auf den
   anderen Bildschirmen bleibt das Kartenmenue weg, statt dort still das
   Profil-Layout zu veraendern. */
const TAB_KEY = "numbersDeckTab";
const readTab = () => { try { return localStorage.getItem(TAB_KEY); } catch { return null; } };
const writeTab = (v) => { try { localStorage.setItem(TAB_KEY, v); } catch { /* Privatmodus */ } };

export default function NumbersDeck({ nickname, isMe = true, parts, matches, rangliste, players, challenges,
  catalog, earnedBadges, onOpenProfile, colorOf, badgeOf, photoOf, onHidePart, roomy, stacked = false, barMode = false, onOpenStats, paged, page, onPage }) {
  const playerObj = players.find((p) => p.nickname === nickname);
  // 'Doppel:D'/'Gesamt:D' (Ratings je Disziplin und Spielart) bleiben der Statistik vorbehalten
  const myRows = rangliste.filter((r) => r.nickname === nickname && !r.discipline.includes(":"));
  const extras = useMemo(
    () => computeAchievementExtras(nickname, matches, players, challenges),
    [matches, players, challenges, nickname]
  );
  const speed = useMemo(() => computeSpeedStats(matches, playerObj?.id), [matches, playerObj?.id]);
  const hasTempo = speed.avgGameMs != null || speed.avgBallMs != null;
  // Fun-Zahlen aus den optionalen Zusatzzaehlern (siehe lib/funStats.js). Wie
  // Tempo erscheint der Reiter erst, wenn es etwas zu zeigen gibt.
  const counterRows = useMatchCounters(matches.length);
  const fun = useMemo(() => computeFunForPlayer(matches, counterRows, nickname), [matches, counterRows, nickname]);
  // Ghost-Training: nur die eigene Statistik, nur wenn es Spiele gibt (und die Migration eingespielt ist).
  const [ghostRows, setGhostRows] = useState(null);
  useEffect(() => {
    if (!isMe) return undefined;
    let alive = true;
    loadGhostGames().then((r) => { if (alive) setGhostRows(r); });
    return () => { alive = false; };
  }, [isMe, matches.length]);
  const ghost = useMemo(() => computeGhostStats(ghostRows), [ghostRows]);
  const [tab, setTab] = useState(readTab);

  // Ein Reiter ohne Inhalt (weder Zusatzzaehler noch Tempo-Daten) taucht gar nicht erst
  // auf - sonst fuehrte er ins Leere.
  const shown = parts.filter((id) => (id !== "fun" || fun || hasTempo) && (id !== "ghost" || (isMe && ghost)));
  if (shown.length === 0) return null;
  const activeId = shown.includes(tab) ? tab : shown[0];

  const bodies = {
    ratings: (
      <>
        {myRows.map((r) => (
          <div key={r.discipline} className="stat-row">
            <span className="stat-name">{t(r.discipline)}</span>
            <span className="rank-meta" style={{ marginRight: 10 }}>{r.spiele} {t("Spiele")}</span>
            <span className="stat-val">{fmtRating(r.rating)}</span>
          </div>
        ))}
        {myRows.length === 0 && <p className="hint">{t("Noch kein Rating - erst ein Match spielen!")}</p>}
        {/* Neues Layout (445.4): hier nur die eigenen Werte, Vergleich und Verlauf stehen in der Statistik */}
        {onOpenStats && myRows.length > 0 && (
          <button type="button" className="nums-to-stats" onClick={onOpenStats}>{t("Rangliste und Verlauf in der Statistik")} →</button>
        )}
      </>
    ),
    verlauf: <MyMatchHistory nickname={nickname} matches={matches} players={players} />,
    rekorde: <RecordsCard embedded extras={extras} catalog={catalog} earnedBadges={earnedBadges} />,
    headToHead: (
      <HeadToHeadCard embedded nickname={nickname} matches={matches} rangliste={rangliste} onOpenProfile={onOpenProfile}
        colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} />
    ),
    fun: (
      <>
        {hasTempo && (
          <>
            {speed.avgGameMs != null && (
              <div className="stat-row"><span className="stat-name"><Clock size={14} style={{ marginRight: 6, verticalAlign: -2, color: "var(--accent)" }} />{t("Ø Zeit pro Spiel")}</span>
                <span className="stat-val">{fmtDuration(speed.avgGameMs)}</span></div>
            )}
            {speed.avgBallMs != null && (
              <>
                <div className="stat-row"><span className="stat-name"><Clock size={14} style={{ marginRight: 6, verticalAlign: -2, color: "var(--accent)" }} />{t("Ø Zeit pro Kugel (14/1)")}</span>
                  <span className="stat-val">{fmtDuration(speed.avgBallMs)}</span></div>
                <div className="stat-row"><span className="stat-name"><Clock size={14} style={{ marginRight: 6, verticalAlign: -2, color: "var(--accent)" }} />{t("Hochgerechnet pro Rack")}</span>
                  <span className="stat-val">{fmtDuration(speed.avgRackMs)}</span></div>
              </>
            )}
          </>
        )}
        {fun && <p className="hint fun-note"><span className="fun-tag" style={{ marginLeft: 0 }}>FUN</span> {t("{n} Matches mit Zusatzzählern", { n: fun.n })}</p>}
        {fun && COUNTER_KEYS.map((k) => {
          const Icon = COUNTER_META[k].icon;
          const st = fun.stats[k];
          const avg = (Math.round(st.avg * 10) / 10).toString().replace(".", ",");
          return (
            <div key={k} className="stat-row">
              <span className="stat-name"><Icon size={14} style={{ marginRight: 6, verticalAlign: -2, color: "var(--accent)" }} />{t(COUNTER_META[k].label)}</span>
              <span className="rank-meta" style={{ marginRight: 10 }}>
                Ø {avg} · max {st.best}{st.rank != null && st.of > 1 ? ` · ${t("Platz")} ${st.rank}` : ""}
              </span>
              <span className="stat-val">{st.total}</span>
            </div>
          );
        })}
      </>
    ),
  };
  const pct = (n) => (Math.round(n * 10) / 10).toString().replace(".", ",");
  bodies.ghost = ghost && (
    <>
      <p className="hint">{t("Ghost-Training zählt nicht fürs Rating. Die Angaben trägst du selbst ein – wer hier schwindelt, betrügt nur sich selbst.")}</p>
      <div className="stat-row"><span className="stat-name">{t("Trainings gesamt")}</span><span className="stat-val">{ghost.total}</span></div>
      {ghost.discs.map((d) => (
        <div key={d.name} className="stat-row">
          <span className="stat-name">{t(d.name)}</span>
          <span className="rank-meta" style={{ marginRight: 10 }}>
            {d.wins}/{d.games} {t("gewonnen")} · Ø {pct(d.avg)} · max {d.best}
          </span>
          <span className="stat-val">{d.games}</span>
        </div>
      ))}
      {ghost.withCounters > 0 && <p className="hint fun-note">{t("Zusatzzähler aus {n} Trainings (deine Seite)", { n: ghost.withCounters })}</p>}
      {ghost.withCounters > 0 && ALL_KEYS.filter((k) => ghost.counters[k] > 0).map((k) => {
        const Icon = COUNTER_META[k].icon;
        return (
          <div key={k} className="stat-row">
            <span className="stat-name"><Icon size={14} style={{ marginRight: 6, verticalAlign: -2, color: "var(--accent)" }} />{t(COUNTER_META[k].label)}</span>
            <span className="rank-meta" style={{ marginRight: 10 }}>Ø {pct(ghost.counters[k] / ghost.withCounters)} {t("pro Training")}</span>
            <span className="stat-val">{ghost.counters[k]}</span>
          </div>
        );
      })}
    </>
  );
  const meta = {
    ratings: { tab: t("Ratings"), title: t("Ratings nach Disziplin"), icon: <Trophy size={15} /> },
    verlauf: { tab: t("Historie"), title: t("Match-Historie"), icon: <History size={15} />,
      info: t("Alle bestätigten Matches mit Ausgang und den Rating-Punkten, die das Match in seiner Disziplin gebracht oder gekostet hat (Doppel: Doppel-Rating). Gast-Matches und Walkover zählen nicht fürs Rating.") },
    rekorde: { tab: t("Rekorde"), title: t("Rekorde"), icon: <Star size={15} /> },
    headToHead: { tab: t("Gegner"), title: t("Head-to-Head (Match-Siege)"), icon: <Swords size={15} /> },
    fun: { tab: t("Fun"), title: t("Fun & Tempo"), icon: <PartyPopper size={15} />,
      info: t("Aus den optionalen Zusatzzählern (Fluke, Runout, Scratch, Foul): Summe, Schnitt pro Match, Bestwert in einem Match und dein Platz unter allen, die den Zähler benutzt haben. Zählt nur Einzel-Matches, in denen die Zähler benutzt wurden – reiner Spaß, ohne Einfluss auf Rating und Erfolge.") },
    ghost: { tab: t("Ghost"), title: t("Ghost-Training"), icon: <Ghost size={15} />,
      info: t("Deine Trainings gegen den Ghost: Spiele, Siege, Schnitt und Bestwert je Disziplin sowie deine Zusatzzähler. Nur du siehst das. Ghost-Spiele zählen nicht fürs Rating – die Werte gibst du selbst ein, wer schummelt, betrügt nur sich selbst.") },
  };

  // Seite "Meine Zahlen" (452.36): Liste der Bereiche, jeder eine eigene Unterseite
  if (paged) {
    const sub = page && shown.includes(page) ? page : null;
    if (!sub) {
      return <SubList label={t("Kapitel")} onOpen={onPage} items={shown.map((id) => ({ id, label: meta[id].title, icon: cloneElement(meta[id].icon, { size: 20 }) }))} />;
    }
    return (
      <>
        <SubHead title={meta[sub].title}>{meta[sub].info && <InfoButton title={meta[sub].title}>{meta[sub].info}</InfoButton>}</SubHead>
        <section className="stat-block">{bodies[sub]}</section>
      </>
    );
  }

  // Tab-Freak auf der Seite "Meine Zahlen": dieselbe Gestalt wie die Statistik - Kapitel-Leiste (Pillen) und darunter EINE Karte mit
  // Kopf (Symbol + Titel) und dem Inhalt des gewaehlten Kapitels.
  if (barMode) {
    return (
      <>
        <SegmentBar segments={shown.map((id) => ({ id, label: meta[id].tab }))} active={activeId}
          onChange={(id) => { setTab(id); writeTab(id); }} label={t("Kapitel")} storageKey="zahlen" />
        <section className="stat-block">
          <div className="stat-block-head">
            <h3>{meta[activeId].icon} <span className="stat-block-title-text">{meta[activeId].title}</span></h3>
            {meta[activeId].info && <div className="stat-block-head-actions"><InfoButton title={meta[activeId].title}>{meta[activeId].info}</InfoButton></div>}
          </div>
          {bodies[activeId]}
        </section>
      </>
    );
  }

  // Gestapelte Ansicht (Seite "Meine Zahlen"): alle Abschnitte untereinander statt als Reiter. Die Abschnittskoepfe sind
  // Geschwister der Inhalte im selben Behaelter und bleiben beim Scrollen oben, bis der naechste kommt (wie bei den Erfolgen).
  if (stacked) {
    return (
      <section className="stat-block numbers-stacked">
        {shown.map((id) => (
          <Fragment key={id}>
            <div className="num-section-head">{meta[id].icon}<span>{meta[id].title}</span></div>
            <div className="num-section-body">{bodies[id]}</div>
          </Fragment>
        ))}
      </section>
    );
  }

  return (
    <CardDeck inlineTabs roomy={roomy} icon={<BarChart3 size={17} />} title={isMe ? t("Meine Zahlen") : t("Zahlen")}
      tabs={shown.map((id) => ({ id, ...meta[id], render: () => bodies[id] }))}
      activeId={activeId} onActive={(id) => { setTab(id); writeTab(id); }}
      onHide={onHidePart ? () => onHidePart(activeId) : undefined} />
  );
}
