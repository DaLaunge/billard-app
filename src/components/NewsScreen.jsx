import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Swords, TrendingUp, Trophy, Flame, Zap, UserPlus, FileText, CalendarDays, Sparkles } from "lucide-react";
import { t, getLang } from "../lib/i18n";
import { fmtRating, initials, mSide } from "../lib/format";
import { computeNews, computeSince, dayKey, readNewsSeen, storeNewsSeen } from "../lib/news";
import { appConfirm } from "../lib/confirmDialog";
import Ball from "./Ball";
import InfoButton from "./widgets/InfoButton";
import ImprintFooter from "./widgets/ImprintFooter";

const DAYS_STEP = 14;
const HITS = 3;
const RECORD = {
  streak: ["Neuer Rekord: {name}, {n} Siege in Folge"],
  margin: ["Neuer Rekord: {name} gewinnt mit {n} Vorsprung"],
  run: ["Neuer Rekord: {name}, Serie von {n} im 14/1"],
  day: ["Neuer Rekord: {name}, {n} Matches an einem Tag"],
  rating: ["Neues höchstes Rating: {name} mit {n}"],
};
const ICON = { record: Trophy, rank: TrendingUp, upset: Zap, streak: Flame, debut: UserPlus };

const dayLabel = (key) => {
  if (key === dayKey(new Date())) return t("Heute");
  if (key === dayKey(Date.now() - 86400000)) return t("Gestern");
  const d = new Date(key + "T12:00:00");
  return d.toLocaleDateString(getLang() === "en" ? "en-US" : "de-AT", { weekday: "long", day: "numeric", month: "long", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
};
const hitText = (h) => {
  if (h.type === "record") return t(RECORD[h.kind][0], { name: h.nick, n: h.kind === "rating" ? fmtRating(h.value) : h.value });
  if (h.type === "rank") return t("{name} steigt von Platz {a} auf {b}", { name: h.nick, a: h.from, b: h.to });
  if (h.type === "upset") return t("Überraschung: {name} schlägt {other}", { name: h.nick, other: h.other });
  if (h.type === "streak") return t("{name} hat jetzt {n} Siege in Folge", { name: h.nick, n: h.value });
  return t("Neu dabei: {name}", { name: h.nick });
};

export default function NewsScreen({ matches, players, snapshots, me, pendingCount, challengeCount, challenges, colorOf, badgeOf, photoOf,
  onOpenProfile, onOpenProtokoll, onOpenStats, onOpenLive, onChallenge }) {
  // Stand des letzten Besuchs beim Oeffnen merken (ohne Vorgeschichte: die letzten 7 Tage), dann als gesehen speichern
  const [since] = useState(() => readNewsSeen(me.id) || new Date(Date.now() - 7 * 86400000).toISOString());
  useEffect(() => { storeNewsSeen(me.id); }, [me.id]);
  const days = useMemo(() => computeNews({ matches, players, snapshots }), [matches, players, snapshots]);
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
  const ball = (name, size = 34) => <Ball nick={name} color={colorOf(name)} label={initials(name)} badge={badgeOf(name)} photo={photoOf(name)} size={size} />;
  const nothingForMe = !mine.fresh && !mine.to && !mine.passedBy.length && !pendingCount && !challengeCount;

  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <h2>{t("Aktuell")}</h2>
          <span className="head-note">{t("Was ist passiert?")}
            <InfoButton title={t("Aktuell")}>{t("Pro Tag die Höhepunkte: Rekorde, Aufsteiger in der Rangliste, Überraschungen (Sieg gegen ein deutlich höheres Rating), Siegesserien und neue Spieler. Gezählt werden bestätigte Matches ohne Gäste, Rekorde und Serien nur aus Einzeln.")}</InfoButton>
          </span>
        </div>
      </header>
      <div className="screen-stack">
        <section className="stat-block">
          <div className="stat-block-head"><h3><Sparkles size={17} /> {t("Für dich")}</h3></div>
          {nothingForMe && <p className="hint">{t("Seit deinem letzten Besuch gibt es nichts Neues für dich.")}</p>}
          {mine.passedBy.slice(0, 3).map((n) => (
            <div className="news-row" key={n}>
              <button type="button" className="news-main" onClick={() => onOpenProfile(n)}>{ball(n)}<span>{t("{name} hat dich in der Rangliste überholt", { name: n })}</span></button>
              {onChallenge && !busy.has(byNick.get(n)?.id) && <button type="button" className="icon-btn small" onClick={() => challenge(n)} aria-label={t("{name} herausfordern", { name: n })} title={t("Herausfordern")}><Swords size={16} /></button>}
            </div>
          ))}
          {mine.to && <button type="button" className="news-row news-main" onClick={onOpenStats}><TrendingUp size={20} className="news-ico" /><span>{t("Du bist jetzt Platz {b} (vorher {a})", { a: mine.from, b: mine.to })}</span></button>}
          {pendingCount > 0 && <button type="button" className="news-row news-main" onClick={onOpenStats}><FileText size={20} className="news-ico" /><span>{pendingCount === 1 ? t("1 Match wartet auf deine Bestätigung") : t("{n} Matches warten auf deine Bestätigung", { n: pendingCount })}</span></button>}
          {challengeCount > 0 && <button type="button" className="news-row news-main" onClick={onOpenLive}><Swords size={20} className="news-ico" /><span>{challengeCount === 1 ? t("1 Herausforderung wartet auf dich") : t("{n} Herausforderungen warten auf dich", { n: challengeCount })}</span></button>}
          {mine.fresh > 0 && <p className="hint">{mine.fresh === 1 ? t("1 neues Match seit deinem letzten Besuch") : t("{n} neue Matches seit deinem letzten Besuch", { n: mine.fresh })}</p>}
        </section>

        {days.length === 0 && <p className="hint">{t("Noch keine Matches.")}</p>}
        {days.slice(0, limit).map((d) => {
          const all = !!open[d.key];
          const hits = all ? d.hits : d.hits.slice(0, HITS);
          return (
            <section className="stat-block" key={d.key}>
              <div className="stat-block-head"><h3><CalendarDays size={17} /> {dayLabel(d.key)}</h3></div>
              {hits.map((h, i) => {
                const Icon = ICON[h.type];
                const proto = h.match?.run_log?.length > 0;
                return (
                  <button type="button" key={i} className={"news-row news-main" + (h.nick === me.nickname ? " mine" : "")}
                    onClick={() => (proto ? onOpenProtokoll(h.match) : onOpenProfile(h.nick))}>
                    <Icon size={20} className="news-ico" />
                    <span>{hitText(h)}{h.match && <small> {h.match.score1}:{h.match.score2}</small>}</span>
                    {ball(h.nick, 28)}
                  </button>
                );
              })}
              <button type="button" className="news-more" aria-expanded={all} onClick={() => setOpen((o) => ({ ...o, [d.key]: !all }))}>
                <span>{d.matches.length === 1 ? t("1 Match") : t("{n} Matches", { n: d.matches.length })}</span>
                <ChevronDown size={16} className={all ? "up" : ""} />
              </button>
              {all && d.matches.map((m) => (
                <button type="button" key={m.id} className="news-match" onClick={() => (m.run_log?.length ? onOpenProtokoll(m) : onOpenProfile(m.p1.nickname))}>
                  <span className={m.score1 > m.score2 ? "won" : ""}>{mSide(m, 1)}</span>
                  <b>{m.score1}:{m.score2}</b>
                  <span className={m.score2 > m.score1 ? "won" : ""}>{mSide(m, 2)}</span>
                  <small>{t(m.discipline)}{m.tournament?.name ? " · " + m.tournament.name : ""}</small>
                </button>
              ))}
            </section>
          );
        })}
        {days.length > limit && <button type="button" className="chip more-btn" onClick={() => setLimit((l) => l + DAYS_STEP)}>{t("Mehr anzeigen")}</button>}
      </div>
      <ImprintFooter />
    </div>
  );
}
