import { useEffect, useMemo, useState } from "react";
import { PiggyBank, Hourglass, Users, ArrowRight, ChevronDown } from "lucide-react";
import { t, getLang } from "../../lib/i18n";
import { initials, fmtRating } from "../../lib/format";
import { useRevealOnScroll } from "../../lib/useRevealOnScroll";
import { loadBonusPot, monthOf, monthStartMs, BONUS_CAP, BONUS_MIN, BONUS_PER_OPP, BONUS_WEIGHT_CAP } from "../../lib/activityBonus";
import { DISC_BALL } from "../../lib/pool";
import Ball from "../Ball";
import DiscBall from "./DiscBall";
import CardMenuButton from "./CardMenuButton";
import InfoButton from "./InfoButton";
import NickClubTag from "./NickClubTag";

// Wie viele Spieler die Liste zeigt, bevor sie "+ n weitere" sagt
const SHOW = 10;
const DISC_ORDER = ["8 Ball", "9 Ball", "10 Ball", "14/1 Endlos", "Heyball", "One Pocket"];
// Gezeigt werden die Wertungen der Statistik: Gesamt, Einzel, Doppel und die Einzel-Disziplinen.
// Die Kombinationen "Doppel:8 Ball" / "Gesamt:8 Ball" haben auch einen Topf, aber keinen eigenen Chip.
const shownSlot = (d) => !d.includes(":");
const slotRank = (d) => (d === "Gesamt" ? 0 : d === "Einzel" ? 1 : d === "Doppel" ? 2 : 3 + (DISC_ORDER.indexOf(d) + 1 || 99));

// Anteile unter 0,05 wuerden als "+0,0" erscheinen - dann lieber "< 0,1"
const plus = (v) => (v > 0 && v < 0.05 ? "< " + fmtRating(0.1) : "+" + fmtRating(v));

const monthName = (monthStr) => new Date(monthStartMs(monthStr) + 12 * 3600000)
  .toLocaleDateString(getLang() === "en" ? "en-US" : "de-AT", { month: "long", timeZone: "Europe/Vienna" });
const dayName = (ms) => new Date(ms + 12 * 3600000)
  .toLocaleDateString(getLang() === "en" ? "en-US" : "de-AT", { day: "numeric", month: "long", timeZone: "Europe/Vienna" });

/* Fleisstopf (Statistik, Kapitel "Woche"): wie gross der Topf dieses Monats ist und wer am Ersten wie viel
   bekommen wuerde. Alles rechnet die Datenbank (supabase/2026-12-05b_fleisstopf.sql, lib/activityBonus.js);
   die Zahlen hier sind der Stand der letzten Neuberechnung (jedes Match und jede Nacht). */
export default function BonusPotCard({ players, matches, me, colorOf, badgeOf, photoOf, onOpenProfile, onHide }) {
  const [data, setData] = useState(undefined);   // undefined = laedt, null = Tabellen fehlen
  const [slot, setSlot] = useState("Gesamt");
  const [showPrev, setShowPrev] = useState(false);
  const nMatches = matches?.length || 0;
  useEffect(() => {
    let alive = true;
    loadBonusPot({ maxAgeMs: 60000 }).then((d) => { if (alive) setData(d); });
    return () => { alive = false; };
  }, [nMatches]);

  const cur = monthOf(Date.now());
  const prev = monthOf(Date.now(), -1);
  const nickOf = useMemo(() => new Map((players || []).map((p) => [p.id, p.nickname])), [players]);

  const view = useMemo(() => {
    if (!data) return null;
    const pools = data.pools.filter((p) => p.month === cur && !p.final && shownSlot(p.discipline));
    const rowsCur = data.rows.filter((r) => r.month === cur && !r.final && shownSlot(r.discipline));
    const slots = [...new Set([...pools.filter((p) => Number(p.pool) > 0).map((p) => p.discipline), ...rowsCur.map((r) => r.discipline), "Gesamt"])]
      .sort((a, b) => slotRank(a) - slotRank(b));
    const poolOf = (d) => Number(pools.find((p) => p.discipline === d)?.pool || 0);
    const people = rowsCur.filter((r) => r.discipline === slot && nickOf.has(r.player_id))
      .map((r) => ({ id: r.player_id, nick: nickOf.get(r.player_id), weight: r.weight, amount: Number(r.amount), ok: r.weight >= BONUS_MIN }))
      .sort((a, b) => (b.weight - a.weight) || (b.amount - a.amount) || a.nick.localeCompare(b.nick));
    const prevPool = data.pools.find((p) => p.month === prev && p.final && p.discipline === slot);
    const prevPaid = data.rows.filter((r) => r.month === prev && r.final && r.discipline === slot && nickOf.has(r.player_id))
      .map((r) => ({ id: r.player_id, nick: nickOf.get(r.player_id), amount: Number(r.amount), weight: r.weight }))
      .sort((a, b) => (b.amount - a.amount) || a.nick.localeCompare(b.nick));
    const computedAt = pools.reduce((mx, p) => (p.computed_at > mx ? p.computed_at : mx), "");
    return { slots, poolOf, people, prevPool, prevPaid, computedAt };
  }, [data, cur, prev, slot, nickOf]);

  const listRef = useRevealOnScroll([slot, view?.people.length || 0]);
  if (data === null) return null;   // Migration fehlt

  const pool = view ? view.poolOf(slot) : 0;
  const inPot = view ? view.people.filter((p) => p.ok) : [];
  const waiting = view ? view.people.filter((p) => !p.ok) : [];
  const mine = view?.people.find((p) => p.id === me?.id);
  const payDay = monthStartMs(cur, 1);
  const daysLeft = Math.max(0, Math.ceil((payDay - Date.now()) / 86400000));
  const prevTotal = view?.prevPaid.reduce((s, p) => s + p.amount, 0) || 0;

  const person = (p) => (
    <button type="button" className="rt-holder-btn wa-person" onClick={() => onOpenProfile(p.nick)}>
      <Ball nick={p.nick} color={colorOf(p.nick)} label={initials(p.nick)} badge={badgeOf(p.nick)} photo={photoOf(p.nick)} size={24} />
      <span className="rt-namebox"><span className="rt-name">{p.nick}</span><NickClubTag nickname={p.nick} /></span>
    </button>
  );

  return (
    <section className="stat-block bp-card" data-tour="bonus-pot">
      <div className="stat-block-head">
        <h3><PiggyBank size={17} /> <span className="stat-block-title-text">{t("Jackpot")}</span></h3>
        <div className="stat-block-head-actions">
          <CardMenuButton onHide={onHide} />
          <InfoButton title={t("Jackpot")}>
            {t("Wer länger als 30 Tage kein Match spielt, verliert langsam Rating-Punkte über 500. Diese Punkte verschwinden nicht, sie kommen in den Jackpot.")}
            {" "}{t("Am 1. jedes Monats wird der Jackpot an alle verteilt, die im Monat davor fleißig gespielt haben: nach der Zahl der Matches, höchstens {opp} gegen denselben Gegner und höchstens {cap} insgesamt. Dabei ist, wer mindestens {min} Matches hat. Jeder bekommt höchstens {max} Punkte; was übrig bleibt, wandert in den nächsten Monat.",
              { opp: BONUS_PER_OPP, cap: BONUS_WEIGHT_CAP, min: BONUS_MIN, max: BONUS_CAP })}
            {" "}{t("Jede Wertung (Gesamt, Einzel, Doppel, jede Disziplin) hat ihren eigenen Jackpot. Die Beträge in der Liste sind der Stand jetzt; der Jackpot kann bis zum Monatsende noch wachsen.")}
          </InfoButton>
        </div>
      </div>

      <div className="bp-flow" aria-hidden="true">
        <span className="bp-flow-step"><Hourglass size={16} /><span>{t("Verfall")}</span></span>
        <ArrowRight size={14} className="bp-flow-arrow" />
        <span className="bp-flow-step on"><PiggyBank size={16} /><span>{t("Jackpot")}</span></span>
        <ArrowRight size={14} className="bp-flow-arrow" />
        <span className="bp-flow-step"><Users size={16} /><span>{t("Fleißige")}</span></span>
      </div>

      {view && view.slots.length > 1 && (
        <div className="bp-slots" role="tablist" aria-label={t("Wertung")}>
          {view.slots.map((d) => (
            <button key={d} type="button" role="tab" aria-selected={slot === d} className={"chip-btn bp-slot" + (slot === d ? " sel" : "")} onClick={() => setSlot(d)}>
              {DISC_BALL[d] != null ? <DiscBall disc={d} size={16} /> : <span>{t(d)}</span>}
              <span className="bp-slot-val">{fmtRating(view.poolOf(d))}</span>
            </button>
          ))}
        </div>
      )}

      <div className="bp-hero">
        <div className="bp-amount" key={slot + pool.toFixed(1)}>{view ? fmtRating(pool) : "…"}</div>
        <div className="bp-hero-text">
          <b>{t("Punkte im Jackpot")}{slot !== "Gesamt" ? " · " + t(slot) : ""}</b>
          <span>{t("Verteilt am {day}", { day: dayName(payDay) })}{daysLeft > 0 ? " · " + (daysLeft === 1 ? t("letzter Tag") : t("noch {n} Tage", { n: daysLeft })) : ""}</span>
        </div>
      </div>

      {view && (
        <p className={"bp-mine" + (mine?.ok ? " in" : "")}>
          {mine?.ok
            ? t("Du bist dabei: Stand jetzt {pts} Punkte für dich.", { pts: plus(mine.amount) })
            : mine
              ? (BONUS_MIN - mine.weight === 1 ? t("Noch 1 Match, dann bist du dabei.") : t("Noch {n} Matches, dann bist du dabei.", { n: BONUS_MIN - mine.weight }))
              : t("Spiel in diesem Monat {n} Matches, dann bist du dabei.", { n: BONUS_MIN })}
        </p>
      )}

      {view && pool <= 0 && inPot.length > 0 && (
        <p className="hint">{t("Der Jackpot ist gerade leer. Er füllt sich, sobald jemand länger pausiert und Punkte verliert.")}</p>
      )}

      {view && (inPot.length === 0 ? (
        <p className="hint">{t("Noch hat niemand in diesem Monat {n} Matches in dieser Wertung.", { n: BONUS_MIN })}</p>
      ) : (
        <ul className="wa-list bp-list" ref={listRef}>
          {inPot.slice(0, SHOW).map((p) => (
            <li key={slot + p.id} className={"wa-row reveal" + (p.id === me?.id ? " mine" : "")}>
              <div className="wa-main">
                <div className="wa-people">{person(p)}</div>
                <div className="bp-bar" aria-hidden="true"><span style={{ width: `${Math.round((p.weight / BONUS_WEIGHT_CAP) * 100)}%` }} /></div>
              </div>
              <span className="bp-weight">{p.weight === 1 ? t("1 Match") : t("{n} Matches", { n: p.weight })}</span>
              <span className="wa-val bp-val">{pool > 0 ? plus(p.amount) : "–"}</span>
            </li>
          ))}
        </ul>
      ))}
      {(inPot.length > SHOW || waiting.length > 0) && (
        <p className="bp-more">
          {inPot.length > SHOW ? t("+ {n} weitere im Jackpot", { n: inPot.length - SHOW }) : ""}
          {inPot.length > SHOW && waiting.length > 0 ? " · " : ""}
          {waiting.length > 0 ? (waiting.length === 1 ? t("1 Spieler knapp davor") : t("{n} Spieler knapp davor", { n: waiting.length })) : ""}
        </p>
      )}

      {view?.prevPool && prevTotal > 0 && (
        <>
          <button type="button" className="bp-prev-toggle" aria-expanded={showPrev} onClick={() => setShowPrev(!showPrev)}>
            <span>{t("Im {month} verteilt: {pts} Punkte an {n}", { month: monthName(prev), pts: fmtRating(prevTotal), n: view.prevPaid.length === 1 ? t("1 Spieler") : t("{n} Spieler", { n: view.prevPaid.length }) })}</span>
            <ChevronDown size={16} className={"bp-chev" + (showPrev ? " open" : "")} />
          </button>
          <div className={"collapsible" + (showPrev ? " open" : "")} inert={showPrev ? undefined : ""}>
            <div className="collapsible-inner">
              <ul className="wa-list bp-list">
                {view.prevPaid.map((p) => (
                  <li key={"prev" + p.id} className={"wa-row" + (p.id === me?.id ? " mine" : "")}>
                    <div className="wa-main"><div className="wa-people">{person(p)}</div></div>
                    <span className="bp-weight">{t("{n} Matches", { n: p.weight })}</span>
                    <span className="wa-val bp-val">{plus(p.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
