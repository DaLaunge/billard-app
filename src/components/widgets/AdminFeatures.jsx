import { useEffect, useState } from "react";
import { ToggleRight } from "lucide-react";
import { t } from "../../lib/i18n";
import { messengerFlag, messengerFlagMissing, setMessengerFlag } from "../../lib/phone";
import { splashFlag, setSplashFlag, replaySplash } from "../../lib/splashFlag";
import InfoButton from "./InfoButton";

/* Verwaltung -> System -> "Funktionen": Admin-Schalter fuer Funktionen, die erst freigeschaltet werden (443.1).
   Bisher nur die Messenger-Knoepfe (WhatsApp/Signal/Telegram zur Telefonnummer). Ohne Migration bleibt die Karte leer
   bis auf einen Hinweis, welche Migration fehlt. */
export default function AdminFeatures({ toast }) {
  const [msg, setMsg] = useState(null); // null = laedt
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    messengerFlag(true).then((on) => { if (alive) { setMsg(on); setMissing(messengerFlagMissing()); } });
    return () => { alive = false; };
  }, []);
  const [story, setStory] = useState(null); // { on, missing }
  useEffect(() => {
    let alive = true;
    splashFlag().then((f) => { if (alive) setStory(f); });
    return () => { alive = false; };
  }, []);
  const toggleStory = async (on) => {
    setBusy(true);
    try {
      await setSplashFlag(on);
      setStory({ on, missing: false });
      toast(on ? t("Start-Story eingeschaltet.") : t("Start-Story ausgeschaltet."));
    } catch (e) {
      toast(t("Konnte nicht gespeichert werden."));
      console.warn("admin_set_splash_story", e);
    }
    setBusy(false);
  };
  const toggle = async (on) => {
    setBusy(true);
    try {
      await setMessengerFlag(on);
      setMsg(on);
      toast(on ? t("Messenger-Knöpfe freigeschaltet.") : t("Messenger-Knöpfe ausgeschaltet."));
    } catch (e) {
      toast(t("Konnte nicht gespeichert werden."));
      console.warn("admin_set_messenger_buttons", e);
    }
    setBusy(false);
  };
  return (
    <section className="stat-block">
      <div className="stat-block-head">
        <h3><ToggleRight size={17} /> {t("Funktionen")}</h3>
        <InfoButton title={t("Funktionen")}>{t("Funktionen, die erst sichtbar werden, wenn du sie hier freischaltest. Gilt sofort für alle Spieler (spätestens nach einer Minute bzw. beim nächsten Öffnen eines Profils).")}</InfoButton>
      </div>
      {missing ? (
        <p className="rank-meta">{t("Migration 2026-12-06_messenger_buttons.sql fehlt noch.")}</p>
      ) : (
        <div className="switch-row">
          <label className="settings-switch">
            <input type="checkbox" checked={!!msg} disabled={msg == null || busy} onChange={(e) => toggle(e.target.checked)} />
            <span className="settings-switch-track" aria-hidden="true"><span className="settings-switch-knob" /></span>
            <span className="settings-switch-label">{t("Messenger-Knöpfe (WhatsApp, Signal, Telegram)")}</span>
          </label>
          <InfoButton title={t("Messenger-Knöpfe")}>
            {t("An: Spieler mit sichtbarer Telefonnummer wählen in den Einstellungen, über welche Dienste sie erreichbar sind, und auf ihrem Profil erscheinen dafür Knöpfe. Aus: niemand sieht Auswahl oder Knöpfe, gespeicherte Auswahlen bleiben erhalten.")}
          </InfoButton>
        </div>
      )}
      {story?.missing ? (
        <p className="rank-meta">{t("Migration 2026-12-31_splash_switch.sql fehlt noch.")}</p>
      ) : (
        <>
          <div className="switch-row">
            <label className="settings-switch">
              <input type="checkbox" checked={!!story?.on} disabled={story?.on == null || busy} onChange={(e) => toggleStory(e.target.checked)} />
              <span className="settings-switch-track" aria-hidden="true"><span className="settings-switch-knob" /></span>
              <span className="settings-switch-label">{t("Start-Story beim Öffnen der App")}</span>
            </label>
            <InfoButton title={t("Start-Story")}>
              {t("An: alle sehen beim Start die Story, auch Besucher ohne Konto. Aus: niemand sieht ein Startbild. Angemeldete sehen sie höchstens einmal am Tag.")}
            </InfoButton>
          </div>
          {story?.on && <button type="button" className="chip" onClick={replaySplash}>{t("Story jetzt ansehen")}</button>}
        </>
      )}
    </section>
  );
}
