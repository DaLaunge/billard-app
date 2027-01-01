import { Fragment } from "react";
import { getListMode } from "../../lib/uiPrefs";
import { useFunnel, FunnelButton, FunnelPanel } from "./FilterFunnel";
import CardMenuButton from "./CardMenuButton";
import InfoButton from "./InfoButton";
import ScrollRow from "./ScrollRow";
import { t } from "../../lib/i18n";

/* Eine Karte, die mehrere gleichartige Karten als REITER buendelt, ohne
   dass eine davon ihren eigenen Eintrag im Karten-Katalog verliert
   (Nutzer-Feedback 2026-09-30: "Aufgrund der Fuelle an Features ist die App
   unuebersichtlich geworden" - zugleich aber "ich moechte kein einziges
   Feature vermissen").

   Das Muster dahinter, gueltig fuer jede weitere Zusammenlegung:
   - Alle Teile bleiben einzeln in CARD_SCREENS. Damit funktionieren die
     Liste unter "Profil bearbeiten" -> "Karten", die Pfeile zum Sortieren
     und die Schalter zum Aus-/Einblenden unveraendert weiter.
   - "tabs" sind genau die gerade SICHTBAREN Teile, in der gespeicherten
     Reihenfolge - Sortieren ordnet also die Reiter. Ist kein Teil mehr
     sichtbar, rendert der Aufrufer die Karte gar nicht erst (foldedDeck()
     in cardLayout.js liefert dann anchor = null).
   - Die Karte steht an Platz und Spalte des ERSTEN sichtbaren Teils
     ("Anker"); die uebrigen ids rendern nichts. Nur so bleibt die Liste,
     die @dnd-kit als "items" bekommt, deckungsgleich mit den wirklich
     gerenderten Knoten.
   - "Karte ausblenden" im Kartenmenue blendet den OFFENEN REITER aus, nicht
     die ganze Karte - sonst waere die Einzel-Auswahl aus den Einstellungen
     von der Karte aus gar nicht mehr erreichbar. Deshalb der abweichende
     Menuetext.

   Optional "filter" ({label, content, pill}): ein Trichter-Symbol im Kartenkopf
   klappt ueber den Reitern ein Auswahlfeld auf (Nutzer-Feedback 2026-09-30:
   die "Auswahl fuer alle Statistiken" war eine eigene Karte, obwohl sie nur
   fuer diese Karte und den Graphen gilt - "hinter einem Funnel-Symbol
   verstecken, nach OK oder erneutem Klick wieder ausblenden, gewaehlte
   Filter bleiben natuerlich bestehen"). Der Zustand der Auswahl gehoert dem
   Aufrufer; hier steckt nur, ob das Feld offen ist. "pill" ist die
   Kurzfassung der gerade gewaehlten Filter im Kartenkopf - nur gesetzt,
   wenn sie vom Standard abweichen, damit man bei geschlossenem Feld sieht,
   dass die Liste gefiltert ist.

   Reiter bekommen bewusst die .chip-Klasse: sie liegen damit im selben
   Button-System wie alle anderen Chips (siehe App.css). Neu ist nur, dass
   die Zeile waagrecht scrollt statt umzubrechen - eine zweite Reiterzeile
   holte genau die Hoehe zurueck, die diese Karte einspart. */
export default function CardDeck({
  icon, title, tabs, activeId, onActive,
  onHide, hideLabel, tabsExtra,
  roomy, id, soloTitle = true, filter, inlineTabs = false, hideTabs = false,
}) {
  const funnel = useFunnel();
  const active = tabs.find((x) => x.id === activeId) || tabs[0];
  if (!active) return null;
  const info = active.info;
  // Ist nur noch EIN Teil sichtbar, gibt es nichts umzuschalten - dann
  // traegt die Karte wieder den Namen dieses Teils statt des Sammelnamens
  // (sonst hiesse eine einzelne Head-to-Head-Karte "Meine Zahlen"), und das
  // Kartenmenue sagt wieder schlicht "Karte ausblenden". soloTitle={false}
  // fuer Decks, deren Sammelname auch allein stimmt ("Erfolge (20 / 149)").
  // hideTabs: der Aufrufer waehlt den Reiter selbst (Statistik-Kapitelleiste) - die Karte verhaelt sich wie mit einem Teil.
  const solo = tabs.length === 1 || hideTabs;
  // Ab vier Reitern (und wenn jeder ein Symbol hat) als Symbolstreifen: nur der
  // aktive Reiter zeigt seinen Namen, die uebrigen sind Symbole mit Tooltip.
  // Sechs beschriftete Reiter passten am Handy nie nebeneinander und scrollten
  // zur Haelfte aus dem Bild (Nutzer-Feedback 2026-10-01).
  const compact = tabs.length >= 4 && tabs.every((x) => x.icon);
  // Doomscroller (Einstellung "Ansicht der Listen"): statt Reiter stehen ALLE Teile untereinander, jeder mit angepinnter Abschnittsueberschrift.
  const stacked = tabs.length > 1 && !hideTabs && getListMode() === "stacked";
  const useSolo = solo && soloTitle;
  const tabsBar = tabs.length > 1 && !stacked && !hideTabs && (
    <ScrollRow wrapClass="w-deck" className={"deck-tabs" + (compact ? " compact" : "")} role="tablist">
      {tabs.map((x) => (
        <button key={x.id} type="button" role="tab" aria-selected={x.id === active.id}
          className={"chip" + (x.id === active.id ? " active" : "")}
          onClick={() => onActive(x.id)} title={x.title || x.tab} aria-label={x.title || x.tab}>
          {x.icon} <span className="deck-tab-label">{x.tab}</span>
          {/* Zaehler direkt am Reiter: nur so sieht man ohne
              Umschalten, ob hinter einem zugeklappten Teil etwas
              liegt (Live: "wartet eine Herausforderung auf mich?"). */}
          {x.count != null && <span className="deck-tab-count">{x.count}</span>}
        </button>
      ))}
      {tabsExtra}
    </ScrollRow>
  );
  return (
    <section className={"stat-block" + (inlineTabs && tabs.length > 1 && !stacked ? " deck-inline" : "")} id={id}>
      <div className={"stat-block-head" + (roomy ? " roomy" : "")}>
        <h3>{useSolo ? (active.icon || icon) : icon} <span className="stat-block-title-text">{useSolo ? (active.title || title) : title}</span>
          {filter?.pill && <span className="deck-filter-pill">{filter.pill}</span>}
        </h3>
        {inlineTabs && tabsBar}
        <div className="stat-block-head-actions">
          {onHide && !stacked && <CardMenuButton onHide={onHide} label={solo ? undefined : (hideLabel || t("Diesen Reiter ausblenden"))} />}
          {filter && <FunnelButton funnel={funnel} label={filter.label} />}
          {info && !stacked && <InfoButton title={active.titleText || active.title || title}>{info}</InfoButton>}
        </div>
      </div>
      {(
        <>
          {filter && <FunnelPanel funnel={funnel}>{filter.content}</FunnelPanel>}
          {!inlineTabs && tabsBar}
          {/* Doomscroller: keine Reiterleiste, die Zusatz-Schalter (Highscore / Meine Umgebung) stehen dann als eigene Zeile oben. */}
          {stacked && tabsExtra && <div className="deck-extra-row">{tabsExtra}</div>}
          {stacked ? tabs.map((x) => (
            <Fragment key={x.id}>
              <div className="deck-sub-head">{x.icon}<span>{x.title || x.tab}</span>
                {x.count != null && <span className="deck-tab-count">{x.count}</span>}
                {x.info && <InfoButton title={x.title || x.tab}>{x.info}</InfoButton>}
              </div>
              <div className="deck-sub-body">{x.render()}</div>
            </Fragment>
          )) : active.render()}
        </>
      )}
    </section>
  );
}
