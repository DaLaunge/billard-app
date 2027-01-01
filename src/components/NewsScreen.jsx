import { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Swords, TrendingUp, Trophy, Flame, Zap, UserPlus, FileText, CalendarDays, Sparkles, CircleDollarSign } from "lucide-react";
import { t, getLang } from "../lib/i18n";
import { fmtRating, initials } from "../lib/format";
import { circles, computeNews, hardBadges, computeSince, dayKey, readNewsSeen, storeNewsSeen } from "../lib/news";
import { loadBadgeAwards } from "../lib/badgeAwards";
import { getBonusLedger, useBonusLedgerVersion, monthStartMs } from "../lib/activityBonus";
import { useClubData, clubsOfPlayer } from "../lib/clubStore";
import Emoji from "./Emoji";
import { appConfirm } from "../lib/confirmDialog";
import Ball from "./Ball";
import UpcomingCard from "./widgets/UpcomingCard";
import InfoButton from "./widgets/InfoButton";
import ImprintFooter from "./widgets/ImprintFooter";

const DAYS_STEP = 14;
const HITS = 4;
const MATCHES = 3; // nie alle Matches eines Tages (Nutzer: zu viel); der Rest steht in der Statistik
const RECORD = {
  streak: ["Neuer Rekord: {name}, {n} Siege in Folge"],
  margin: ["Neuer Rekord: {name} gewinnt mit {n} Vorsprung"],
  run: ["Neuer Rekord: {name}, Serie von {n} im 14/1"],
  day: ["Neuer Rekord: {name}, {n} Matches an einem Tag"],
  rating: ["Neues höchstes Rating: {name} mit {n}"],
};
const ICON = { record: Trophy, rank: TrendingUp, upset: Zap, streak: Flame, debut: UserPlus, jackpot: CircleDollarSign };

const dayLabel = (key) => {
  if (key === dayKey(new Date())) return t("Heute");
  if (key === dayKey(Date.now() - 86400000)) return t("Gestern");
  const d = new Date(key + "T12:00:00");
  return d.toLocaleDateString(getLang() === "en" ? "en-US" : "de-AT", { weekday: "long", day: "numeric", month: "long", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
};
const monthName = (month) => new Date(month + "T12:00:00").toLocaleDateString(getLang() === "en" ? "en-US" : "de-AT", { month: "long" });
const hitText = (h, badges, mine) => {
  if (h.type === "jackpot") return mine ? t("Glückwunsch! Du hast +{n} Punkte aus dem Jackpot geholt.", { n: fmtRating(h.value) }) : t("{name} holt +{n} Punkte aus dem Jackpot. Glückwunsch!", { name: h.nick, n: fmtRating(h.value) });
  if (h.type === "badge") return t("{name}: Erfolg „{badge}“", { name: h.nick, badge: t(badges.get(h.badge).name) }) + (h.more ? " " + t("und {n} weitere", { n: h.more }) : "");
  if (h.type === "record") return t(RECORD[h.kind][0], { name: h.nick, n: h.kind === "rating" ? fmtRating(h.value) : h.value });
  if (h.type === "rank") return t("{name} steigt von Platz {a} auf {b}", { name: h.nick, a: h.from, b: h.to });
  if (h.type === "upset") return t("Starker Sieg: {name} gewinnt gegen {other}", { name: h.nick, other: h.other });
  if (h.type === "streak") return t("{name} hat jetzt {n} Siege in Folge", { name: h.nick, n: h.value });
  return t("Neu dabei: {name}", { name: h.nick });
};

export default function NewsScreen({ matches, players, snapshots, rangliste, catalog, badgesByPlayer, me, pendingCount, challengeCount, challenges, colorOf, badgeOf, photoOf,
  onOpenProfile, onOpenProtokoll, onOpenStats, onOpenMatches, onOpenLive, onChallenge,
  pings, plannings, onOpenTournament, onOpenWinnerStays }) {
  // Stand des letzten Besuchs beim Oeffnen merken (ohne Vorgeschichte: die letzten 7 Tage), dann als gesehen speichern
  const [since] = useState(() => readNewsSeen(me.id) || new Date(Date.now() - 7 * 86400000).toISOString());
  useEffect(() => { storeNewsSeen(me.id); }, [me.id]);
  const [awards, setAwards] = useState([]);
  useEffect(() => { let on = true; loadBadgeAwards().then((r) => { if (on) setAwards(r); }); return () => { on = false; }; }, []);
  const badges = useMemo(() => new Map(catalog.map((b) => [b.badge_key, b])), [catalog]);
  const holders = useMemo(() => {
    const map = new Map();
    Object.values(badgesByPlayer).forEach((set) => set.forEach((k) => map.set(k, (map.get(k) || 0) + 1)));
    return map;
  }, [badgesByPlayer]);
  const clubs = useClubData();
  const circle = useMemo(() => {
    const ids = new Set(clubsOfPlayer(clubs, me.id).map((c) => c.id));
    const clubNicks = new Set(clubs.members.filter((m) => ids.has(m.club_id)).map((m) => clubs.nickById?.[m.player_id]).filter(Boolean));
    return circles({ me, matches, rangliste, clubNicks });
  }, [clubs, me, matches, rangliste]);
  const ledgerVersion = useBonusLedgerVersion();
  const days = useMemo(() => computeNews({ matches, players, snapshots, awards, holders, known: badges, hard: hardBadges(catalog), circle, bonuses: getBonusLedger() }),
    [matches, players, snapshots, awards, holders, badges, catalog, circle, ledgerVersion]);
  // Mein Jackpot-Gewinn: seit dem letzten Besuch ausgezahlt, bzw. noch drei Tage lang
  const jackpot = getBonusLedger().filter((b) => b.player_id === me.id && b.discipline === "Gesamt" && b.amount >= 0.05).at(-1);
  const paidAt = jackpot ? monthStartMs(jackpot.month, 1) : 0;
  const won = jackpot && (paidAt > new Date(since).getTime() || Date.now() - paidAt < 3 * 86400000) ? jackpot : null;
  const mine = useMemo(() => computeSince({ matches, players, snapshots, me, since }), [matches, players, snapshots, me, since]);
  const [limit, setLimit] = useState(DAYS_STEP);
  const [open, setOpen] = useState({});

  const byNick = new Map(players.map((p) => [p.nickname, p]));
  const busy = new Set((challenges || []).filter((c) => c.status === "open" && new Date(c.expires_at) > new Date()
    && (c.challenger_id === me.id || c.challenged_id === me.id)).map((c) => (c.challenger_id === me.id ? c.challenged_id : c.challenger_id)));
  const challenge = async (name) => {
    const p = byNick.get(name);
    if (p && (await appConfirm(t("{name} zu einem Duell herausfordern?", { name })))) onChallenge(p.id);
  };
  const side = (...list) => list.filter(Boolean).map((p, i) => (
    <Fragment key={p.nickname}>{i > 0 && " & "}{p.nickname === me.nickname ? p.nickname
      : <button type="button" className="news-name" onClick={(e) => { e.stopPropagation(); onOpenProfile(p.nickname); }}>{p.nickname}</button>}</Fragment>
  ));
  const ball = (name, size = 34) => <Ball nick={name} color={colorOf(name)} label={initials(name)} badge={badgeOf(name)} photo={photoOf(name)} size={size} />;
  // Der Block erscheint nur, wenn es wirklich etwas gibt, das MICH betrifft (452.30, Nutzer)
  const forMe = !!(mine.to || mine.passedBy.length || pendingCount || challengeCount || won);

  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <h2>{t("Aktuell")}</h2>
          <span className="head-note">{t("Was ist passiert?")}
            <InfoButton title={t("Aktuell")}>{t("Pro Tag die Höhepunkte: Rekorde, Aufsteiger in der Rangliste, starke Siege (gegen ein deutlich höheres Rating), Siegesserien und neue Spieler. Gezählt werden bestätigte Matches ohne Gäste, Rekorde und Serien nur aus Einzeln. Zuerst kommen du, dein Club und Leute in deiner Nähe (Rangliste, Gegner); von den anderen erscheinen Erfolge und Serien erst beim Aufklappen. Erfolge werden nur gezeigt, wenn sie selten sind; sehr schwere stehen als „Herausragend“ ganz oben, egal von wem.")}</InfoButton>
          </span>
        </div>
      </header>
      <div className="screen-stack">
        {forMe && <section className="stat-block">
          <div className="stat-block-head"><h3><Sparkles size={17} /> {t("Neuigkeiten für dich")}</h3></div>
          <p className="news-hello">{t("Hallo {name}, schön, dass du da bist!", { name: me.nickname })}</p>
          {won && <button type="button" className="news-row news-main news-win" onClick={onOpenStats}><span className="news-emoji"><Emoji e="🎉" /></span><span>{t("Glückwunsch! Du hast im {month} fleißig gespielt. Dafür schenke ich dir +{n} Punkte aus dem Jackpot.", { month: monthName(won.month), n: fmtRating(won.amount) })}</span></button>}
          {mine.passedBy.slice(0, 3).map((n) => (
            <div className="news-row" key={n}>
              <button type="button" className="news-main" onClick={() => onOpenProfile(n)}>{ball(n)}<span>{t("{name} ist in der Rangliste an dir vorbeigezogen. Lust auf eine Revanche?", { name: n })}</span></button>
              {onChallenge && !busy.has(byNick.get(n)?.id) && <button type="button" className="icon-btn small" onClick={() => challenge(n)} aria-label={t("{name} herausfordern", { name: n })} title={t("Herausfordern")}><Swords size={16} /></button>}
            </div>
          ))}
          {mine.to && <button type="button" className="news-row news-main" onClick={onOpenStats}><TrendingUp size={20} className="news-ico" /><span>{mine.to < mine.from ? t("Stark! Du bist von Platz {a} auf {b} geklettert.", { a: mine.from, b: mine.to }) : t("Du bist jetzt auf Platz {b} (vorher {a}). Da geht noch was!", { a: mine.from, b: mine.to })}</span></button>}
          {pendingCount > 0 && <button type="button" className="news-row news-main" onClick={onOpenStats}><FileText size={20} className="news-ico" /><span>{pendingCount === 1 ? t("Schau mal: 1 Match wartet auf deine Bestätigung.") : t("Schau mal: {n} Matches warten auf deine Bestätigung.", { n: pendingCount })}</span></button>}
          {challengeCount > 0 && <button type="button" className="news-row news-main" onClick={onOpenLive}><Swords size={20} className="news-ico" /><span>{challengeCount === 1 ? t("Du wurdest herausgefordert. Nimmst du an?") : t("{n} Herausforderungen warten auf dich. Nimmst du an?", { n: challengeCount })}</span></button>}
          {mine.fresh > 0 && <p className="hint">{mine.fresh === 1 ? t("Seit deinem letzten Besuch gab es 1 neues Match.") : t("Seit deinem letzten Besuch gab es {n} neue Matches.", { n: mine.fresh })}</p>}
        </section>}

        <UpcomingCard me={me} pings={pings} plannings={plannings} circle={circle} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
          onOpenProfile={onOpenProfile} onOpenLive={onOpenLive} onOpenTournament={onOpenTournament} onOpenWinnerStays={onOpenWinnerStays} />

        {days.length === 0 && <p className="hint">{t("Noch keine Matches.")}</p>}
        {days.slice(0, limit).map((d) => {
          const all = !!open[d.key];
          const hits = all ? d.hits : d.top.slice(0, HITS);
          return (
            <section className="stat-block" key={d.key}>
              <div className="stat-block-head"><h3><CalendarDays size={17} /> {dayLabel(d.key)}</h3></div>
              {hits.map((h, i) => {
                const Icon = ICON[h.type];
                return (
                  <button type="button" key={i} className={"news-row news-main" + (h.nick === me.nickname ? " mine" : "") + (h.big ? " big" : "")}
                    onClick={() => onOpenProfile(h.nick)}>
                    {h.type === "badge" ? <span className="news-emoji"><Emoji e={badges.get(h.badge).emoji} /></span> : <Icon size={20} className="news-ico" />}
                    <span>{h.big && <em className="news-big">{t("Herausragend")}</em>}{hitText(h, badges, h.nick === me.nickname)}{h.match && <small> {h.match.score1}:{h.match.score2}</small>}</span>
                    {ball(h.nick, 28)}
                  </button>
                );
              })}
              {d.hits.length > Math.min(HITS, d.top.length) && (
                <button type="button" className="news-more" aria-expanded={all} onClick={() => setOpen((o) => ({ ...o, [d.key]: !all }))}>
                  <span>{all ? t("Weniger anzeigen") : t("Mehr Höhepunkte")}</span>
                  <ChevronDown size={16} className={all ? "up" : ""} />
                </button>
              )}
              {d.matches.slice(0, MATCHES).map((m) => (
                // Tipp auf eine Person = ihr Profil (dort Match starten / Herausfordern), sonst ins Protokoll
                <div key={m.id} className="news-match" onClick={() => onOpenProtokoll(m)}>
                  <span className={m.score1 > m.score2 ? "won" : ""}>{side(m.p1, m.p1b)}</span>
                  <b>{m.score1}:{m.score2}</b>
                  <span className={m.score2 > m.score1 ? "won" : ""}>{side(m.p2, m.p2b)}</span>
                  <button type="button" className="news-proto" aria-label={t("Protokoll")} title={t("Protokoll")}
                    onClick={(e) => { e.stopPropagation(); onOpenProtokoll(m); }}><ChevronRight size={15} /></button>
                  <small>{t(m.discipline)}{m.tournament?.name ? " · " + m.tournament.name : ""}</small>
                </div>
              ))}
              {d.matches.length > MATCHES && (
                <button type="button" className="news-more" onClick={onOpenMatches}>
                  <span>{t("{n} weitere Matches", { n: d.matches.length - MATCHES })}</span>
                  <ChevronRight size={16} />
                </button>
              )}
            </section>
          );
        })}
        {days.length > limit && <button type="button" className="chip more-btn" onClick={() => setLimit((l) => l + DAYS_STEP)}>{t("Mehr anzeigen")}</button>}
      </div>
      <ImprintFooter />
    </div>
  );
}
