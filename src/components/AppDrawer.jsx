import { useState, useRef, useEffect } from "react";
import { FEATURES, FEATURE_BY_ID, GROUPS, matchesQuery } from "../lib/features";
import { useWideScreen } from "../lib/useWideScreen";
import { Plus, X, ChevronDown, RefreshCw, Check, Search } from "lucide-react";
import { DndContext, DragOverlay, closestCenter, pointerWithin, MouseSensor, TouchSensor, useSensor, useSensors, useDraggable, useDroppable } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, verticalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { TUTORIAL_STEPS } from "../lib/tutorial/steps";
import Ball from "./Ball";
import BottomBar from "./BottomBar";
import { SETTING_SECTIONS, SECTION_BY_ID, SETTING_ITEMS } from "../lib/settingsCatalog";
import { initials } from "../lib/format";
import { t } from "../lib/i18n";
import { APP_VERSION } from "../lib/constants";

/* Seite "Alles" (452.18-452.23, Nutzer: skalierbar): am Handy eine Vollbild-Seite mit Suche und allen Funktionen als Kacheln auf EINER freien
   Flaeche (Nutzer: alles auf einmal sehen und schieben, wie man will; Start-Anordnung = Katalog, lib/features.js). Unten liegt die gewohnte Leiste
   obenauf: eine Kachel nach langem Druck auf einen ihrer Plaetze ziehen belegt ihn (die Kachel bleibt - zwei Wege zum selben Ziel). Am PC (ab
   900px, siehe .app-drawer in App.css) bleibt die feste Seitenleiste mit der ziehbaren Liste, plus Suchfeld.
   Alle Farben nur ueber die Theme-Variablen, damit Farbdesigns und eigener Akzent unveraendert greifen. */
function Tile({ e, onClick, expanded, drag }) {
  const Icon = e.icon;
  return (
    <button type="button" ref={drag?.ref} {...drag?.props} data-tour={e.tour}
      className={"all-tile" + (e.on || expanded ? " on" : "") + (drag?.className || "")} onClick={onClick} aria-expanded={expanded}>
      <Icon size={24} /><span>{t(e.label)}</span>
      {e.badge ? <em className="app-drawer-badge">{e.badge}</em> : null}
    </button>
  );
}
// Kachel im freien Raster: die Huelle traegt die Verschiebung beim Ziehen, der Knopf darin darf wackeln (beides ist "transform")
function DragTile(props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: "tile:" + props.e.id });
  return (
    <div ref={setNodeRef} className="all-cell" style={{ transform: CSS.Translate.toString(transform), transition }}>
      <Tile {...props} drag={{ props: { ...attributes, ...listeners }, className: isDragging ? " dragging" : "" }} />
    </div>
  );
}
// Ueber einem Leistenplatz zaehlt nur dieser; sonst ruecken die Kacheln (ein Leistenplatz laesst sich nicht ins Raster ziehen)
const menuCollision = (args) => {
  const bar = pointerWithin(args).filter((c) => String(c.id).startsWith("bar:"));
  if (bar.length || String(args.active.id).startsWith("bar:")) return bar;
  return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => String(c.id).startsWith("tile:")) });
};
// Ein Platz der Leiste: Ziel fuer Kacheln und selbst ziehbar (Plaetze tauschen)
function BarSlot({ e, children }) {
  const { attributes, listeners, setNodeRef: dragRef, isDragging } = useDraggable({ id: "bar:" + e.id });
  const { setNodeRef: dropRef, isOver } = useDroppable({ id: "bar:" + e.id });
  return children({ ref: (el) => { dragRef(el); dropRef(el); }, props: { ...attributes, ...listeners },
    className: (isOver ? " over" : "") + (isDragging ? " dragging" : "") });
}
function Row({ e, pinned, slot, go, tourOpen, onToggleTour, onTutorial }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: e.id });
  const style = { transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.7 : 1, touchAction: "manipulation", zIndex: isDragging ? 3 : undefined };
  const Icon = e.icon;
  const isTour = e.id === "tutorial";
  return (
    <div ref={setNodeRef} style={style} className={"app-drawer-row" + (isDragging ? " dragging" : "") + (pinned ? " pinned" : "")} {...attributes} {...listeners}>
      <button data-tour={e.tour} className={"app-drawer-item" + (e.on || (isTour && tourOpen) ? " on" : "")}
        onClick={isTour ? onToggleTour : go(e.run)} aria-expanded={isTour ? tourOpen : undefined}>
        <Icon size={19} /><span>{t(e.label)}</span>
        {e.badge ? <em className="app-drawer-badge">{e.badge}</em> : null}
        {isTour && <ChevronDown size={16} className={"app-drawer-chev" + (tourOpen ? " up" : "")} />}
      </button>
      {pinned && (
        <span className="app-drawer-slot" title={t("Platz {n} in der Leiste", { n: slot })} aria-label={t("Platz {n} in der Leiste", { n: slot })}>{slot}</span>
      )}
      {isTour && tourOpen && (
        <div className="app-drawer-sub">
          <button className="app-drawer-item" onClick={go(() => onTutorial(null))}><span>{t("Ganze Tour")}</span></button>
          {TUTORIAL_STEPS.filter((st) => st.id !== "welcome").map((st) => (
            <button key={st.id} className="app-drawer-item" onClick={go(() => onTutorial(st.id))}><span>{t(st.title)}</span></button>
          ))}
        </div>
      )}
    </div>
  );
}

/* Neues Layout (lib/uiLayout.js, 445.4): "Weitere Menues" in drei Gruppen statt einer langen Liste. Die Gruppe haengt am Punkt, nicht
   an seiner Position; innerhalb einer Gruppe gilt die gespeicherte Reihenfolge. */
const groupOf = (id) => FEATURE_BY_ID[id]?.group || "app";

export default function AppDrawer({
  open, onClose, player, onNewMatch, onOpenProfile, onTutorial, onCheckUpdate, colorOf, badgeOf, photoOf,
  entries, maxPinned, onReorder, grid = [], onGrid, grouped = false, admin = false, onOpenSetting, subpages = [], onOpenSub,
}) {
  const [tourOpen, setTourOpen] = useState(false);
  // Update-Zeile: idle | checking | found | current | error | unavailable (vorher im Profil)
  const [updState, setUpdState] = useState("idle");
  const updTimer = useRef(null);
  useEffect(() => () => clearTimeout(updTimer.current), []);
  const runUpdateCheck = async () => {
    clearTimeout(updTimer.current);
    setUpdState("checking");
    // Mindestens 1,2 s, sonst blitzt der Laufbalken nur kurz auf und man weiss nicht, ob geprueft wurde.
    const [res] = await Promise.all([onCheckUpdate(), new Promise((r) => setTimeout(r, 1200))]);
    setUpdState(res || "error");
    if (res !== "found") updTimer.current = setTimeout(() => setUpdState("idle"), 7000);
  };
  const go = (fn) => () => { onClose(); fn(); };
  const wide = useWideScreen();
  const [query, setQuery] = useState("");
  useEffect(() => { if (!open) { setQuery(""); setTourOpen(false); } }, [open]);
  const sensors = useSensors(
    // Maus: sofort ab 6 px Bewegung (ein Klick bleibt ein Klick). Die frueheren 250 ms Halten galten auch fuer die Maus - wer gleich zog,
    // brach die Aktivierung ab, und das Verschieben "ging nicht mehr". Touch behaelt das Halten (sonst waere Scrollen unmoeglich).
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );
  // EINE Liste (Nutzer-Wunsch): die obersten maxPinned Punkte sind die Leiste unten, alle anderen "Weitere Menues". Ziehen verschiebt wie in jeder
  // normalen Liste - ueber die Grenze hinweg ruecken die uebrigen Punkte einfach nach (kein Tausch).
  const pinnedList = entries.slice(0, maxPinned);
  const otherRaw = entries.slice(maxPinned);
  const otherList = grouped
    ? GROUPS.flatMap((g) => otherRaw.filter((e) => groupOf(e.id) === g.key))
    : otherRaw;
  // Gezogen wird in der ANGEZEIGTEN Reihenfolge (mit Gruppen weicht sie von der gespeicherten ab)
  const shownIds = [...pinnedList, ...otherList].map((x) => x.id);
  // Handy: freie Flaeche in der selbst gewaehlten Anordnung (menuPrefs.grid); Ziehen auf einen Leistenplatz tauscht in der gespeicherten
  // Leisten-Liste genau diese zwei Punkte
  const tiles = [...entries].sort((a, b) => grid.indexOf(a.id) - grid.indexOf(b.id));
  const idOf = (dndId) => String(dndId).split(":")[1];
  const [dragId, setDragId] = useState(null);
  const dragged = entries.find((e) => e.id === dragId);
  const onPageDrop = ({ active, over }) => {
    setDragId(null);
    if (!over) return;
    if (String(over.id).startsWith("tile:")) { // Kachel umordnen
      const ids = tiles.map((x) => x.id);
      const from = ids.indexOf(idOf(active.id)), to = ids.indexOf(idOf(over.id));
      if (from >= 0 && to >= 0 && from !== to) onGrid(arrayMove(ids, from, to));
      return;
    }
    const ids = entries.map((x) => x.id);
    const from = ids.indexOf(idOf(active.id)), to = ids.indexOf(idOf(over.id));
    if (from < 0 || to < 0 || from === to) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    onReorder(ids);
  };
  const onDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const ids = shownIds;
    onReorder(arrayMove(ids, ids.indexOf(active.id), ids.indexOf(over.id)));
  };
  // EIN flaches Array mit stabilen keys: nur so behaelt React die Zeile, wenn sie zwischen den Gruppen wandert (verschachtelte Arrays waeren
  // getrennte Slots und bauten die Zeile neu auf).
  const drawerItems = [];
  drawerItems.push(<div key="label-bar" className="app-drawer-label">{t("Menüleiste")}</div>);
  pinnedList.forEach((e, i) => {
    if (i === Math.ceil(pinnedList.length / 2)) {
      drawerItems.push(
        <button key="fab" data-tour="tab-fab" className="app-drawer-item app-drawer-new" onClick={go(onNewMatch)}>
          <span className="app-drawer-fab"><Plus size={16} /></span><span>{t("Neues Match")}</span>
        </button>
      );
    }
    drawerItems.push(<Row key={e.id} e={e} pinned slot={i + 1} go={go} tourOpen={tourOpen} onToggleTour={() => setTourOpen((v) => !v)} onTutorial={onTutorial} />);
  });
  drawerItems.push(<div key="sep" className="app-drawer-sep" />);
  if (!grouped) drawerItems.push(<div key="label-more" className="app-drawer-label">{t("Weitere Menüs")}</div>);
  otherList.forEach((e, i) => {
    const g = groupOf(e.id);
    if (grouped && (i === 0 || groupOf(otherList[i - 1].id) !== g)) {
      drawerItems.push(<div key={"label-" + g} className="app-drawer-label">{t(GROUPS.find((x) => x.key === g).label + "§Menü")}</div>);
    }
    drawerItems.push(
      <Row key={e.id} e={e} pinned={false} go={go} tourOpen={tourOpen} onToggleTour={() => setTourOpen((v) => !v)} onTutorial={onTutorial} />
    );
  });
  if (otherList.length === 0) drawerItems.push(<p key="none" className="app-drawer-hint">{t("Alles ist an der Leiste angeheftet.")}</p>);
  // Suche: Name in beiden Sprachen + Suchwoerter; im neuen Layout findet "Ich" auch das Kapitel Zahlen
  const searching = query.trim() !== "";
  const textsOf = (id) => {
    const f = FEATURE_BY_ID[id];
    const chapters = grouped && id === "profil" ? [textsOf("mystats")] : [];
    return [f.label, f.newLabel || "", t(f.label), f.keywords, ...chapters].join(" ");
  };
  const found = searching ? entries.filter((e) => matchesQuery(query, textsOf(e.id), t(e.label))) : entries;
  const steps = TUTORIAL_STEPS.filter((st) => st.id !== "welcome");
  const foundSteps = searching ? steps.filter((st) => matchesQuery(query, st.title, t(st.title))) : [];
  const newMatch = { id: "match", icon: Plus, label: "Neues Match", run: onNewMatch };
  const newMatchFound = searching && matchesQuery(query, "Neues Match new match eintragen", t("Neues Match"));
  // Einstellungen: ganze Bereiche und einzelne Punkte (lib/settingsCatalog.js); grouped = neues Layout
  const foundSettings = !searching ? [] : [
    ...SETTING_SECTIONS.filter((s) => (!s.admin || admin) && matchesQuery(query, s.label, t(s.label), s.summary || "", t(s.summary || ""), s.keywords))
      .map((s) => ({ key: s.id, section: s.id, label: s.label, hint: s.admin ? "Admin" : "Einstellungen" })),
    ...SETTING_ITEMS.filter((i) => (!i.only || (i.only === "new") === grouped) && matchesQuery(query, i.label, t(i.label), i.keywords))
      .map((i) => ({ key: i.section + i.label, section: i.section, label: i.label, find: i.label, hint: SECTION_BY_ID[i.section].label })),
  ];
  // Unterseiten der Listen-Menues (lib/subpageCatalog.js)
  const foundSubs = !searching ? [] : subpages.filter((x) => matchesQuery(query, x.label, t(x.label), x.hint, t(x.hint)));
  const subHits = foundSubs.length > 0 && (
    <section>
      <div className="set-list">
        {foundSubs.map((x) => (
          <button key={x.tab + x.sub} type="button" className="set-row" onClick={go(() => onOpenSub(x))}>
            <span className="set-row-text"><strong>{t(x.label)}</strong><small>{t(x.hint)}</small></span>
          </button>
        ))}
      </div>
    </section>
  );
  const openSetting = (x) => go(() => onOpenSetting(x.section, x.find));
  const settingHits = foundSettings.length > 0 && (
    <section>
      <div className="app-drawer-label">{t("Einstellungen")}</div>
      <div className="set-list">
        {foundSettings.map((x) => (
          <button key={x.key} type="button" className="set-row" onClick={openSetting(x)}>
            <span className="set-row-text"><strong>{t(x.label)}</strong><small>{t(x.hint)}</small></span>
          </button>
        ))}
      </div>
    </section>
  );
  const firstHit = () => {
    const e = newMatchFound ? newMatch : found[0];
    if (e) go(e.id === "tutorial" ? () => onTutorial(null) : e.run)();
    else if (foundSubs[0]) go(() => onOpenSub(foundSubs[0]))();
    else if (foundSettings[0]) openSetting(foundSettings[0])();
    else if (foundSteps[0]) go(() => onTutorial(foundSteps[0].id))();
  };
  const tile = (e, As = Tile) => (e.id === "tutorial"
    ? <As key={e.id} e={e} expanded={tourOpen} onClick={() => setTourOpen((v) => !v)} />
    : <As key={e.id} e={e} onClick={go(e.run)} />);
  const stepButton = (st) => <button key={st.id} type="button" className="app-drawer-item" onClick={go(() => onTutorial(st.id))}><span>{t(st.title)}</span></button>;
  const tourList = (list) => tourOpen && list.some((e) => e.id === "tutorial") && (
    <div className="app-drawer-sub">
      <button type="button" className="app-drawer-item" onClick={go(() => onTutorial(null))}><span>{t("Ganze Tour")}</span></button>
      {steps.map(stepButton)}
    </div>
  );
  const page = (
    <>
      {open && <div className="app-drawer-scrim" onClick={onClose} aria-hidden="true" />}
      <aside data-tour="burger" className={"app-drawer" + (open ? " open" : "") + (dragId ? " arranging" : "")} aria-label={t("Menü")} aria-hidden={!open ? undefined : false}>
        <div className="app-drawer-top">
          {/* Avatar + Name sind der erste Einstieg ins eigene Profil (Nutzer 2026-11-13) */}
          <button type="button" className="app-drawer-me" onClick={go(onOpenProfile)} aria-label={t("Mein Profil")} title={t("Mein Profil")}>
            <Ball nick={player?.nickname} color={colorOf(player?.nickname)} label={initials(player?.nickname)} badge={badgeOf(player?.nickname)}
              photo={photoOf(player?.nickname)} size={40} />
            <span className="app-drawer-who">
              <strong>{player?.nickname}</strong>
            </span>
          </button>
          <button className="app-drawer-close" onClick={onClose} aria-label={t("Schließen")}><X size={18} /></button>
        </div>
        <label className="all-search">
          <Search size={17} aria-hidden="true" />
          <input type="search" value={query} onChange={(ev) => setQuery(ev.target.value)} onKeyDown={(ev) => { if (ev.key === "Enter") { ev.preventDefault(); ev.currentTarget.blur(); firstHit(); } }}
            placeholder={t("Suchen …")} aria-label={t("Funktion suchen")} autoComplete="off" enterKeyHint="go" />
        </label>
        {searching ? (
          <div className="all-groups">
            <div className="all-grid">{(newMatchFound ? [newMatch, ...found] : found).map((x) => tile(x))}</div>
            {subHits}
            {settingHits}
            {foundSteps.length > 0 && (
              <section>
                <div className="app-drawer-label">{t("Tutorial")}</div>
                <div className="app-drawer-sub">{foundSteps.map(stepButton)}</div>
              </section>
            )}
            {!newMatchFound && !found.length && !foundSteps.length && !foundSettings.length && !foundSubs.length && <p className="app-drawer-hint">{t("Nichts gefunden.")}</p>}
          </div>
        ) : !wide ? (
          <div className="all-groups">
            <SortableContext items={tiles.map((x) => "tile:" + x.id)} strategy={rectSortingStrategy}>
              <div className="all-grid free">{tiles.map((x) => tile(x, DragTile))}</div>
            </SortableContext>
            {tourList(tiles)}
            <p className="app-drawer-hint">{t("Halte eine Kachel gedrückt: ordne sie neu an oder zieh sie unten in die Leiste.")}</p>
          </div>
        ) : (<>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={shownIds} strategy={verticalListSortingStrategy}>
            {/* EIN Behaelter fuer beide Gruppen und jede Zeile mit stabilem key (418.0): zieht man einen Punkt zwischen "Menueleiste" und
                "Weitere Menues", wird die Zeile nur verschoben und nicht neu aufgebaut. Zwei getrennte <nav> mit verschiedenen Elternknoten
                bauten die Zeile bei jedem Tausch neu auf - ein laufender Touch verlor dabei sein Ziel, das zweite Verschieben ging nicht mehr. */}
            <nav className="app-drawer-nav">
              {drawerItems}
            </nav>
          </SortableContext>
        </DndContext>
        <p className="app-drawer-hint">{t("Zum Verschieben ziehen (am Handy gedrückt halten). Die obersten vier Punkte stehen unten in der Leiste.")}</p>
        </>)}
        <button type="button" className={"app-drawer-update " + updState} data-tour="update-btn"
          disabled={updState === "checking" || updState === "found"} onClick={runUpdateCheck}>
          {updState === "found" || updState === "current" ? <Check size={18} /> : <RefreshCw size={17} className={updState === "checking" ? "spin" : ""} />}
          <span className="app-drawer-update-text" aria-live="polite">
            <strong>
              {updState === "checking" ? t("Suche nach Updates …")
                : updState === "found" ? t("Update gefunden – wird installiert …")
                : updState === "current" ? t("Du hast die neueste Version.")
                : updState === "error" ? t("Prüfung fehlgeschlagen – bist du online?")
                : updState === "unavailable" ? t("Updates können hier nicht geprüft werden.")
                : t("Nach Updates suchen")}
            </strong>
            <small>{t("Version")} {APP_VERSION}</small>
          </span>
        </button>
      </aside>
      {open && !wide && <BottomBar inMenu arranging={!!dragId} Slot={BarSlot} entries={pinnedList.map((e) => ({ ...e, run: go(e.id === "tutorial" ? () => onTutorial(null) : e.run) }))} onNewMatch={go(onNewMatch)} />}
    </>
  );
  if (wide) return page;
  return (
    <DndContext sensors={sensors} collisionDetection={menuCollision} autoScroll={false}
      onDragStart={({ active }) => setDragId(idOf(active.id))} onDragCancel={() => setDragId(null)} onDragEnd={onPageDrop}>
      {page}
      <DragOverlay dropAnimation={null}>{dragged ? <div className="all-ghost"><Tile e={dragged} /></div> : null}</DragOverlay>
    </DndContext>
  );
}
