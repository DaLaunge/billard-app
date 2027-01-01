import { useState, useMemo, useEffect, Fragment, lazy, Suspense, useRef, useLayoutEffect } from "react";
import useAutoFlip from "../lib/useAutoFlip";
import useStatPrefs from "../lib/useStatPrefs";
import StoryBar from "./widgets/StoryBar";
import { Trophy, Gauge, Percent, Flame, FileText, Clock, Timer, History, Tv, Swords, Repeat, PersonStanding } from "lucide-react";
import { isNewLayout } from "../lib/uiLayout";
import { appConfirm } from "../lib/confirmDialog";
import ConfirmRoundButtons from "./widgets/ConfirmRoundButtons";
import { t } from "../lib/i18n";
import { computeStats } from "../lib/stats";
import { initials, fmtDate, fmtListDateTime, fmtDuration, isDoubles, mSide, sideNames, fmtRating } from "../lib/format";
import { computeSpeedStats } from "../lib/runLog";
import { DISC_LABEL, LIST_COUNT_OPTIONS, DEFAULT_LIST_COUNT, normalizeListCount, activeDisciplines } from "../lib/constants";
import { STAT_CARD_SCREEN, deckIds, foldedDeck, withoutFolded } from "../lib/cardLayout";
import { useCardLayout } from "../lib/useCardLayout";
import { useRevealOnScroll } from "../lib/useRevealOnScroll";
import { useFunnel, FunnelButton, FunnelPanel } from "./widgets/FilterFunnel";
import DiscBall from "./widgets/DiscBall";
import Ball from "./Ball";
import EntwicklungBlock from "./EntwicklungBlock";
import PlayerPicker from "./PlayerPicker";
import DecayBadge from "./widgets/DecayBadge";
import NickClubTag from "./widgets/NickClubTag";
import ImprintFooter from "./widgets/ImprintFooter";
import TournamentFlag from "./TournamentFlag";
import { SortableCardList } from "./widgets/SortableCards";
import SegmentBar from "./widgets/SegmentBar";
import StatFilterPills, { allowedNicks } from "./widgets/StatFilterPills";
import { useClubData } from "../lib/clubStore";
import { getListMode, getShowTimes, loadStatFilters, saveStatFilters, getListView, getRatingView, storeRatingView } from "../lib/uiPrefs";
import CardMenuButton from "./widgets/CardMenuButton";
import ShowAllCardsButton from "./widgets/ShowAllCardsButton";
import CardDeck from "./widgets/CardDeck";
import BonusPotCard from "./widgets/BonusPotCard";
// Beamer-Ansicht erst beim Oeffnen laden (eigener Chunk).
const BeamerView = lazy(() => import("./BeamerView"));
import Emoji from "./Emoji";
import PodFig from "./widgets/PodFig";

const MEDAL_EMOJI = ["🥇", "🥈", "🥉"];
// Die sechs Bestenlisten teilen sich EINE Karte (siehe CardDeck.jsx) - als
// Konstante, weil handleDragEnd sie schon braucht, bevor der Katalog der
// Listen weiter unten gebaut ist.
const LEADERBOARD_ID_LIST = deckIds("stats", "bestenlisten");

// Reiter-Auswahl der Bestenlisten-Karte: eine reine Anzeige-Gewohnheit
// dieses Geraets, gehoert also wie collapsedCards in den localStorage und
// nicht aufs Profil (siehe uiPrefs.js / CLAUDE.md).
const LEADERBOARD_TAB_KEY = "statLeaderboardTab";
const readTabPref = () => { try { return localStorage.getItem(LEADERBOARD_TAB_KEY) || null; } catch { return null; } };

// Gemeinsamer Listenkoerper aller Bestenlisten - stand bis 2026-09-30
// zweimal fast wortgleich da (LeaderboardBlock und RankingBlock).
// nameOf/valOf/extra sind der ganze Unterschied zwischen einer einfachen
// Wertliste und der Rangliste (Medaillen + Verfalls-Abzeichen).
//
// count/nearby kommen von AUSSEN (globale Auswahl ganz oben auf der Seite,
// siehe StatGlobalFilter) statt aus eigenem State - Nutzer-Feedback: jede
// Bestenliste hatte vorher ihre eigenen Top-3/10/Alle-Knoepfe, das waren zu
// viele Buttons. Die eigene Position bleibt trotzdem IMMER sichtbar - auch
// bei Top-3/Top-10, nicht nur als Zahl, sondern als echte Zeile mit
// Name/Wert (Beispiel: "wenn ich Platz 40 bin, will ich das trotzdem in der
// Top-3-Ansicht sehen"). Der eigene Rang wird deshalb IMMER aus der vollen,
// ungekuerzten "rows"-Liste ermittelt (nicht aus "visible") - liegt er
// ausserhalb der gerade sichtbaren Top-N, wird die eigene Zeile per Trenner
// angehaengt statt nur als Text erwaehnt.
// challengeable(name) / onChallenge(name): Herausfordern direkt aus der Rating-Rangliste (Paket 2, 2026-12-02) - ein Schwerter-Symbol
// NEBEN der Zeile (die Zeile ist selbst ein Knopf, ein Knopf im Knopf ist ungueltig). Nur wenn die Liste es anbietet (Reiter Rating).
// view (448.1/448.2, NUR neues Layout, Nutzer: Tabellen unuebersichtlich): "cards" zeigt jede Zeile als eigene Karte mit allen Spalten
// als beschriftete Werte (+ cardExtra, z. B. Spiele; ohne Spalten der eine Wert mit cardLabel). Die Wahl steht global in den
// Einstellungen (getListView in lib/uiPrefs.js), Standard sind Karten.
function LeaderboardRows({ rows: allRows, allow, nameOf, valOf, extra, medals, emptyText, me, colorOf, badgeOf, photoOf, onOpenProfile, cols, colVal, sortId, nearby, challengeable, onChallenge, view, cardExtra, cardLabel }) {
  const asCards = view === "cards";
  const cardVals = [
    ...(cols ? cols.map((c) => ({ id: c.id, label: c.label, val: (r) => colVal(r, c.id), on: c.id === sortId })) : [{ id: "v", label: cardLabel, val: valOf, on: true }]),
    ...(cardExtra || []).map((x) => ({ id: x.label, label: x.label, val: x.val, extra: true })),
  ];
  const [limit, setLimit] = useState(DEFAULT_LIST_COUNT);
  // Spieler-Filter der Filterleiste (443.3): nur Mitglieder der gewaehlten Clubs / die gewaehlten Spieler, Plaetze neu durchgezaehlt
  const rows = allow ? allRows.filter((r) => allow.has(nameOf(r))) : allRows;
  const myIndex = rows.findIndex((r) => nameOf(r) === me?.nickname);
  // Highscore (Top-Liste) oder "Meine Umgebung" (zwei Plaetze davor/dahinter) - Umschalter oben in der Liste.
  const showNearby = nearby && myIndex >= 0;
  const sliceStart = showNearby ? Math.max(0, myIndex - 2) : 0;
  const visible = showNearby ? rows.slice(sliceStart, myIndex + 3) : rows.slice(0, limit);
  const pinMyRow = !showNearby && myIndex >= limit;
  const rest = showNearby ? 0 : rows.length - limit;
  // Top 3 groesser, Plaetze 4+ etwas kleiner (nur in Listen mit Medaillen)
  const tier = (rank) => (!medals ? "" : rank < 3 ? " top" : " low");
  const ballSize = (rank) => (!medals ? 34 : rank < 3 ? 46 : 28);
  const card = (r, rank) => {
    const name = nameOf(r);
    const canDuel = onChallenge && challengeable?.(name);
    const btn = (
      <button key={name} type="button" className={"stat-card-row as-btn" + tier(rank) + (name === me?.nickname ? " mine" : "")} onClick={() => onOpenProfile(name)}>
        <span className="scr-head">
          <span className="medal">{medals && rank < 3 ? <Emoji e={MEDAL_EMOJI[rank]} /> : `${rank + 1}.`}</span>
          <Ball nick={name} color={colorOf(name)} label={initials(name)} badge={badgeOf(name)} photo={photoOf(name)} size={ballSize(rank)} />
          <span className="stat-name">{name}</span>
          <NickClubTag nickname={name} />
          {extra && <span className="stat-decay-slot">{extra(r)}</span>}
        </span>
        <span className="scr-vals" style={{ gridTemplateColumns: `repeat(${cardVals.length}, minmax(0, 1fr))` }}>
          {cardVals.map((v) => (
            <span key={v.id} className={"scr-val" + (v.on ? " on" : "") + (v.extra ? " extra" : "")}><b>{v.val(r)}</b>{v.label && <small>{v.label}</small>}</span>
          ))}
        </span>
      </button>
    );
    if (!canDuel) return btn;
    // Herausfordern als eigener Knopf oben rechts AUF der Karte (Knopf im Knopf ist ungueltig)
    return (
      <div key={name} className="stat-card-wrap">
        {btn}
        <button type="button" className="stat-duel" onClick={() => onChallenge(name)} title={t("Herausfordern")} aria-label={t("{name} herausfordern", { name })}><Swords size={15} /></button>
      </div>
    );
  };
  const row = (r, rank) => {
    if (asCards) return card(r, rank);
    const name = nameOf(r);
    const canDuel = onChallenge && challengeable?.(name);
    const btn = (
      <button key={name} className={"stat-row as-btn" + tier(rank) + (name === me?.nickname ? " mine" : "")} onClick={() => onOpenProfile(name)}>
        <span className="medal">{medals && rank < 3 ? <Emoji e={MEDAL_EMOJI[rank]} /> : `${rank + 1}.`}</span>
        <Ball nick={name} color={colorOf(name)} label={initials(name)} badge={badgeOf(name)} photo={photoOf(name)} size={ballSize(rank)} />
        <span className="stat-name">{name}</span>
        <NickClubTag nickname={name} />
        {cols
          ? cols.map((c) => <span key={c.id} className={"stat-val stat-col" + (c.id === sortId ? "" : " dim")}>{colVal(r, c.id)}</span>)
          : <span className="stat-val">{valOf(r)}</span>}
        {extra && <span className="stat-decay-slot">{extra(r)}</span>}
      </button>
    );
    if (!onChallenge) return btn;
    return (
      <div key={name} className="stat-row-wrap">
        {btn}
        {canDuel
          ? <button type="button" className="stat-duel" onClick={() => onChallenge(name)} title={t("Herausfordern")} aria-label={t("{name} herausfordern", { name })}><Swords size={15} /></button>
          : <span className="stat-duel-gap" aria-hidden="true" />}
      </div>
    );
  };
  // Siegerpodest: Plaetze 1-3 als Podest (2 links, 1 Mitte erhoeht, 3 rechts), Rest darunter kompakt
  const [prefs] = useStatPrefs();
  const podAnim = prefs.anim;
  const podium = prefs.podium && !!medals && !showNearby && rows.length >= 3;
  const podiumVal = (r) => (cols ? colVal(r, sortId ?? cols[0].id) : valOf(r));
  const podiumNode = podium && (
    <div className="lb-podium">
      {[1, 0, 2].map((i) => {
        const r = rows[i]; const name = nameOf(r);
        return (
          <button key={name} type="button" className={"lb-pod lb-pod-" + (i + 1) + (name === me?.nickname ? " mine" : "")} onClick={() => onOpenProfile(name)}>
            {podAnim && (
              <span className="lb-confetti" aria-hidden="true">
                {Array.from({ length: 7 }, (_, k) => <i key={k} style={{ "--k": k }} />)}
              </span>
            )}
            <PodFig animate={podAnim} color={colorOf(name)} big={i === 0} head={<Ball nick={name} color={colorOf(name)} label={initials(name)} badge={badgeOf(name)} photo={photoOf(name)} size={i === 0 ? 64 : 50} />} />
            <span className="lb-pod-step"><Emoji e={MEDAL_EMOJI[i]} /><span className="lb-pod-name">{name}</span><span className="lb-pod-val">{podiumVal(r)}</span></span>
          </button>
        );
      })}
    </div>
  );
  const listRows = podium ? visible.slice(3 - sliceStart) : visible;
  return (
    <>
      {cols && !asCards && (
        <div className="stat-colhead">
          {cols.map((c) => <span key={c.id} className={"stat-colbtn" + (c.id === sortId ? " active" : "")}>{c.label}</span>)}
        </div>
      )}
      {myIndex < 0 && rows.length > 0 && <p className="stat-my-rank hint">{t("Du bist in dieser Liste nicht vertreten.")}</p>}
      {visible.length === 0 && <p className="hint">{emptyText || t("Noch keine Daten.")}</p>}
      {podiumNode}
      {asCards ? (
        <div className="stat-cards">{listRows.map((r, i) => row(r, sliceStart + (podium ? 3 : 0) + i))}</div>
      ) : listRows.map((r, i) => row(r, sliceStart + (podium ? 3 : 0) + i))}
      {pinMyRow && (
        <>
          <div className="stat-row-sep">···</div>
          {asCards ? <div className="stat-cards">{row(rows[myIndex], myIndex)}</div> : row(rows[myIndex], myIndex)}
        </>
      )}
      {rest > 0 && (
        <button type="button" className="chip more-btn" onClick={() => setLimit((l) => l + 20)}>
          {t("Mehr anzeigen")} ({rest})
        </button>
      )}
    </>
  );
}

// Merkt sich waehrend des Durchschaltens die groesste Hoehe, damit die Seite darunter nicht springt
function KeepHeight({ active, children, ...rest }) {
  const ref = useRef(null);
  const max = useRef(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.minHeight = "";
    if (!active) { max.current = 0; return; }
    max.current = Math.max(max.current, el.offsetHeight);
    el.style.minHeight = max.current + "px";
  });
  return <div ref={ref} {...rest}>{children}</div>;
}

// Spielehistorie: war urspruenglich Teil dieser Seite, wanderte bei der
// Nav-Umstellung (Uebersicht+Statistik -> Statistik, Live bekam eigenen
// Fokus) komplett in den Live-Tab - Nutzer-Feedback holte sie explizit
// wieder zurueck ("wo ist die Spielehistorie verschwunden? Ich wollte sie
// in den Statistiken in der mittleren Spalte ganz unten haben"), diesmal
// dauerhaft hier statt zusaetzlich auf Live dupliziert. Eigene Komponente
// aus demselben Grund wie LeaderboardDeck/RecordsBoard oben: sonst
// verliert ihr lokaler Filter-State bei jedem Render der Eltern-
// Komponente seine Identitaet.
function MatchHistoryBlock({ matches, players, me, onOpenProfile, onOpenProtokoll, onHide, discFilter, modeFilter, allow, view, colorOf, badgeOf, photoOf }) {
  const asCards = view === "cards";
  const [filterPlayer, setFilterPlayer] = useState("");
  const [filterResult, setFilterResult] = useState("all"); // all | win | loss
  // Disziplin und Einzel/Doppel kommen aus der gemeinsamen Filterleiste (StatFilterBar).
  const filterDisc = discFilter === "Gesamt" ? "all" : discFilter;
  const filterMode = modeFilter;
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [matchCount, setMatchCount] = useState(DEFAULT_LIST_COUNT);
  const [hideTournament, setHideTournament] = useState(false);

  const filteredMatches = useMemo(() => {
    return [...matches]
      .filter((m) => {
        if (hideTournament && (m.tournament_id || m.winner_stays_session_id)) return false;
        if (filterPlayer) {
          const isP1 = m.p1?.nickname === filterPlayer || m.p1b?.nickname === filterPlayer;
          const isP2 = m.p2?.nickname === filterPlayer || m.p2b?.nickname === filterPlayer;
          if (!isP1 && !isP2) return false;
          if (filterResult !== "all") {
            const won = isP1 ? m.score1 > m.score2 : m.score2 > m.score1;
            if (filterResult === "win" && !won) return false;
            if (filterResult === "loss" && won) return false;
          }
        }
        // Disziplin und Einzel/Doppel sind zwei unabhaengige Filter - "8 Ball im
        // Doppel" ist eine gueltige Auswahl.
        if (allow && ![m.p1, m.p1b, m.p2, m.p2b].some((x) => x && allow.has(x.nickname))) return false;
        if (filterMode === "single" && isDoubles(m)) return false;
        if (filterMode === "double" && !isDoubles(m)) return false;
        if (filterDisc !== "all" && m.discipline !== filterDisc) return false;
        const day = m.played_at.slice(0, 10);
        if (dateFrom && day < dateFrom) return false;
        if (dateTo && day > dateTo) return false;
        return true;
      })
      .sort((a, b) => new Date(b.played_at) - new Date(a.played_at));
  }, [matches, hideTournament, filterPlayer, filterResult, filterDisc, filterMode, dateFrom, dateTo, allow]);

  const visibleMatches = matchCount === "all" ? filteredMatches : filteredMatches.slice(0, matchCount);
  const filtersActive = !!(filterPlayer || dateFrom || dateTo || hideTournament);
  const resetFilters = () => {
    setFilterPlayer(""); setFilterResult("all"); setDateFrom(""); setDateTo("");
    setMatchCount(DEFAULT_LIST_COUNT); setHideTournament(false);
  };

  const funnel = useFunnel();
  // Kurzfassung der Filter fuer den Kartenkopf, nur wenn etwas vom Standard
  // abweicht. Passt sie nicht in wenige Zeichen (ein langer Spielername), wird
  // sie zur Anzahl - sonst kuerzte sie am Handy den Titel.
  // Jeder Eintrag: text (zaehlt fuer die Laenge) und node (was gezeigt wird -
  // die Disziplin als Kugel statt als Kuerzel).
  const bit = (text, node = text) => (text ? { text, node } : null);
  const filterBits = [
    bit(filterPlayer || null),
    filterPlayer && filterResult !== "all" ? bit(filterResult === "win" ? t("Siege") : t("Niederlagen")) : null,
    hideTournament ? bit(t("ohne Turnier")) : null,
    dateFrom || dateTo ? bit(t("Zeitraum")) : null,
  ].filter(Boolean);
  const filterPillLength = filterBits.map((b) => b.text).join(" · ").length;
  const filterPill = filterBits.length === 0 ? null
    : filterPillLength <= 14
      ? filterBits.map((b, i) => <Fragment key={i}>{i > 0 && " · "}{b.node}</Fragment>)
      : t("{n} Filter", { n: filterBits.length });

  // Zeilen blenden sich beim Hineinscrollen ein - die Liste geht bis
  // "Alle" und wird dann sehr lang (siehe lib/useRevealOnScroll.js).
  // Schluessel = die ids der gezeigten Zeilen, NICHT nur deren Anzahl: Schaltet
  // man "Turniermatches ausblenden" an und wieder aus, bleibt die Anzahl bei 10,
  // die Zeilen sind aber neu eingehaengt (ohne is-in, also opacity 0) - der
  // Haken lief nicht erneut und die Liste blieb leer mit riesigen Luecken.
  const listRef = useRevealOnScroll([visibleMatches.map((m) => m.id).join()]);

  return (
    <section className="stat-block" ref={listRef}>
      <div className="stat-block-head">
        <h3><History size={17} /> <span className="stat-block-title-text">{t("Letzte Matches")}</span>
          {filterPill && <span className="deck-filter-pill">{filterPill}</span>}
        </h3>
        <div className="stat-block-head-actions">
          <CardMenuButton onHide={onHide} />
          {<FunnelButton funnel={funnel} label={t("Filter")} />}
        </div>
      </div>
      {(
      <>
      {/* Alle Filter hinter dem Trichter (Nutzer-Feedback 2026-09-30: "so wie bei
          den ueblichen Statistiken") - vorher standen fuenf Filterzeilen
          dauerhaft ueber der Liste, vor dem ersten Match. Die Anzahl-Chips
          (10/20/50/100/Alle) sind bewusst mit hineingewandert, so wie Top-N
          bei den Bestenlisten. Die Zeile "x von y Matches" bleibt sichtbar. */}
      <FunnelPanel funnel={funnel} onReset={filtersActive ? resetFilters : undefined}>
        <div className="match-filters" style={{ marginBottom: 0 }}>
          <PlayerPicker players={players} matches={matches} me={me} allowAll
            value={filterPlayer || null}
            onSelect={(nick) => { setFilterPlayer(nick || ""); setFilterResult("all"); }} />
          {filterPlayer && (
            <div className="chips small" style={{ marginBottom: 0 }}>
              {["all", "win", "loss"].map((r) => (
                <button key={r} className={"chip" + (filterResult === r ? " active" : "")} onClick={() => setFilterResult(r)}>
                  {r === "all" ? t("Alle") : r === "win" ? t("Siege") : t("Niederlagen")}
                </button>
              ))}
            </div>
          )}
          <div className="chips small" style={{ marginBottom: 0 }}>
            <button className={"chip" + (hideTournament ? " active" : "")} onClick={() => setHideTournament((h) => !h)}>
              {t("Turniermatches ausblenden")}
            </button>
          </div>
          <div className="date-range">
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label={t("Von")} />
            <span>{t("bis")}</span>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label={t("Bis")} />
          </div>
        </div>
      </FunnelPanel>
      <p className="filter-count">
        {t("{shown} von {total} Matches", { shown: visibleMatches.length, total: filteredMatches.length })}
      </p>

      {asCards && (
        // Karten (448.3, nur neues Layout, globale Einstellung "Bestenlisten als Karten"): je Match eine Karte -
        // oben Datum, Disziplin, Turnierfahne, Protokoll; darunter Seite 1 | Ergebnis | Seite 2 mit Kugeln, Sieger hervorgehoben.
        <div className="stat-cards match-cards">
          {visibleMatches.map((m) => {
            const side = (no) => {
              const won = no === 1 ? m.score1 > m.score2 : m.score2 > m.score1;
              return (
                <span className={"mc-side" + (no === 2 ? " right" : "") + (won ? " won" : "")}>
                  {sideNames(m, no).map((n) => (
                    <button key={n} type="button" className="mc-player" onClick={() => onOpenProfile(n)}>
                      <Ball nick={n} color={colorOf(n)} label={initials(n)} badge={badgeOf(n)} photo={photoOf(n)} size={30} />
                      <span className="mc-name">{n}</span>
                      <NickClubTag nickname={n} />
                    </button>
                  ))}
                </span>
              );
            };
            const mine = me && [m.p1, m.p1b, m.p2, m.p2b].some((x) => x?.nickname === me.nickname);
            return (
              <div key={m.id} className={"stat-card-row match-card" + (mine ? " mine" : "")}>
                <span className="mc-top">
                  <DiscBall disc={m.discipline} size={16} />
                  <span className="mc-date">{fmtListDateTime(m.played_at)}</span>
                  <TournamentFlag match={m} />
                  {(m.run_log?.length > 0 || m.tournament_id) && (
                    <button className="m-download" onClick={() => onOpenProtokoll(m)} aria-label={t("Protokoll ansehen")} title={t("Protokoll ansehen")}>
                      <FileText size={15} />
                    </button>
                  )}
                </span>
                <span className="mc-body">
                  {side(1)}
                  <b className="mc-score">
                    <span className={m.score1 > m.score2 ? "m-win" : undefined}>{m.score1}</span>
                    <span className="mc-colon">:</span>
                    <span className={m.score2 > m.score1 ? "m-win" : undefined}>{m.score2}</span>
                  </b>
                  {side(2)}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {!asCards && visibleMatches.map((m) => (
        // Gleiche Spalten wie die Historie unter "Meine Zahlen" (.mh-row): Datum, Disziplin-Kugel, Begegnung, Aktionen.
        // Die Klasse bleibt konstant (reveal), die Datumsbreite kommt ueber eine CSS-Variable.
        <div key={m.id} className="match-row mm-row reveal" style={{ "--mm-date": getShowTimes() ? "9.6em" : "6em" }}>
          <span className="mh-date">{fmtListDateTime(m.played_at)}</span>
          <span className="mh-disc"><DiscBall disc={m.discipline} size={16} /></span>
          <span className="m-txt">
            {sideNames(m, 1).map((n, i) => (
              <span key={n}>{i > 0 && " & "}<button className="name-link" onClick={() => onOpenProfile(n)}>{n}</button><NickClubTag nickname={n} /></span>
            ))}
            {/* Der Sieger ist eingefaerbt, statt dass man zwei Zahlen
                vergleichen muss (Nutzer-Vorgabe: lieber visuell). --win ist
                dafuer die richtige Farbe: sie ist laut Farbsystem
                ausdruecklich KEINE Themenfarbe, sondern steht ueberall in
                der App fuer "gewonnen". */}
            {" "}<b className="m-score">
              <span className={m.score1 > m.score2 ? "m-win" : undefined}>{m.score1}</span>
              :
              <span className={m.score2 > m.score1 ? "m-win" : undefined}>{m.score2}</span>
            </b>{" "}
            {sideNames(m, 2).map((n, i) => (
              <span key={n}>{i > 0 && " & "}<button className="name-link" onClick={() => onOpenProfile(n)}>{n}</button><NickClubTag nickname={n} /></span>
            ))}
          </span>
          <span className="mm-actions">
            <TournamentFlag match={m} />
            {/* Nutzer-Feedback: der "?"-Notiz-Button (siehe MatchProtokollScreen.jsx)
                war unerreichbar, weil dieser Link zur Protokoll-Ansicht bisher nur
                bei VORHANDENEM run_log erschien - genau dort, wo eine
                Turnierleitungs-Schnelleingabe (also KEIN run_log) am ehesten eine
                Notiz braucht, kam man gar nicht erst hin. Bei Turniermatches
                deshalb auch ohne run_log anzeigen. */}
            {(m.run_log?.length > 0 || m.tournament_id) && (
              <button className="m-download" onClick={() => onOpenProtokoll(m)} aria-label={t("Protokoll ansehen")} title={t("Protokoll ansehen")}>
                <FileText size={15} />
              </button>
            )}
          </span>
        </div>
      ))}
      {filteredMatches.length > visibleMatches.length && (
        <button type="button" className="chip more-btn" onClick={() => setMatchCount(visibleMatches.length + 20 >= filteredMatches.length ? "all" : visibleMatches.length + 20)}>
          {t("Mehr anzeigen")} ({filteredMatches.length - visibleMatches.length})
        </button>
      )}
      {filteredMatches.length === 0 && (
        <p className="hint">{filtersActive ? t("Keine Matches fuer diese Filter.") : t("Noch keine bestaetigten Matches.")}</p>
      )}
      </>
      )}
    </section>
  );
}

export default function StatistikScreen({ matches, onOpenProfile, onOpenProtokoll, colorOf, badgeOf, photoOf, snapshots, players, rangliste, me, challenges,
  catalog, earnedBadges, onInvite, disciplines, pending, onConfirm, myOpenReports, onSetCardLayout, toast, onReload, onChallenge }) {
  const [beamer, setBeamer] = useState(false);
  // Kartenreihenfolge, Spaltenwahl und Sichtbarkeit liegen zusammen in EINEM
  // Zustand (useCardLayout, siehe dort) und werden direkt am Spielerprofil
  // gespeichert - kein useEffect-Resync mit der Server-Antwort noetig, weil
  // dieser Screen bei jedem Tab-Wechsel komplett neu gemountet wird (siehe
  // tab-basiertes Rendering in App.jsx) und den frischen Wert dann einfach
  // neu initialisiert. Optimistisches Update samt Rollback und dem einen
  // Schritt "Rueckgaengig" steckt ebenfalls im Hook. Reihenfolge und Spalte
  // bleiben zwei unabhaengige Werte (siehe cardLayout.js Stufe 4) - der
  // Spalten-Knopf aendert nur die Spalte, Ziehen beides.
  const cards = useCardLayout(STAT_CARD_SCREEN, me.card_layout, onSetCardLayout, toast);
  // Ziehen: gemeinsame Mechanik aller Bildschirme (widgets/SortableCards.jsx, lib/cardDrag.js - 300 ms halten, Maus- und
  // Touch-Sensor getrennt, nie aus Eingabefeldern). Eine Spalte, eine Liste: Ziehen aendert nur die Reihenfolge.

  // Globale Auswahl (Disziplin, Einzel/Doppel, Meine Umgebung). Seit 441.1 per Schalter "Filter merken" (Einstellungen -> App-Verhalten,
  // lib/uiPrefs.js): aus = nach dem Neustart der App wieder ungefiltert (alle Disziplinen, Einzel + Doppel), innerhalb einer Sitzung bleibt
  // die Wahl; an = auch ueber den Neustart. Disziplin und Einzel/Doppel sind zwei getrennte Achsen.
  const savedFilters = useMemo(() => loadStatFilters(), []);
  const [globalDisc, setGlobalDisc] = useState(() => savedFilters?.disc || "Gesamt");
  const [globalMode, setGlobalMode] = useState(() => (["single", "double", "both"].includes(savedFilters?.mode) ? savedFilters.mode : "both"));
  // Gemerkte Disziplin, die es nicht mehr gibt -> alle Disziplinen
  useEffect(() => { if (globalDisc !== "Gesamt" && disciplines.length && !disciplines.includes(globalDisc)) setGlobalDisc("Gesamt"); }, [globalDisc, disciplines]);
  useEffect(() => { try { localStorage.removeItem("statGlobalDisc"); localStorage.removeItem("statGlobalMode"); localStorage.removeItem("statGlobalNearby"); } catch { /* ignore */ } }, []);
  // Welche Rating-"Disziplin" die Auswahl trifft. Seit supabase/2026-10-24_discipline_ratings.sql gibt es je
  // Disziplin D drei Staende: 'D' (nur Einzel), 'Doppel:D' (nur Doppel), 'Gesamt:D' (Einzel + Doppel); ueber alle
  // Disziplinen 'Einzel', 'Doppel', 'Gesamt'. Fehlen die Zeilen (Migration noch nicht eingespielt), greift der
  // alte Rueckfall: Doppel -> 'Doppel' (alle Disziplinen), Beides -> 'D' bzw. 'Gesamt'.
  const hasEinzelRating = useMemo(() => rangliste.some((r) => r.discipline === "Einzel"), [rangliste]);
  const hasDiscRatings = useMemo(() => rangliste.some((r) => r.discipline.startsWith("Gesamt:")), [rangliste]);
  const ratingDisc = globalDisc === "Gesamt"
    ? (globalMode === "double" ? "Doppel" : (globalMode === "single" && hasEinzelRating) ? "Einzel" : "Gesamt")
    : (!hasDiscRatings ? (globalMode === "double" ? "Doppel" : globalDisc)
      : globalMode === "double" ? "Doppel:" + globalDisc
      : globalMode === "both" ? "Gesamt:" + globalDisc : globalDisc);

  // Meiste Siege/Beste Siegquote/Aktuelle Serien nach Disziplin UND Einzel/
  // Doppel: die Disziplin filtert die Matches, der Modus sagt computeStats(),
  // welche Art zaehlt (Doppel zaehlt fuer alle vier Beteiligten).
  const discFilteredMatches = useMemo(
    () => (globalDisc === "Gesamt" ? matches : matches.filter((m) => m.discipline === globalDisc)),
    [matches, globalDisc]
  );
  const stats = useMemo(() => computeStats(discFilteredMatches, globalMode), [discFilteredMatches, globalMode]);
  const topWins = useMemo(() => Object.values(stats).sort((a, b) => b.siege - a.siege), [stats]);
  const topQuote = useMemo(
    () => Object.values(stats).filter((p) => p.spiele >= 10).sort((a, b) => b.quote - a.quote),
    [stats]
  );
  const topStreak = useMemo(
    () => Object.values(stats).filter((p) => p.streak > 0).sort((a, b) => b.streak - a.streak),
    [stats]
  );

  // Spielgeschwindigkeit: unabhaengig von der globalen Disziplin-Auswahl,
  // weil die beiden Werte je schon fix auf eine Protokoll-Art festgelegt
  // sind (Zeit/Spiel nur bei 8/9/10-Ball-Zaehler-Protokollen, Zeit/Kugel nur
  // bei 14/1) - "Doppel" waere hier immer leer, genau wie beim Verlaufs-
  // Graphen gibt es daher bewusst keine Kopplung an globalDisc.
  //
  // KEIN Mindest-Match-Filter wie bei "Beste Siegquote" (dort >= 10 Spiele):
  // gueltige Zeitstempel gibt es nur bei Matches, die live ueber den
  // digitalen Zaehler gespielt wurden (nicht bei nachgetragenen/manuell
  // erfassten Matches) UND deren Tempo die Plausibilitaetsgrenze in
  // ballSpeedSums()/gameSpeedSums() besteht (lib/runLog.js) - das ist schon
  // ein deutlich kleinerer, aber dafuer verlaesslicher Pool. Ein zusaetzliches
  // ">= 3 Matches" liess die Listen praktisch immer leer bleiben (Nutzer-
  // Feedback: "egal was ich einstelle, keine Werte"), weil kaum ein Spieler
  // bisher so viele qualifizierende Matches hat - avgGameMs/avgBallMs sind
  // bereits null ohne jeden Treffer, das reicht als Filter.
  // Seit 421.8 folgt das Tempo der gemeinsamen Filterleiste (Disziplin + Einzel/Doppel); vorher
  // ignorierte es sie und zeigte bei JEDER Disziplin dieselben Zeiten.
  const speedMatches = useMemo(
    () => discFilteredMatches.filter((m) => (globalMode === "single" ? !isDoubles(m) : globalMode === "double" ? isDoubles(m) : true)),
    [discFilteredMatches, globalMode]
  );
  const speedStats = useMemo(
    () => players.map((p) => ({ name: p.nickname, ...computeSpeedStats(speedMatches, p.id) })),
    [players, speedMatches]
  );
  const topGameSpeed = useMemo(
    () => speedStats.filter((p) => p.avgGameMs != null).sort((a, b) => a.avgGameMs - b.avgGameMs),
    [speedStats]
  );
  const topBallSpeed = useMemo(
    () => speedStats.filter((p) => p.avgBallMs != null).sort((a, b) => a.avgBallMs - b.avgBallMs),
    [speedStats]
  );

  // Rating-Veraenderung der letzten 30 Tage je Spieler in der gewaehlten Disziplin (ratingDisc, wie die Rangliste): Spalte "30 Tage"
  // der Rating-Liste. Bis 444.1 war das der eigene Reiter "Aufsteiger" (nur Zuwachs > 0); seit 445.1 eine sortierbare Spalte, damit die
  // Statistik weniger Kapitel hat. Vergleich: aktuelles Rating gegen den juengsten Snapshot am oder vor dem Stichtag; wer damals noch
  // keinen hatte, bekommt keinen Wert ("–").
  const gain30 = useMemo(() => {
    const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const idToNick = new Map(players.map((pl) => [pl.id, pl.nickname]));
    const base = new Map();
    snapshots.forEach((sn) => {
      if (sn.discipline !== ratingDisc || sn.snap_date > cutoff) return;
      const cur = base.get(sn.player_id);
      if (!cur || sn.snap_date >= cur.day) base.set(sn.player_id, { day: sn.snap_date, rating: Number(sn.rating) });
    });
    const baseByNick = new Map();
    base.forEach((v, pid) => { const n = idToNick.get(pid); if (n) baseByNick.set(n, v.rating); });
    const out = new Map();
    rangliste.forEach((r) => { if (r.discipline === ratingDisc && baseByNick.has(r.nickname)) out.set(r.nickname, Math.round((r.rating - baseByNick.get(r.nickname)) * 10) / 10); });
    return out;
  }, [snapshots, players, rangliste, ratingDisc]);
  const [statPrefs, setStatPref] = useStatPrefs();

  // Registry aller per Drag & Drop sortierbaren Karten dieser Seite - IDs muessen zu cardLayout.js passen.
  // Es gibt nur EINE Spalte, die Reihenfolge ist cards.visibleOrder.
  const [globalNearby, setGlobalNearby] = useState(() => !!savedFilters?.nearby);
  useEffect(() => { saveStatFilters({ disc: globalDisc, mode: globalMode, nearby: globalNearby }); }, [globalDisc, globalMode, globalNearby]);
  // Spieler-Filter (443.3, Nutzer: die gewaehlten Spieler sollen immer gleich bleiben): IMMER gespeichert, unabhaengig von "Filter merken"
  const [playerFilter, setPlayerFilterState] = useState(() => {
    try { const v = JSON.parse(localStorage.getItem("statPlayerFilter") || "null"); if (v && Array.isArray(v.clubs) && Array.isArray(v.players)) return v; } catch { /* ignore */ }
    return { clubs: [], players: [] };
  });
  const setPlayerFilter = (v) => { setPlayerFilterState(v); try { localStorage.setItem("statPlayerFilter", JSON.stringify(v)); } catch { /* ignore */ } };
  const clubData = useClubData();
  const allow = useMemo(() => allowedNicks(playerFilter, clubData, players), [playerFilter, clubData, players]);
  // Spieler im Verlauf-Diagramm (453.1): ein eigener Zustand - dazugewaehlte kommen zur Umgebung dazu, entfernte bleiben weg.
  // Bewusst getrennt vom Filter der Listen, sonst stuende dort nach dem Dazuwaehlen nur noch dieser eine Spieler.
  const [chartPick, setChartPickState] = useState(() => {
    try { const v = JSON.parse(localStorage.getItem("statChartPlayers") || "null"); if (v && Array.isArray(v.add) && Array.isArray(v.hidden)) return v; } catch { /* ignore */ }
    return { add: [], hidden: [] };
  });
  const setChartPick = (v) => { setChartPickState(v); try { localStorage.setItem("statChartPlayers", JSON.stringify(v)); } catch { /* ignore */ } };
  const chartClubs = useMemo(() => allowedNicks({ clubs: playerFilter.clubs, players: [] }, clubData, players), [playerFilter.clubs, clubData, players]);
  const chartNicks = useMemo(() => {
    const nickOf = new Map((players || []).map((p) => [p.id, p.nickname]));
    return { add: chartPick.add.map((id) => nickOf.get(id)).filter(Boolean), hidden: chartPick.hidden.map((id) => nickOf.get(id)).filter(Boolean) };
  }, [chartPick, players]);
  const idOfNick = (n) => players.find((p) => p.nickname === n)?.id;
  const chartAdd = (n) => { const id = idOfNick(n); if (id) setChartPick({ add: [...chartPick.add.filter((x) => x !== id), id], hidden: chartPick.hidden.filter((x) => x !== id) }); };
  const chartRemove = (n) => { const id = idOfNick(n); if (id) setChartPick({ add: chartPick.add.filter((x) => x !== id), hidden: [...chartPick.hidden.filter((x) => x !== id), id] }); };
  // Die Spieler-Pille waehlt im Kapitel "Verlauf" fuer das Diagramm
  const setChartFromPill = (v) => {
    if (!v.clubs.length && !v.players.length) { setPlayerFilter({ ...playerFilter, clubs: [] }); setChartPick({ add: [], hidden: [] }); return; }
    setPlayerFilter({ ...playerFilter, clubs: v.clubs });
    setChartPick({ add: v.players, hidden: chartPick.hidden.filter((id) => !v.players.includes(id)) });
  };
  const [filterOpen, setFilterOpen] = useState(null);
  const [barEl, setBarEl] = useState(null);
  // EINE Rangliste mit "Sortiert nach" (452.24, Nutzer: zu viele Tabs) statt der Kapitel Rating / Siege / Tempo. Was waehlbar ist,
  // folgt den sichtbaren Katalog-Teilen. Seit 454.4 (Nutzer) schaltet sie wie eine Story durch ALLE diese Statistiken.
  const boardParts = foldedDeck(cards.visibleOrder, LEADERBOARD_ID_LIST).parts;
  const sortOptions = [
    ["rating", "Rating", ["rangliste"]], ["gain", "30 Tage", ["rangliste"]], ["siege", "Siege", ["meisteSiege"]],
    ["quote", "Quote", ["besteSiegquote"]], ["streak", "Serie", ["aktuelleSerien"]], ["tempo", "Tempo", ["schnellstesTempo", "schnellste141"]],
  ].filter(([, , ids]) => ids.some((id) => boardParts.includes(id)));
  // Durchgeschaltet wird nur, was auch etwas zu zeigen hat
  const hasData = (id) => (id === "gain" ? gain30.size > 0 : id === "tempo" ? (globalDisc === "14/1 Endlos" ? topBallSpeed : topGameSpeed).length > 0
    : id === "rating" ? rangliste.some((r) => r.discipline === ratingDisc && r.aktiv && !r.ruhend)
    : Object.values(stats).some((p) => id !== "quote" || p.spiele >= 10));
  const cycle = sortOptions.filter(([id]) => hasData(id));
  const nextView = (cur) => {
    const at = sortOptions.findIndex(([id]) => id === cur);
    const after = [...sortOptions.slice(at + 1), ...sortOptions.slice(0, at + 1)].find(([id]) => hasData(id));
    return after ? after[0] : cur;
  };
  const flip = useAutoFlip(nextView, () => {
    const v = getRatingView();
    if (v) return v;
    try { const old = localStorage.getItem("statSort"); if (old) return old; } catch { /* ignore */ }
    const tab = readTabPref();
    return tab === "aufsteiger" ? "gain" : tab === "siege" || tab === "tempo" ? tab : "rating";
  }, statPrefs.flip && cycle.length > 1);
  const sortValue = sortOptions.some(([id]) => id === flip.value) ? flip.value : sortOptions[0]?.[0] || "rating";
  const sortGroup = sortValue === "tempo" ? "tempo" : ["siege", "quote", "streak"].includes(sortValue) ? "siege" : "rangliste";
  const ratingSort = sortValue === "gain" ? "gain" : "rating";
  const flipRunning = statPrefs.flip && !flip.pinned && cycle.length > 1;
  // Ohne Wechsel bleibt der sichtbare Wert auch nach Neuladen stehen (454.2, Nutzer)
  useEffect(() => { if (!statPrefs.flip) storeRatingView(sortValue); }, [statPrefs.flip, sortValue]);
  // selbst gewaehlt = bleibt dauerhaft stehen: der Wechsel geht aus (wieder einschaltbar ueber das Pfeil-Symbol)
  const pickSort = (v) => {
    flip.pick(v);
    storeRatingView(v);
    if (statPrefs.flip) setStatPref("flip", false);
  };
  const siegeSort = sortGroup === "siege" ? sortValue : "siege";
  // Bestenlisten als Karten oder Liste (448.2, nur neues Layout, global in den Einstellungen, Standard Karten)
  const [listView] = useState(() => (isNewLayout() ? getListView() : "table"));
  const siegeRows = useMemo(() => {
    const all = Object.values(stats);
    const qual = (p) => p.spiele >= 10;
    const key = {
      siege: (p) => p.siege,
      quote: (p) => (qual(p) ? p.quote : -1),
      streak: (p) => p.streak,
    }[siegeSort];
    return all.filter((p) => p.spiele > 0)
      .sort((a, b) => key(b) - key(a) || b.siege - a.siege || a.name.localeCompare(b.name));
  }, [stats, siegeSort]);
  const cardHide = (id) => ({ onHide: () => cards.hideCard(id) });
  // Katalog der sechs Bestenlisten. Die Reihenfolge hier ist nur ein
  // Rueckfall - welche Listen es als Reiter gibt und in welcher Reihenfolge,
  // entscheidet die gespeicherte Kartenreihenfolge (siehe leaderboardBoards
  // weiter unten).
  const leaderboardById = {
    rangliste: {
      id: "rangliste", tab: t("Rating"), title: t("Rangliste"), icon: <Gauge size={15} />, medals: true,
      // Seit 440.3 (Abstimmung 2026-12-03) zaehlt jedes Rating ab dem ersten Spiel voll: eine Liste nach Rating, Medaillen
      // fuer alle, kein "vorlaeufig"-Kennzeichen. Eigene Sortierung, weil die Reihenfolge der View-Zeilen kein Vertrag ist.
      rows: rangliste.filter((r) => r.discipline === ratingDisc && r.aktiv && !r.ruhend)
        .sort((x, y) => (ratingSort === "gain" ? (gain30.get(y.nickname) ?? -Infinity) - (gain30.get(x.nickname) ?? -Infinity) : 0) || y.rating - x.rating),
      nameOf: (r) => r.nickname, valOf: (r) => fmtRating(r.rating),
      cols: [{ id: "rating", label: t("Rating") }, { id: "gain", label: t("30 Tage") }],
      colVal: (r, id) => {
        if (id === "rating") return fmtRating(r.rating);
        const g = gain30.get(r.nickname);
        return g == null ? "–" : (g > 0 ? "+" : "") + fmtRating(g);
      },
      sortId: ratingSort,
      extra: (r) => <DecayBadge player={r} iconSize={15} />,
      emptyText: t("Noch keine Ratings in dieser Disziplin."),
      info: t("Rating nach einem Fargo-ähnlichen Elo-System: mehr Punkte = besser, 100 Punkte Unterschied entsprechen ungefähr einer Gewinnchance von 2:1. Jeder Sieg bringt Punkte, jede Niederlage kostet welche – gegen Stärkere und mit deutlichem Ergebnis mehr. Das Rating zählt ab dem ersten Spiel voll. Ohne bestätigtes Match sinkt ein Rating über 500 nach 30 Tagen langsam wieder Richtung 500 (Startwert): Nach gut einem Jahr Pause ist die Hälfte des Vorsprungs weg. Ein Rating darunter bleibt unverändert. In den ersten 10 Spielen zählt jedes Match doppelt so stark (Anfänger-Bonus); ohne Match seit 60 Tagen steht ein Spieler nicht in dieser Rangliste (ruhend).") + " " + t("Die Spalte „30 Tage“ zeigt, wie viele Punkte jemand in den letzten 30 Tagen gewonnen oder verloren hat. Sortiere nach „30 Tage“, um die größten Aufsteiger zu sehen.") + " " + t("Je Disziplin gibt es drei Ratings: nur Einzel, nur Doppel und Einzel + Doppel zusammen („Beides“). Ohne Disziplin-Auswahl gilt dasselbe über alle Disziplinen.") + " " + t("Die Liste schaltet von selbst durch alle Statistiken. Sobald du selbst eine Sortierung wählst, bleibt sie stehen."),
    },
    meisteSiege: {
      id: "meisteSiege", tab: t("Siege"), title: t("Meiste Siege"), icon: <Trophy size={15} />,
      rows: topWins, nameOf: (p) => p.name, valOf: (p) => `${p.siege} ${t("Siege")}`,
    },
    besteSiegquote: {
      id: "besteSiegquote", tab: t("Quote"), title: t("Beste Siegquote (ab 10 Spielen)"), icon: <Percent size={15} />,
      rows: topQuote, nameOf: (p) => p.name, valOf: (p) => `${p.quote} %`,
      info: t("Anteil gewonnener Matches (Siege ÷ Spiele) in der aktuell gewählten Auswahl aus Disziplin und Einzel/Doppel. Um verlässlich zu sein, zählt die Quote erst ab 10 Spielen in dieser Auswahl."),
    },
    aktuelleSerien: {
      id: "aktuelleSerien", tab: t("Serien"), title: t("Aktuelle Serien"), icon: <Flame size={15} />,
      rows: topStreak, nameOf: (p) => p.name, valOf: (p) => `${p.streak} ${t("in Folge")}`,
      info: t("Wie viele Matches in Folge gewonnen wurden, seit der letzten Niederlage, in der aktuell gewählten Auswahl aus Disziplin und Einzel/Doppel."),
    },
    schnellstesTempo: {
      id: "schnellstesTempo", tab: t("Tempo"), title: t("Schnellstes Tempo (Ø pro Spiel)"), icon: <Timer size={15} />,
      rows: topGameSpeed, nameOf: (p) => p.name, valOf: (p) => fmtDuration(p.avgGameMs), cardLabel: t("Ø pro Spiel"),
      info: t("Durchschnittliche Zeit pro Einzelspiel bei 8-, 9- und 10-Ball-Matches mit gespeichertem Protokoll (nur Matches, die über den digitalen Zähler gemeldet wurden). Niedrigster Wert zuerst. Nur Spieler mit mindestens einem auswertbaren Match werden gelistet."),
    },
    schnellste141: {
      id: "schnellste141", tab: t("14/1-Tempo"), title: t("Schnellstes 14/1-Tempo (Ø pro Kugel)"), icon: <DiscBall disc="14/1 Endlos" size={16} />,
      rows: topBallSpeed, nameOf: (p) => p.name, valOf: (p) => fmtDuration(p.avgBallMs), cardLabel: t("Ø pro Kugel"),
      info: t("Durchschnittliche Zeit pro versenkter Kugel bei 14/1-Endlos-Matches mit gespeichertem Protokoll. Fouls zählen nicht mit. Niedrigster Wert zuerst. Nur Spieler mit mindestens einem auswertbaren Match werden gelistet."),
    },
  };

  const LEADERBOARD_IDS = LEADERBOARD_ID_LIST;
  const { parts: deckParts, anchor: deckAnchor } = foldedDeck(cards.visibleOrder, LEADERBOARD_IDS);
  const cardsById = {
    fleissTopf: (
      <BonusPotCard players={players} matches={matches} rangliste={rangliste} me={me} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
        onOpenProfile={onOpenProfile} {...cardHide("fleissTopf")} />
    ),
    entwicklung: (
      <EntwicklungBlock snapshots={snapshots} players={players} rangliste={rangliste} me={me} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} matches={matches} disc={ratingDisc} allow={chartClubs} added={chartNicks.add} hidden={chartNicks.hidden} onAdd={chartAdd} onRemove={chartRemove} {...cardHide("entwicklung")} />
    ),
    letzteMatches: (
      <MatchHistoryBlock view={listView} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} allow={allow} discFilter={globalDisc} modeFilter={globalMode} matches={matches} players={players} me={me} onOpenProfile={onOpenProfile} onOpenProtokoll={onOpenProtokoll} {...cardHide("letzteMatches")} />
    ),
  };
  // Ausgeblendete Karten fliegen erst HIER raus, nicht schon aus cards.order:
  // ihre Position in der Reihenfolge und ihre Spalte bleiben gespeichert, so
  // steht eine wieder eingeblendete Karte genau dort, wo sie vorher war.
  // Wichtig fuer @dnd-kit: die SortableContext-Liste unten muss exakt den
  // gerenderten Karten entsprechen - eine id ohne zugehoerigen Knoten wuerde
  // die Zieh-Animation verrechnen.
  // Die sechs Bestenlisten teilen sich EINE Karte (siehe CardDeck.jsx): sie
  // steht an der Stelle der ERSTEN noch sichtbaren Liste, die uebrigen fuenf
  // ids rendern nichts. Dadurch bleibt die ganze Sortier-Mechanik
  // unveraendert - die Karte laesst sich ziehen wie jede andere, und
  // @dnd-kit sieht weiterhin genau die ids, die auch wirklich als Knoten im
  // DOM stehen.
  const is141 = globalDisc === "14/1 Endlos";
  const SIEGE_COLS = [{ id: "siege", label: t("Siege") }, { id: "quote", label: t("Quote") }, { id: "streak", label: t("Serie") }];
  const siegeVal = (p, id) => (id === "siege" ? p.siege : id === "quote" ? (p.spiele >= 10 ? `${p.quote} %` : "–") : p.streak);
  const groupTab = {
    rangliste: () => ({ ...leaderboardById.rangliste, tab: t("Rating") }),
    siege: () => ({
      id: "siege", tab: t("Siege"), title: t("Siege, Quote, Serie"), icon: <Trophy size={15} />,
      rows: siegeRows, nameOf: (p) => p.name, cols: SIEGE_COLS, colVal: siegeVal, sortId: siegeSort,
      cardExtra: [{ label: t("Spiele"), val: (p) => p.spiele }],
      info: t("Anteil gewonnener Matches (Siege ÷ Spiele) in der aktuell gewählten Auswahl aus Disziplin und Einzel/Doppel. Um verlässlich zu sein, zählt die Quote erst ab 10 Spielen in dieser Auswahl.") + " " + t("Wie viele Matches in Folge gewonnen wurden, seit der letzten Niederlage, in der aktuell gewählten Auswahl aus Disziplin und Einzel/Doppel."),
    }),
    tempo: () => (is141 ? { ...leaderboardById.schnellste141, tab: t("Tempo"), icon: <Timer size={15} /> }
      : { ...leaderboardById.schnellstesTempo, tab: t("Tempo") }),
  };
  // Kapitelleiste (Einstellung "Ansicht der Listen", lib/uiPrefs.js): "stacked" (Doomscroller) = alle Karten untereinander ohne
  // Buttons; "chapters" (Tab-Freak) = die Buttons oben schalten um. Die Bestenlisten sind seit 422.5 KEINE Unterebene "Listen"
  // mehr, sondern stehen mit Rating / Siege / Tempo / Aufsteiger direkt in dieser Leiste.
  const chaptersMode = getListMode() === "chapters";
  const [segPick, setSegPick] = useState(() => { try { return localStorage.getItem("statSeg") || ""; } catch { return ""; } });
  const pickSeg = (sid) => { setSegPick(sid); try { localStorage.setItem("statSeg", sid); } catch { /* ignore */ } };
  const board = groupTab[sortGroup]();
  const segOfBase = (id) => (id === "entwicklung" ? "verlauf" : id === "letzteMatches" ? "matches" : id === "fleissTopf" ? "jackpot" : "listen");
  const visibleOrder = withoutFolded(cards.visibleOrder, LEADERBOARD_IDS, deckAnchor);
  const segments = [];
  // Drei Kapitel seit 452.24 (Nutzer: zu viele Tabs): Rangliste, Verlauf, Matches. Siege, Quote, Serie und Tempo sind Sortierungen der
  // Rangliste; Rekorde und Auszeichnungen stehen im Menue "Rekorde".
  if (deckAnchor) segments.push({ id: "rangliste", label: t("Rangliste") });
  ["verlauf", "matches"].forEach((sid) => { if (visibleOrder.some((id) => segOfBase(id) === sid)) segments.push({ id: sid, label: t(sid === "verlauf" ? "Verlauf" : "Matches") }); });
  const activeSeg = segments.some((x) => x.id === segPick) ? segPick : segments[0]?.id;
  const listSeg = activeSeg === "rangliste";
  // Der Jackpot ist ein Rating-Bonus: er steht nur ueber der Rangliste, solange nach Rating sortiert ist.
  const segOf = (id) => (id === "fleissTopf" ? (sortGroup === "rangliste" || flipRunning ? "listen" : "jackpot") : segOfBase(id));
  // Highscore / Meine Umgebung (Nutzer-Wunsch 422.5: in die Filterleiste) sind nur dann bedienbar, wenn sie etwas aendern:
  // es muss eine Liste zu sehen sein, in der man selbst vorkommt und die laenger ist als die 5 Zeilen der Umgebung.
  const nearbyRelevant = (b) => { const rows = (b.rows || []).filter((r) => !allow || allow.has(b.nameOf(r))); return rows.length > 5 && rows.some((r) => b.nameOf(r) === me?.nickname); };
  // Doomscroller (Nutzer-Wunsch 424.1): Leiste haftet oben und der Umschalter ist immer bedienbar.
  const nearbyUsable = chaptersMode ? (listSeg && nearbyRelevant(board)) : true;
  useEffect(() => {
    if (!barEl || chaptersMode) return undefined;
    const screen = barEl.closest(".screen");
    const set = () => screen && screen.style.setProperty("--fb-h", barEl.offsetHeight + "px");
    set();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(set) : null;
    ro?.observe(barEl);
    return () => { ro?.disconnect(); screen?.style.removeProperty("--fb-h"); };
  }, [barEl, chaptersMode]);
  const nearbyOn = globalNearby && nearbyUsable;
  if (deckAnchor) {
    const rowProps = { me, colorOf, badgeOf, photoOf, onOpenProfile, nearby: nearbyOn, allow, view: listView };
    // Herausfordern nur in der Rating-Rangliste: fremde Mitglieder ohne offenes Duell mit mir (in beide Richtungen).
    const openDuel = new Set((challenges || []).filter((c) => c.status === "open" && new Date(c.expires_at) > new Date()
      && (c.challenger_id === me.id || c.challenged_id === me.id)).map((c) => (c.challenger_id === me.id ? c.challenged_id : c.challenger_id)));
    const byNick = new Map(players.map((p) => [p.nickname, p]));
    const duelProps = onChallenge ? {
      challengeable: (name) => { const p = byNick.get(name); return !!p && p.id !== me.id && !p.is_guest && !p.is_ghost && !p.blocked && !openDuel.has(p.id); },
      onChallenge: async (name) => {
        const p = byNick.get(name);
        if (!p || !(await appConfirm(t("{name} zu einem Duell herausfordern?", { name })))) return;
        onChallenge(p.id);
      },
    } : {};
    // Anzeige-Schalter direkt bei der Rangliste (454.1, Nutzer); dieselben stehen in den Einstellungen
    const toggle = (Icon, on, onClick, offLabel, onLabel) => (
      <button type="button" className={"stat-toggle" + (on ? " on" : "")} onClick={onClick} aria-pressed={on} title={on ? offLabel : onLabel} aria-label={on ? offLabel : onLabel}>
        <Icon size={16} />
      </button>
    );
    const tab = {
      ...board, id: "liste",
      // Die Ueberschrift nennt, was gerade zu sehen ist, und ist zugleich die Auswahl (454.4, Nutzer: "Sortiert nach" war doppelt)
      titleText: t("Rangliste"),
      title: (
        <span className="stat-title-sort">
          {t("Rangliste")} –{" "}
          <select value={sortValue} onChange={(e) => pickSort(e.target.value)} aria-label={t("Sortiert nach")}>
            {sortOptions.map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}
          </select>
        </span>
      ),
      render: () => (
        <>
          <div className="stat-sort-row">
            <div className="stat-toggles">
              {cycle.length > 1 && toggle(Repeat, statPrefs.flip && !flip.pinned,
                () => { if (statPrefs.flip && !flip.pinned) setStatPref("flip", false); else { setStatPref("flip", true); flip.resume(); } },
                t("Durchschalten ausschalten"), t("Durchschalten einschalten"))}
              {toggle(Trophy, statPrefs.podium, () => setStatPref("podium", !statPrefs.podium), t("Podest ausblenden"), t("Podest anzeigen"))}
              {statPrefs.podium && toggle(PersonStanding, statPrefs.anim, () => setStatPref("anim", !statPrefs.anim),
                t("Podest-Animation ausschalten"), t("Podest-Animation einschalten"))}
            </div>
          </div>
          {(!chaptersMode || listSeg) && flipRunning && (
            <StoryBar steps={cycle.map(([id, label]) => ({ id, label: t(label) }))} active={sortValue} since={flip.since} onPick={pickSort} />
          )}
          {/* Hoehe halten, damit die Seite beim Durchschalten nicht springt; "Mehr anzeigen" haelt an */}
          <KeepHeight active={flipRunning} onClickCapture={(e) => { if (e.target.closest(".more-btn")) flip.hold(); }}>
            <LeaderboardRows key={sortGroup + (is141 ? "141" : "")} {...rowProps} {...(sortGroup === "rangliste" ? duelProps : {})} {...board} />
          </KeepHeight>
        </>
      ),
    };
    cardsById[deckAnchor] = (
      <CardDeck icon={<Trophy size={17} />} title={t("Bestenlisten")} tabs={[tab]} activeId="liste" onActive={() => {}}
        onHide={chaptersMode ? undefined : () => cards.setDeckHidden(LEADERBOARD_IDS, true)} />
    );
  }
  const showChapterBar = segments.length > 1 && chaptersMode;

  return (
    <div className="screen">
      {/* Die Kopf-Werkzeuge (Alle auf-/zuklappen, Rueckgaengig) sind seit 411.25 entfallen: mit Segment-Leiste und
          ohne Ausblenden braucht es sie nicht mehr. */}
      <header className="screen-head with-tools">
        <div>
          <h2>{t("Statistik")}</h2>
          <span className="head-note">{t("Bestenlisten (bestaetigte Matches)")}</span>
        </div>
        <button type="button" className="icon-btn" onClick={() => setBeamer(true)} aria-label={t("Beamer-Ansicht")} title={t("Beamer-Ansicht")} data-tour="beamer">
          <Tv size={20} />
        </button>
      </header>
      {beamer && (
        <Suspense fallback={null}>
          <BeamerView rangliste={rangliste} snapshots={snapshots} players={players} matches={matches} me={me} ratingDisc={ratingDisc}
            colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} onReload={onReload} onClose={() => setBeamer(false)} />
        </Suspense>
      )}

      {pending.map((m) => {
        if (isDoubles(m)) {
          return (
            <div className="confirm-banner" key={m.id}>
              <div>
                <b>{t("Doppel bestätigen:")}</b> {mSide(m, 1)} <b>{m.score1}:{m.score2}</b> {mSide(m, 2)} ({t(m.discipline)}, {fmtDate(m.played_at)}).
                <span className="confirm-warn"> {t("Nur bestätigen, wenn du dieses Doppel wirklich gespielt hast.")}</span>
              </div>
              <div className="confirm-actions">
                <ConfirmRoundButtons onYes={() => onConfirm(m.id, true)} onNo={() => onConfirm(m.id, false)} />
              </div>
            </div>
          );
        }
        const other = m.player1_id === me.id ? m.p2.nickname : m.p1.nickname;
        const myScore = m.player1_id === me.id ? m.score1 : m.score2;
        const otherScore = m.player1_id === me.id ? m.score2 : m.score1;
        const hasLog = m.run_log?.length > 0;
        return (
          <div className="confirm-banner" key={m.id}>
            <div><b>{t("Match bestaetigen:")}</b> {other} {t("meldet ein")} {otherScore}:{myScore} {t("gegen dich")} ({t(m.discipline)}, {fmtDate(m.played_at)}).</div>
            <div className="confirm-actions">
              {hasLog && (
                <button className="chip-btn" onClick={() => onOpenProtokoll(m)} aria-label={t("Protokoll ansehen")} title={t("Protokoll ansehen")}>
                  <FileText size={15} />
                </button>
              )}
              <ConfirmRoundButtons onYes={() => onConfirm(m.id, true)} onNo={() => onConfirm(m.id, false)} />
            </div>
          </div>
        );
      })}

      {myOpenReports.length > 0 && (
        <div className="open-reports">
          <p className="open-note"><Clock size={14} /> {myOpenReports.length === 1 && !isDoubles(myOpenReports[0])
            ? t("1 gemeldetes Match wartet noch auf Bestätigung durch {name}.", { name: myOpenReports[0].p2.nickname })
            : t("{n} gemeldete Matches warten noch auf Bestätigung.", { n: myOpenReports.length })}{" "}
            {t("Ohne Bestätigung fließt das nicht ins Rating ein.")}</p>
          {myOpenReports.map((m) => (
            <div key={m.id} className="match-row">
              <span className="m-date">{fmtDate(m.played_at)}</span>
              <span className="m-txt">{mSide(m, 1)} <b>{m.score1}:{m.score2}</b> {mSide(m, 2)}</span>
              <span className="m-disc">{t(m.discipline)}</span>
              {m.run_log?.length > 0 && (
                <button className="m-download" onClick={() => onOpenProtokoll(m)} aria-label={t("Protokoll ansehen")} title={t("Protokoll ansehen")}>
                  <FileText size={15} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {showChapterBar && <SegmentBar segments={segments} active={activeSeg} onChange={pickSeg} label={t("Bereich")} storageKey="stat" />}
      {(
        <StatFilterPills disc={globalDisc} disciplines={disciplines} onDisc={setGlobalDisc} mode={globalMode} onMode={setGlobalMode}
          additive={chaptersMode && activeSeg === "verlauf"}
          pf={chaptersMode && activeSeg === "verlauf" ? { clubs: playerFilter.clubs, players: chartPick.add } : playerFilter}
          onPf={chaptersMode && activeSeg === "verlauf" ? setChartFromPill : setPlayerFilter} nearby={globalNearby} onNearby={setGlobalNearby} open={filterOpen} onOpen={setFilterOpen}
          me={me} players={players} matches={matches} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
          pinned={!chaptersMode} barRef={setBarEl} />
      )}
      <div className="stat-split" data-seg={chaptersMode && segments.length > 1 ? (listSeg ? "listen" : activeSeg) : undefined}>
      <SortableCardList layout={cards} ids={visibleOrder} render={(id) => cardsById[id]} segOf={segOf} className="stat-chart-col"
        isOff={chaptersMode && segments.length > 1 ? (id) => segOf(id) !== (listSeg ? "listen" : activeSeg) : undefined} />
      </div>
      <ShowAllCardsButton hiddenCount={cards.hiddenCount} onShowAll={cards.showAll} />
      <ImprintFooter />
    </div>
  );
}
