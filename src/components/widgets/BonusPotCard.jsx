import { useEffect, useMemo, useState } from "react";
import { PiggyBank, Hourglass, Users, ArrowRight, ChevronDown, CalendarCheck, Shuffle, Gift, TrendingUp, Moon, AlertTriangle } from "lucide-react";
import { t, getLang } from "../../lib/i18n";
import { initials, fmtRating } from "../../lib/format";
import { useRevealOnScroll } from "../../lib/useRevealOnScroll";
import { loadBonusPot, monthOf, monthStartMs, BONUS_CAP, BONUS_MIN, BONUS_PER_OPP, BONUS_WEIGHT_CAP } from "../../lib/activityBonus";
import Ball from "../Ball";
import CardMenuButton from "./CardMenuButton";
import InfoButton from "./InfoButton";
import NickClubTag from "./NickClubTag";

// Wie viele Spieler die Liste zeigt, bevor sie "+ n weitere" sagt
const SHOW = 10;
// Ein Jackpot fuer alle (442.5): Topf und Vorschau stehen unter der Wertung "Gesamt"
const slot = "Gesamt";

// Verfall wie in der Engine (GRACE 30 Tage, Halbwertszeit 400 Tage, nur ueber 500)
const GRACE_DAYS = 30, HALF_DAYS = 400, DAY = 86400000;
const decayF = (days) => Math.pow(0.5, Math.max(0, days - GRACE_DAYS) / HALF_DAYS);
const INACTIVE_SHOW = 5;

// Kleine Anteile (der Topf ist am Monatsanfang klein) mit zwei Stellen, sonst stuende "+0,0" da
const fmt2 = (v) => v.toLocaleString(getLang() === "en" ? "en-US" : "de-AT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const minus = (v) => (v > 0 && v < 0.005 ? "< −" + fmt2(0.01) : v < 0.1 ? "−" + fmt2(v) : "−" + fmtRating(v));
const plus = (v) => (v > 0 && v < 0.005 ? "< +" + fmt2(0.01) : v > 0 && v < 0.1 ? "+" + fmt2(v) : "+" + fmtRating(v));

const monthName = (monthStr) => new Date(monthStartMs(monthStr) + 12 * 3600000)
  .toLocaleDateString(getLang() === "en" ? "en-US" : "de-AT", { month: "long", timeZone: "Europe/Vienna" });
const dayName = (ms) => new Date(ms + 12 * 3600000)
  .toLocaleDateString(getLang() === "en" ? "en-US" : "de-AT", { day: "numeric", month: "long", timeZone: "Europe/Vienna" });

/* Jackpot (Statistik, Kapitel "Woche"): wie gross der Topf dieses Monats ist und wer am Ersten wie viel
   bekommen wuerde. Alles rechnet die Datenbank (supabase/2026-12-05d_jackpot_einer.sql, lib/activityBonus.js);
   die Zahlen hier sind der Stand der letzten Neuberechnung (jedes Match und jede Nacht). */
export default function BonusPotCard({ players, matches, rangliste, me, colorOf, badgeOf, photoOf, onOpenProfile, onHide }) {
  const [data, setData] = useState(undefined);   // undefined = laedt, null = Tabellen fehlen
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
    const pools = data.pools.filter((p) => p.month === cur && !p.final && p.discipline === slot);
    const rowsCur = data.rows.filter((r) => r.month === cur && !r.final);
    const pool = Number(pools[0]?.pool || 0);
    const people = rowsCur.filter((r) => r.discipline === slot && nickOf.has(r.player_id))
      .map((r) => ({ id: r.player_id, nick: nickOf.get(r.player_id), weight: r.weight, amount: Number(r.amount), ok: r.weight >= BONUS_MIN }))
      .sort((a, b) => (b.weight - a.weight) || (b.amount - a.amount) || a.nick.localeCompare(b.nick));
    const prevPool = data.pools.find((p) => p.month === prev && p.final && p.discipline === slot);
    const prevPaid = data.rows.filter((r) => r.month === prev && r.final && r.discipline === slot && nickOf.has(r.player_id))
      .map((r) => ({ id: r.player_id, nick: nickOf.get(r.player_id), amount: Number(r.amount), weight: r.weight }))
      .sort((a, b) => (b.amount - a.amount) || a.nick.localeCompare(b.nick));
    const computedAt = pools.reduce((mx, p) => (p.computed_at > mx ? p.computed_at : mx), "");
    return { pool, people, prevPool, prevPaid, computedAt };
  }, [data, cur, prev, nickOf]);

  // Gegner, gegen die diesen Monat nichts mehr zaehlt (wie die Datenbank: je Gegner bzw. Gegnerpaar hoechstens 3)
  const capped = useMemo(() => {
    if (!me?.id || !matches?.length) return [];
    const from = monthStartMs(cur), cnt = new Map();
    for (const m of matches) {
      if (!m.confirmed || m.walkover || Date.parse(m.played_at) < from) continue;
      if (m.score1 === m.score2 && !m.winner_stays_session_id) continue;
      const a = [m.player1_id, m.player1b_id].filter(Boolean), b = [m.player2_id, m.player2b_id].filter(Boolean);
      const opp = a.includes(me.id) ? b : b.includes(me.id) ? a : null;
      if (!opp) continue;
      const key = [...opp].sort().join("+");
      cnt.set(key, (cnt.get(key) || 0) + 1);
    }
    return [...cnt].filter(([, n]) => n >= BONUS_PER_OPP)
      .map(([k]) => k.split("+").map((id) => nickOf.get(id)).filter(Boolean).join(" & ")).filter(Boolean);
  }, [matches, me?.id, cur, nickOf]);

  // Wer gerade in den Jackpot einzahlt: Gesamt-Rating ueber 500 und seit mehr als 30 Tagen kein Match.
  // rangliste.rating enthaelt den Verfall bis jetzt; daraus rueckwaerts der Stand am Monatsersten (bzw. am Tag,
  // an dem der Verfall begann) - die Differenz ist, was dieser Spieler diesen Monat schon eingezahlt hat.
  const decayInfo = useMemo(() => {
    const now = Date.now(), ms = monthStartMs(cur);
    const rows = (rangliste || []).filter((r) => r.discipline === "Gesamt" && r.letzte_partie);
    const payers = [];
    let meRow = null;
    for (const r of rows) {
      const L = Date.parse(r.letzte_partie), days = (now - L) / DAY, rating = Number(r.rating);
      if (r.nickname === me?.nickname) meRow = { days: Math.floor(days), rating };
      if (!(rating > 500) || days <= GRACE_DAYS) continue;
      const anchor = 500 + (rating - 500) / decayF(days);
      const start = 500 + (anchor - 500) * decayF((Math.max(ms, L) - L) / DAY);
      payers.push({ nick: r.nickname, days: Math.floor(days), paid: Math.max(0, start - rating) });
    }
    payers.sort((a, b) => (b.paid - a.paid) || a.nick.localeCompare(b.nick));
    return { payers, meRow };
  }, [rangliste, cur, me?.nickname]);

  const listRef = useRevealOnScroll([view?.people.length || 0]);
  if (data === null) return null;   // Migration fehlt

  const pool = view ? view.pool : 0;
  const inPot = view ? view.people.filter((p) => p.ok) : [];
  const waiting = view ? view.people.filter((p) => !p.ok) : [];
  const mine = view?.people.find((p) => p.id === me?.id);
  const payDay = monthStartMs(cur, 1);
  const daysLeft = Math.max(0, Math.ceil((payDay - Date.now()) / 86400000));
  const prevTotal = view?.prevPaid.reduce((s, p) => s + p.amount, 0) || 0;
  // Was ein weiteres Match dir jetzt bringen wuerde (Stand jetzt; der Topf waechst noch)
  const myW = mine?.weight || 0;
  const othersW = inPot.filter((p) => p.id !== me?.id).reduce((s, p) => s + p.weight, 0);
  const shareFor = (w) => (w >= BONUS_MIN && pool > 0 ? Math.min(BONUS_CAP, (pool * w) / (othersW + w)) : 0);
  const nextGain = myW < BONUS_WEIGHT_CAP ? shareFor(myW + 1) - shareFor(myW) : 0;
  const toGo = Math.max(0, BONUS_MIN - myW);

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
            {" "}{t("An jedem Monatsersten wird der Jackpot an alle verteilt, die im Monat davor mindestens {min} Matches gespielt haben. Wer mehr spielt, bekommt mehr: es zählen bis zu {cap} Matches im Monat, davon höchstens {opp} gegen denselben Gegner. Jeder bekommt höchstens {max} Punkte; was übrig bleibt, wandert in den nächsten Monat.",
              { opp: BONUS_PER_OPP, cap: BONUS_WEIGHT_CAP, min: BONUS_MIN, max: BONUS_CAP })}
            {" "}{t("Es gibt einen Jackpot für alle. Dein Anteil zählt voll für dein Gesamt-Rating und wird gleichmäßig auf die Disziplinen aufgeteilt, in denen du im Monat gespielt hast. Die Beträge in der Liste sind der Stand jetzt; der Jackpot kann bis zum Monatsende noch wachsen.")}
          </InfoButton>
        </div>
      </div>

      <div className="bp-flow" aria-hidden="true">
        <span className="bp-flow-step"><Hourglass size={16} /><span>{t("Verfall")}</span></span>
        <ArrowRight size={14} className="bp-flow-arrow" />
        <span className="bp-flow-step on"><PiggyBank size={16} /><span>{t("Jackpot")}</span></span>
        <ArrowRight size={14} className="bp-flow-arrow" />
        <span className="bp-flow-step"><Users size={16} /><span>{t("Aktive Spieler")}</span></span>
      </div>

      <div className="bp-hero">
        <div className="bp-amount" key={pool.toFixed(1)}>{view ? fmtRating(pool) : "…"}</div>
        <div className="bp-hero-text">
          <b>{t("Punkte im Jackpot")}</b>
          <span>{t("Verteilt am {day}", { day: dayName(payDay) })}{daysLeft > 0 ? " · " + (daysLeft === 1 ? t("letzter Tag") : t("noch {n} Tage", { n: daysLeft })) : ""}</span>
        </div>
      </div>

      <div className="bp-how">
        <div className="bp-how-title">{t("So holst du dir Punkte")}</div>
        <ol className="bp-steps">
          <li><CalendarCheck size={18} /><span>{t("Spiel mindestens {n} Matches im Monat.", { n: BONUS_MIN })}</span></li>
          <li><TrendingUp size={18} /><span>{t("Je mehr Matches du spielst, desto größer dein Anteil. Bis zu {cap} Matches im Monat zählen.", { cap: BONUS_WEIGHT_CAP })}</span></li>
          <li><Shuffle size={18} /><span>{t("Spiel gegen verschiedene Gegner: pro Gegner zählen höchstens {opp} Matches im Monat.", { opp: BONUS_PER_OPP })}</span></li>
          <li><Gift size={18} /><span>{t("An jedem Monatsersten kommt dein Anteil auf dein Rating – bis zu {max} Punkte.", { max: BONUS_CAP })}</span></li>
        </ol>
      </div>

      {view && me && (
        <div className={"bp-me" + (myW >= BONUS_MIN ? " in" : "")}>
          <div className="bp-pips" role="img" aria-label={t("{n} von {cap} Matches gezählt", { n: myW, cap: BONUS_WEIGHT_CAP })}>
            {Array.from({ length: BONUS_WEIGHT_CAP }, (_, i) => (
              <span key={i} className={"bp-pip" + (i < myW ? " on" : "") + (i === BONUS_MIN - 1 ? " goal" : "")} />
            ))}
          </div>
          <div className="bp-me-text">
            <b>{t("{n} von {cap} Matches gezählt", { n: myW, cap: BONUS_WEIGHT_CAP })}</b>
            <span>
              {toGo > 0
                ? (toGo === 1 ? t("Noch 1 Match, dann bist du dabei.") : t("Noch {n} Matches, dann bist du dabei.", { n: toGo }))
                : t("Du bist dabei: Stand jetzt {pts} Punkte für dich.", { pts: plus(mine.amount) })}
            </span>
            {myW >= BONUS_WEIGHT_CAP
              ? <span className="bp-next">{t("Maximum erreicht – mehr geht diesen Monat nicht.")}</span>
              : toGo > 0 && shareFor(BONUS_MIN) > 0
                ? <span className="bp-next">{t("Mit {n} Matches wären es jetzt schon ca. {pts}.", { n: BONUS_MIN, pts: plus(shareFor(BONUS_MIN)) })}</span>
                : pool > 0 && nextGain >= 0.005
                  ? <span className="bp-next">{t("Dein nächstes Match bringt dir ca. {pts}.", { pts: plus(nextGain) })}</span>
                  : <span className="bp-next">{t("Jedes weitere Match vergrößert deinen Anteil.")}</span>}
            {capped.length > 0 && myW < BONUS_WEIGHT_CAP && (
              <span className="bp-capped">{t("Gegen {names} zählt diesen Monat nichts mehr – neue Gegner bringen mehr.", { names: capped.join(", ") })}</span>
            )}
          </div>
        </div>
      )}

      {view && pool <= 0 && inPot.length > 0 && (
        <p className="hint">{t("Der Jackpot ist gerade leer. Er füllt sich, sobald jemand länger pausiert und Punkte verliert.")}</p>
      )}

      {view && (inPot.length === 0 ? (
        <p className="hint">{t("Noch hat niemand in diesem Monat {n} Matches.", { n: BONUS_MIN })}</p>
      ) : (
        <ul className="wa-list bp-list" ref={listRef}>
          {inPot.slice(0, SHOW).map((p) => (
            <li key={p.id} className={"wa-row reveal" + (p.id === me?.id ? " mine" : "")}>
              <div className="wa-main"><div className="wa-people">{person(p)}</div></div>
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

      {decayInfo.meRow && decayInfo.meRow.rating > 500 && decayInfo.meRow.days >= GRACE_DAYS - 10 && (
        <p className="bp-warn">
          <AlertTriangle size={16} />
          <span>{decayInfo.meRow.days > GRACE_DAYS
            ? t("Dein letztes Match ist {n} Tage her: du zahlst gerade selbst in den Jackpot ein. Ein Match stoppt das sofort.", { n: decayInfo.meRow.days })
            : t("Dein letztes Match ist {n} Tage her. Ab {grace} Tagen ohne Match zahlst du in den Jackpot ein.", { n: decayInfo.meRow.days, grace: GRACE_DAYS })}</span>
        </p>
      )}

      {decayInfo.payers.length > 0 && (
        <div className="bp-payers">
          <div className="bp-how-title"><Moon size={15} /> {t("Wer gerade einzahlt")}</div>
          <p className="bp-payers-note">{t("Wer über {grace} Tage kein Match spielt, verliert Punkte über 500 – sie landen im Jackpot.", { grace: GRACE_DAYS })}</p>
          <ul className="wa-list bp-list">
            {decayInfo.payers.slice(0, INACTIVE_SHOW).map((p) => (
              <li key={"pay" + p.nick} className="wa-row">
                <div className="wa-main"><div className="wa-people">{person(p)}</div></div>
                <span className="bp-weight">{t("{n} Tage inaktiv", { n: p.days })}</span>
                <span className="wa-val bp-val bp-minus">{minus(p.paid)}</span>
              </li>
            ))}
          </ul>
          {decayInfo.payers.length > INACTIVE_SHOW && (
            <p className="bp-more">{t("+ {n} weitere inaktive Spieler", { n: decayInfo.payers.length - INACTIVE_SHOW })}</p>
          )}
        </div>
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
