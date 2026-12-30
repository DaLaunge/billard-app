import { useState, useMemo, useEffect, Fragment, lazy, Suspense } from "react";
import useAutoFlip from "../lib/useAutoFlip";
import { Trophy, Gauge, Percent, Flame, FileText, Clock, Timer, History, Tv, Swords } from "lucide-react";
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
import { getListMode, getShowTimes, loadStatFilters, saveStatFilters, getListView, getPodiumAnim, storePodiumAnim, getShowPodium } from "../lib/uiPrefs";
import CardMenuButton from "./widgets/CardMenuButton";
import ShowAllCardsButton from "./widgets/ShowAllCardsButton";
import CardDeck from "./widgets/CardDeck";
import BonusPotCard from "./widgets/BonusPotCard";
// Beamer-Ansicht erst beim Oeffnen laden (eigener Chunk).
const BeamerView = lazy(() => import("./BeamerView"));
import Emoji from "./Emoji";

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
const writeTabPref = (v) => { try { localStorage.setItem(LEADERBOARD_TAB_KEY, v); } catch { /* Privatmodus */ } };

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
// Jubelndes Figuerchen (Podest): Kopf = Avatar, Koerperfarbe = gewaehlte Avatarfarbe.
// Bewegung = zufaellige Folge von Posen (Anlauf/Hocke -> Sprung -> Landung, ab und zu Tanzschritt); CSS-Transitions
// ueberblenden die Posen, daher gibt es keinen Sprung beim Wechsel. Winkel: linke Seite, rechts wird gespiegelt.
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const between = (a, b) => a + Math.random() * (b - a);
// [Oberarm links, Unterarm links, Oberarm rechts, Unterarm rechts]
const ARM_AIR = [[150, 6, 150, 6], [135, 12, 135, 12], [160, -4, 50, -100], [50, -100, 160, -4], [118, 60, 118, 60], [100, 70, 100, 70], [110, 5, 110, 5], [140, 30, 160, 0]];
const ARM_GROUND = [[25, 8, 25, 8], [40, -30, 40, -30], [60, 5, 60, 5], [20, 20, 55, -20]];
// [Oberschenkel l, Unterschenkel l, Oberschenkel r, Unterschenkel r]
const LEG_GROUND = [[10, -22, 10, -22], [14, -38, 14, -38], [8, -6, 8, -6], [12, -28, 8, -14]];
const LEG_AIR = [[20, -45, 20, -45], [20, -10, 20, -10], [24, -40, 6, 8], [14, -18, 26, -55], [16, -34, 16, -34]];
const LEG_DANCE = [[16, -50, 5, -6], [5, -6, 16, -50], [14, -22, 14, 4]];
function nextPose(kind) {
  const r = Math.random();
  if (kind !== "dance" && r < 0.15) {
    const side = rnd([-1, 1]);
    return { kind: "dance", y: -3, x: side * between(3, 6), r: -side * between(2, 5), sx: 1, sy: 1, arms: rnd(ARM_AIR), legs: rnd(LEG_DANCE), dur: between(420, 560), ease: "cubic-bezier(.4,0,.2,1)" };
  }
  if (kind === "air" || (kind === "dance" && r < 0.5)) {
    return { kind: "ground", y: 5, x: 0, r: rnd([-3, 0, 3]), sx: 1.03, sy: 0.95, arms: Math.random() < 0.3 ? rnd(ARM_AIR) : rnd(ARM_GROUND), legs: rnd(LEG_GROUND), dur: between(380, 480), ease: "cubic-bezier(.5,0,.9,.55)" };
  }
  return { kind: "air", y: -between(11, 19), x: between(-3, 3), r: between(-5, 5), sx: 1, sy: 1, arms: rnd(ARM_AIR), legs: rnd(LEG_AIR), dur: between(480, 620), ease: "cubic-bezier(.1,.7,.3,1)" };
}
// Tanz-Routinen ohne Springen: je eine Folge von Posen, die Reihenfolge der Routinen ist zufaellig
const B = (o) => ({ kind: "dance", y: 0, x: 0, r: 0, sx: 1, sy: 1, arms: [12, 6, 12, 6], legs: [6, -4, 6, -4], dur: 260, ease: "cubic-bezier(.4,0,.2,1)", ...o });
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const ROUTINES = [
  () => { const o = []; let k = "ground"; for (let i = 0; i < 4; i += 1) { const q = nextPose(k); k = q.kind; o.push(q); } return o; },
  // Irischer Stepptanz: Arme steif am Koerper, Beine kicken schnell im Wechsel, Oberkoerper ruhig
  () => rep(10, (i) => B({ arms: [6, 0, 6, 0], legs: i % 2 ? [4, -4, 38, -85] : [38, -85, 4, -4], y: i % 4 === 3 ? -5 : -2, r: i % 2 ? 1.5 : -1.5, dur: between(150, 190), ease: "cubic-bezier(.3,1.3,.5,1)" })),
  // Welle: Arme schwingen abwechselnd ueber den Kopf, Oberkoerper pendelt
  () => rep(6, (i) => B({ arms: i % 2 ? [165, 5, 70, -30] : [70, -30, 165, 5], x: i % 2 ? 6 : -6, r: i % 2 ? 5 : -5, legs: i % 2 ? [14, -20, 4, -4] : [4, -4, 14, -20], dur: between(420, 520) })),
  // Disco: ein Arm zeigt nach oben, die andere Hand an der Huefte, Hueftschwung
  () => rep(6, (i) => B({ arms: i % 2 ? [170, 0, 40, -110] : [40, -110, 170, 0], x: i % 2 ? 5 : -5, r: i % 2 ? -7 : 7, legs: i % 2 ? [14, -10, 2, -2] : [2, -2, 14, -10], dur: between(430, 520) })),
  // Roboter: rechtwinklige Arme, ruckartige Wechsel
  () => rep(6, (i) => B({ arms: [[90, 90, 90, 90], [90, -90, 90, -90], [45, 90, 135, -90], [135, -90, 45, 90]][i % 4], legs: [6, -4, 6, -4], r: 0, dur: between(260, 320), ease: "cubic-bezier(.8,0,.2,1)" })),
  // Hueftschwung / Polonaise: seitlich pendeln, Arme locker, Beine treten im Takt
  () => rep(6, (i) => B({ arms: i % 2 ? [55, 25, 20, 10] : [20, 10, 55, 25], x: i % 2 ? 8 : -8, r: i % 2 ? 8 : -8, legs: i % 2 ? [20, -40, 3, -3] : [3, -3, 20, -40], dur: between(380, 460) })),
  // Verbeugung: tief runter, dann Arme hoch zum Dank
  () => [B({ y: 9, sy: 0.82, sx: 1.06, arms: [30, 10, 30, 10], legs: [14, -30, 14, -30], dur: 520 }), B({ y: 9, sy: 0.82, sx: 1.06, arms: [30, 10, 30, 10], legs: [14, -30, 14, -30], dur: 300 }), B({ arms: [170, 5, 170, 5], dur: 480 })],
  // Klatschen ueber dem Kopf
  () => rep(8, (i) => B({ arms: i % 2 ? [176, 2, 176, 2] : [150, 12, 150, 12], legs: [6, -6, 6, -6], y: i % 2 ? -2 : 0, dur: between(180, 230) })),
  // Muskelmann: Bizeps zeigen, leicht wackeln
  () => rep(5, (i) => B({ arms: [90, 85, 90, 85], legs: [14, -8, 14, -8], r: i % 2 ? 3 : -3, sy: i % 2 ? 0.97 : 1, dur: between(380, 480) })),
  // Twist: schnelles Wackeln, Fauste seitlich
  () => rep(8, (i) => B({ arms: [60, 80, 60, 80], legs: [10, -20, 10, -20], r: i % 2 ? 8 : -8, x: i % 2 ? 3 : -3, dur: between(170, 220) })),
  // Moonwalk: gleitet seitlich, die Beine wechseln zwischen Zehenstand und flachem Fuss, Oberkoerper leicht nach hinten, am Ende Hutkrempe
  () => { const d = rnd([-1, 1]); return [...rep(9, (i) => B({ arms: [30, 65, 30, 65], legs: i % 2 ? [3, -3, 3, -36] : [3, -36, 3, -3], x: d * (-10 + i * 2.5), r: -d * 3, y: i % 2 ? -1 : 0, dur: 330, ease: "linear" })), B({ arms: [170, 0, 30, 65], legs: [4, -4, 4, -4], x: d * 10, r: -d * 3, dur: 420 })]; },
  // Luftgitarre: eine Hand am Hals, die andere schrubbt
  () => rep(8, (i) => B({ arms: [75, -30, i % 2 ? 25 : 60, i % 2 ? 20 : 5], legs: [14, -30, 14, -30], r: -6, y: i % 2 ? 1 : 3, dur: between(190, 240) })),
];
const POSE0 = { kind: "ground", y: 0, x: 0, r: 0, sx: 1, sy: 1, arms: ARM_AIR[0], legs: LEG_GROUND[2], dur: 300, ease: "ease-out" };
function PodFig({ head, big, color, animate }) {
  const [pose, setPose] = useState(POSE0);
  useEffect(() => {
    if (!animate) { setPose(POSE0); return undefined; }
    if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    let t; let dead = false; let queue = []; let last = -1;
    const step = () => {
      if (dead) return;
      if (!queue.length) {
        let n = last; while (n === last) n = Math.floor(Math.random() * ROUTINES.length);
        last = n; queue = ROUTINES[n]();
      }
      const np = queue.shift(); setPose(np);
      t = setTimeout(step, np.dur + 20);
    };
    t = setTimeout(step, between(0, 700));
    return () => { dead = true; clearTimeout(t); };
  }, [animate]);
  const [ual, fal, uar, far] = pose.arms; const [thl, shl, thr, shr] = pose.legs;
  const st = {
    color: color || undefined,
    "--dur": pose.dur + "ms", "--ease": pose.ease,
    "--bx": pose.x + "px", "--by": pose.y + "px", "--br": pose.r + "deg", "--sx": pose.sx, "--sy": pose.sy,
    "--ua-l": ual + "deg", "--fa-l": fal + "deg", "--ua-r": -uar + "deg", "--fa-r": -far + "deg",
    "--th-l": thl + "deg", "--sh-l": shl + "deg", "--th-r": -thr + "deg", "--sh-r": -shr + "deg",
  };
  return (
    <span className="lb-fig" aria-hidden="true" style={st}>
      {head}
      <svg className="lb-fig-body" viewBox="0 -14 60 70" width="60" height="70" fill="none" stroke="currentColor" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" style={big ? { width: 72, height: 84 } : undefined}>
        <path d="M22 3 Q30 -1 38 3 L36.5 29 Q30 33 23.5 29 Z" fill="currentColor" strokeWidth="2" />
        {["l", "r"].map((sd) => {
          const f = sd === "l" ? -1 : 1;
          return (
            <g key={sd}>
              <g transform="translate(30 6)"><g className={"lb-ua lb-ua-" + sd}><line x1="0" y1="0" x2="0" y2="12" /><g transform="translate(0 12)"><g className={"lb-fa lb-fa-" + sd}><line x1="0" y1="0" x2="0" y2="10" strokeWidth="4.5" /><circle cx="0" cy="11.5" r="3.2" fill="currentColor" stroke="none" /></g></g></g></g>
              <g transform="translate(30 30)"><g className={"lb-th lb-th-" + sd}><line x1="0" y1="0" x2="0" y2="13" /><g transform="translate(0 13)"><g className={"lb-sh lb-sh-" + sd}><line x1="0" y1="0" x2="0" y2="12" strokeWidth="4.5" /><line x1="0" y1="13" x2={f * 5.5} y2="13" strokeWidth="4.5" /></g></g></g></g>
            </g>
          );
        })}
      </svg>
    </span>
  );
}

function LeaderboardRows({ rows: allRows, allow, nameOf, valOf, extra, medals, emptyText, me, colorOf, badgeOf, photoOf, onOpenProfile, cols, colVal, sortId, onSort, nearby, challengeable, onChallenge, view, cardExtra, cardLabel }) {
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
  const [podAnim, setPodAnim] = useState(getPodiumAnim);
  const togglePodAnim = () => { const v = !podAnim; setPodAnim(v); storePodiumAnim(v); };
  const podium = getShowPodium() && !!medals && !showNearby && rows.length >= 3;
  const podiumVal = (r) => (cols ? colVal(r, sortId ?? cols[0].id) : valOf(r));
  const podiumNode = podium && (
    <div className="lb-podium-wrap">
      <button type="button" className={"lb-pod-toggle" + (podAnim ? " on" : "")} onClick={togglePodAnim} aria-pressed={podAnim}
        title={podAnim ? t("Podest-Animation ausschalten") : t("Podest-Animation einschalten")} aria-label={podAnim ? t("Podest-Animation ausschalten") : t("Podest-Animation einschalten")}>
        <Trophy size={15} />
      </button>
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
    </div>
  );
  const listRows = podium ? visible.slice(3 - sliceStart) : visible;
  return (
    <>
      {cols && (
        <div className={"stat-colhead" + (asCards ? " as-sort" : "")} role="group" aria-label={t("Sortieren nach")}>
          {cols.map((c) => (
            <button key={c.id} type="button" className={"stat-colbtn" + (c.id === sortId ? " active" : "")}
              aria-pressed={c.id === sortId} onClick={() => onSort(c.id)}>{c.label}</button>
          ))}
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
  // Sortierung der Rating-Liste: Rating oder Veraenderung in 30 Tagen (frueher Reiter "Aufsteiger"). Wechselt von selbst,
  // bis jemand eine Spalte antippt (452.5, Nutzer).
  const [ratingSort, setRatingSort] = useAutoFlip("rating", "gain", readTabPref() === "aufsteiger" ? "gain" : "rating", gain30.size > 0);

  // Registry aller per Drag & Drop sortierbaren Karten dieser Seite - IDs muessen zu cardLayout.js passen.
  // Es gibt nur EINE Spalte, die Reihenfolge ist cards.visibleOrder.
  const [leaderboardTab, setLeaderboardTab] = useState(readTabPref);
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
  const [filterOpen, setFilterOpen] = useState(null);
  const [barEl, setBarEl] = useState(null);
  // "Spieler waehlen" im Verlauf-Diagramm oeffnet dieselbe Auswahl in der Filterleiste
  const openWhoPanel = () => { setFilterOpen("who"); if (barEl && barEl.getBoundingClientRect().top < 0) barEl.scrollIntoView({ block: "start", behavior: "smooth" }); };
  // Sortierung der Siege-Tabelle (Siege / Quote / Serie) - EIN Reiter statt drei.
  const [siegeSort, setSiegeSort] = useState("siege");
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
      sortId: ratingSort, onSort: setRatingSort,
      extra: (r) => <DecayBadge player={r} iconSize={15} />,
      emptyText: t("Noch keine Ratings in dieser Disziplin."),
      info: t("Rating nach einem Fargo-ähnlichen Elo-System: mehr Punkte = besser, 100 Punkte Unterschied entsprechen ungefähr einer Gewinnchance von 2:1. Jeder Sieg bringt Punkte, jede Niederlage kostet welche – gegen Stärkere und mit deutlichem Ergebnis mehr. Das Rating zählt ab dem ersten Spiel voll. Ohne bestätigtes Match sinkt ein Rating über 500 nach 30 Tagen langsam wieder Richtung 500 (Startwert): Nach gut einem Jahr Pause ist die Hälfte des Vorsprungs weg. Ein Rating darunter bleibt unverändert. In den ersten 10 Spielen zählt jedes Match doppelt so stark (Anfänger-Bonus); ohne Match seit 60 Tagen steht ein Spieler nicht in dieser Rangliste (ruhend).") + " " + t("Die Spalte „30 Tage“ zeigt, wie viele Punkte jemand in den letzten 30 Tagen gewonnen oder verloren hat. Tippe auf die Spaltenüberschrift, um danach zu sortieren – so siehst du die größten Aufsteiger.") + " " + t("Je Disziplin gibt es drei Ratings: nur Einzel, nur Doppel und Einzel + Doppel zusammen („Beides“). Ohne Disziplin-Auswahl gilt dasselbe über alle Disziplinen.") + " " + t("Die Liste wechselt von selbst zwischen Rating und 30 Tagen. Ein Tipp auf eine Spaltenüberschrift hält sie dort an."),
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
      <EntwicklungBlock snapshots={snapshots} players={players} rangliste={rangliste} me={me} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} matches={matches} disc={ratingDisc} allow={allow} onPickPlayers={openWhoPanel} {...cardHide("entwicklung")} />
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
  // Vier Reiter statt sieben: Siege/Quote/Serien sind EINE Tabelle mit sortierbaren Spalten, die beiden
  // Tempo-Listen EINE (14/1 -> Zeit pro Kugel, sonst Zeit pro Spiel). Die sieben Katalog-ids bleiben
  // (gespeicherte Reihenfolgen), ein Reiter steht an der Stelle seines ersten Teils.
  const TAB_GROUPS = {
    rangliste: ["rangliste"],
    siege: ["meisteSiege", "besteSiegquote", "aktuelleSerien"],
    tempo: ["schnellstesTempo", "schnellste141"],
  };
  const groupOf = (id) => Object.keys(TAB_GROUPS).find((g) => g === id || TAB_GROUPS[g].includes(id));
  const groupIds = [];
  deckParts.forEach((id) => { const g = groupOf(id); if (g && !groupIds.includes(g)) groupIds.push(g); });
  const deckActive = groupIds.includes(groupOf(leaderboardTab)) ? groupOf(leaderboardTab) : groupIds[0];
  const is141 = globalDisc === "14/1 Endlos";
  const SIEGE_COLS = [{ id: "siege", label: t("Siege") }, { id: "quote", label: t("Quote") }, { id: "streak", label: t("Serie") }];
  const siegeVal = (p, id) => (id === "siege" ? p.siege : id === "quote" ? (p.spiele >= 10 ? `${p.quote} %` : "–") : p.streak);
  const groupTab = {
    rangliste: () => ({ ...leaderboardById.rangliste, tab: t("Rating") }),
    siege: () => ({
      id: "siege", tab: t("Siege"), title: t("Siege, Quote, Serie"), icon: <Trophy size={15} />,
      rows: siegeRows, nameOf: (p) => p.name, cols: SIEGE_COLS, colVal: siegeVal, sortId: siegeSort, onSort: setSiegeSort,
      cardExtra: [{ label: t("Spiele"), val: (p) => p.spiele }],
      info: t("Anteil gewonnener Matches (Siege ÷ Spiele) in der aktuell gewählten Auswahl aus Disziplin und Einzel/Doppel. Um verlässlich zu sein, zählt die Quote erst ab 10 Spielen in dieser Auswahl.") + " " + t("Wie viele Matches in Folge gewonnen wurden, seit der letzten Niederlage, in der aktuell gewählten Auswahl aus Disziplin und Einzel/Doppel.") + " " + t("Tippe auf eine Spaltenüberschrift, um danach zu sortieren."),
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
  const segOfBase = (id) => (id === "entwicklung" ? "verlauf" : id === "letzteMatches" ? "matches" : id === "fleissTopf" ? "jackpot" : "listen");
  const visibleOrder = withoutFolded(cards.visibleOrder, LEADERBOARD_IDS, deckAnchor);
  const segments = [];
  // Fuenf Kapitel seit 445.1 (Nutzer: die Statistik war mit neun unuebersichtlich): Rating, Siege, Tempo, Verlauf, Matches. Rekorde und
  // Auszeichnungen des Monats sind ins Menue "Rekorde" gezogen, Aufsteiger ist die Spalte "30 Tage" der Rating-Liste, und der Jackpot
  // (Rating-Bonus, bis 444 eigenes Kapitel) steht im Kapitel Rating ueber der Rangliste.
  groupIds.forEach((g) => segments.push({ id: g, label: groupTab[g]().tab }));
  ["verlauf", "matches"].forEach((sid) => { if (visibleOrder.some((id) => segOfBase(id) === sid)) segments.push({ id: sid, label: t(sid === "verlauf" ? "Verlauf" : "Matches") }); });
  const activeSeg = segments.some((x) => x.id === segPick) ? segPick : segments[0]?.id;
  const listSeg = groupIds.includes(activeSeg);
  // Der Jackpot zaehlt zur Liste, aber nur, solange das Kapitel Rating offen ist (sonst stuende er auch ueber Siege und Tempo).
  const segOf = (id) => (id === "fleissTopf" ? (activeSeg === "rangliste" ? "listen" : "jackpot") : segOfBase(id));
  // Highscore / Meine Umgebung (Nutzer-Wunsch 422.5: in die Filterleiste) sind nur dann bedienbar, wenn sie etwas aendern:
  // es muss eine Liste zu sehen sein, in der man selbst vorkommt und die laenger ist als die 5 Zeilen der Umgebung.
  const nearbyRelevant = (g) => { const b = groupTab[g](); const rows = (b.rows || []).filter((r) => !allow || allow.has(b.nameOf(r))); return rows.length > 5 && rows.some((r) => b.nameOf(r) === me?.nickname); };
  // Doomscroller (Nutzer-Wunsch 424.1): Leiste haftet oben und der Umschalter ist immer bedienbar.
  const nearbyUsable = chaptersMode ? (listSeg && nearbyRelevant(activeSeg)) : true;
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
    const tabOf = (g) => { const b = groupTab[g](); return { ...b, id: g, render: () => <LeaderboardRows key={g + (is141 ? "141" : "")} {...rowProps} {...(g === "rangliste" ? duelProps : {})} {...b} /> }; };
    cardsById[deckAnchor] = chaptersMode ? (
      <CardDeck icon={<Trophy size={17} />} title={t("Bestenlisten")} tabs={groupIds.map(tabOf)}
        activeId={listSeg ? activeSeg : deckActive} onActive={(id) => { setLeaderboardTab(id); writeTabPref(id); }} hideTabs />
    ) : (
      // Doomscroller (422.5): jede Liste ist eine eigene Karte, gleichrangig mit Verlauf, Matches und Rekorden - keine Unterkapitel.
      // Sie teilen sich den Platz (und den Ziehgriff) des Bestenlisten-Ankers.
      <div className="deck-split">
        {groupIds.map((g) => (
          <CardDeck key={g} icon={<Trophy size={17} />} title={t("Bestenlisten")} tabs={[tabOf(g)]}
            activeId={g} onActive={() => {}} onHide={() => cards.setDeckHidden(TAB_GROUPS[g], true)} />
        ))}
      </div>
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
          pf={playerFilter} onPf={setPlayerFilter} nearby={globalNearby} onNearby={setGlobalNearby} open={filterOpen} onOpen={setFilterOpen}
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
