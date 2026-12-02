import { useState } from "react";
import { Check, X, User, ArrowRight, Circle } from "lucide-react";
import { supabase } from "../supabase";
import { t } from "../lib/i18n";
import { getRef, clearRef, getClubCode } from "../lib/session";
import Ball from "./Ball";
import { hashColor, initials } from "../lib/format";

export default function NicknameScreen({ onRegistered, existingPlayers }) {
  const [nick, setNick] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clean = nick.trim();

  // Gast-Spieler (is_guest, siehe MatchScreen "Gast hinzufügen") duerfen hier
  // NIE als Alt-Account erkannt werden - sonst wuerde ein echtes Mitglied,
  // das zufaellig denselben Namen wie ein bestehender Gast waehlt, dessen
  // Zeile faelschlich als "gefunden" anzeigen, obwohl register_player() sie
  // serverseitig ohnehin nicht uebernimmt (siehe dortiger Ausschluss).
  const legacyMatch = existingPlayers.find(
    (p) => p.nickname.toLowerCase() === clean.toLowerCase() && !p.auth_user_id && !p.is_guest
  );
  const taken = existingPlayers.find(
    (p) => p.nickname.toLowerCase() === clean.toLowerCase() && p.auth_user_id
  );
  const tooShort = clean.length > 0 && clean.length < 2;
  const valid = clean.length >= 2 && clean.length <= 30 && !taken;

  // Live-Vorschau ("Dein Profil entsteht", Idee 2026-12-02): die Kugel zeigt schon beim Tippen
  // genau die Farbe und Initialen, die der Spieler nach der Registrierung bekommt (colorOf in App.jsx:
  // avatar_color oder hashColor(nickname)); die Checkliste sagt, was schon steht und was noch kommt.
  const shownName = legacyMatch ? legacyMatch.nickname : clean;
  const previewColor = legacyMatch?.avatar_color || (clean ? hashColor(clean) : "#6C4AB0");
  const hasRef = !!getRef();
  const hasClub = !!getClubCode(); // ?club=CODE: App.jsx tritt nach der Registrierung automatisch bei
  const steps = [
    { key: "mail", label: t("Angemeldet§Login"), done: true },
    { key: "nick", label: t("Dein Nickname"), done: valid },
    ...(hasRef ? [{ key: "ref", label: t("Einladung erkannt"), done: true }] : []),
    ...(hasClub ? [{ key: "club", label: t("Club-Beitritt vorgemerkt"), done: true }] : []),
    { key: "match", label: t("Dein erstes Match"), done: false, later: true },
  ];

  const register = async () => {
    setBusy(true); setError("");
    const { data, error } = await supabase.rpc("register_player", { p_nickname: clean, p_ref: getRef() });
    setBusy(false);
    if (error) setError(error.message);
    else { clearRef(); onRegistered(data); }
  };

  return (
    <div className="screen login-screen">
      <div className="login-hero">
        <div className="nick-preview" aria-live="polite">
          <div className="nick-preview-ball" key={previewColor + (clean ? "1" : "0")}>
            <Ball color={previewColor} label={clean ? initials(shownName) : "?"} size={64} />
          </div>
          <div className={"nick-preview-name" + (clean ? "" : " dim")}>{clean ? shownName : t("Dein Name")}</div>
          <div className="nick-preview-sub">{t("Start-Rating {r} · vorläufig", { r: 500 })}</div>
        </div>
        <h1 className="app-title" style={{ fontSize: 28 }}>{t("Wie sollen wir dich nennen?")}</h1>
        <p className="app-sub">{t("Dein Nickname erscheint in Rangliste und Statistiken.")}<br />{t("Er muss im Verein eindeutig sein.")}</p>
      </div>
      <div className="login-card">
        <label className="field-label" htmlFor="nick">{t("Nickname")}</label>
        <div className="mail-row">
          <User size={18} className="mail-ico" />
          <input id="nick" value={nick} maxLength={30} placeholder={t("z. B. Kleiner Stefan")}
            autoComplete="off" onChange={(e) => setNick(e.target.value)} />
        </div>
        {clean.length === 0 && <p className="nick-status dim">{t("2 bis 30 Zeichen.")}</p>}
        {tooShort && <p className="nick-status warn">{t("Noch zu kurz - mindestens 2 Zeichen.")}</p>}
        {taken && <p className="nick-status err"><X size={14} /> {t("Dieser Name ist schon vergeben.")}</p>}
        {legacyMatch && (
          <p className="nick-status ok"><Check size={14} /> "{legacyMatch.nickname}" {t("gefunden! Deine bisherige Match-Historie wird uebernommen.")}</p>
        )}
        {valid && !legacyMatch && <p className="nick-status ok"><Check size={14} /> "{clean}" {t("ist verfügbar!")}</p>}
        {error && <p className="nick-status err"><X size={14} /> {error}</p>}
        <ul className="nick-steps" aria-label={t("Dein Profil entsteht")}>
          {steps.map((st) => (
            <li key={st.key} className={st.done ? "done" : st.later ? "later" : ""}>
              {st.done ? <Check size={14} /> : <Circle size={14} />}
              <span>{st.label}</span>
              {st.later && <span className="nick-step-note">{t("danach")}</span>}
            </li>
          ))}
        </ul>
        <button className="btn primary" disabled={!valid || busy} onClick={register}>
          {busy ? t("Speichere ...") : <>{t("Los geht's")} <ArrowRight size={18} /></>}
        </button>
        <p className="hint">{t("Warst du schon im alten Telegram-Ranking dabei? Dann gib genau deinen damaligen Nicknamen ein, um deine Historie zu behalten.")}</p>
      </div>
    </div>
  );
}
