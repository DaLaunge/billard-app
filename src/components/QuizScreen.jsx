import { useEffect, useMemo, useRef, useState } from "react";
import { Check, X, ChevronRight, RotateCcw, SlidersHorizontal, BrainCircuit, Trophy, ListOrdered } from "lucide-react";
import { supabase } from "../supabase";
import { initials } from "../lib/format";
import Ball from "./Ball";
import Emoji from "./Emoji";
import NickClubTag from "./widgets/NickClubTag";
import { t } from "../lib/i18n";
import { displayTitle, sourceLine } from "../lib/rules/index.js";
import { QUIZ_DISCS, QUIZ_COUNTS, buildPool, poolSize, pick, bestKey, getBest, saveBest } from "../lib/quiz";
import RuleScene from "./widgets/RuleScene";
import DiscBall, { DiscPick, sortDisciplines } from "./widgets/DiscBall";
import InfoButton from "./widgets/InfoButton";
import ImprintFooter from "./widgets/ImprintFooter";

/* Quiz (Menue -> Quiz): Fragen aus dem Regelkatalog, siehe lib/quiz.js.
   Ablauf: Einstellung (Disziplinen als Kugeln zum An-/Abwaehlen, Fragenzahl) -> Fragen (Animation ohne Urteil, Antwort-Knoepfe,
   danach Aufloesung mit Begruendung und Regel) -> Ergebnis (Punkte, Bestwert je Auswahl, falsch beantwortete Fragen).
   Ein laufender Durchgang liegt in sessionStorage (quizRun), damit ihn ein Update-Neuladen nicht abbricht. Auswahl und
   Bestwerte sind Geraete-Einstellungen (localStorage quizDiscs/quizCount/quizBest). */
const RUN_KEY = "quizRun";
// Bereits gemeldete Durchgaenge (zusaetzlich zu run.sent): ein doppelt laufender Effekt (StrictMode, schnelles Neu-Rendern) meldet sonst zweimal
const SENT = new Set();
const loadJSON = (store, k, d) => { try { const v = JSON.parse(store.getItem(k) || "null"); return v ?? d; } catch { return d; } };
const saveJSON = (store, k, v) => { try { if (v == null) store.removeItem(k); else store.setItem(k, JSON.stringify(v)); } catch { /* */ } };

export default function QuizScreen({ isAdmin, me, colorOf, badgeOf, photoOf, onOpenProfile, onResult }) {
  const [discs, setDiscs] = useState(() => {
    const d = loadJSON(localStorage, "quizDiscs", null);
    return Array.isArray(d) && d.some((x) => QUIZ_DISCS.includes(x)) ? d.filter((x) => QUIZ_DISCS.includes(x)) : QUIZ_DISCS;
  });
  const [count, setCount] = useState(() => { const n = Number(localStorage.getItem("quizCount")); return QUIZ_COUNTS.includes(n) ? n : 10; });
  const pool = useMemo(() => buildPool(discs, { onlyReleased: !isAdmin }), [discs, isAdmin]);
  const available = poolSize(pool);

  // Durchgang: Liste der Fragen-Schluessel + gegebene Antworten
  const [run, setRun] = useState(() => loadJSON(sessionStorage, RUN_KEY, null));
  const byKey = useMemo(() => {
    if (!run) return new Map();
    const all = buildPool(run.discs, { onlyReleased: !isAdmin });
    return new Map(all.map((q) => [q.key, q]));
  }, [run?.discs?.join(), isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps
  const questions = useMemo(() => (run ? run.keys.map((k) => byKey.get(k)).filter(Boolean) : []), [run, byKey]);
  useEffect(() => { saveJSON(sessionStorage, RUN_KEY, run); }, [run]);

  const toggleDisc = (d) => {
    setDiscs((cur) => {
      const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d];
      saveJSON(localStorage, "quizDiscs", next);
      return next;
    });
  };
  const allOn = discs.length === QUIZ_DISCS.length;
  const setAll = () => { const next = allOn ? [] : QUIZ_DISCS; setDiscs(next); saveJSON(localStorage, "quizDiscs", next); };
  const pickCount = (n) => { setCount(n); try { localStorage.setItem("quizCount", String(n)); } catch { /* */ } };

  const start = (sel = discs, n = count) => {
    const qs = pick(buildPool(sel, { onlyReleased: !isAdmin }), n);
    if (!qs.length) return;
    // prevBest: Bestwert VOR diesem Durchgang - daran misst das Ergebnis "Neuer Bestwert" (unabhaengig davon, wann gespeichert wird)
    setRun({ discs: sel, n, keys: qs.map((q) => q.key), answers: [], i: 0, prevBest: getBest(bestKey(sel, n))?.right ?? -1, id: Date.now() + "-" + Math.random().toString(36).slice(2, 7) });
    scrollTop();
  };
  const scrollTop = () => { const el = document.querySelector("main.content"); if (el) el.scrollTop = 0; };

  const best = getBest(bestKey(discs, count));

  if (run && questions.length) {
    return <QuizRun run={run} setRun={setRun} questions={questions} onAgain={() => start(run.discs, run.n)} scrollTop={scrollTop} onResult={onResult} />;
  }

  return (
    <div className="screen">
      <header className="screen-head">
        <h2>{t("Quiz")}</h2>
        <span className="head-note">{t("Teste dein Regelwissen")}</span>
      </header>
      <div className="screen-stack">
        <section className="stat-block quiz-setup">
          <div className="stat-block-head"><h3><BrainCircuit size={16} /> {t("Regel-Quiz")}</h3>
            <InfoButton title={t("Regel-Quiz")}>
              {t("Du siehst eine Spielsituation aus dem Regelwerk als Animation – ohne Urteil. Entscheide, was gilt: Foul oder kein Foul, oder was nach der Regel passiert. Danach siehst du die Auflösung mit Begründung und der Regel dazu.")}
            </InfoButton>
          </div>
          <div className="quiz-field">
            <div className="quiz-label">{t("In welchen Disziplinen willst du gefragt werden?")}</div>
            <div className="disc-picks quiz-discs">
              {sortDisciplines(QUIZ_DISCS).map((d) => (
                <DiscPick key={d} disc={d} selected={discs.includes(d)} onSelect={() => toggleDisc(d)} />
              ))}
              <button type="button" className={"chip quiz-all" + (allOn ? " active" : "")} onClick={setAll}>
                {allOn ? t("Keine") : t("Alle")}
              </button>
            </div>
            <div className="quiz-picked">
              {discs.length ? sortDisciplines(discs).map((d) => <span key={d} className="quiz-picked-name">{t(d)}</span>) : <span className="hint">{t("Wähle mindestens eine Disziplin.")}</span>}
            </div>
          </div>
          <div className="quiz-field">
            <div className="quiz-label">{t("Wie viele Fragen?")}</div>
            <div className="chip-row">
              {QUIZ_COUNTS.map((n) => (
                <button key={n} type="button" className={"chip" + (count === n ? " active" : "")} onClick={() => pickCount(n)}
                  disabled={available > 0 && n > available && n !== QUIZ_COUNTS[0]}>{n}</button>
              ))}
            </div>
            {discs.length > 0 && <p className="hint">{t("{n} Spielsituationen verfügbar", { n: available })}</p>}
          </div>
          {best && (
            <p className="quiz-best"><Trophy size={15} /> {t("Dein Bestwert: {r} von {n}", { r: best.right, n: best.of })}</p>
          )}
          <button type="button" className="btn primary quiz-start" disabled={!available} onClick={() => start()}>
            <BrainCircuit size={18} /> {t("Quiz starten")}
          </button>
        </section>
        {me && <QuizLeaderboard n={count} me={me} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} onOpenProfile={onOpenProfile} />}
      </div>
      <ImprintFooter />
    </div>
  );
}

/* Bestenliste je Fragenzahl (RPC quiz_leaderboard, supabase/2026-12-15b_quiz.sql): bester Wert je Spieler, Gleichstand = wer
   zuerst. Fehlt die Migration oder ist die Liste leer, zeigt die Karte nur den Hinweis bzw. gar nichts. */
const MEDAL_EMOJI = ["🥇", "🥈", "🥉"];
function QuizLeaderboard({ n: n0, me, colorOf, badgeOf, photoOf, onOpenProfile }) {
  const [n, setN] = useState(n0);
  useEffect(() => { setN(n0); }, [n0]);
  const [rows, setRows] = useState(null); // null = laedt, false = nicht verfuegbar
  const [limit, setLimit] = useState(10);
  useEffect(() => {
    let alive = true;
    setRows(null); setLimit(10);
    supabase.rpc("quiz_leaderboard", { p_n: n, p_limit: 200 }).then(({ data, error }) => {
      if (!alive) return;
      if (error) { console.warn("quiz_leaderboard:", error.message); setRows(false); return; }
      setRows(data || []);
    });
    return () => { alive = false; };
  }, [n]);
  if (rows === false) return null;
  const mine = rows ? rows.findIndex((r) => r.player_id === me?.id) : -1;
  return (
    <section className="stat-block quiz-board">
      <div className="stat-block-head"><h3><ListOrdered size={16} /> {t("Bestenliste§Quiz")}</h3>
        <InfoButton title={t("Bestenliste§Quiz")}>
          {t("Gezählt wird dein bestes Quiz mit genau dieser Fragenzahl, egal mit welchen Disziplinen (nur One Pocket allein zählt nicht). Bei Gleichstand liegt vorne, wer das Ergebnis zuerst erreicht hat.")}
        </InfoButton>
      </div>
      <div className="chip-row" role="group" aria-label={t("Wie viele Fragen?")}>
        {QUIZ_COUNTS.map((k) => (
          <button key={k} type="button" className={"chip" + (n === k ? " active" : "")} onClick={() => setN(k)}>{t("{n} Fragen", { n: k })}</button>
        ))}
      </div>
      {rows === null ? <p className="hint">{t("Lädt …")}</p>
        : rows.length === 0 ? <p className="hint">{t("Noch niemand hat ein Quiz mit {n} Fragen beendet. Sei der Erste!", { n })}</p>
        : (
          <div className="stat-list">
            {rows.slice(0, Math.max(limit, mine + 1)).map((r, i) => (
              <button key={r.player_id} type="button" className={"stat-row as-btn" + (r.player_id === me?.id ? " mine" : "")} onClick={() => onOpenProfile?.(r.nickname)}>
                <span className="medal">{i < 3 ? <Emoji e={MEDAL_EMOJI[i]} /> : `${i + 1}.`}</span>
                <Ball nick={r.nickname} color={colorOf(r.nickname)} label={initials(r.nickname)} badge={badgeOf(r.nickname)} photo={photoOf(r.nickname)} size={34} />
                <span className="stat-name">{r.nickname}</span>
                <NickClubTag nickname={r.nickname} />
                <span className="stat-val">{r.best}<span className="quiz-of">/{n}</span></span>
              </button>
            ))}
            {rows.length > Math.max(limit, mine + 1) && (
              <button type="button" className="chip more-btn" onClick={() => setLimit((l) => l + 20)}>{t("Mehr anzeigen")}</button>
            )}
            {mine < 0 && <p className="hint">{t("Du bist in dieser Liste noch nicht vertreten.")}</p>}
          </div>
        )}
    </section>
  );
}

function QuizRun({ run, setRun, questions, onAgain, scrollTop, onResult }) {
  const n = questions.length;
  const i = Math.min(run.i, n);
  const right = run.answers.filter((a, k) => questions[k] && a === questions[k].answer).length;
  const q = questions[i];
  const given = run.answers[i];
  const answered = given != null;
  const nextRef = useRef(null);

  const answer = (o) => {
    if (answered) return;
    setRun((r) => { const a = [...r.answers]; a[i] = o; return { ...r, answers: a }; });
  };
  useEffect(() => { if (answered) setTimeout(() => nextRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 450); }, [answered]);
  const next = () => { setRun((r) => ({ ...r, i: r.i + 1 })); scrollTop(); };
  const quit = () => { setRun(null); scrollTop(); };

  // Ergebnis
  if (i >= n) {
    return <QuizResult run={run} setRun={setRun} questions={questions} right={right} onAgain={onAgain} onSetup={quit} onResult={onResult} />;
  }

  const ok = answered && given === q.answer;
  return (
    <div className="screen">
      <header className="screen-head quiz-head">
        <h2>{t("Quiz")}</h2>
        <button type="button" className="icon-btn small" onClick={quit} title={t("Quiz beenden")} aria-label={t("Quiz beenden")}><SlidersHorizontal size={17} /></button>
      </header>
      <div className="quiz-progress" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={i + (answered ? 1 : 0)}>
        <div className="quiz-progress-bar">
          {questions.map((qq, k) => {
            const a = run.answers[k];
            const cls = a == null ? (k === i ? "now" : "") : a === qq.answer ? "ok" : "no";
            return <i key={k} className={cls} />;
          })}
        </div>
        <span className="quiz-progress-text">{t("Frage {i} von {n}", { i: i + 1, n })} · <b>{right}</b> {t("richtig")}</span>
      </div>

      <section className="stat-block quiz-card step-enter" key={q.key}>
        <div className="quiz-q-head">
          <span className="quiz-q-discs">{sortDisciplines(q.discs).map((d) => <DiscBall key={d} disc={d} size={20} />)}</span>
          {answered && <b className="quiz-q-title">{displayTitle(q.c)}</b>}
        </div>
        <RuleScene scene={{ ...q.v, tag: q.v.tag || q.set.tag }} heyball={q.heyball} quiz={!answered} autoPlay noLabel />
        <div className={"quiz-options n" + q.options.length}>
          {q.options.map((o) => {
            const state = !answered ? "" : o === q.answer ? " correct" : o === given ? " wrong" : " dim";
            return (
              <button key={o} type="button" className={"quiz-opt" + state} onClick={() => answer(o)} disabled={answered} aria-pressed={given === o}>
                {answered && o === q.answer && <Check size={17} />}
                {answered && o === given && o !== q.answer && <X size={17} />}
                <span>{t(o)}</span>
              </button>
            );
          })}
        </div>
        {answered && (
          <div className={"quiz-feedback " + (ok ? "ok" : "no")} ref={nextRef}>
            <div className="quiz-feedback-top">
              <span className="quiz-feedback-icon">{ok ? <Check size={20} /> : <X size={20} />}</span>
              <b>{ok ? t("Richtig!") : t("Leider falsch")}</b>
              <InfoButton title={displayTitle(q.c)}>
                <p>{t(q.c.rule)}</p>
                <p className="hint">{sourceLine(q.c)}</p>
              </InfoButton>
            </div>
            <button type="button" className="btn primary quiz-next" onClick={next}>
              {i + 1 < n ? <>{t("Nächste Frage")} <ChevronRight size={18} /></> : <>{t("Zum Ergebnis")} <Trophy size={17} /></>}
            </button>
          </div>
        )}
      </section>
      <ImprintFooter />
    </div>
  );
}

function QuizResult({ run, setRun, questions, right, onAgain, onSetup, onResult }) {
  const n = questions.length;
  const pct = n ? right / n : 0;
  const key = bestKey(run.discs, run.n);
  // Neuer Bestwert = besser als der Stand vor dem Durchgang; das Speichern ist idempotent (behaelt das Maximum)
  const record = right > 0 && right > (run.prevBest ?? -1);
  useEffect(() => { saveBest(key, right, n); }, [key, right, n]);
  // Einmal je Durchgang an den Server melden (Erfolge, Bestenliste); "sent" ueberlebt ein Neuladen in sessionStorage
  useEffect(() => {
    if (run.sent || !onResult || SENT.has(run.id)) return;
    SENT.add(run.id);
    setRun((r) => ({ ...r, sent: true }));
    onResult(run.discs, n, right);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const best = getBest(key);
  const wrong = questions.map((q, k) => ({ q, a: run.answers[k] })).filter(({ q, a }) => a !== q.answer);
  const msg = pct === 1 ? "Perfekt – du kennst die Regeln!" : pct >= 0.8 ? "Stark! Fast alles richtig." : pct >= 0.5 ? "Gut – da geht noch was." : "Die Regelkunde hilft dir weiter.";
  const R = 52, C = 2 * Math.PI * R;
  return (
    <div className="screen">
      <header className="screen-head"><h2>{t("Quiz")}</h2></header>
      <div className="screen-stack">
        <section className="stat-block quiz-result step-enter">
          <div className="quiz-ring" style={{ "--c": C, "--off": C * (1 - pct) }}>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle className="quiz-ring-bg" cx="60" cy="60" r={R} />
              <circle className="quiz-ring-fg" cx="60" cy="60" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
            </svg>
            <div className="quiz-ring-num"><b>{right}</b><span>/ {n}</span></div>
          </div>
          <p className="quiz-msg">{t(msg)}</p>
          <div className="quiz-result-discs">{sortDisciplines(run.discs).map((d) => <DiscBall key={d} disc={d} size={22} />)}</div>
          {record ? <p className="quiz-best new"><Trophy size={15} /> {t("Neuer Bestwert!")}</p>
            : best && <p className="quiz-best"><Trophy size={15} /> {t("Dein Bestwert: {r} von {n}", { r: best.right, n: best.of })}</p>}
          <div className="quiz-actions">
            <button type="button" className="btn primary" onClick={onAgain}><RotateCcw size={17} /> {t("Nochmal")}</button>
            <button type="button" className="btn ghost" onClick={onSetup}><SlidersHorizontal size={17} /> {t("Andere Auswahl")}</button>
          </div>
        </section>
        {wrong.length > 0 && (
          <section className="stat-block">
            <div className="stat-block-head"><h3>{t("Zum Nachlesen")}</h3></div>
            <ul className="quiz-wrong">
              {wrong.map(({ q, a }) => (
                <li key={q.key}>
                  <span className="quiz-q-discs">{sortDisciplines(q.discs).map((d) => <DiscBall key={d} disc={d} size={16} />)}</span>
                  <div>
                    <b>{displayTitle(q.c)}</b>
                    <span className="quiz-wrong-ans"><X size={13} /> {t(a)} · <Check size={13} /> {t(q.answer)}</span>
                    <span className="hint">{t(q.v.reason)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <ImprintFooter />
    </div>
  );
}
