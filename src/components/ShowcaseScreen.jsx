import { ChevronLeft, ArrowRight } from "lucide-react";
import { t } from "../lib/i18n";
import RulesScreen from "./RulesScreen";
import QuizScreen from "./QuizScreen";
import SegmentBar from "./widgets/SegmentBar";

/* Schnupperbereich ohne Konto: Regelkunde und Quiz, beide laufen ganz im Browser (keine Daten aus der Datenbank, nichts von
   Mitgliedern sichtbar). Unten fuehrt ein fester Knopf zur Anmeldung. */
export default function ShowcaseScreen({ page, onPage, onClose, lang, onLang }) {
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
        <SegmentBar segments={[{ id: "regeln", label: t("Regelkunde") }, { id: "quiz", label: t("Quiz") }]} active={page} onChange={onPage} label={t("Bereich")} />
      </div>
      <main className="content no-tabbar">
        {page === "quiz" ? <QuizScreen /> : <RulesScreen />}
      </main>
      <div className="showcase-cta">
        <span>{t("Rangliste, Statistiken und Duelle mit deinem Verein:")}</span>
        <button type="button" className="btn primary" onClick={onClose}>{t("Jetzt mitmachen")} <ArrowRight size={18} /></button>
      </div>
    </>
  );
}
