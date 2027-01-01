import { useRef } from "react";
import { Play, Sparkles } from "lucide-react";
import { t } from "../lib/i18n";
import { TUTORIAL_STEPS } from "../lib/tutorial/steps";
import { TUTORIAL_ICONS } from "./TutorialOverlay";
import SubList, { SubHead } from "./widgets/SubList";
import SubPageSlide from "./widgets/SubPageSlide";
import ImprintFooter from "./widgets/ImprintFooter";

// Der Begruessungs-Schritt gehoert nur zur ganzen Tour, nicht in die Liste
export const TUTORIAL_PAGES = TUTORIAL_STEPS.filter((st) => st.id !== "welcome");

/* TUTORIAL als eigener Bildschirm (452.40, Nutzer; vorher klappte es im Menue auf): Liste mit Unterseiten wie Regelkunde und Erfolge.
   Die Unterseite erklaert den Schritt, "In der App zeigen" startet die Tour nur fuer ihn. */
export default function TutorialScreen({ page, onPage, onStart }) {
  const rootRef = useRef(null);
  const step = TUTORIAL_PAGES.find((st) => st.id === page);
  const icon = (st) => { const Icon = TUTORIAL_ICONS[st.icon] || Sparkles; return <Icon size={20} />; };
  return (
    <div className="screen" ref={rootRef}>
      <SubPageSlide pageKey={step ? step.id : ""} rootRef={rootRef} />
      {step ? (
        <>
          <SubHead title={t(step.title)} />
          <section className="stat-block tut-page">
            <p>{t(step.body)}</p>
            <button type="button" className="btn primary" onClick={() => onStart(step.id)}><Play size={17} /> {t("In der App zeigen")}</button>
          </section>
        </>
      ) : (
        <>
          <header className="screen-head">
            <h2>{t("Tutorial")}</h2>
            <span className="head-note">{t("Die App Schritt für Schritt")}</span>
          </header>
          <button type="button" className="btn primary tut-all" onClick={() => onStart(null)}><Play size={17} /> {t("Ganze Tour starten")}</button>
          <SubList label={t("Tutorial")} onOpen={onPage}
            items={TUTORIAL_PAGES.map((st) => ({ id: st.id, label: t(st.title), icon: icon(st) }))} />
        </>
      )}
      <ImprintFooter />
    </div>
  );
}
