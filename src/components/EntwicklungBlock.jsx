import { useState, useMemo } from "react";
import { TrendingUp, Users } from "lucide-react";
import { t } from "../lib/i18n";
import DiscBall from "./widgets/DiscBall";
import { dateMinusDays, todayStr } from "../lib/stats";
import { initials, readableColor, fmtRating } from "../lib/format";
import DevChart from "./DevChart";
import Ball from "./Ball";
import InfoButton from "./widgets/InfoButton";
import CardMaximizeButton from "./widgets/CardMaximizeButton";
import CardMenuButton from "./widgets/CardMenuButton";
import { useFunnel, FunnelButton, FunnelPanel } from "./widgets/FilterFunnel";

const RANGES = [
  { key: "1M", label: "1M", days: 31 },
  { key: "3M", label: "3M", days: 92 },
  { key: "6M", label: "6M", days: 183 },
  { key: "1J", label: "1J", days: 366 },
  { key: "ALL", label: "Alles", days: null },
];

// disc kommt jetzt von der globalen Disziplin-Auswahl auf der Statistik-
// Seite (siehe StatGlobalFilter in StatistikScreen.jsx) statt aus eigenem
// State - Nutzer-Feedback: wenn ohnehin schon eine globale Auswahl da ist,
// braucht der Graph keine eigenen Disziplin-Buttons mehr. Alle folgenden
// Werte (Spieler-Reihenfolge, Kurven, verfuegbare Daten) haengen weiterhin
// von der Disziplin ab.
export default function EntwicklungBlock({ snapshots, players, rangliste, me, colorOf, badgeOf, photoOf, disc, filter, onHide, allow, onPickPlayers }) {
  const nickById = useMemo(() => {
    const m = {}; players.forEach((p) => { m[p.id] = p.nickname; }); return m;
  }, [players]);

  const discRangliste = useMemo(() => rangliste.filter((r) => r.discipline === disc), [rangliste, disc]);
  const discSnapshots = useMemo(() => snapshots.filter((r) => r.discipline === disc), [snapshots, disc]);

  const seriesByNick = useMemo(() => {
    const s = {};
    discSnapshots.forEach((r) => {
      const nick = nickById[r.player_id];
      if (!nick || !r.snap_date) return;
      (s[nick] ||= {})[r.snap_date] = r.rating;
    });
    // Kein Live-Overlay mehr: der Verlauf enthält den heutigen Tagespunkt bereits
    // aus dem Backfill. So läuft die Linie glatt (inkl. Inaktivitäts-Verfall) ohne Knick.
    return s;
  }, [discSnapshots, nickById]);

  const allDates = useMemo(() => {
    return [...new Set(discSnapshots.map((r) => r.snap_date).filter(Boolean))].sort();
  }, [discSnapshots]);
  // Welche Spieler der Graph zeigt, bestimmt seit 443.3 der Spieler-Filter der Filterleiste (Nutzer: die Auswahl soll ein Filter sein und
  // immer gleich bleiben; vorher setzte jeder Disziplinwechsel und jedes Neuladen die eigene Auswahl hier zurueck). Ohne Filter: du und
  // deine direkten Nachbarn; mit Filter: alle Gewaehlten (bis 6), bei mehr die Nachbarn innerhalb der Auswahl bzw. die besten 6.
  const MAX = 6;
  const { sel, more } = useMemo(() => {
    const names = [...discRangliste].sort((a, b) => b.rating - a.rating).map((r) => r.nickname).filter((n) => seriesByNick[n]);
    const list = allow ? names.filter((n) => allow.has(n)) : names;
    if (allow && list.length <= MAX) return { sel: list, more: 0 };
    const size = allow ? MAX : 5;
    const idx = list.indexOf(me.nickname);
    const from = idx === -1 ? 0 : Math.max(0, Math.min(idx - 2, list.length - size));
    const pick = list.slice(from, from + size);
    return { sel: pick, more: allow ? list.length - pick.length : 0 };
  }, [discRangliste, seriesByNick, allow, me.nickname]);

  const funnel = useFunnel();
  const [rangeKey, setRangeKey] = useState("1J");
  const [active, setActive] = useState(null);
  const [maximized, setMaximized] = useState(false);
  const toggleMaximize = () => setMaximized((m) => !m);

  const range = RANGES.find((r) => r.key === rangeKey) || RANGES.at(-1);
  const cutoff = range.days ? dateMinusDays(todayStr(), range.days) : null;
  const visibleDates = cutoff ? allDates.filter((d) => d >= cutoff) : allDates;

  const lines = sel
    .filter((nick) => seriesByNick[nick])
    .map((nick) => ({
      nickname: nick,
      // readableColor statt der rohen Ballfarbe (Nutzer-Feedback) - dieselbe
      // aufgehellte Farbe wie .stat-val unten, damit Linie und Zahlenwert
      // wieder exakt gleich aussehen. DevChart braucht dadurch keinen
      // eigenen Hell-Hof mehr fuer dunkle Linien, die Farbe ist schon gut
      // erkennbar.
      color: readableColor(colorOf(nick)),
      points: visibleDates
        .map((dt, i) => (seriesByNick[nick][dt] != null ? { i, rating: seriesByNick[nick][dt] } : null))
        .filter(Boolean),
    }));

  const latest = (nick) => {
    const pts = seriesByNick[nick];
    if (!pts) return null;
    const dt = allDates.filter((w) => pts[w] != null).at(-1);
    return dt ? pts[dt] : null;
  };

  // Beim Ziehen ueber den Graphen den Wert des aktiven Tages anzeigen, sonst
  // den letzten bekannten - so aktualisiert sich nur die Zahl im Raster
  // unterhalb, statt Karten ein-/auszublenden (das war das "Huepfen").
  const displayVal = (nick) => {
    if (active != null) {
      const v = seriesByNick[nick]?.[visibleDates[active]];
      return v != null ? v : null;
    }
    return latest(nick);
  };

  return (
    <section className={"stat-block" + (maximized ? " is-maximized" : "")}>
      <div className="stat-block-head">
        <h3><TrendingUp size={17} /> <span className="stat-block-title-text">{t("Entwicklung über die Zeit")}</span></h3>
        <div className="stat-block-head-actions">
          {!maximized && <CardMenuButton onHide={onHide} />}
          {/* Nur gesetzt, wenn die Bestenlisten-Karte fehlt (alle sechs
              ausgeblendet): dort haengt der Trichter sonst, und ohne ihn liesse
              sich die Disziplin dieses Graphen nicht mehr aendern. */}
          {filter && <FunnelButton funnel={funnel} label={filter.label} />}
          <InfoButton title={t("Entwicklung über die Zeit")}>
            {t("Standardmäßig siehst du dich und deine direkten Nachbarn. Über „Auswahl“ (oder die Spieler-Pille oben) wählst du Clubs oder einzelne Spieler – bis zu 6 erscheinen im Graphen. Die Auswahl gilt auch für die Bestenlisten und bleibt gespeichert. Zeitraum oben umschaltbar, zum Ablesen über den Graphen ziehen.")}
          </InfoButton>
          <CardMaximizeButton maximized={maximized} onToggle={toggleMaximize} />
        </div>
      </div>
      {(
      <>
      {filter && <FunnelPanel funnel={funnel}>{filter.content}</FunnelPanel>}
      {allDates.length > 0 && (
        <div className="chips small">
          {RANGES.map((r) => (
            <button key={r.key} className={"chip" + (rangeKey === r.key ? " active" : "")}
              onClick={() => setRangeKey(r.key)}>{t(r.label)}</button>
          ))}
          {/* Die Disziplin wird hinter dem Trichter der Bestenlisten gewaehlt
              und ist dort bei geschlossenem Feld nicht zu sehen - der Graph
              zeigt deshalb selbst, was er gerade darstellt. Bewusst in der
              Zeitraum-Zeile statt im Titel: am Handy kuerzte die Pille im
              Kartenkopf den Titel zu "Entwicklung ueber die ...". */}
          {disc && disc !== "Gesamt" && <span className="deck-filter-pill deck-filter-pill-end"><DiscBall disc={disc.includes(":") ? disc.split(":")[1] : disc} size={16} /></span>}
        </div>
      )}
      {allDates.length === 0 ? (
        <p className="hint">{t("Sobald Verlaufsdaten vorliegen, erscheinen hier die Kurven.")}</p>
      ) : (
        <>
          <DevChart dates={visibleDates} lines={lines} onActiveChange={setActive} />
          {/* Spielerauswahl als kompakte Legende UNTER dem Graphen (Nutzer-Wunsch): ein Chip je Spieler mit Kugel,
              Name und Wert (beim Ziehen ueber den Graphen der Wert des Tages); ein Tipp auf den Chip entfernt den
              Spieler (kein Kreuz noetig), der letzte Chip oeffnet die Auswahl. */}
          <div className="dev-legend">
            {sel.map((nick) => {
              const val = displayVal(nick);
              return (
                <span key={nick} className="dev-chip">
                  <Ball nick={nick} color={colorOf(nick)} label={initials(nick)} badge={badgeOf && badgeOf(nick)} photo={photoOf && photoOf(nick)} size={22} />
                  <span className="dev-chip-name">{nick}</span>
                  <span className="dev-chip-val" style={{ color: readableColor(colorOf(nick)) }}>{val != null ? fmtRating(val) : "–"}</span>
                </span>
              );
            })}
            {more > 0 && <span className="dev-chip dev-chip-more">+{more}</span>}
            {onPickPlayers && (
              <button type="button" className="dev-chip dev-chip-add" onClick={onPickPlayers} title={t("Spieler auswählen")} aria-label={t("Spieler auswählen")}>
                <Users size={16} /><span className="dev-chip-name">{t("Auswahl")}</span>
              </button>
            )}
          </div>
        </>
      )}
      </>
      )}
    </section>
  );
}

