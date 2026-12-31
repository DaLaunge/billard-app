import { useState, useMemo, useRef, useEffect, useLayoutEffect } from "react";
import { X, ZoomIn, ZoomOut, Scan, Trophy, Minimize2, UserX, Check, Route } from "lucide-react";
import { t } from "../lib/i18n";
import { initials } from "../lib/format";
import Ball from "./Ball";
import TurnierMatchActions, { tmScores, turnierActions, ScoreStepper } from "./TurnierMatchActions";
import { computeTurnierLayout, bracketLabel, BOX_W, BOX_H, FINAL_BOX_W, FINAL_BOX_H } from "../lib/turnierLayout";

const ZOOM_MIN = 0.1;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.2;

// Baumgrafik fuer ein ganzes Turnier (alle Bracket-Abschnitte in EINEM
// zusammenhaengenden Bild statt getrennter Grafiken pro Abschnitt, siehe
// Kommentar-Historie in git log fuer die Vorgeschichte dieser Datei: erst
// fehlten die Abstiegslinien aus dem Gewinnerbaum komplett, dann liess eine
// falsche Positionsrechnung den Verliererbaum wie zwei parallele Spuren statt
// einem echten Baum aussehen). Damit das zusammenhaengende Bild trotz vieler
// kreuzender Linien uebersichtlich bleibt, gibt es jetzt zusaetzlich:
// - Farbcodierung je Abschnitt (Gewinnerbaum gruen, Verliererbaum rot,
//   Finale im Akzent - linker Rahmenstreifen an jeder Box plus Abschnittslabel).
// - Klick auf eine Box hebt ihre direkt angeschlossenen Verbinder + die
//   damit verbundenen Boxen hervor, alles andere wird gedaempft.
// - Ein Zoom-Regler (Buttons, nicht nur Pinch-Zoom des ganzen Bildschirms -
//   der wuerde auch Kopfzeile/Navigation mitzoomen statt nur den Baum).
export default function TurnierGraph({ matches, nameOf, me, isOrganizer, tourStatus, resultsLocked, busyId, onOpenMatchScreen, onOrganizerReport, onConfirm, onForceConfirm, onEditMatch, onMarkNoShow, colorOf, badgeOf, photoOf, isMaximized, onToggleMaximize }) {
  const [selectedId, setSelectedId] = useState(null);
  const [zoom, setZoom] = useState(1);
  // "Dein Turnierweg": nur die eigenen Partien + die Linien dazwischen leuchten, alles andere
  // tritt zurueck. Reine Ansicht, nichts wird gespeichert.
  const [showPath, setShowPath] = useState(false);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const wrapRef = useRef(null);
  // Hat die Person selbst gezoomt (Knopf, Pinch), fasst die Automatik die Zoomstufe nicht mehr an.
  const userZoomedRef = useRef(false);
  const pinchRef = useRef(null);
  // Ziel-Scrollposition fuers Zoomen-um-einen-Punkt (siehe zoomAt/Layout-
  // Effekt unten) - ein Ref statt State, weil sie nur einmalig nach dem
  // naechsten Zoom-Commit angewendet und danach sofort verworfen wird.
  const zoomAnchorRef = useRef(null);
  // Entwurfswerte fuer die Turnierleitungs-Inline-Eingabe (siehe unten) -
  // zurueckgesetzt (bzw. bei einer Korrektur mit dem bestaetigten Ergebnis
  // vorbefuellt), sobald eine andere/keine Box mehr ausgewaehlt ist. Refs
  // fuer den Cleanup-Effekt darunter (der braucht die JEWEILS aktuellen
  // Werte, ohne dass der Effekt bei jeder Zaehler-Aenderung neu binden muss).
  const [draft, setDraft] = useState({ s1: 0, s2: 0 });
  const draftRef = useRef(draft);
  draftRef.current = draft;
  // Nur bei einer Korrektur gesetzt (Ausgangswert zum Vergleich, ob sich
  // beim Deselektieren ueberhaupt etwas geaendert hat) - bei einer frischen
  // Meldung bleibt es null, dort zaehlt stattdessen "s1 !== s2" als Signal.
  const originalScoreRef = useRef(null);
  useEffect(() => {
    const m = selectedId ? matches.find((mm) => mm.id === selectedId) : null;
    if (m && turnierActions(m, me, isOrganizer, tourStatus, resultsLocked).canEdit) {
      const sc = tmScores(m);
      originalScoreRef.current = { s1: sc?.s1 ?? 0, s2: sc?.s2 ?? 0 };
      setDraft(originalScoreRef.current);
    } else {
      originalScoreRef.current = null;
      setDraft({ s1: 0, s2: 0 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // Nichterscheinen melden: eigener Dialog statt des frueheren Popovers
  // direkt an der Box (Nutzer-Feedback: das Popover kam zusaetzlich zur
  // Inline-Ergebniseingabe zurueck, obwohl die schon genuegt - "das Eintrag-
  // Menue ist wieder da, wird nicht benoetigt"). Ein einzelner Button oben in
  // der Kopfzeile oeffnet stattdessen einen Bestaetigungsdialog (dasselbe
  // modal-overlay/modal-box-Muster wie sonst im Code, z.B. "Ergebnis
  // eintragen?" in TurnierRasterScreen.jsx) - der Button erscheint ohnehin
  // nur bei ausgewaehlter, dafuer geeigneter Box, UND der Dialog selbst
  // braucht danach noch mindestens eine Auswahl plus einen expliziten
  // "Eintragen"-Klick, das schuetzt zusammen ausreichend vor einem
  // versehentlichen Klick (Nutzer-Feedback).
  const [noShowOpen, setNoShowOpen] = useState(false);
  const [absent1, setAbsent1] = useState(false);
  const [absent2, setAbsent2] = useState(false);
  useEffect(() => {
    setNoShowOpen(false); setAbsent1(false); setAbsent2(false);
  }, [selectedId]);

  // Speichert die Turnierleitungs-Inline-Eingabe (Melden ODER Korrigieren)
  // automatisch, sobald die Box deselektiert wird (anderes Match gewaehlt,
  // abgewaehlt oder die Ansicht verlassen) - kein Button noetig (Nutzer-
  // Feedback). Der Cleanup einer auf [selectedId] reagierenden Effekt-
  // Instanz laeuft genau in dem Moment, in dem die ZUVOR ausgewaehlte Box
  // ihre Auswahl verliert. Ein Unentschieden (s1 === s2) gilt als "nichts
  // eingetippt" und wird verworfen; bei einer Korrektur zusaetzlich: bleibt
  // der Wert unveraendert, wird gar nichts geschickt.
  useEffect(() => {
    const id = selectedId;
    return () => {
      if (!id) return;
      const m = matches.find((mm) => mm.id === id);
      if (!m) return;
      const d = draftRef.current;
      if (d.s1 === d.s2) return;
      const a = turnierActions(m, me, isOrganizer, tourStatus, resultsLocked);
      if (a.canOrganizerReport) {
        onOrganizerReport(m, d.s1, d.s2, () => {});
      } else if (a.canEdit) {
        const orig = originalScoreRef.current;
        if (orig && d.s1 === orig.s1 && d.s2 === orig.s2) return;
        onEditMatch(m, d.s1, d.s2, () => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // Wendet die in zoomAt() hinterlegte Ziel-Scrollposition an, NACHDEM React
  // die neue Zoomstufe committet hat (useLayoutEffect laeuft synchron nach
  // dem DOM-Update, aber vor dem naechsten Bildschirm-Paint) - ein simples
  // requestAnimationFrame nach setZoom() war nicht zuverlaessig synchron mit
  // dem Re-Render (der Scroll-Bereich hatte teils noch die alte Groesse).
  useLayoutEffect(() => {
    const anchor = zoomAnchorRef.current;
    const el = wrapRef.current;
    if (!anchor || !el) return;
    el.scrollLeft = anchor.layoutX * zoom - anchor.viewportX;
    el.scrollTop = anchor.layoutY * zoom - anchor.viewportY;
    zoomAnchorRef.current = null;
  }, [zoom]);

  // Pinch-to-Zoom mit zwei Fingern + Trackpad-Kneifen (Ctrl+Wheel, so
  // melden Browser das Trackpad-Pinch) direkt im Baum - nativ per
  // addEventListener statt React-Touch-Handlern, weil touchmove nur mit
  // { passive: false } preventDefault() erlaubt (sonst scrollt/zoomt die
  // ganze Seite mit statt nur der Baum). touch-action: pan-x pan-y im CSS
  // unterbindet zusaetzlich die native Pinch-Zoom-Geste des Browsers auf
  // diesem Element, laesst einfingriges Scrollen aber unangetastet.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const dist = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    const clamp = (z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, +z.toFixed(3)));
    // Zoomt so, dass der Punkt unter den Fingern (bzw. dem Mauszeiger beim
    // Trackpad-Kneifen) auf dem Bildschirm stehen bleibt - wie Pinch-Zoom im
    // Browser/auf Karten, statt immer von der Ecke oben links aus zu
    // skalieren (Nutzer-Feedback). Berechnet dazu die Layout-Koordinate unter
    // dem Zeiger VOR dem Zoom und verschiebt danach den Scroll-Bereich so,
    // dass genau diese Koordinate wieder unter dem Zeiger liegt.
    const zoomAt = (newZoomRaw, clientX, clientY) => {
      const newZoom = clamp(newZoomRaw);
      const oldZoom = zoomRef.current;
      if (newZoom === oldZoom) return;
      userZoomedRef.current = true;
      const rect = el.getBoundingClientRect();
      const viewportX = clientX - rect.left;
      const viewportY = clientY - rect.top;
      zoomAnchorRef.current = {
        layoutX: (el.scrollLeft + viewportX) / oldZoom,
        layoutY: (el.scrollTop + viewportY) / oldZoom,
        viewportX, viewportY,
      };
      setZoom(newZoom);
    };

    const onTouchStart = (e) => {
      if (e.touches.length === 2) pinchRef.current = { startDist: dist(e.touches), startZoom: zoomRef.current };
    };
    const onTouchMove = (e) => {
      if (e.touches.length === 2 && pinchRef.current) {
        e.preventDefault();
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        zoomAt(pinchRef.current.startZoom * (dist(e.touches) / pinchRef.current.startDist), midX, midY);
      }
    };
    const onTouchEnd = (e) => { if (e.touches.length < 2) pinchRef.current = null; };
    const onWheel = (e) => {
      if (!e.ctrlKey) return; // Trackpad-Kneifen kommt als Ctrl+Wheel, normales Scrollen soll unberuehrt bleiben
      e.preventDefault();
      // Anteilig statt fester Schritte: eine Mausrad-Raste (deltaY ~100) aendert rund 12 %, das feine Trackpad-Kneifen bleibt fluessig.
      // deltaMode 1 = Zeilen statt Pixel (Firefox mit Maus).
      const delta = Math.max(-24, Math.min(24, e.deltaY * (e.deltaMode === 1 ? 16 : 1)));
      zoomAt(zoomRef.current * Math.exp(-delta * 0.005), e.clientX, e.clientY);
    };

    // Mit der Maus den Baum ziehen (Finger scrollen ohnehin). Erst ab 4 px gilt es als Ziehen, ein Klick auf eine Box bleibt ein Klick;
    // nach dem Ziehen wird der Klick verschluckt, sonst wuerde die Box darunter ausgewaehlt.
    let drag = null;
    const onDragMove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      el.classList.add("dragging");
      el.scrollLeft = drag.left - dx;
      el.scrollTop = drag.top - dy;
    };
    const swallowClick = (e) => { e.stopPropagation(); e.preventDefault(); };
    const onDragEnd = () => {
      window.removeEventListener("pointermove", onDragMove);
      window.removeEventListener("pointerup", onDragEnd);
      window.removeEventListener("pointercancel", onDragEnd);
      el.classList.remove("dragging");
      if (drag?.moved) {
        el.addEventListener("click", swallowClick, { capture: true, once: true });
        setTimeout(() => el.removeEventListener("click", swallowClick, { capture: true }), 0);
      }
      drag = null;
    };
    const onPointerDown = (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if (e.target.closest("button, input, select, textarea, a, .turnier-graph-popover")) return;
      e.preventDefault(); // kein Textmarkieren beim Ziehen
      drag = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false };
      window.addEventListener("pointermove", onDragMove);
      window.addEventListener("pointerup", onDragEnd);
      window.addEventListener("pointercancel", onDragEnd);
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onPointerDown);
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onPointerDown);
      onDragEnd();
    };
  }, []);

  const layout = useMemo(() => computeTurnierLayout(matches), [matches]);

  const selected = selectedId ? layout.byId[selectedId] : null;
  // Fuer canOrganizerReport/canEdit zeigt die Box die Eingabe inline in sich
  // selbst (siehe unten) - das Popover ist in diesem Fall ueberfluessig. Und
  // wenn es fuer diesen Nutzer ueberhaupt nichts zu tun/anzuzeigen gibt (z.B.
  // Gegner steht noch nicht fest), waere das Popover nur eine leere Huelle
  // mit denselben Namen, die schon in der Box selbst stehen - dann lieber
  // gar kein Popover statt eines nutzlosen Menues (Nutzer-Feedback).
  const selectedActions = selected ? turnierActions(selected, me, isOrganizer, tourStatus, resultsLocked) : null;
  const selectedInline = !!(selectedActions?.canOrganizerReport || selectedActions?.canEdit);
  // Nichterscheinen melden haengt NICHT mehr am Popover (siehe eigener
  // Dialog + Kopfzeilen-Button oben) - das Popover zeigt jetzt wieder nur
  // die Faelle, in denen es wirklich die einzige Bedienmoeglichkeit ist.
  // Nutzer-Feedback: "ich habe bei einem beendeten Turnier keine
  // Moeglichkeit, durch die Graphik zu klicken" - sobald ein Turnier
  // abgeschlossen UND die Ergebnisse bestaetigt/gesperrt sind, hat KEIN
  // Match mehr eine Aktion (canReport/canConfirm/canForce brauchen alle
  // tourStatus==="running" bzw. !confirmed), und der bisherige Fallback
  // (reported_by === confirmed_by, "manuell nachgetragen") griff nur bei
  // Turnierleitungs-Schnelleingabe - bei normal von den Spielern selbst
  // gemeldeten+bestaetigten Matches (der Regelfall) verschwand das Popover
  // dadurch komplett, sobald nichts mehr zu tun war. selected.match_id
  // allein (jedes bereits gemeldete Match, unabhaengig von wer/wie/Status)
  // deckt diesen read-only "nur anzeigen"-Fall ab und macht die beiden
  // spezifischeren Bedingungen ueberfluessig.
  const selectedHasPopoverContent = !!(selectedActions && !selectedInline && (
    selectedActions.waitingForTable || selected.match_id
    || selectedActions.canReport || selectedActions.canConfirm || selectedActions.canForce
  ));

  // Direkt an die Auswahl angeschlossene Verbinder + die damit verbundenen
  // Boxen - alles ausserhalb davon wird gedaempft (siehe .dim in App.css),
  // damit bei vielen kreuzenden Linien sofort erkennbar ist, wohin genau
  // diese eine Partie fuehrt/woher sie kommt.
  const highlightIds = useMemo(() => {
    if (!selectedId) return null;
    const ids = new Set([selectedId]);
    layout.edges.forEach((e) => {
      if (e.fromId === selectedId || e.toId === selectedId) { ids.add(e.fromId); ids.add(e.toId); }
    });
    return ids;
  }, [selectedId, layout.edges]);

  const myPath = useMemo(() => {
    const mine = matches.filter((m) => me?.id && (m.player1_id === me.id || m.player2_id === me.id));
    const ids = new Set(mine.map((m) => m.id));
    return { mine, ids, any: mine.length > 0 };
  }, [matches, me?.id]);
  const pathMode = showPath && myPath.any && !selectedId;
  const togglePath = () => {
    const on = !showPath;
    setShowPath(on);
    if (!on) return;
    setSelectedId(null);
    // Zur aktuellen (sonst letzten) eigenen Partie scrollen.
    const target = myPath.mine.find((m) => !m.winner_id && !m.void) || myPath.mine[myPath.mine.length - 1];
    const p = target && layout.pos[target.id];
    const el = wrapRef.current;
    if (p && el) el.scrollTo({ left: Math.max(0, (p.x - 40) * zoom), top: Math.max(0, (p.y - 60) * zoom), behavior: "smooth" });
  };

  const zoomBy = (delta) => { userZoomedRef.current = true; setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, +(z + delta).toFixed(2)))); };

  // Passt den ganzen Baum auf einmal in den sichtbaren Bereich (Breite UND Hoehe) - Zoom + Scrollposition oben links.
  // Die Hoehe ist die Bildschirmhoehe unter dem Beginn des Baums (maximiert: der ganze Rest), nie mehr als die 65vh des Rahmens.
  const fitToScreen = (manual = true) => {
    const el = wrapRef.current;
    if (!el || !layout.totalWidth || !layout.totalHeight) return;
    if (manual) userZoomedRef.current = false;   // ein Druck auf "Einpassen" gibt die Automatik wieder frei (z. B. nach dem Maximieren)
    const cs = getComputedStyle(el);
    const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const top = Math.max(0, el.getBoundingClientRect().top);
    const maxH = isMaximized ? window.innerHeight - top - 12 : Math.min(window.innerHeight * 0.65, window.innerHeight - top - 12);
    const availW = el.clientWidth - padX - 8, availH = Math.max(120, maxH) - padY;
    const z = Math.min(availW / layout.totalWidth, availH / layout.totalHeight, 1.5);
    setZoom(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, +z.toFixed(2))));
    el.scrollTo({ left: 0, top: 0 });
  };
  // Standard: der Baum startet eingepasst (und passt sich bei Groessenaenderung/Maximieren an), bis die Person selbst zoomt.
  useLayoutEffect(() => {
    if (userZoomedRef.current) return undefined;
    fitToScreen(false);
    const onResize = () => { if (!userZoomedRef.current) fitToScreen(false); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout.totalWidth, layout.totalHeight, isMaximized]);

  const closeNoShow = () => { setNoShowOpen(false); setAbsent1(false); setAbsent2(false); };
  const submitNoShow = () => {
    if (!selected) return;
    const absentIds = [absent1 && selected.player1_id, absent2 && selected.player2_id].filter(Boolean);
    onMarkNoShow(selected, absentIds, closeNoShow);
  };

  // Position + Boxhoehe des ausgewaehlten Matches - fuers Andocken des
  // Aktions-Popovers direkt an der Box (siehe unten), statt eines separaten
  // Menuebereichs oberhalb des Graphen.
  const selPos = selectedId ? layout.pos[selectedId] : null;
  const selIsFinal = selected?.bracket === "final" && layout.bigFinalBox;
  const selBoxH = selIsFinal ? FINAL_BOX_H : BOX_H;

  // Innerer Inhalt EINER Box (Trophy/Tisch/Wartepunkt + zwei Spielerzeilen) -
  // gemeinsam genutzt von der absolut positionierten Box im Baum UND ihrer
  // angepinnten Kopie oben in der Kopfzeile (siehe unten), damit beide
  // GARANTIERT exakt gleich aussehen (dieselben Klassen/Layout) statt zweier
  // separat gepflegter, potenziell auseinanderlaufender Varianten (Nutzer-
  // Feedback: die angepinnte Kopie sah bisher anders aus als die echte Box).
  const renderBoxInner = (m, isFinal, editable) => {
    const n1 = nameOf(m.player1_id), n2 = nameOf(m.player2_id);
    const msc = tmScores(m);
    const s1 = msc?.s1, s2 = msc?.s2;
    const pending = m.match_id && !m.match?.confirmed;
    return (
      <>
        {isFinal && <Trophy className="turnier-graph-final-icon" size={17} />}
        {pending && <span className="turnier-graph-pending" title={t("Wartet auf Bestätigung ...")}>•</span>}
        {m.void && <UserX className="turnier-graph-void" size={13} title={t("Nicht gewertet - beide nicht erschienen")} />}
        <div className={"turnier-graph-row" + (m.winner_id && m.winner_id === m.player1_id ? " won" : "")}>
          <span className="turnier-graph-name">
            {n1 && <Ball nick={n1} color={colorOf(n1)} label={initials(n1)} badge={badgeOf(n1)} photo={photoOf(n1)} size={isFinal ? 26 : 20} />}
            <span>{n1 || t("TBD")}</span>
          </span>
          {editable ? (
            <span onClick={(e) => e.stopPropagation()}>
              <ScoreStepper compact value={draft.s1} onChange={(v) => setDraft((d) => ({ ...d, s1: v }))} />
            </span>
          ) : (s1 != null && <span>{s1}</span>)}
        </div>
        <div className={"turnier-graph-row" + (m.winner_id && m.winner_id === m.player2_id ? " won" : "")}>
          <span className="turnier-graph-name">
            {!m.is_bye && n2 && <Ball nick={n2} color={colorOf(n2)} label={initials(n2)} badge={badgeOf(n2)} photo={photoOf(n2)} size={isFinal ? 26 : 20} />}
            <span>{m.is_bye ? t("(Freilos)") : (n2 || t("TBD"))}</span>
          </span>
          {editable ? (
            <span onClick={(e) => e.stopPropagation()}>
              <ScoreStepper compact value={draft.s2} onChange={(v) => setDraft((d) => ({ ...d, s2: v }))} />
            </span>
          ) : (s2 != null && <span>{s2}</span>)}
        </div>
      </>
    );
  };

  return (
    <div className="turnier-graph-block"
      onClick={(e) => {
        // Klick auf ein freies Feld IRGENDWO in diesem Bereich (Kopfzeile,
        // Platz neben der angepinnten Box, freies Feld im Graphen) - nicht
        // auf eine Box/das Popover/die Zoom-Buttons - deselektiert die
        // aktuelle Auswahl und speichert dabei automatisch eine laufende
        // Turnierleitungs-Eingabe, siehe den Cleanup-Effekt oben (Nutzer-
        // Feedback: galt bisher nur innerhalb des Graphen selbst, nicht in
        // der Kopfzeile/neben der angepinnten Box).
        if (!e.target.closest(".turnier-graph-box, .turnier-graph-popover, .turnier-graph-zoom-controls")) setSelectedId(null);
      }}>
      <div className="turnier-graph-header">
        <h3><Trophy size={17} /> {t("Turnierbaum")}</h3>
        {/* Zentriert statt rechtsbuendig (Nutzer-Feedback) - Ueberschrift/
            Minimieren per position:absolute aus dem Fluss genommen (siehe
            CSS), haelt die Zoom-Buttons als einziges verbleibendes Flex-Kind
            unabhaengig von deren Breite mittig. Nur am PC sichtbar (siehe
            CSS) - auf Touch-Geraeten ist Pinch-to-Zoom die uebliche Geste,
            dort steht stattdessen nur "Zoom zuruecksetzen" rechts NEBEN dem
            Minimieren-Button (nicht mittig - Nutzer-Feedback: sah dort
            optisch nicht gut aus). Am PC erst beim Hover ueber diesen
            Bereich voll sichtbar im Akzent, sonst dezent gedaempft -
            weniger visueller Ballast, ohne die Buttons ganz zu verstecken. */}
        <div className="turnier-graph-zoom-controls">
          <button type="button" className="turnier-graph-zoom-btn" onClick={() => zoomBy(-ZOOM_STEP)} disabled={zoom <= ZOOM_MIN} aria-label={t("Verkleinern")}><ZoomOut size={18} /></button>
          <button type="button" className="turnier-graph-zoom-btn" onClick={() => zoomBy(ZOOM_STEP)} disabled={zoom >= ZOOM_MAX} aria-label={t("Vergrößern")}><ZoomIn size={18} /></button>
          <button type="button" className="turnier-graph-zoom-btn turnier-graph-fit-btn" onClick={() => fitToScreen()} aria-label={t("An Bildschirm anpassen")} title={t("An Bildschirm anpassen")}><Scan size={18} /></button>
        </div>
        <div className="turnier-graph-header-end">
          {/* Erscheint nur, wenn die ausgewaehlte Box das ueberhaupt zulaesst
              (Paarung+Tisch stehen, noch kein Ergebnis, Turnierleitung, kein
              eigenes Match) - ohne Auswahl also gar nicht sichtbar, das ist
              bereits die erste Huerde gegen einen versehentlichen Klick. */}
          {myPath.any && (
            <button type="button" className={"turnier-graph-minimize-btn turnier-graph-path-btn" + (showPath ? " on" : "")}
              onClick={(e) => { e.stopPropagation(); togglePath(); }} aria-pressed={showPath}
              aria-label={t("Dein Turnierweg")} title={t("Dein Turnierweg")}>
              <Route size={18} />
            </button>
          )}
          {selectedActions?.canMarkNoShow && (
            <button type="button" className="turnier-graph-minimize-btn"
              onClick={(e) => { e.stopPropagation(); setNoShowOpen(true); }}
              aria-label={t("Nichterscheinen melden")} title={t("Nichterscheinen melden")}>
              <UserX size={18} />
            </button>
          )}
          {/* Einpassen auch im Touch-Layout rechts neben dem Minimieren-Knopf (am PC steht er in der zentrierten Zoom-Gruppe). */}
          <button type="button" className="turnier-graph-minimize-btn turnier-graph-mobile-reset-btn" onClick={() => fitToScreen()} aria-label={t("An Bildschirm anpassen")} title={t("An Bildschirm anpassen")}>
            <Scan size={17} />
          </button>
          {isMaximized && onToggleMaximize && (
            <button type="button" className="turnier-graph-minimize-btn" onClick={onToggleMaximize} aria-label={t("Minimieren")}>
              <Minimize2 size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Immer unskalierte Kopie der gerade ausgewaehlten Box - bei starkem
          Herauszoomen sind die Zaehler in der Box selbst zu klein zum
          Treffen (Nutzer-Feedback). Exakt dieselben Klassen/derselbe
          renderBoxInner()-Inhalt wie die echte Box im Baum (siehe oben) -
          garantiert identisches Layout/Ausrichtung statt eines eigenen,
          leicht abweichenden Nachbaus. Teilt sich denselben draft-State wie
          die Box, beide Bedienelemente sind also immer synchron. */}
      {selected && selectedInline && (
        <div className="turnier-graph-pinned-row">
          {/* Als eigenes Element VOR der Box statt wie frueher als Kind
              hineingerendert (siehe renderBoxInner) - die Box hat
              overflow:hidden (fuer abgerundete Ecken/Textkuerzung), das hat
              das Tisch-Label (position:absolute; top:-18px, also ausserhalb
              der eigenen Box-Flaeche) komplett unsichtbar gemacht statt es
              wie beabsichtigt darueber anzuzeigen (Nutzer-Feedback: "ich
              sehe den Tisch im Graphen nicht"). */}
          {selected.table_number != null && (
            <div className="turnier-graph-table-pinned">{t("Tisch")} {selected.table_number}</div>
          )}
          <div className={"turnier-graph-box turnier-graph-box--" + selected.bracket + " selected"
            + (selIsFinal ? " turnier-graph-box--final" : "")}
            style={{ width: selIsFinal ? FINAL_BOX_W : BOX_W, height: selBoxH }}>
            {renderBoxInner(selected, selIsFinal, true)}
          </div>
        </div>
      )}

      <div className="turnier-graph-wrap" ref={wrapRef}>
        <div style={{ width: layout.totalWidth * zoom, height: layout.totalHeight * zoom }}>
          <div className="turnier-graph" style={{ width: layout.totalWidth, height: layout.totalHeight, transform: `scale(${zoom})` }}>
            {layout.bands.map((b) => (
              <div key={b.bracket} className={"turnier-graph-band section--" + b.bracket}
                style={{ top: b.top, width: b.width, height: b.height }} />
            ))}
            <svg className="turnier-graph-svg" width={layout.totalWidth} height={layout.totalHeight}>
              {layout.edges.map((e, i) => {
                const x1 = e.from.x + BOX_W, y1 = e.from.y + BOX_H / 2;
                const x2 = e.to.x, y2 = e.to.y + e.toH / 2;
                const midX = (x1 + x2) / 2;
                const isHighlighted = selectedId && (e.fromId === selectedId || e.toId === selectedId);
                const onPath = pathMode && myPath.ids.has(e.fromId) && myPath.ids.has(e.toId);
                const isDim = (selectedId && !isHighlighted) || (pathMode && !onPath);
                return (
                  <path key={i}
                    className={"turnier-graph-edge" + (e.decided ? " decided" : "") + (e.kind === "drop" ? " drop" : "")
                      + (isHighlighted ? " highlighted" : "") + (onPath ? " mypath" : "") + (isDim ? " dim" : "")}
                    d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`} />
                );
              })}
            </svg>
            {layout.showSectionLabels && layout.sections.map((s) => (
              <div key={s.bracket} className={"turnier-graph-section-label section--" + s.bracket} style={{ top: s.top, left: s.left }}>
                {s.bracket === "final" && <Trophy size={12} />} {bracketLabel(s.bracket)}
              </div>
            ))}
            {matches.map((m) => {
              const p = layout.pos[m.id];
              if (!p) return null;
              const isFinal = m.bracket === "final" && layout.bigFinalBox;
              const boxW = isFinal ? FINAL_BOX_W : BOX_W;
              const baseBoxH = isFinal ? FINAL_BOX_H : BOX_H;
              const isSelected = selectedId === m.id;
              const actions = turnierActions(m, me, isOrganizer, tourStatus, resultsLocked);
              const actionable = actions.canReport || actions.canOrganizerReport || actions.canConfirm || actions.canForce;
              // Turnierleitungs-Eingabe (Melden ODER Korrigieren) passiert direkt
              // in der Box selbst statt in einem zusaetzlichen Menue darunter
              // (Nutzer-Feedback: das Popup nahm zu viel Platz weg, Korrektur soll
              // optisch genauso aussehen wie eine frische Meldung - beides ohnehin
              // nur fuer Turnierleitung/Admin sichtbar, siehe canEdit oben) -
              // kompakte Zaehler statt der groesseren Popover-Variante, damit die
              // Box dabei genauso gross bleibt wie sonst. Gespeichert wird
              // automatisch beim Deselektieren (siehe Cleanup-Effekt oben), kein
              // Button noetig.
              const inlineEdit = isSelected && (actions.canOrganizerReport || actions.canEdit);
              const isConnected = highlightIds && highlightIds.has(m.id) && !isSelected;
              const isMine = pathMode && myPath.ids.has(m.id);
              const isDim = (highlightIds && !highlightIds.has(m.id)) || (pathMode && !isMine);
              const toggleSelect = () => setSelectedId(m.id === selectedId ? null : m.id);
              return (
                <div key={m.id}>
                  {/* Eigenes Geschwister-Element statt (wie frueher) ein Kind
                      der Box - die Box hat overflow:hidden (fuer abgerundete
                      Ecken/Textkuerzung), das machte das Tisch-Label
                      (position:absolute; top:-18px, also ausserhalb der
                      eigenen Box-Flaeche) komplett unsichtbar statt es wie
                      beabsichtigt darueber anzuzeigen (Nutzer-Feedback:
                      "ich sehe den Tisch im Graphen nicht"). */}
                  {m.table_number != null && (
                    <span className="turnier-graph-table" style={{ left: p.x, top: p.y - 18 }}>
                      {t("Tisch")} {m.table_number}
                    </span>
                  )}
                  <div role="button" tabIndex={0}
                    className={"turnier-graph-box turnier-graph-box--" + m.bracket
                      + (actionable ? " actionable" : "") + (isSelected ? " selected" : "")
                      + (isConnected ? " connected" : "") + (isMine ? " mine" : "") + (isDim ? " dim" : "")}
                    style={{ left: p.x, top: p.y, width: boxW, height: baseBoxH, zIndex: isSelected ? 4 : undefined }}
                    onClick={toggleSelect}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleSelect(); }
                    }}>
                    {renderBoxInner(m, isFinal, inlineEdit)}
                  </div>
                </div>
              );
            })}
            {selected && selPos && selectedHasPopoverContent && (
              <div className="turnier-graph-popover" style={{ left: selPos.x, top: selPos.y + selBoxH + 8 }}>
                <div className="turnier-match-meta">
                  <span className="turnier-match-players">
                    {nameOf(selected.player1_id) && <Ball color={colorOf(nameOf(selected.player1_id))} label={initials(nameOf(selected.player1_id))} badge={badgeOf(nameOf(selected.player1_id))} photo={photoOf(nameOf(selected.player1_id))} size={22} />}
                    <b>{nameOf(selected.player1_id) || t("TBD")}</b>
                    <span className="turnier-match-score">{selected.match ? (() => { const sc = tmScores(selected); return `${sc.s1}:${sc.s2}`; })() : "–"}</span>
                    <b>{nameOf(selected.player2_id) || t("TBD")}</b>
                    {nameOf(selected.player2_id) && <Ball color={colorOf(nameOf(selected.player2_id))} label={initials(nameOf(selected.player2_id))} badge={badgeOf(nameOf(selected.player2_id))} photo={photoOf(nameOf(selected.player2_id))} size={22} />}
                  </span>
                  <button className="turnier-graph-detail-close" onClick={() => setSelectedId(null)} aria-label={t("Schliessen")}>
                    <X size={16} />
                  </button>
                </div>
                {selected.table_number != null && <span className="m-disc">{t("Tisch")} {selected.table_number}</span>}
                <TurnierMatchActions tm={selected} me={me} isOrganizer={isOrganizer} tourStatus={tourStatus} resultsLocked={resultsLocked} nameOf={nameOf}
                  busyId={busyId} onOpenMatchScreen={onOpenMatchScreen} onOrganizerReport={onOrganizerReport}
                  onConfirm={onConfirm} onForceConfirm={onForceConfirm} onEditMatch={onEditMatch} onMarkNoShow={onMarkNoShow} />
              </div>
            )}
          </div>
        </div>
      </div>

      {noShowOpen && selected && (
        <div className="modal-overlay" onClick={closeNoShow}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h3><UserX size={18} /> {t("Nichterscheinen melden")}</h3>
            {/* Avatar+Name als antippbare Chips statt Checkbox+Text (Nutzer-
                Feedback: "wuerde User+Avatar erwarten, zusaetzlicher Text
                nicht noetig") - dieselbe .pmp-chip/.pmp-grid-Sprache wie
                ueberall sonst im Code, wo eine Spielerauswahl getroffen wird
                (PlayerMultiPicker, Angemeldet-Liste). Die Ueberschrift allein
                macht schon klar, worum es hier geht. */}
            <div className="pmp-grid">
              {[[selected.player1_id, absent1, setAbsent1], [selected.player2_id, absent2, setAbsent2]].map(([pid, isAbsent, setAbsent]) => {
                const n = nameOf(pid) || t("TBD");
                return (
                  <button key={pid || n} type="button" className={"pmp-chip" + (isAbsent ? " sel" : "")} onClick={() => setAbsent((a) => !a)}>
                    <Ball nick={n} color={colorOf(n)} label={initials(n)} badge={badgeOf(n)} photo={photoOf(n)} size={32} />
                    <span className="pmp-name">{n}</span>
                    {isAbsent && <Check size={15} className="pmp-check" />}
                  </button>
                );
              })}
            </div>
            {absent1 && absent2 && (
              <p className="hint" style={{ margin: "10px 0 0" }}>{t("Kommen beide nicht, kommt niemand von ihnen weiter - die Stelle im Baum wird zum Freilos.")}</p>
            )}
            <div className="sp-controls">
              <button className="btn ghost" disabled={busyId === selected.id} onClick={closeNoShow}>{t("Abbrechen")}</button>
              <button className="btn primary" disabled={busyId === selected.id || (!absent1 && !absent2)}
                onClick={submitNoShow}>
                {t("Eintragen")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
