import { useEffect, useState } from "react";
import { ChevronLeft, ArrowRight } from "lucide-react";
import { supabase } from "../supabase";
import { t } from "../lib/i18n";
import PublicRanking from "./widgets/PublicRanking";
import RulesScreen from "./RulesScreen";
import QuizScreen from "./QuizScreen";
import SegmentBar from "./widgets/SegmentBar";

/* Schnupperbereich ohne Konto: die Top 10 (nur das Ergebnis von public_ranking(), Namen ohne Zustimmung gekuerzt), dazu
   Regelkunde und Quiz, die ganz im Browser laufen. Fehlt die Migration oder ist die Liste leer, gibt es den Reiter nicht. Unten fuehrt ein fester Knopf zur Anmeldung. */
export default function ShowcaseScreen({ page, onPage, onClose, lang, onLang }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let alive = true;
    supabase.rpc("public_ranking").then(({ data, error }) => { if (alive) setRows(error ? [] : data || []); });
    return () => { alive = false; };
  }, []);
  const hasRanking = rows === null || rows.length > 0;
  const active = page === "rang" && !hasRanking ? "regeln" : page;
  const segments = [...(hasRanking ? [{ id: "rang", label: t("Rangliste") }] : []), { id: "regeln", label: t("Regelkunde") }, { id: "quiz", label: t("Quiz") }];
  return (
    <>
      <div className="showcase-top">
        <button type="button" className="back-btn" onClick={onClose} aria-label={t("Zurück")} title={t("Zurück")}><ChevronLeft size={20} /></button>
        <b className="showcase-brand">Break &amp; Rank</b>
        <span className="showcase-lang" role="group" aria-label={t("Sprache")}>
          {["de", "en"].map((l) => (
            <button key={l} type="button" className={"chip" + (lang === l ? " active" : "")} aria-pressed={lang === l} onClick={() => onLang(l)}>{l.toUpperCase()}</button>
          ))}
        </span>
      </div>
      <div className="showcase-tabs">
        <SegmentBar segments={segments} active={active} onChange={onPage} label={t("Bereich")} />
      </div>
      <main className="content no-tabbar">
        {active === "rang" ? <PublicRanking rows={rows} /> : active === "quiz" ? <QuizScreen /> : <RulesScreen />}
      </main>
      <div className="showcase-cta">
        <span>{t("Dein eigenes Rating, Statistiken und Duelle:")}</span>
        <button type="button" className="btn primary" onClick={onClose}>{t("Jetzt mitmachen")} <ArrowRight size={18} /></button>
      </div>
    </>
  );
}
