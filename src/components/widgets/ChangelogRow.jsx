import { useState } from "react";
import { Sparkles, ChevronDown } from "lucide-react";
import { t } from "../../lib/i18n";
import { RELEASE_NOTES, pendingReleaseItems, markReleaseSeen } from "../../lib/releaseNotes";
import Emoji from "../Emoji";

/* Ausfuehrliches Changelog (Profil bearbeiten -> Konto & Hilfe): alle Neuerungen aus
   RELEASE_NOTES, neueste zuerst, nach Version gruppiert. Nur Features, keine Bugfixes. */
export default function ChangelogRow() {
  const [open, setOpen] = useState(false);
  // Ungelesene Neuigkeiten (neues Layout zeigt sie nicht als Popup): Hinweis "Neu", Aufklappen markiert sie als gesehen
  const [fresh, setFresh] = useState(() => pendingReleaseItems().length > 0);
  const toggle = () => {
    if (!open && fresh) { markReleaseSeen(); setFresh(false); window.dispatchEvent(new Event("release-seen")); }
    setOpen((o) => !o);
  };
  return (
    <div className="acct-sub">
      <div className="acct-row">
        <Sparkles size={16} className="acct-ico" />
        <span className="acct-text">{t("Was ist neu?")}{fresh && <em className="news-new-tag">{t("Neu")}</em>}</span>
        <button type="button" className="icon-btn" onClick={toggle} aria-expanded={open}
          aria-label={t("Neuerungen anzeigen")} title={t("Neuerungen anzeigen")}>
          <ChevronDown size={18} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
        </button>
      </div>
      <div className={"collapsible" + (open ? " open" : "")} inert={open ? undefined : ""}>
        <div className="collapsible-inner">
          <div className="changelog-list">
            {RELEASE_NOTES.filter((n) => !n.hidden).map((n, idx, list) => (
              <div key={n.version + ":" + idx} className="changelog-ver">
                {list[idx - 1]?.version !== n.version && <div className="changelog-v">{t("Version")} {n.version}</div>}
                <ul className="news-list" style={{ maxHeight: "none", overflow: "visible", margin: 0 }}>
                  {n.items.map((text, i) => (
                    <li key={i} className={n.important ? "news-important" : undefined}><Emoji e={n.icon || "✨"} /> <span>{t(text)}</span></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
