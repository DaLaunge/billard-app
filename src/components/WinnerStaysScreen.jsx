import { Fragment, useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import { ChevronLeft, QrCode, Repeat, UserPlus, X, Check, Trash2, Flag, Crown, ChevronUp, ChevronDown, Pause, Play, Plus, Minus, WifiOff, RefreshCw, FileDown, FileText, Loader2, ScrollText, Pencil, LogOut } from "lucide-react";
import { supabase } from "../supabase";
import { t } from "../lib/i18n";
import CalendarButton from "./widgets/CalendarButton";
import { initials, fmtDateTime } from "../lib/format";
import { appConfirm } from "../lib/confirmDialog";
import Ball from "./Ball";
import { TurnierToolbar, ToolBtn, ToolPanel, QuickAddPlayers } from "./widgets/TurnierToolbar";
import ImprintFooter from "./widgets/ImprintFooter";
import EndTournamentButton from "./widgets/EndTournamentButton";
import ScoreBoard, { softName } from "./widgets/ScoreBoard";
import BreakCueIcon from "./widgets/BreakCueIcon";
import KeepAwakeButton from "./widgets/KeepAwakeButton";
import { BreakPill, breakApplies, normalizeBreakRule, nextBreaker } from "./widgets/BreakRule";
import { loadWsDraft, saveWsDraft } from "../lib/matchDraft";
import { rpcRetry } from "../lib/rpcRetry";
import DiscBall from "./widgets/DiscBall";
import PlaceLink from "./widgets/PlaceLink";
import { PlannedPill, OrganizerBadge, TurnierInfoEditor } from "./widgets/TurnierInfoBits";
import { TurnierQrPanel, TurnierQrInline } from "./widgets/TurnierQr";
import { useWideScreen } from "../lib/useWideScreen";
import { RefereeIcon, StatusIcon, FormatInfoIcon } from "./widgets/TurnierInfoIcons";
import { ModeGlyph } from "./widgets/ModePick";
import Emoji from "./Emoji";
import { exportWinnerStaysPdf } from "./turnierBerichtPdf";

const POLL_MS = 8000;

// "Winner Stays" (Nutzer-Feedback): ein Tisch, mehrere Leute in einer
// Warteschlange - die zwei vordersten (Position 0/1) spielen, der Sieger
// bleibt (Position bleibt unveraendert), der Verlierer geht ans Ende, alle
// dahinter ruecken auf (siehe winner_stays_report_game() in der DB - die
// ganze Rotation passiert dort serverseitig, dieser Screen zeigt nur den
// aktuellen Stand und bietet die Eingabemaske). Voellig anderes Datenmodell
// als TurnierRasterScreen.jsx (keine Bracket-Struktur), deshalb ein
// eigener, viel einfacherer Screen statt einer Erweiterung dort.
export default function WinnerStaysScreen({ sessionId, me, players, matches, toast, colorOf, badgeOf, photoOf, onReload, onBack, keepAwake, onSetKeepAwake }) {
  const [session, setSession] = useState(null);
  const [entries, setEntries] = useState(null); // AKTIVE Teilnehmer dieser Runde
  const [leftEntries, setLeftEntries] = useState([]); // wer die Runde verlassen hat: bleibt in Wertung und Protokoll, steht aber nicht mehr am Tisch/in der Schlange
  const [games, setGames] = useState([]);
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  // Kurzer Hinweis (Haken) nach dem Speichern eines Spiels.
  const [justSaved, setJustSaved] = useState(null);   // Text wie "Raphi ist neuer Verteidiger" oder null
  useEffect(() => {
    if (!justSaved) return undefined;
    const id = setTimeout(() => setJustSaved(null), 3600);
    return () => clearTimeout(id);
  }, [justSaved]);

  // Avatare wandern an ihren neuen Platz (FLIP): ein Herausforderer, der gewinnt, zieht auf den Verteidiger-Platz, der
  // Verlierer geht ans Ende der Warteschlange, der Naechste rueckt an den Tisch. Gemessen wird relativ zum Bildschirm-
  // Container (nicht zum Fenster), damit Scrollen dazwischen keine falsche Bewegung ausloest; verglichen wird die
  // Belegung (Teilnehmer + Platz), nicht die Pixel - gleiche Belegung = nie eine Animation.
  const rootRef = useRef(null);
  const flipPrev = useRef(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) { flipPrev.current = null; return; }
    const els = [...root.querySelectorAll("[data-eid]")];
    const origin = root.getBoundingClientRect();
    const rects = {};
    els.forEach((el) => {
      const r = el.getBoundingClientRect();
      rects[el.dataset.eid] = { x: r.left - origin.left, y: r.top - origin.top, w: r.width || 1, el };
    });
    const key = els.map((el) => `${el.dataset.eid}:${el.dataset.slot}`).join("|");
    const prev = flipPrev.current;
    const calm = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prev && prev.key !== key && !calm) {
      els.forEach((el) => {
        const p = prev.rects[el.dataset.eid];
        const n = rects[el.dataset.eid];
        if (!p || !n) return;
        const dx = p.x - n.x, dy = p.y - n.y, sc = p.w / n.w;
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2 && Math.abs(sc - 1) < 0.02) return;
        const from = `translate(${dx}px, ${dy}px) scale(${sc})`;
        el.animate(
          [{ transform: from, transformOrigin: "0 0", zIndex: 30 }, { transform: "none", transformOrigin: "0 0", zIndex: 30 }],
          { duration: 850, easing: "cubic-bezier(.22, .8, .3, 1)" }
        );
      });
    }
    flipPrev.current = { key, rects: Object.fromEntries(Object.entries(rects).map(([k, v]) => [k, { x: v.x, y: v.y, w: v.w }])) };
  });

  // Verbindungsfehler duerfen den angezeigten Stand NIE leeren (Nutzer-Feedback:
  // "das Turnier kommt in einen nicht definierten Zustand, wenn man das Handy
  // sperrt"). Nach dem Entsperren ist das Netz oft noch ein paar Sekunden weg;
  // der Abruf scheitert dann, und die alte Fassung machte aus "keine Antwort"
  // einfach "keine Daten" - die Runde wirkte leer, das Formular zum Hinzufuegen
  // sprang auf. Jetzt bleibt der letzte gute Stand stehen, ein Hinweis zeigt
  // den Verbindungsverlust, und beim Zurueckkommen (sichtbar/online) wird
  // sofort neu geladen. reqRef verwirft Antworten, die von einer neueren
  // Anfrage ueberholt wurden.
  const [offline, setOffline] = useState(false);
  const [gone, setGone] = useState(false);
  const reqRef = useRef(0);
  // Ist die Runde beendet, aendert sich nichts mehr: kein Abfragen im Hintergrund (spart Datenvolumen), und das Protokoll holt ALLE Spiele.
  const finishedRef = useRef(false);
  const GAME_COLS = "id, game_no, entry_a_id, entry_b_id, score_a, score_b, winner_entry_id, played_at";
  const load = useCallback(async () => {
    const my = ++reqRef.current;
    let r;
    try {
      r = await Promise.all([
        supabase.from("winner_stays_sessions")
          .select("*, organizer:players!winner_stays_sessions_organizer_id_fkey(nickname)")
          .eq("id", sessionId).maybeSingle(),
        supabase.from("winner_stays_entries")
          .select("*, player1:players!winner_stays_entries_player1_id_fkey(nickname), player2:players!winner_stays_entries_player2_id_fkey(nickname)")
          .or(`session_id.eq.${sessionId},origin_session_id.eq.${sessionId}`).order("queue_position") // inkl. derer, die die Runde verlassen haben (Archiv-Runde)
          // fehlt die Migration 2026-11-13 noch (Spalte origin_session_id), geht es wie bisher nur mit den aktiven Teilnehmern
          .then((r) => (r.error ? supabase.from("winner_stays_entries")
            .select("*, player1:players!winner_stays_entries_player1_id_fkey(nickname), player2:players!winner_stays_entries_player2_id_fkey(nickname)")
            .eq("session_id", sessionId).order("queue_position") : r)),
        supabase.from("winner_stays_games")
          .select(GAME_COLS)
          .eq("session_id", sessionId).order("game_no", { ascending: false }).limit(20),
      ]);
    } catch { r = null; }
    if (my !== reqRef.current) return null;
    if (!r || r.some((x) => x.error)) { setOffline(true); return null; }
    const [{ data: sess }, { data: ents }, { data: gms }] = r;
    setOffline(false);
    if (!sess) { setGone(true); return null; }
    setGone(false);
    finishedRef.current = sess.status === "finished";
    let list = gms || [];
    if (sess.status === "finished") {
      const all = await supabase.from("winner_stays_games").select(GAME_COLS).eq("session_id", sessionId).order("game_no", { ascending: false }).limit(2000);
      if (my !== reqRef.current) return null;
      if (!all.error && all.data) list = all.data;
    }
    setSession(sess);
    setEntries((ents || []).filter((e) => e.session_id === sessionId));
    setLeftEntries((ents || []).filter((e) => e.session_id !== sessionId));
    setGames(list);
    return list;
  }, [sessionId]);

  useEffect(() => {
    load();
    // Im Hintergrund nicht abfragen (spart Datenvolumen, und gesperrte Handys
    // fuehren Timer ohnehin unzuverlaessig aus); beim Zurueckkommen sofort.
    const tick = () => { if (!document.hidden && !finishedRef.current) load(); };
    const id = setInterval(tick, POLL_MS);
    const back = () => { if (!document.hidden && !finishedRef.current) load(); };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    window.addEventListener("focus", back);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
      window.removeEventListener("focus", back);
    };
  }, [load]);

  // Eingabe fuers naechste Ergebnis - zurueckgesetzt, sobald sich die
  // aktuelle Tisch-Paarung aendert (neue Runde nach Eintragen).
  const [sA, setSA] = useState(0);
  const [sB, setSB] = useState(0);
  // Reihenfolge der Punkte in dieser Partie ([a, b, ts] je Aenderung): daraus ergibt sich bei Winner-Break, wer das letzte Rack
  // gewonnen hat und damit das naechste anstoesst (nextBreaker in widgets/BreakRule.jsx).
  const [rackLog, setRackLog] = useState([]);
  const bumpScore = (side, d) => {
    const na = side === "a" ? Math.max(0, sA + d) : sA;
    const nb = side === "b" ? Math.max(0, sB + d) : sB;
    if (na === sA && nb === sB) return;
    setSA(na); setSB(nb);
    setRackLog((l) => [...l, [na, nb, Date.now()]]);
    // Wer pausiert hat, aber am Tisch steht und Punkte zaehlt, spielt offensichtlich: die Pause wird aufgehoben (Nutzer 2026-11-14)
    const ent = side === "a" ? posA : posB;
    if (d > 0 && ent?.is_paused) {
      supabase.rpc("winner_stays_set_paused", { p_session_id: sessionId, p_entry_id: ent.id, p_paused: false }).then(() => load());
    }
  };
  // Spielstand der laufenden Partie gegen ein unfreiwilliges Neuladen sichern
  // (siehe lib/matchDraft.js). Gebunden an die Nummer des letzten gemeldeten
  // Spiels: wurde seither eins gemeldet (auch von einem anderen Geraet), ist der
  // alte Stand hinfaellig. Erst nach dem ersten Laden wiederherstellen, dann
  // speichern - sonst ueberschriebe die leere Anfangs-0 den Entwurf.
  const lastGameNo = games[0]?.game_no ?? 0;
  const wsRestoredRef = useRef(false);
  useEffect(() => {
    if (wsRestoredRef.current || !session) return;
    wsRestoredRef.current = true;
    const d = loadWsDraft(sessionId, lastGameNo);
    if (d) { setSA(d.sA); setSB(d.sB); }
  }, [session, sessionId, lastGameNo]);
  useEffect(() => {
    if (wsRestoredRef.current) saveWsDraft(sessionId, lastGameNo, sA, sB);
  }, [sessionId, lastGameNo, sA, sB]);
  // Wurde (z. B. von einem anderen Geraet) ein Spiel gemeldet, gehoert der
  // angefangene Stand zur alten Paarung und darf nicht stehen bleiben.
  const prevGameNoRef = useRef(null);
  useEffect(() => {
    if (!wsRestoredRef.current) return;
    if (prevGameNoRef.current !== null && prevGameNoRef.current !== lastGameNo) { setSA(0); setSB(0); setRackLog([]); }
    prevGameNoRef.current = lastGameNo;
  }, [session, lastGameNo]);
  // Wird jemand am Tisch entfernt (oder pausiert), steht eine neue Paarung am Tisch: der angefangene Stand gehoert zur alten und darf nicht bleiben.
  const tableKey = entries ? `${entries.find((e) => e.queue_position === 0)?.id || ""}|${entries.find((e) => e.queue_position === 1)?.id || ""}` : null;
  const prevTableKeyRef = useRef(null);
  useEffect(() => {
    if (tableKey === null) return;
    if (prevTableKeyRef.current !== null && prevTableKeyRef.current !== tableKey) { setSA(0); setSB(0); setRackLog([]); }
    prevTableKeyRef.current = tableKey;
  }, [tableKey]);
  // Gewaehlter Anstoss (452.50, Nutzer): gilt fuer die laufende Partie dieser Paarung, nur auf diesem Geraet (auch nach Neuladen).
  const breakKey = `${lastGameNo}|${tableKey}`;
  const [breakPick, setBreakPick] = useState(() => {
    try { return JSON.parse(localStorage.getItem("wsBreak:" + sessionId)); } catch { return null; }
  });
  const pickedFirst = breakPick?.key === breakKey ? breakPick.first : null;
  const [showAdd, setShowAdd] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const wide = useWideScreen(); // am PC steht der Anmelde-QR offen in der Kopfzeile
  const [showInfo, setShowInfo] = useState(false);
  // Nutzer-Feedback: nach dem Anlegen einer Runde ist der leere Zwischen-
  // Screen ("Hinzufügen" erst extra antippen) unnoetig - beim allerersten
  // Laden ohne Teilnehmer gleich direkt die Auswahl aufklappen. Nur EINMAL
  // (Ref statt State), damit ein spaeteres bewusstes Zuklappen (z.B. wenn
  // alle Teilnehmer wieder entfernt wurden) nicht ungefragt wieder aufspringt.
  const autoOpenedAddRef = useRef(false);
  useEffect(() => {
    if (entries && entries.length === 0 && !autoOpenedAddRef.current) {
      autoOpenedAddRef.current = true;
      setShowAdd(true);
    }
  }, [entries]);

  if (gone || !session || !entries) {
    return (
      <div className="screen">
        <header className="screen-head with-back">
          <button className="back-btn" onClick={onBack} aria-label={t("Zurueck")}><ChevronLeft size={22} /></button>
          <h2>{t("Winner Stays")}</h2>
        </header>
        <p className="hint">{gone ? t("Diese Runde gibt es nicht mehr.") : offline ? t("Keine Verbindung – Stand wird neu geladen …") : t("Lade ...")}</p>
        {offline && !gone && (
          <button type="button" className="btn ghost" onClick={load}><RefreshCw size={15} /> {t("Neu laden")}</button>
        )}
      </div>
    );
  }

  const isOrganizer = me.id === session.organizer_id || me.role === "admin";
  const posA = entries.find((e) => e.queue_position === 0);
  const posB = entries.find((e) => e.queue_position === 1);
  const waiting = entries.filter((e) => e.queue_position >= 2).sort((a, b) => a.queue_position - b.queue_position);
  const ranked = [...entries].sort((a, b) => b.wins - a.wins || b.streak - a.streak || a.queue_position - b.queue_position);
  // Wertung inkl. derer, die die Runde verlassen haben (nach dem Ende gemeinsam nach Siegen, vorher unter den Aktiven)
  const leftRanked = [...leftEntries].sort((a, b) => b.wins - a.wins || b.streak - a.streak);
  const rankedAll = session.status === "finished" ? [...entries, ...leftEntries].sort((a, b) => b.wins - a.wins || b.streak - a.streak || a.queue_position - b.queue_position) : [...ranked, ...leftRanked];
  // Nutzer-Feedback: nicht nur die Turnierleitung, auch die beiden gerade
  // am Tisch stehenden Personen sollen selbst ein Ergebnis eintragen
  // koennen (bei Doppel beide Team-Mitglieder) - serverseitig identisch in
  // winner_stays_report_game() durchgesetzt, hier nur zusaetzlich als
  // Bedienbarkeits-Kriterium.
  const isAtTable = !!(posA && posB && [posA.player1_id, posA.player2_id, posB.player1_id, posB.player2_id].includes(me.id));
  // Nutzer-Feedback: "Winner stays ist der einzige Turniermodus, bei dem
  // jeder Spieler etwas eingeben kann... das Verschieben eines wartenden
  // Spielers muss fuer jeden moeglich sein, der im Turnier mitspielt" -
  // gilt fuer Ueberspringen UND Warteschlange-Umsortieren gleichermassen,
  // nicht nur fuer die Leitung (serverseitig identisch durchgesetzt in
  // winner_stays_skip_next()/winner_stays_move_entry()).
  const isParticipant = entries.some((e) => e.player1_id === me.id || e.player2_id === me.id);
  const canManageQueue = (isOrganizer || isParticipant) && session.status === "running";
  const canReport = (isOrganizer || isAtTable) && session.status === "running" && posA && posB;
  const canDelete = isOrganizer && games.length === 0;
  // "ueberspringen"-Button macht nur Sinn ab mehr als 3 Teilnehmern (siehe
  // winner_stays_skip_next() - sonst kaeme die uebersprungene Person sofort
  // wieder dran).
  // Nutzer-Feedback: "Es kann jederzeit einer der Spieler ausfallen. Diese
  // Moeglichkeit sollte jeder haben." - Selbstbedienung, unabhaengig von
  // Position (auch am Tisch), siehe winner_stays_set_paused().
  // Pausieren nur, solange es mehr als zwei Teilnehmer gibt (bei zweien liefe die Runde ohnehin weiter); "wieder dabei" immer
  const canTogglePaused = (e) => session.status === "running" && (isOrganizer || e.player1_id === me.id || e.player2_id === me.id) && (e.is_paused || entries.length > 2);
  // Entfernen jederzeit - auch wer am Tisch steht oder schon gespielt hat (die Spiele bleiben in der Wertung) - bis nur noch zwei uebrig sind.
  // Die Leitung entfernt jeden, jeder Teilnehmer sich selbst. Mit zwei Teilnehmern laeuft die Runde weiter, bis jemand dazukommt oder sie beendet wird.
  const canRemove = (e) => session.status === "running" && entries.length > 2 && (isOrganizer || e.player1_id === me.id || e.player2_id === me.id);
  // Beenden: die Leitung (auch wenn nur noch zwei in der Runde sind)
  const canFinish = session.status === "running" && isOrganizer;
  const existingPlayerIds = entries.flatMap((e) => [e.player1_id, e.player2_id]).filter(Boolean);

  const entryName = (e) => (e?.player2_id ? `${e.player1?.nickname} & ${e.player2?.nickname}` : e?.player1?.nickname);
  const entryById = (id) => entries.find((e) => e.id === id) || leftEntries.find((e) => e.id === id);
  const finished = session.status === "finished";
  // Ergebnis + Protokoll als PDF (jsPDF wird erst hier nachgeladen)
  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      const chrono = [...games].sort((a, b) => a.game_no - b.game_no).map((g) => ({ ...g, a: entryById(g.entry_a_id), b: entryById(g.entry_b_id) }));
      await exportWinnerStaysPdf({ session, ranked: rankedAll, games: chrono, nameOfEntry: entryName });
    } catch (e) {
      console.warn("PDF-Export fehlgeschlagen", e);
      toast(t("PDF konnte nicht erstellt werden."));
    }
    setPdfBusy(false);
  };

  const reportGame = async () => {
    if (sA === sB) { toast(t("Unentschieden gibt es beim Billard nicht.")); return false; }
    const before = lastGameNo;
    setBusy(true);
    let error = null;
    try {
      ({ error } = await rpcRetry("winner_stays_report_game", { p_session_id: sessionId, p_score_a: sA, p_score_b: sB }));
    } catch (e) { error = e; }
    // Antwort verloren (Handy gesperrt, Netz weg) heisst nicht, dass das Spiel
    // nicht angekommen ist: nachsehen, bevor die Person es ein zweites Mal
    // einreicht und die naechste Paarung gleich mitzaehlt.
    let arrived = false;
    if (error) {
      const gms = await load();
      arrived = !!gms && (gms[0]?.game_no ?? 0) > before;
    }
    setBusy(false);
    if (error && !arrived) { toast(t("Fehler: ") + (error.message || "")); return false; }
    if (arrived) toast(t("Ergebnis ist angekommen."));
    // Wer jetzt verteidigt: der Sieger bleibt/wird Verteidiger - das sagt der Hinweis, die Bewegung der Avatare zeigt es.
    const winnerEntry = sA > sB ? posA : posB;
    setJustSaved(winnerEntry ? t(sA > sB ? "{name} bleibt Verteidiger" : "{name} ist neuer Verteidiger", { name: entryName(winnerEntry) }) : t("Eingetragen"));
    setSA(0); setSB(0); setRackLog([]);
    await load();
    onReload && onReload();
    return true;
  };

  // Nutzer-Feedback: "damit gewaehrleistet ist, dass der Tisch so gut als
  // moeglich ausgenutzt wird, auch wenn der naechste Spieler gerade am WC
  // ist oder ein dringendes Telefonat fuehren muss" - schickt den
  // Herausforderer ohne Wertung ans Ende der Warteschlange (kein Rack,
  // keine Statistik-Aenderung, siehe winner_stays_skip_next()).

  // Nutzer-Feedback: "Ein 'Aussetzen' Button. Es kann jederzeit einer der
  // Spieler ausfallen. Diese Moeglichkeit sollte jeder haben." - erst als
  // einmalige Aktion gebaut, dann auf Nutzer-Feedback hin ("wie kann ich
  // den Aussetzen Button wieder ausschalten? Ich kann das kaffee-icon nur
  // aktivieren, nicht deaktivieren") zu einem echten Ein/Aus-Schalter
  // gemacht: pausierte Personen werden serverseitig automatisch
  // uebersprungen, sobald sie an der Reihe waeren (winner_stays_skip_paused
  // in der DB), bis sie sich selbst wieder aktiv melden.
  const togglePaused = async (entry) => {
    // Pause waehrend ein Ergebnis feststeht: das Spiel waere sonst mitten in der Rotation verloren - es wird deshalb
    // zuerst gespeichert. Das wird ausdruecklich gesagt, weil es auch ein Fehlklick gewesen sein kann.
    if (!entry.is_paused && entry.queue_position <= 1 && canReport && sA !== sB) {
      const winner = sA > sB ? posA : posB;
      const ok = await appConfirm(t("Es steht {a}:{b} – {name} hat gewonnen. Wenn du jetzt pausierst, wird dieses Ergebnis gespeichert. Fortfahren?",
        { a: sA, b: sB, name: entryName(winner) }));
      if (!ok) return;
      if (!(await reportGame())) return;
    }
    setBusy(true);
    const { error } = await supabase.rpc("winner_stays_set_paused", { p_session_id: sessionId, p_entry_id: entry.id, p_paused: !entry.is_paused });
    setBusy(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    toast(entry.is_paused ? t("Wieder dabei.") : t("Pausiert."));
    await load();
  };

  const addSingles = async (ids) => {
    if (!ids || ids.length === 0) return false;
    setBusy(true);
    const { error } = await supabase.rpc("winner_stays_add_entries", { p_session_id: sessionId, p_player_ids: ids });
    setBusy(false);
    if (error) { toast(t("Fehler: ") + error.message); return false; }
    toast(t("Teilnehmer hinzugefügt."));
    setShowAdd(false);
    await load();
    return true;
  };

  // Nutzer-Feedback: "hier sollte bereits ein Gast-User vorgeschlagen
  // werden, weil es den user nicht im System gibt" - fuer Personen ohne
  // App/Login, direkt aus der Spieler-Suche heraus (siehe onCreateGuest an
  // PlayerMultiPicker unten). Legt die Gast-Person an UND meldet sie im
  // selben Schritt an (winner_stays_add_guest) - onReload() zusaetzlich zu
  // load(), da dabei ein neuer players-Datensatz entsteht, der auch in der
  // globalen App.jsx-Spielerliste ankommen muss.
  const addGuest = async (name) => {
    setBusy(true);
    // Einen schon vorhandenen Gast gleichen Namens nimmt die Funktion wieder (2026-11-04b); NULL = nichts passiert (Name gehoert einem Mitglied, keine Berechtigung)
    const { data, error } = await supabase.rpc("winner_stays_add_guest", { p_session_id: sessionId, p_nickname: name });
    setBusy(false);
    if (error) { toast(t("Fehler: ") + error.message); return false; }
    if (!data) { toast(t("Gast konnte nicht hinzugefügt werden. Der Name gehört vielleicht einem Mitglied.")); return false; }
    toast(t("Gast hinzugefügt."));
    await load();
    onReload && onReload();
    return true;
  };

  // Doppel: ein Gast wird nur angelegt bzw. wiedergefunden (add_guest_player) und kommt als Teampartner in die Auswahl
  const addGuestForTeam = async (name) => {
    setBusy(true);
    const { data, error } = await supabase.rpc("add_guest_player", { p_nickname: name });
    setBusy(false);
    if (error) { toast(t("Fehler: ") + error.message); return null; }
    onReload && onReload();
    return data || null;
  };

  // ids = die zwei gewaehlten Personen aus QuickAddPlayers (team); true bei Erfolg, damit die Auswahl geleert wird.
  const addTeam = async (ids) => {
    if (!ids || ids.length !== 2) return false;
    setBusy(true);
    const { error } = await supabase.rpc("winner_stays_add_team", { p_session_id: sessionId, p_player1_id: ids[0], p_player2_id: ids[1] });
    setBusy(false);
    if (error) { toast(t("Fehler: ") + error.message); return false; }
    toast(t("Team hinzugefügt."));
    setShowAdd(false);
    await load();
    return true;
  };

  // Nutzer-Feedback: Warteschlange soll umsortierbar sein - Pfeil-Buttons
  // statt echtem Drag & Drop (robuster am Handy), nur innerhalb der
  // Warteschlange (nicht die beiden Tisch-Positionen), siehe
  // winner_stays_move_entry(). Fuer jeden Teilnehmer der Runde erlaubt, wie
  // Ueberspringen.
  const moveEntry = async (entryId, delta) => {
    setBusy(true);
    const { error } = await supabase.rpc("winner_stays_move_entry", { p_session_id: sessionId, p_entry_id: entryId, p_delta: delta });
    setBusy(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    await load();
  };

  // Anstoss-Regel (Wechselbreak/Winner-Break): Leitung kann sie umstellen, solange die Runde laeuft.
  const toggleBreakRule = async () => {
    const next = normalizeBreakRule(session.break_rule) === "winner" ? "alternate" : "winner";
    const { error } = await supabase.rpc("set_break_rule", { p_kind: "winner_stays", p_id: sessionId, p_rule: next });
    if (error) { toast(t("Fehler: ") + error.message); return; }
    await load();
  };

  const removeEntry = async (entryId) => {
    const ent = entries.find((x) => x.id === entryId);
    if (!(await appConfirm(t("{name} aus der Runde nehmen? Bisherige Spiele bleiben in der Wertung.", { name: ent ? entryName(ent) : "?" })))) return;
    setBusy(true);
    const { error } = await supabase.rpc("winner_stays_remove_entry", { p_session_id: sessionId, p_entry_id: entryId });
    if (error) { setBusy(false); toast(t("Fehler: ") + error.message); return; }
    // Wer jetzt am Tisch steht, aber pausiert hat, rutscht weiter (die Funktion von set_paused/report_game, hier nach dem Verlassen)
    await supabase.rpc("winner_stays_skip_paused", { p_session_id: sessionId });
    setBusy(false);
    await load();
  };

  const finishSession = async () => {
    if (!(await appConfirm(t("Das Turnier jetzt beenden? Für jede Zweier-Paarung wird jetzt ein gewertetes Match mit Protokoll gespeichert.")))) return;
    setBusy(true);
    const { error } = await rpcRetry("winner_stays_finish_session", { p_session_id: sessionId });
    setBusy(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    toast(t("Turnier beendet."));
    await load();
  };

  const deleteSession = async () => {
    if (!(await appConfirm(t("Dieses Turnier wirklich löschen?")))) return;
    setBusy(true);
    const { error } = await supabase.rpc("winner_stays_delete_session", { p_session_id: sessionId });
    setBusy(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    toast(t("Turnier gelöscht."));
    onBack();
  };

  const renderEntryAvatars = (e, size) => (
    <span className="ws-entry-avatars">
      <Ball nick={e.player1?.nickname} color={colorOf(e.player1?.nickname)} label={initials(e.player1?.nickname)} badge={badgeOf(e.player1?.nickname)} photo={photoOf(e.player1?.nickname)} size={size} />
      {e.player2_id && <Ball nick={e.player2?.nickname} color={colorOf(e.player2?.nickname)} label={initials(e.player2?.nickname)} badge={badgeOf(e.player2?.nickname)} photo={photoOf(e.player2?.nickname)} size={size} />}
    </span>
  );

  const myEntry = entries.find((e) => e.player1_id === me.id || e.player2_id === me.id);
  // Spielt die Leitung mit? (steht sie selbst in der Warteschlange) - Teil der allgemeinen Angaben, gleich wie bei den Turnieren
  const organizerEntry = entries.find((e) => e.player1_id === session.organizer_id || e.player2_id === session.organizer_id);
  const organizerPlays = !!organizerEntry;
  const toggleOrganizerPlays = async (on) => {
    setBusy(true);
    const { error } = on
      ? await supabase.rpc("winner_stays_join_self", { p_session_id: sessionId })
      : await supabase.rpc("winner_stays_remove_entry", { p_session_id: sessionId, p_entry_id: organizerEntry?.id });
    setBusy(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    await load();
  };
  const rankOf = (e) => ranked.findIndex((x) => x.id === e.id) + 1;

  // Siege / Niederlagen / Serie / Platz in EINER Zeile, ueberall gleich (Am
  // Tisch, Warteschlange, "Mein Stand") - der Stand jeder Person soll ohne
  // Blick in die Rangliste ablesbar sein.
  const statLine = (e, place, center) => (
    <span className={"ws-statline" + (center ? " center" : "")}>
      <span title={t("Platz {n}", { n: place })}>#{place}</span>
      <span className="win" title={t("Siege")}>{e.wins} {t("S")}</span>
      <span className="loss" title={t("Niederlagen")}>{e.losses} {t("N")}</span>
      {e.streak > 1 && <span className="streak" title={t("{n} in Folge", { n: e.streak })}><Emoji e="🔥" />{e.streak}</span>}
    </span>
  );

  // Pause: ein beschrifteter Zwei-Zustands-Schalter statt eines Kaffeetassen-
  // Symbols (Nutzer-Feedback 2026-10-10: nicht intuitiv, leicht zu uebersehen,
  // schwer erreichbar). Beide Zustaende stehen als Text da, der aktive ist
  // gefuellt: "Dabei" gruen, "Pause" gelb (--warn). compact = unter der Person
  // am Tisch, icon = nur Symbol in der Warteschlangen-Zeile (Pause/Play, nie
  // eine Tasse).
  // Das rote "pausiert" ist selbst der Schalter: ein Tipp darauf macht die Person wieder aktiv (Nutzer 2026-11-14: "intuitiv waere ein Klick auf den roten Pause-Knopf")
  const pausedPill = (e, size = 13) => (canTogglePaused(e)
    ? (
      <button type="button" className="ws-paused-pill clickable" disabled={busy} onClick={(ev) => { ev.stopPropagation(); togglePaused(e); }}
        title={t("Pausiert - antippen: wieder dabei")} aria-label={t("Pausiert - antippen: wieder dabei")}>
        <Pause size={size} /> {t("pausiert")}
      </button>
    )
    : <span className="ws-paused-pill static"><Pause size={size} /> {t("pausiert")}</span>);
  // Rein anzeigend (Rangliste): ein rotes Etikett wirkt wie ein Knopf ("klick mich") - deshalb dort gedaempft und nicht antippbar
  const pausedLabel = (size = 12) => <span className="ws-paused-pill static"><Pause size={size} /> {t("pausiert")}</span>;
  const pauseSwitch = (entry, { small, icon } = {}) => {
    const paused = !!entry.is_paused;
    // Pausiert: das rote "pausiert" IST der Schalter (ein einziger Knopf je Person, kein zweiter runder daneben); sonst der gruene Play-Knopf zum Pausieren
    if (paused) return pausedPill(entry);
    // Ein runder Knopf wie bei einem Musikplayer: gruen mit Play = dabei, rot mit Pause = pausiert. Antippen wechselt.
    const label = paused ? t("Pausiert - antippen: wieder dabei") : t("Dabei - antippen: Pause setzen");
    return (
      <button type="button" className={"ws-pp" + (paused ? " paused" : " playing") + (small ? " small" : "") + (icon ? " in-queue" : "")}
        disabled={busy} onClick={() => togglePaused(entry)} aria-pressed={!paused} aria-label={label} title={label}>
        {paused ? <Pause size={20} /> : <Play size={20} />}
      </button>
    );
  };

  // Wer stoesst das naechste Rack an (0 = Verteidiger, 1 = Herausforderer)? In der ERSTEN Partie der Runde ist das offen, bis jemand eine
  // Queue antippt. Danach ohne eigene Wahl: Winner-Break = der Verteidiger (= Sieger der letzten Partie) bzw. der Sieger des letzten Racks,
  // Wechselbreak = abwechselnd ab dem Herausforderer. Beim 14/1 gibt es das nicht.
  const breakRule = normalizeBreakRule(session.break_rule);
  const showBreak = breakApplies(session.discipline) && !!posA && !!posB && session.status === "running";
  const firstBreaker = pickedFirst ?? (lastGameNo === 0 ? null : breakRule === "winner" ? 0 : 1);
  const breakSide = showBreak ? nextBreaker(breakRule, firstBreaker, [sA, sB], rackLog) : null;
  const canSwapBreak = breakRule === "alternate" || sA + sB === 0;
  const pickBreaker = (side) => {
    const pick = { key: breakKey, first: (sA + sB) % 2 === 0 ? side : 1 - side };
    setBreakPick(pick);
    try { localStorage.setItem("wsBreak:" + sessionId, JSON.stringify(pick)); } catch { /* Privatmodus */ }
  };

  return (
    <div className="screen" ref={rootRef}>
      <div className="turnier-layout">
      <header className={"screen-head with-back" + (wide && session.status === "running" && !session.is_doubles ? " has-inline-qr" : "")}>
        <button className="back-btn" onClick={onBack} aria-label={t("Zurueck")}><ChevronLeft size={22} /></button>
        <h2>{session.name}</h2>
        {/* Name in EINER Zeile, die Knoepfe darunter nebeneinander und gleich gross (.head-actions). */}
        <TurnierToolbar>
          <KeepAwakeButton on={keepAwake} onChange={onSetKeepAwake} toast={toast} />
          {session.status !== "finished" && (
            <CalendarButton variant="tool" uid={"ws-" + session.id} title={session.name} start={session.planned_at} locationId={session.location_id} locationText={session.location_text}
              description={t(session.discipline) + " · Winner Stays"} toast={toast} />
          )}
          {!wide && session.status === "running" && !session.is_doubles && <ToolBtn icon={QrCode} label={t("Einladungslink / QR-Code")} active={showQr} onClick={() => setShowQr((s) => !s)} />}
          {isOrganizer && session.status === "running" && <ToolBtn icon={Pencil} label={t("Allgemeine Angaben bearbeiten")} active={showInfo} onClick={() => setShowInfo((s) => !s)} />}
          {isOrganizer && session.status === "running" && <ToolBtn icon={UserPlus} label={t("Spieler hinzufügen")} active={showAdd} onClick={() => setShowAdd((s) => !s)} />}
          {canFinish && <EndTournamentButton disabled={busy} onClick={finishSession} />}
          {session.status === "finished" && <ToolBtn icon={FileText} label={t("Kompletter Turnierbericht")} onClick={() => document.getElementById("ws-protocol")?.scrollIntoView({ behavior: "smooth", block: "start" })} />}
          {isOrganizer && canDelete && <ToolBtn icon={Trash2} label={t("Turnier löschen")} disabled={busy} onClick={deleteSession} />}
        </TurnierToolbar>
        {/* Turnierinfos direkt unter dem Namen (order 4), die Knoepfe folgen darunter */}
        <div className="head-info">
      <p className="hint">
        <FormatInfoIcon format="winner_stays" /> · <span className="info-ico" title={t(session.is_doubles ? "Doppel" : "Einzel")} role="img" aria-label={t(session.is_doubles ? "Doppel" : "Einzel")}><ModeGlyph mode={session.is_doubles ? "double" : "single"} size={22} /></span> · <DiscBall disc={session.discipline} size={15} />
        {session.table_number != null && ` · ${t("Tisch")} ${session.table_number}`}
        {" · "}<StatusIcon status={session.status === "finished" ? "finished" : "running"} />
        <PlannedPill iso={session.planned_at} />
        {breakApplies(session.discipline) && (
          <> · <BreakPill rule={session.break_rule} onClick={isOrganizer && session.status !== "finished" ? toggleBreakRule : undefined} /></>
        )}
      </p>
      <div className="turnier-organizer-line">
        <OrganizerBadge ball={<Ball nick={session.organizer?.nickname} color={colorOf(session.organizer?.nickname)} label={initials(session.organizer?.nickname)} badge={badgeOf(session.organizer?.nickname)} photo={photoOf(session.organizer?.nickname)} size={30} />} name={session.organizer?.nickname} plays={organizerPlays} />
        <PlaceLink locationId={session.location_id} text={session.location_text} />
      </div>
        </div>
        {wide && session.status === "running" && !session.is_doubles && <TurnierQrInline tour={session} toast={toast} kind="ws" />}
      </header>

      {isOrganizer && session.status === "running" && (
        <ToolPanel open={showInfo}>
          <TurnierInfoEditor kind="ws" tour={session} name={session.name} me={me}
            canChangeDiscipline={(games || []).length === 0}
            plays={organizerPlays} canTogglePlays={me.id === session.organizer_id && !session.is_doubles}
            playsHint={t("Reiht dich selbst in die Warteschlange ein oder nimmt dich heraus (nicht, solange du am Tisch stehst).")}
            onTogglePlays={toggleOrganizerPlays} onChanged={load} toast={toast} />
        </ToolPanel>
      )}

      {!wide && session.status === "running" && !session.is_doubles && (
        <ToolPanel open={showQr}><TurnierQrPanel tour={session} toast={toast} kind="ws" /></ToolPanel>
      )}

      {isOrganizer && session.status === "running" && (
        <ToolPanel open={showAdd}>
          <QuickAddPlayers players={players} matches={matches} me={me} exclude={existingPlayerIds}
            colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} busy={busy}
            team={session.is_doubles} onAdd={session.is_doubles ? addTeam : addSingles} onAddGuest={session.is_doubles ? addGuestForTeam : addGuest} />
        </ToolPanel>
      )}

      {offline && (
        <p className="ws-offline" role="status"><WifiOff size={15} /> {t("Verbindung unterbrochen – Stand wird neu geladen.")}</p>
      )}

      {myEntry && session.status === "running" && (
        <section className="stat-block ws-me" aria-label={t("Mein Stand")}>
          <div className="ws-me-top">
            {renderEntryAvatars(myEntry, 40)}
            <div className="ws-me-info">
              <b className="ws-me-state">
                {myEntry.is_paused ? t("Du pausierst – du wirst übersprungen.")
                  : myEntry.queue_position <= 1 ? t("Du spielst gerade")
                  : myEntry.queue_position === 2 ? t("Du bist als Nächste/r dran")
                  : t("Warteschlange: Platz {n}", { n: myEntry.queue_position - 1 })}
              </b>
              {statLine(myEntry, rankOf(myEntry))}
            </div>
          </div>
        </section>
      )}

      {finished ? null : (!posA || !posB) ? (
        <section className="stat-block">
          <p className="hint" style={{ margin: 0 }}>{t("Noch nicht genug Teilnehmer - mindestens zwei nötig, um zu spielen.")}</p>
        </section>
      ) : (
        <>
          {/* Eingabe wie in jedem anderen Modus: dieselben Karten (.score-row/
              .score-col), dieselbe Zahl und dieselben runden -/+ Knoepfe wie bei
              "Neues Match" (MatchScreen, Schritt 2). Nutzer-Feedback 2026-10-10:
              die erste Fassung mit extragrossen Tippflaechen war "zu gross" -
              die Matcheingabe soll in jedem Modus gleich aussehen. */}
          {/* Scoreboard B1 (Nutzer-Wahl 2026-11-01, aeltere Vorgaben fuer diese Eingabe gelten nicht mehr): Person und Spielstand
              sind das Erste, was man sieht; Zaehler und Haken sind logisch angeordnet, aber leise. Hochformat: zwei Personen oben,
              die Zahlen gross in der Mitte, darunter die Zaehler und der Haken als breite Leiste. Querformat/PC: drei Spalten. */}
          <ScoreBoard hasBreak={showBreak} counters={canReport} tapScore={session.discipline !== "14/1 Endlos"}
            sides={[[posA, "A", "a", sA, t("Verteidigt")], [posB, "B", "b", sB, t("Herausforderer")]].map(([e, slot, k, val, role], sideIdx) => ({
              id: e.id, score: val, paused: e.is_paused, label: entryName(e), onBump: (d) => bumpScore(k, d),
              person: (boardAvatar) => (
                <>
                  {/* Der Ring um den Avatar IST die Pause-Anzeige: gruen = dabei, rot = pausiert. Antippen wechselt (mit Rueckfrage,
                      wenn gerade ein Ergebnis feststeht, siehe togglePaused). */}
                  {canTogglePaused(e) ? (
                    <button type="button" className={"ws-b-av ring " + (e.is_paused ? "off" : "on")} disabled={busy} onClick={() => togglePaused(e)}
                      aria-pressed={!e.is_paused} aria-label={e.is_paused ? t("Pausiert - antippen: wieder dabei") : t("Dabei - antippen: Pause setzen")}
                      title={e.is_paused ? t("Pausiert - antippen: wieder dabei") : t("Dabei - antippen: Pause setzen")}>
                      <span className="sc-avatars" data-eid={e.id} data-slot={slot}>{renderEntryAvatars(e, boardAvatar)}</span>
                    </button>
                  ) : (
                    <span className={"ws-b-av ring " + (e.is_paused ? "off" : "on")}>
                      <span className="sc-avatars" data-eid={e.id} data-slot={slot}>{renderEntryAvatars(e, boardAvatar)}</span>
                    </span>
                  )}
                  <span className="ws-b-text">
                    <span className="ws-role">{role}</span>
                    <span className="score-name">{softName(entryName(e))}</span>
                    {/* Statistik leise: Siege, Niederlagen, Serie - da, aber ohne Aufmerksamkeit zu ziehen. */}
                    <span className="ws-quiet">
                      <span>{e.wins} {t("S")}</span><span>{e.losses} {t("N")}</span>
                      {e.streak > 1 && <span><Emoji e="🔥" /> {e.streak}</span>}
                    </span>
                    {e.is_paused && pausedPill(e)}
                  </span>
                </>
              ),
              /* Anstoss: Queue trifft Kugel, senkrecht in einer eigenen Randspalte der Tafel - von den Personen bis zu den Zaehlern. Die
                 Spalte bleibt auch ungenutzt (Etikett unsichtbar) stehen, damit beim Wechsel nichts springt. */
              breakMark: breakSide == null && canReport ? (
                <button type="button" className={"ws-break-mark pick m" + k} title={t("{name} stößt an", { name: entryName(e) })}
                  aria-label={t("{name} stößt an", { name: entryName(e) })} onClick={() => pickBreaker(sideIdx)}><BreakCueIcon /></button>
              ) : breakSide === sideIdx && canReport && canSwapBreak ? (
                <button type="button" className={"ws-break-mark swap m" + k} title={t("{name} stößt an – antippen zum Wechseln", { name: entryName(e) })}
                  aria-label={t("{name} stößt an – antippen zum Wechseln", { name: entryName(e) })} onClick={() => pickBreaker(1 - sideIdx)}><BreakCueIcon /></button>
              ) : breakSide == null ? (
                <span className={"ws-break-mark grey m" + k} aria-hidden="true"><BreakCueIcon /></span>
              ) : (
                <span className={"ws-break-mark m" + k + (breakSide === sideIdx ? "" : " off")} aria-hidden={breakSide !== sideIdx}
                  title={t("Diese Person stößt das nächste Rack an")} role="img" aria-label={t("Diese Person stößt das nächste Rack an")}>
                  {breakSide === sideIdx && <BreakCueIcon />}
                </span>
              ),
            }))}
            note={justSaved
              ? <span className="saved-hint"><Check size={15} /> {justSaved}</span>
              : (canReport && sA === sB && sA + sB > 0 ? <span className="ws-b-tie">{t("Unentschieden gibt's beim Billard nicht ;-)")}</span> : null)}
            action={{ onClick: reportGame, busy }}
            /* Bei 0:0 steht statt des Hakens die Fahne - nur fuer den, der das Turnier beenden darf; alle anderen sehen den gesperrten Haken. */
            emptyAction={canFinish ? { onClick: finishSession, label: t("Turnier beenden"), disabled: busy } : null} />
        </>
      )}

      {/* Live-Stand und Warteschlange nebeneinander im Goldenen Schnitt (1,618 : 1), am Handy untereinander - beide in voller Breite. */}
      <div className="ws-lower">
      {!finished && waiting.length > 0 && (
        <section className="stat-block ws-queue-card">
          <div className="stat-block-head"><h3><Repeat size={17} /> {t("Warteschlange")}</h3></div>
          <div className="ws-queue">
            {waiting.map((e, i) => (
              <div key={e.id} className={"ws-queue-row" + (e.is_paused ? " is-paused" : "") + (e.id === myEntry?.id ? " is-me" : "")}>
                <span className="ws-queue-no">{i + 1}.</span>
                <span className="ws-queue-av" data-eid={e.id} data-slot={"Q" + i}>{renderEntryAvatars(e, 34)}</span>
                <span className="ws-queue-main">
                  <span className="ws-queue-name">{entryName(e)}</span>
                  {statLine(e, rankOf(e))}
                </span>
                <span className="ws-queue-actions">
                  {canManageQueue && (
                    <span className="ws-queue-move">
                      <button type="button" className="ws-act" disabled={busy || i === 0} onClick={() => moveEntry(e.id, -1)} aria-label={t("Nach vorne")} title={t("Nach vorne")}>
                        <ChevronUp size={20} />
                      </button>
                      <button type="button" className="ws-act" disabled={busy || i === waiting.length - 1} onClick={() => moveEntry(e.id, 1)} aria-label={t("Nach hinten")} title={t("Nach hinten")}>
                        <ChevronDown size={20} />
                      </button>
                    </span>
                  )}
                  {canTogglePaused(e) ? pauseSwitch(e, { icon: true }) : (e.is_paused && pausedLabel(13))}
                  {canRemove(e) && (
                    <button type="button" className="ws-act" disabled={busy} onClick={() => removeEntry(e.id)} aria-label={t("Entfernen")} title={t("Entfernen")}>
                      <X size={20} />
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="stat-block ws-rank-card">
        <div className="stat-block-head"><h3><Crown size={17} /> {finished ? t("Ergebnis") : t("Live-Rangliste")}</h3></div>
        {!finished && session.status === "running" && entries.length === 2 && (
          <p className="hint ws-two-hint">{t("Nur noch zwei Teilnehmer: Die Runde läuft weiter, bis jemand dazukommt oder sie beendet wird.")}</p>
        )}
        {ranked.length === 0 ? (
          <p className="hint">{t("Noch keine Teilnehmer.")}</p>
        ) : (
          <div className="ws-rank-table">
            <div className="ws-rank-row ws-rank-head">
              <span className="ws-rank-pos"></span>
              <span className="ws-rank-name"></span>
              <span className="ws-rank-num" title={t("Siege")}>{t("S")}</span>
              <span className="ws-rank-num" title={t("Niederlagen")}>{t("N")}</span>
              <span className="ws-rank-streak"></span>
            </div>
            {rankedAll.map((e, i) => {
              const alt = i % 2 === 1 ? " ws-row-alt" : "";
              const gone = e.session_id !== sessionId;
              return (
                <div key={e.id} className={"ws-rank-row" + (gone ? " is-left" : "")}>
                  <span className={"ws-rank-pos" + alt}>{i + 1}.</span>
                  <span className={"ws-rank-name" + alt}>
                    {renderEntryAvatars(e, 28)}
                    <span className="stat-name">
                      {entryName(e)}
                      {!finished && !gone && e.queue_position <= 1 && <span className="ws-live-tag"><Emoji e="🎱" /> {t("Am Tisch")}</span>}
                      {gone && <span className="ws-paused-pill"><LogOut size={12} /> {t("hat die Runde verlassen")}</span>}
                      {!finished && !gone && e.is_paused && pausedLabel(12)}
                    </span>
                  </span>
                  <span className={"ws-rank-num" + alt}>{e.wins}</span>
                  <span className={"ws-rank-num" + alt}>{e.losses}</span>
                  <span className={"ws-rank-streak" + alt} title={e.streak > 1 ? t("{n} in Folge", { n: e.streak }) : undefined}>
                    {e.streak > 1 ? <><Emoji e="🔥" />{e.streak}</> : ""}
                    {!gone && e.queue_position <= 1 && canRemove(e) && (
                      <button type="button" className="ws-act ws-rank-remove" disabled={busy} onClick={() => removeEntry(e.id)} aria-label={t("Entfernen")} title={t("Entfernen")}>
                        <X size={16} />
                      </button>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
      </div>

      {(games.length > 0 || finished) && (
        <section className="stat-block ws-protocol" id="ws-protocol">
          <div className="stat-block-head">
            <h3>{finished ? <ScrollText size={17} /> : <Repeat size={17} />} {finished ? t("Protokoll") : t("Verlauf")}</h3>
            {finished && (
              <button type="button" className="btn ghost" onClick={downloadPdf} disabled={pdfBusy}>
                {pdfBusy ? <Loader2 size={15} className="spin" /> : <FileDown size={15} />} {t("Als PDF herunterladen")}
              </button>
            )}
          </div>
          {finished && games.length === 0 && <p className="hint">{t("Es wurde kein Spiel gespielt.")}</p>}
          {(finished ? [...games].sort((x, y) => x.game_no - y.game_no) : games).map((g) => {
            const ea = entryById(g.entry_a_id), eb = entryById(g.entry_b_id);
            const wonA = g.winner_entry_id === g.entry_a_id;
            return (
              <div key={g.id} className="stat-row turnier-standings-row">
                <span className="medal">{g.game_no}.</span>
                <span className="stat-name">
                  <b style={wonA ? { color: "var(--win)" } : undefined}>{ea ? entryName(ea) : "?"}</b>
                  {" "}{g.score_a}:{g.score_b}{" "}
                  <b style={!wonA ? { color: "var(--win)" } : undefined}>{eb ? entryName(eb) : "?"}</b>
                  {finished && g.played_at && <span className="rank-meta"> · {fmtDateTime(g.played_at)}</span>}
                </span>
              </div>
            );
          })}
        </section>
      )}

      </div>
      <ImprintFooter />
    </div>
  );
}
