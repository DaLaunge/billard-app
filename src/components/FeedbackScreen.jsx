import { useEffect, useState } from "react";
import { Send, Mail } from "lucide-react";
import { t } from "../lib/i18n";
import { FEEDBACK_CATEGORIES } from "../lib/feedbackCategories";
import MyFeedbackTickets from "./MyFeedbackTickets";
import ImprintFooter from "./widgets/ImprintFooter";

// Angefangener Text ueberlebt ein Herunterziehen/Neuladen (nur in diesem Tab)
const DRAFT = "feedbackDraft";
const readDraft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT)) || {}; } catch { return {}; } };

/* DEINE MEINUNG als eigener Menuepunkt (452.41, Nutzer: leicht erreichbar, Lob, Kritik und Vorschlaege). Vorher nur unter
   Einstellungen -> Konto & Hilfe. Darunter die eigenen Nachrichten mit den Antworten. */
export default function FeedbackScreen({ playerId, onSubmit, toast }) {
  const [cat, setCat] = useState(() => readDraft().cat || "idea");
  const [msg, setMsg] = useState(() => readDraft().msg || "");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => { try { sessionStorage.setItem(DRAFT, JSON.stringify({ cat, msg })); } catch { /* ignore */ } }, [cat, msg]);
  const send = async () => {
    if (!msg.trim() || busy) return;
    setBusy(true);
    const ok = await onSubmit(cat, msg.trim());
    setBusy(false);
    if (ok) { setMsg(""); setRefresh((n) => n + 1); }
  };
  return (
    <div className="screen">
      <header className="screen-head">
        <h2>{t("Deine Meinung")}</h2>
        <span className="head-note">{t("Lob, Kritik und neue Ideen")}</span>
      </header>
      <section className="stat-block fb-form">
        <div className="chips small">
          {FEEDBACK_CATEGORIES.map(([v, label]) => (
            <button key={v} type="button" className={"chip" + (cat === v ? " active" : "")} aria-pressed={cat === v} onClick={() => setCat(v)}>{t(label)}</button>
          ))}
        </div>
        <textarea rows={5} placeholder={t("Was gefällt dir, was stört dich, was wünschst du dir?")} aria-label={t("Deine Meinung")}
          value={msg} maxLength={1000} onChange={(e) => setMsg(e.target.value)} />
        <button type="button" className="btn primary" disabled={!msg.trim() || busy} onClick={send}>
          <Send size={17} /> {busy ? t("Speichere ...") : t("Absenden")}
        </button>
        <p className="hint">
          {t("Lieber direkt schreiben?")}{" "}
          <a href="https://t.me/+3MKzIVnJBblmZWVk" target="_blank" rel="noopener noreferrer"><Send size={14} /> Telegram</a>{" "}
          <a href="mailto:dalaunge@gmx.at"><Mail size={14} /> {t("E-Mail")}</a>
        </p>
      </section>
      <section className="stat-block fb-tickets">
        <MyFeedbackTickets playerId={playerId} toast={toast} refreshKey={refresh} />
      </section>
      <ImprintFooter />
    </div>
  );
}
