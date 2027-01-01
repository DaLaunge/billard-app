import { ChevronLeft, ChevronRight } from "lucide-react";
import { t } from "../../lib/i18n";

/* Liste mit Unterseiten wie in den Einstellungen (452.36, Nutzer): SubList = die Zeilen, SubHead = Kopf der Unterseite.
   Welche Unterseite offen ist, steht im Navigationszustand (App.jsx `sub`), so fuehren Zurueck-Taste und Wischen zur Liste. */
export function SubHead({ title, children }) {
  return (
    <header className="screen-head with-back">
      <button type="button" className="back-btn" onClick={() => window.history.back()} aria-label={t("Zurueck")}><ChevronLeft size={22} /></button>
      <h2>{title}</h2>
      {children}
    </header>
  );
}

export default function SubList({ items, onOpen, label }) {
  return (
    <nav className="set-list sub-list" aria-label={label}>
      {items.map((x) => (
        <button key={x.id} type="button" className="set-row" onClick={() => onOpen(x.id)}>
          {x.icon}
          <span className="set-row-text"><strong>{x.label}</strong>{x.summary && <small>{x.summary}</small>}{x.extra}</span>
          {x.count != null && <span className="set-row-count">{x.count}</span>}
          <ChevronRight size={18} className="set-row-go" />
        </button>
      ))}
    </nav>
  );
}
