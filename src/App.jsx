import { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense } from "react";
import { loadLocations } from "./lib/locationStore";
import { saveLocalCardLayout, clearLocalCardLayout } from "./lib/cardLayout";
import TutorialOverlay from "./components/TutorialOverlay";
import { initialRun, markSeen } from "./lib/tutorial/tutorialState";
import { TUTORIAL_STEPS } from "./lib/tutorial/steps";
import { pendingReleaseItems, markReleaseSeen } from "./lib/releaseNotes";
import { Radio, RefreshCw, FileText, Menu, ChevronRight } from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { supabase } from "./supabase";
import "./App.css";

import { t, setLangGlobal, getLang } from "./lib/i18n";
import { getVs, clearVs, clearRef, getClubCode, clearClubCode, getClaimCode, clearClaimCode, getTurnierInvite, clearTurnierInvite, getGuestSession, setGuestSession, clearGuestSession, getWsInvite, clearWsInvite } from "./lib/session";
import { setClubData, setClubLoader, reloadClubs, useClubData, roleIn } from "./lib/clubStore";
import { loadBonusLedger } from "./lib/activityBonus";
import ClubMembersHost from "./components/widgets/ClubMembersHost";
import { loadSnapshots } from "./lib/snapshotCache";
import { loadMatches, attachMatchPlayers } from "./lib/matchCache";
import { loadBadgeCatalog } from "./lib/catalogCache";
import { fetchAll } from "./lib/fetchAll";
import { loadMatchDraft, clearMatchDraft, describeDraft, parkMatchDraft } from "./lib/matchDraft";
import { hashColor, initials, isDoubles, mSide, fmtDate, withRatingDecimals } from "./lib/format";
import { getPendingReport, sendPendingReport, isNetworkError } from "./lib/offlineReport";
import { DEFAULT_DISCIPLINES, BADGE_INFO, HIDDEN_BADGE_KEYS, badgeInfo, APP_VERSION, HEYBALL, ONE_POCKET } from "./lib/constants";
import Emoji from "./components/Emoji";
import "./lib/disciplineBadgesI18n";
import { applyTheme } from "./lib/themes";
import { isSeasonActive, seasonBadgeKey, registerSeasonBadges, seasonToOffer, markSeasonOffered, seasonCustomFor } from "./lib/seasonSkins";
import { getSeasonFx, getSeasonTilt, tiltNeedsPermission, requestTiltPermission } from "./lib/seasonFx";
import SeasonFx from "./components/SeasonFx";
import { useWakeLock, getKeepAwake, storeKeepAwake } from "./lib/wakeLock";
import { getHideTabbar, storeHideTabbar } from "./lib/uiPrefs";
import { useHideTabbar } from "./lib/useHideTabbar";
import { usePullToRefresh } from "./lib/usePullToRefresh";
import { usePageTransition } from "./lib/usePageTransition";
import { useStuckHeads } from "./lib/useStuckHeads";
import { useSwipeNav } from "./lib/useSwipeNav";
import { BOOK_CHAPTERS, NUMBER_PAGES } from "./lib/subpageCatalog";
import ConfirmRoundButtons from "./components/widgets/ConfirmRoundButtons";
import { getPendingPopup, storePendingPopup } from "./lib/uiPrefs";
import { useLocations } from "./lib/locationStore";
import { getPlanRemind, isPlanDue, isPlanSeen, markPlanSeen } from "./lib/planRemind";
import { getNotifyMode, storeNotifyMode, enablePush, disablePush, syncPush, safeNav, readUrlNav, POPUP_KINDS } from "./lib/notifications";

import LoginScreen from "./components/LoginScreen";
import SplashScreen from "./components/SplashScreen";
import useShowcase from "./lib/useShowcase";
import TurnierInviteScreen from "./components/TurnierInviteScreen";
import GuestTournamentScreen from "./components/GuestTournamentScreen";
import GuestWsScreen from "./components/GuestWsScreen";
import ForcePasswordScreen from "./components/ForcePasswordScreen";
import NicknameScreen from "./components/NicknameScreen";
import LiveScreen from "./components/LiveScreen";
import { RULES_TOTAL } from "./lib/rulesTotal";
import MatchScreen from "./components/MatchScreen";
import StatistikScreen from "./components/StatistikScreen";
import ProfilScreen from "./components/ProfilScreen";
import AdminScreen from "./components/AdminScreen";
import InviteScreen from "./components/InviteScreen";
import MatchProtokollScreen from "./components/MatchProtokollScreen";
import TurniereScreen from "./components/TurniereScreen";
import TurnierRasterScreen from "./components/TurnierRasterScreen";
import WinnerStaysScreen from "./components/WinnerStaysScreen";
import Ball from "./components/Ball";
import AppDrawer from "./components/AppDrawer";
import ClubsScreen from "./components/ClubsScreen";
import IdentityScreen from "./components/IdentityScreen";
import AchievementsScreen from "./components/AchievementsScreen";
import NumbersScreen from "./components/NumbersScreen";
import RecordsScreen from "./components/RecordsScreen";
import NewsScreen from "./components/NewsScreen";
import { newsMatches, readNewsSeen } from "./lib/news";
import SettingsScreen from "./components/SettingsScreen";
import RulesScreen from "./components/RulesScreen";
import FeedbackScreen from "./components/FeedbackScreen";
import { feedbackLabel } from "./lib/feedbackCategories";
import TutorialScreen, { TUTORIAL_PAGES } from "./components/TutorialScreen";
// Quiz laedt den Regelkatalog - erst beim Oeffnen nachladen
const QuizScreen = lazy(() => import("./components/QuizScreen"));
const ShowcaseScreen = lazy(() => import("./components/ShowcaseScreen"));
import AvatarSheet from "./components/AvatarSheet";
import { applyFontScale, applyListPrefs, hasListModeChoice, clearListPrefs, storeListMode } from "./lib/uiPrefs";
import ListChoiceDialog from "./components/ListChoiceDialog";
import BottomBar from "./components/BottomBar";
import { loadMenuPrefs, storeMenuPrefs, sanitizeMenuPrefs, MAX_PINNED, START_TABS, hiddenInLayout, barOrder } from "./lib/menuPrefs";
import { FEATURES, FEATURE_TABS, TAB_OF, labelOf, isAvailable } from "./lib/features";
import { isNewLayout } from "./lib/uiLayout";
import SegmentBar from "./components/widgets/SegmentBar";

// Altes/neues Layout (lib/uiLayout.js): gelesen einmal pro Seitenaufruf, ein Wechsel laedt die App neu.
const NEW_LAYOUT = isNewLayout();
import ConfirmHost from "./components/ConfirmHost";
import { rpcRetry } from "./lib/rpcRetry";
import { EmojiText } from "./components/Emoji";

// Tabs mit unbestaetigter Live-Eingabe (Punktestand, Ballprotokoll), die nur
// im Speicher liegt und bei einem Reload verloren waere. Wird ein Update
// erkannt, WAEHREND die App im Hintergrund ist (siehe "Update anwenden"
// unten), darf hier nicht automatisch reloadet werden - anders als beim
// Reload-am-Bildschirmwechsel-Weg gibt es hier keinen "Uebergang", der den
// Reload unsichtbar macht, und nichts speichert den Stand zwischen.
// WICHTIG: Bei jedem neuen Live-Eingabe-Screen (eigener Punktestand/Protokoll
// im Speicher) hier ergaenzen - siehe CLAUDE.md, Abschnitt "PWA/Service
// Worker".
const LIVE_ENTRY_TABS = ["match", "winnerstays"];

// Die 4 Hauptmenuepunkte der unteren Tab-Leiste - ein Wechsel HIERHIN ist einer
// der expliziten Momente, in denen ein bereitliegendes Update angewendet wird
// (siehe "Update anwenden" unten). Bewusst NICHT jeder beliebige Bildschirm-
// wechsel (z.B. nicht turnierdetail/winnerstays/protokoll) - das war zu
// unvorhersehbar/schwer nachvollziehbar; diese 4 Ziele sind es, die der
// Nutzer bewusst als "Hauptmenue" anklickt.
const MAIN_TABS = ["stats", "turnier", "live", "profil"];

// sessionStorage-Key, unter dem der Navigationszustand kurz vor einem
// update-bedingten Reload zwischengespeichert wird, damit die App danach
// wieder auf demselben Screen (inkl. Turnier-/Winner-Stays-ID etc.) landet,
// statt auf die Startseite zurueckzufallen.
const RESUME_NAV_KEY = "pendingUpdateNav";

// Sichert den Navigationszustand und stoesst dann die Aktivierung des
// wartenden Service Workers an - NICHT selbst window.location.reload()
// aufrufen: der neue Worker ist bis hierher nur "waiting", noch nicht aktiv,
// ein Reload jetzt wuerde einfach die alte Version neu laden. updateSW(true)
// schickt die Skip-Waiting-Nachricht; vite-plugin-pwa's eigener
// "controlling"-Listener (siehe registerSW in virtual:pwa-register) macht
// danach selbststaendig den Reload, sobald der neue Worker uebernommen hat.
//
// WICHTIG: erst supabase.auth.getSession() abwarten, bevor irgendetwas den
// Reload anstoesst. Supabase rotiert den Refresh-Token bei jeder Erneuerung
// (der alte wird serverseitig sofort ungueltig) - laeuft gerade eine
// Erneuerung (Timer oder ein anderer Tab/Aufruf) und die Seite wird
// GENAU DANN abgerissen, bevor der neue Token in localStorage geschrieben
// ist, bleibt dort der bereits ungueltige alte Token stehen. Der naechste
// Erneuerungsversuch schlaegt dann mit "Refresh Token Not Found" fehl und
// Supabase meldet den Nutzer ab - genau das Verhalten, das als "Update
// wirft mich aus der App" beobachtet wurde (bestaetigt in den Auth-Logs:
// mehrere refresh_token_not_found-Fehler waehrend intensiven Testens mit
// vielen Reloads kurz hintereinander). getSession() nutzt supabase-js'
// eigene interne Sperre und wartet daher auf eine bereits laufende
// Erneuerung, statt eine neue anzustossen - kein zusaetzlicher Netzwerk-
// Request im Normalfall. Mit einem Timeout abgesichert: haengt getSession()
// aus irgendeinem Grund (z.B. eine haengende interne Sperre), darf das
// NIE das Anwenden des Updates dauerhaft blockieren - lieber nach kurzer
// Zeit trotzdem weitermachen als gar nicht mehr updaten.
//
// immediate (nur Trigger E, App geht in den Hintergrund): OHNE dieses Warten.
// iOS friert eine Home-Bildschirm-App beim Verlassen praktisch sofort ein -
// die bis zu 2 s Wartezeit fuehrten dazu, dass die Skip-Waiting-Nachricht
// nie rausging und das Update dort nie angewendet wurde. Der eigentliche
// Reload kommt ohnehin erst, wenn der neue Worker uebernimmt (beim
// Zurueckholen), das Token-Risiko oben ist in diesem Moment also klein.
//
// Rueckfall-Reload: Auf iOS (Home-Bildschirm-Modus) kommt das
// "controlling"-Event, an dem vite-plugin-pwa den Reload aufhaengt, nicht
// zuverlaessig an - dann ist der neue Worker aktiv, die Seite laeuft aber
// mit der alten Version weiter, und einen zweiten Versuch gibt es nicht
// (es wartet ja kein Worker mehr). Darum nach 4 s selbst neu laden - aber
// NUR, wenn tatsaechlich ein anderer Worker aktiv geworden ist. Ohne diese
// Bedingung gaebe es eine Reload-Schleife, falls die Aktivierung
// fehlschlaegt: Trigger D feuert nach jedem Seitenaufruf erneut.
async function persistNavAndUpdate(navState, updateSW, { immediate = false } = {}) {
  if (!immediate) {
    try {
      await Promise.race([
        supabase.auth.getSession(),
        new Promise((resolve) => setTimeout(resolve, 2000)),
      ]);
    } catch { /* ignore */ }
  }
  if (navState) { try { sessionStorage.setItem(RESUME_NAV_KEY, JSON.stringify(navState)); } catch { /* ignore */ } }
  let reg = null;
  try { reg = await navigator.serviceWorker?.getRegistration(); } catch { /* ignore */ }
  const activeBefore = reg?.active || null;
  await updateSW(true);
  // Nie mitten in einer Live-Eingabe: Wurde der Timer im Hintergrund
  // eingefroren (iOS) und ist inzwischen ein LIVE_ENTRY_TABS-Screen offen
  // (erkennbar an der Klasse live-entry auf <html>, siehe unten), wartet der
  // Reload, bis er wieder verlassen ist.
  const reloadWhenSafe = () => {
    if (document.documentElement.classList.contains("live-entry")) { setTimeout(reloadWhenSafe, 2000); return; }
    window.location.reload();
  };
  setTimeout(() => {
    if (reg?.active && reg.active !== activeBefore) reloadWhenSafe();
  }, 4000);
}

export default function App() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  // Turnier-Einladung ohne Konto: Wahl "Anmelden / Gast" (TurnierInviteScreen); turnierLogin = hat "Anmelden" gewaehlt
  const [turnierInvite, setTurnierInvite] = useState(() => getTurnierInvite());
  const [turnierLogin, setTurnierLogin] = useState(false);
  // Startbild (452.6): einmal je App-Start; ein Neuladen (Update, Ziehen zum Aktualisieren) zeigt es nicht erneut
  // angemeldet hoechstens einmal am Tag (452.11), ohne Konto einmal je Sitzung
  const [splash, setSplash] = useState(() => {
    try { return !sessionStorage.getItem("splashSeen") && localStorage.getItem("splashDay") !== new Date().toDateString(); } catch { return true; }
  });
  const closeSplash = () => {
    setSplash(false);
    try { sessionStorage.setItem("splashSeen", "1"); if (session) localStorage.setItem("splashDay", new Date().toDateString()); } catch { /* ignore */ }
  };
  const showcase = useShowcase();   // Schnupperbereich ohne Konto (Regelkunde + Quiz)
  const [wsInvite, setWsInvite] = useState(() => getWsInvite());   // Winner-Stays-Einladung ohne Konto
  const [guestSess, setGuestSess] = useState(() => getGuestSession());   // Gast ohne Konto: Token fuer sein Turnier-Dashboard
  const turnierJoinBusy = useRef(false);
  const [player, setPlayer] = useState(null);
  const [loadErr, setLoadErr] = useState(false);
  const [playerChecked, setPlayerChecked] = useState(false);
  const [players, setPlayers] = useState([]);
  const [rangliste, setRangliste] = useState([]);
  const [matches, setMatches] = useState([]);
  const [unconfirmed, setUnconfirmed] = useState([]);
  const [confirmations, setConfirmations] = useState([]);
  const [pings, setPings] = useState([]);
  const [plannings, setPlannings] = useState([]);
  const [challenges, setChallenges] = useState([]);
  const [badgesByPlayer, setBadgesByPlayer] = useState({}); // playerId -> Set(badge_key)
  const [catalog, setCatalog] = useState([]);               // badge_catalog Zeilen
  const [snapshots, setSnapshots] = useState([]);           // rating_snapshots (Verlauf)
  // Zaehlerstand fuer Erfolgs-Kategorien, die nicht aus matches/players/challenges
  // ableitbar sind (Ghost-Spiele, Turnierplatzierungen - beide server-only,
  // siehe my_achievement_counters()) - fuer die Fortschrittsanzeige im Profil.
  const [achievementCounters, setAchievementCounters] = useState(null);
  // Von einem update-bedingten Reload zwischengespeicherter Navigationszustand
  // (siehe persistNavAndUpdate). Nur LESEN, kein sessionStorage.removeItem
  // hier drin - useState-Initializer laufen unter React.StrictMode im Dev-
  // Modus zweimal (Zweck: unreine Initializer aufdecken), und ein Loesch-
  // Seiteneffekt hier wuerde beim zweiten Aufruf bereits "null" lesen und so
  // den wiederhergestellten Zustand verwerfen. Das eigentliche Loeschen
  // passiert separat im Effekt direkt darunter (idempotent, daher unkritisch
  // bei ebenfalls doppeltem Aufruf).
  // Auch ein ganz normales Neuladen (Herunterziehen, F5) bleibt auf derselben
  // Seite: window.history.state ueberlebt den Reload, ein echter Neustart der
  // App beginnt ohne und landet auf der Startseite. Ausgenommen die Match-
  // Eingabe: dort uebernimmt die Rueckfrage "Unfertiges Match" (matchDraft.js).
  const [resumedNav] = useState(() => {
    try {
      const raw = sessionStorage.getItem(RESUME_NAV_KEY);
      if (raw) return JSON.parse(raw);
      const s = window.history.state;
      return s?.tab && s.tab !== "match" ? s : null;
    } catch { return null; }
  });
  useEffect(() => {
    try { sessionStorage.removeItem(RESUME_NAV_KEY); } catch { /* ignore */ }
  }, []);
  const [tab, setTab] = useState(resumedNav?.tab ?? "stats");
  const [profileName, setProfileName] = useState(resumedNav?.profileName ?? null);
  const [protokollMatch, setProtokollMatch] = useState(resumedNav?.protokollMatch ?? null);
  const [protokollBackTab, setProtokollBackTab] = useState(resumedNav?.protokollBackTab ?? "stats");
  const [tournamentId, setTournamentId] = useState(resumedNav?.tournamentId ?? null);
  const [winnerStaysId, setWinnerStaysId] = useState(resumedNav?.winnerStaysId ?? null);
  // Unterseite der Einstellungen (lib/settingsCatalog.js) und - aus der Suche - der zu markierende Punkt
  const [settingsSection, setSettingsSection] = useState(resumedNav?.settingsSection ?? null);
  const [settingsFind, setSettingsFind] = useState(null);
  // Offene Unterseite der Listen-Menues Regelkunde, Meine Erfolge, Meine Zahlen (452.36, widgets/SubList.jsx)
  const [subPage, setSubPage] = useState(resumedNav?.sub ?? null);
  const [toastMsg, setToastMsg] = useState(null);
  // Zaehlt jeden abgeschlossenen loadData()-Durchlauf (0 = noch keiner) -
  // im Gegensatz zu initialLoadDone (bleibt nach dem ersten Mal dauerhaft
  // true) aendert sich das bei JEDEM Durchlauf, damit Trigger C (Update nach
  // Speichern) unten bei jedem erneuten Laden feuern kann.
  const [loadGen, setLoadGen] = useState(0);
  // Wird einmalig true, sobald der allererste loadData()-Durchlauf steht -
  // haelt den Tab-Inhalt bis dahin auf einem einheitlichen "Lade ..." statt
  // Screens mit noch leeren Arrays (z.B. Rangliste) kurz aufblitzen zu lassen.
  const [initialLoadDone, setInitialLoadDone] = useState(false);
  const [celebrate, setCelebrate] = useState(null);  // neue Erfolge fürs Popup
  const [tourneyReady, setTourneyReady] = useState(null); // bereite Turnierpaarung fürs Popup
  const [tourneyReadyList, setTourneyReadyList] = useState([]); // ALLE bereiten Turnierpaarungen fuer mich - speist den Turniere-Badge (siehe checkTourneyReady unten)
  const [wsReady, setWsReady] = useState(null); // wie tourneyReady, nur fuer Winner Stays (siehe checkWinnerStaysReady unten)
  const [wsReadyList, setWsReadyList] = useState([]); // wie tourneyReadyList, nur fuer Winner Stays
  const [lang, setLang] = useState(getLang());
  const changeLang = useCallback((l) => { setLangGlobal(l); setLang(l); }, []);
  const [vsOpp, setVsOpp] = useState(resumedNav?.vsOpp ?? null);
  const [matchTournamentCtx, setMatchTournamentCtx] = useState(resumedNav?.matchTournamentCtx ?? null); // Turnier-Kontext fuers Melden ueber MatchScreen (siehe TurnierRasterScreen)
  // Fuer Startseite "Zuletzt geoeffnet": den zuletzt gespeicherten Tab EINMAL
  // beim allerersten Rendern sichern, bevor der Persistenz-Effekt weiter
  // unten den initialen "stats"-Default hineinschreibt und den echten Wert
  // ueberschreiben wuerde.
  // Ziel aus einem Klick auf eine Push-Nachricht bei geschlossener App
  // (public/push-sw.js oeffnet dann "/?nav=..."), siehe Startseiten-Block.
  const [urlNavAtStart] = useState(readUrlNav);
  const [lastMainTabAtStart] = useState(() => {
    try { return localStorage.getItem("lastMainTab"); } catch { return null; }
  });

  // --- Browser-Verlauf ("Zurueck"/"Vor" nicht die App verlassen lassen) --
  // Bisher war "tab" reiner React-State ohne History-Eintrag - jeder Klick
  // auf Zurueck/Vor im Browser hatte daher nichts zum Zurueckgehen und
  // verliess die App komplett. navPush() legt fuer JEDE Navigation (auch
  // simple Tab-Wechsel in der unteren Leiste) einen neuen Verlaufseintrag
  // an - die erste Version hatte Tab-Wechsel bewusst per replaceState OHNE
  // eigenen Schritt gemacht (wie bei manchen Tab-Leisten-Apps), das fuehlte
  // sich aber genau wie das urspruengliche Problem an ("Klicks werden nicht
  // gespeichert"), also jetzt: wirklich jeder Klick zaehlt. navReplace()
  // bleibt nur fuer echte Session-Resets (Logout, Konto loeschen) - da soll
  // "Zurueck" nicht in den abgemeldeten Zustand zurueckfuehren koennen.
  // Sowohl der Browser-Zurueck-Button als auch die eigenen "Zurueck"-Pfeile
  // in der App (per window.history.back(), siehe onBack-Props unten)
  // bringen zur vorherigen Ansicht zurueck.
  // Geparktes Match (452.42, Nutzer: waehrend eines Matches in der App stoebern koennen; lib/matchDraft.js): der Stand liegt im Entwurf.
  // JEDER Weg in die Match-Eingabe ("+", Herausfordern, Verlauf ...) fuehrt dann zu diesem Match zurueck - ein neues wuerde es ueberschreiben.
  const [parkedMatch, setParkedMatch] = useState(null);
  const [resumeDraft, setResumeDraft] = useState(null);
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const playerIdRef = useRef(null);
  playerIdRef.current = player?.id ?? null;
  const applyNavState = useCallback((s0) => {
    // direkt aus dem Speicher: ein Link (?vs=) kann schon vor dem ersten loadData() hierher fuehren
    const d = s0.tab === "match" && tabRef.current !== "match" ? loadMatchDraft(playerIdRef.current) : null;
    const s = d ? { tab: "match", vsOpp: d.match.opp, matchTournamentCtx: d.match.tournamentCtx || null } : s0;
    if (d) setResumeDraft(d);
    setTab(s.tab);
    setProfileName(s.profileName ?? null);
    setProtokollMatch(s.protokollMatch ?? null);
    setProtokollBackTab(s.protokollBackTab ?? "stats");
    setVsOpp(s.vsOpp ?? null);
    setTournamentId(s.tournamentId ?? null);
    setWinnerStaysId(s.winnerStaysId ?? null);
    setSettingsSection(s.settingsSection ?? null);
    setSettingsFind(s.settingsFind ?? null);
    setSubPage(s.sub ?? null);
    setMatchTournamentCtx(s.matchTournamentCtx ?? null);
  }, []);
  const navPush = useCallback((s) => {
    applyNavState(s);
    try { window.history.pushState(s, ""); } catch { /* ignore */ }
  }, [applyNavState]);
  const navReplace = useCallback((s) => {
    applyNavState(s);
    try { window.history.replaceState(s, ""); } catch { /* ignore */ }
  }, [applyNavState]);
  // Match-Eingabe ist heikel (Ergebnis, Aufnahme-Protokoll, ...) - ein
  // Fehlklick auf Zurueck/Vor darf sie nicht wegreissen. tabRef/vsOppRef
  // halten den JEWEILS aktuellen Wert fuer den Popstate-Handler bereit
  // (ohne dass der Listener bei jedem Tab-Wechsel neu angehaengt werden
  // muss - reine Lesehilfe, kein Trigger fuer irgendwelche Effekte).
  // allowLeaveMatchRef wird NUR von "Beenden"/"Abbrechen" (siehe
  // onDone/onCancel unten) kurz vor ihrem eigenen window.history.back()
  // gesetzt - so unterscheidet der Handler "gewollt verlassen" von einem
  // Zurueck/Vor-Klick mitten in der Eingabe (dann: einfach den Match-
  // Stand erneut pushen, tab bleibt "match", nichts geht verloren).
  const vsOppRef = useRef(vsOpp);
  vsOppRef.current = vsOpp;
  const matchTournamentCtxRef = useRef(matchTournamentCtx);
  matchTournamentCtxRef.current = matchTournamentCtx;
  const allowLeaveMatchRef = useRef(false);
  // Setzt MatchScreen: parkt das laufende Match und liefert true; false, wenn nichts zu parken ist (Auswahl, gerade beim Speichern, gemeldet)
  const parkMatchRef = useRef(null);
  // Startseite: beim allerersten Player-Laden nach App-Start (nicht bei
  // jedem Session-Refresh, siehe unten) auf die in den Profileinstellungen
  // gespeicherte Startseite springen. Der Ref sorgt dafuer, dass spaetere
  // Token-Refreshs (die denselben useEffect erneut auslösen) die laufende
  // Navigation nicht zurueck auf die Startseite reissen.
  const startTabAppliedRef = useRef(!!resumedNav);
  useEffect(() => {
    try { window.history.replaceState(resumedNav || { tab: "stats" }, ""); } catch { /* ignore */ }
    const onPop = (e) => {
      // Zurueck im laufenden Match parkt es (nichts geht verloren, der Balken fuehrt zurueck); in der Auswahl bleibt es wie bisher gesperrt
      if (tabRef.current === "match" && !allowLeaveMatchRef.current && !parkMatchRef.current?.()) {
        try { window.history.pushState({ tab: "match", vsOpp: vsOppRef.current, matchTournamentCtx: matchTournamentCtxRef.current }, ""); } catch { /* ignore */ }
        return;
      }
      allowLeaveMatchRef.current = false;
      applyNavState(e.state || { tab: "stats" });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [applyNavState]);

  // --- App-Updates (Service Worker) --------------------------------------
  // "bei jedem Aufruf" = kein Timer, stattdessen bei jedem Sichtbarwerden der
  // App pruefen; sonst alle 30/60 Min per Timer; "manual" = nur per Klick in
  // den Profileinstellungen. Wichtig: registerType "autoUpdate" (vite.config.js)
  // ruft bei gefundenem Update intern SOFORT window.location.reload() auf,
  // sobald keine eigene onNeedRefresh-Callback uebergeben wird - darum hier
  // NICHT ohne onNeedRefresh arbeiten, sonst reisst ein Update-Check die
  // gerade ladende Seite ungebremst weg. ACHTUNG: die Property MUSS exakt
  // "onNeedRefresh" heissen (nicht "onNeedReload") - vite-plugin-pwa kennt
  // nur diesen Namen (siehe RegisterSWOptions in vite-plugin-pwa/types), ein
  // falscher Name wird von useRegisterSW stillschweigend ignoriert und faellt
  // exakt auf das oben beschriebene Sofort-Reload-Verhalten zurueck, ohne
  // dass sich das im Code bemerkbar macht - genau dieser Tippfehler war bis
  // 2026-09-12 im Einsatz und hat die komplette Verzoegerungslogik unten
  // wirkungslos gemacht (needReload wurde nie von einem echten Update gesetzt).
  //
  // Ein gefundenes Update wird NICHT sofort angewendet (ausser bei explizitem
  // Nutzerwunsch, siehe requestUpdateNow), sondern erst bei einem von fuenf
  // klar umrissenen Ausloesern - bewusst einfach und nachvollziehbar gehalten,
  // NICHT bei jedem beliebigen Bildschirmwechsel (das war zu unvorhersehbar):
  //  A) Wechsel auf einen der 4 Hauptmenuepunkte (MAIN_TABS oben) unten in der
  //     Tab-Leiste.
  //  B) Explizite Nutzeranfrage: "Nach Updates suchen" in den Profil-
  //     einstellungen - siehe requestUpdateNow. Hier ist Sofortigkeit
  //     erwuenscht, kein Verstecken noetig. (Der frueher zusaetzlich oben
  //     rechts schwebende "Aktualisieren"-Knopf ist 2026-09-21 entfallen -
  //     das Herunterziehen der Seite ist die intuitivere Geste dafuer und
  //     funktioniert als normaler Seiten-Neuladen ohnehin, der dann ueber
  //     D greift.)
  //  C) Direkt nachdem loadData() durchgelaufen ist (siehe loadGen) - das
  //     deckt "ein Match/Turnier wurde gespeichert" ab, weil jede erfolgreiche
  //     RPC-Mutation im Anschluss loadData() aufruft. Bleibt trotzdem hinter
  //     LIVE_ENTRY_TABS zurueck: mitten in einem laufenden Winner-Stays-Spiel
  //     ruft z.B. jedes einzelne Spielergebnis loadData() auf, OHNE dass die
  //     Session (tab bleibt "winnerstays") schon zu Ende ist.
  //  D) Direkt nachdem sich der Spieler zum ersten Mal in diesem Seitenaufruf
  //     angemeldet hat (siehe der "!startTabAppliedRef.current"-Block weiter
  //     unten) - vorher war noch kein Inhalt zu sehen, also ebenfalls
  //     unauffaellig.
  //  E) Der Tab geht in den Hintergrund (visibilitychange -> hidden) - fuer
  //     den Nutzer unsichtbar, ausser auf LIVE_ENTRY_TABS. Wieder mit dabei,
  //     weil A-D am Desktop (ein einzelner, tagelang offener Tab ohne Klick
  //     auf einen Hauptmenuepunkt/Speichern/Neuanmelden) faktisch nie
  //     greifen, waehrend am Handy das haeufige Schliessen/Neuoeffnen der
  //     PWA fast immer ueber D abgedeckt ist - genau dieser Unterschied
  //     wurde beobachtet ("funktioniert am Handy, nicht am PC").
  // In allen Faellen wird der Navigationszustand vorher gesichert (siehe
  // persistNavAndUpdate) und beim Neustart wiederhergestellt (resumedNav
  // oben), damit z.B. ein dauerhaft angezeigter Turnier-Bildschirm nach dem
  // Reload auf demselben Screen bleibt statt auf die Startseite zu springen.
  // Nur noch "auto" oder "manual" (seit 2026-09-26). Vorher gab es "bei
  // jedem Aufruf" / "alle 30 Min" (Standard) / "alle 60 Min" / "manuell" -
  // die Zeitintervalle liefen per setInterval, und das steht auf dem iPhone
  // still, solange die App im Hintergrund eingefroren ist. Bei kurzer
  // Nutzung kam die 30-Minuten-Marke nie, und iOS beendet die App auf
  // Geraeten mit viel Speicher tagelang nicht - dort wurde praktisch nie
  // nach Updates gesucht. Alte gespeicherte Werte: "manual" bleibt, alles
  // andere wird "auto".
  const [updateInterval, setUpdateInterval] = useState(() => {
    try { return localStorage.getItem("updateCheckInterval") === "manual" ? "manual" : "auto"; } catch { return "auto"; }
  });
  const [needReload, setNeedReload] = useState(false);
  const swRegistration = useRef(null);
  const { updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) { swRegistration.current = reg || null; },
    onNeedRefresh() { setNeedReload(true); },
  });
  const checkForUpdate = useCallback(() => { swRegistration.current?.update(); }, []);
  // Trigger F: Wartet beim Seitenaufruf schon eine neue Version, sofort
  // einspielen. Gedacht fuer das Neuladen per Herunterziehen (und jeden
  // anderen Reload): Ein wartender Service Worker wird durch einen normalen
  // Reload NICHT aktiv - die Seite kam also mit der alten Version zurueck,
  // und Trigger D verpasste das Update meist, weil onNeedRefresh erst NACH
  // dem Laden des Spielers ankommt. Hier wird die Registrierung direkt
  // gefragt und die Skip-Waiting-Nachricht direkt an den wartenden Worker
  // geschickt (workbox-window kennt die Registrierung so frueh evtl. noch
  // nicht, updateServiceWorker waere dann wirkungslos). Unbedenklich fuer
  // LIVE_ENTRY_TABS: direkt nach einem Seitenaufruf liegt noch keine
  // unbestaetigte Eingabe im Speicher (der Match-Entwurf steht in
  // localStorage und uebersteht den Reload). resumedNav wird erneut
  // gesichert, falls dieser Aufruf selbst schon aus einem Update-Reload kam.
  useEffect(() => {
    let cancelled = false;
    navigator.serviceWorker?.getRegistration().then((reg) => {
      if (cancelled || !reg?.waiting || !reg.active) return;
      persistNavAndUpdate(resumedNav, () => reg.waiting?.postMessage({ type: "SKIP_WAITING" }));
    }).catch(() => { /* ignore */ });
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const setUpdateCheckInterval = useCallback((v) => {
    setUpdateInterval(v);
    try { localStorage.setItem("updateCheckInterval", v); } catch { /* ignore */ }
  }, []);
  // "auto": beim Start, bei JEDEM Zurueckholen der App (hoechstens alle
  // 2 Min - ein Check ist nur ein kleiner Abruf von sw.js bei Vercel) und
  // zusaetzlich alle 30 Min, solange sie offen bleibt (Desktop-Tab).
  const lastUpdateCheckRef = useRef(0);
  useEffect(() => {
    if (updateInterval === "manual") return;
    const check = () => {
      // Vor onRegisteredSW gibt es noch nichts zu pruefen (die Registrierung
      // selbst prueft ohnehin) - dann auch die Sperre nicht setzen.
      if (!swRegistration.current) return;
      if (Date.now() - lastUpdateCheckRef.current < 2 * 60000) return;
      lastUpdateCheckRef.current = Date.now();
      checkForUpdate();
    };
    check();
    const onVis = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVis);
    const id = setInterval(check, 30 * 60000);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [updateInterval, checkForUpdate]);
  const currentNavState = useMemo(() => (
    { tab, profileName, protokollMatch, protokollBackTab, vsOpp, tournamentId, winnerStaysId, matchTournamentCtx, settingsSection, sub: subPage }
  ), [tab, profileName, protokollMatch, protokollBackTab, vsOpp, tournamentId, winnerStaysId, matchTournamentCtx, settingsSection, subPage]);
  // Trigger A: Reload beim Wechsel auf einen der 4 Hauptmenuepunkte (nicht
  // schon, sobald needReload waehrend man DORT steht true wird). NICHT beim
  // Verlassen eines LIVE_ENTRY_TABS-Screens: "Abbrechen" in der Match-Eingabe
  // springt per history.back() auf den vorherigen Hauptmenuepunkt zurueck -
  // ohne diese Ausnahme lud die App genau in dem Moment neu (Nutzer-Feedback
  // 2026-09-24: nach einem Abbruch soll nichts nachladen). Das Update kommt
  // dann beim naechsten Ausloeser. Nach "Beenden" greift weiterhin Trigger C
  // (gespeichert = bewusster Moment).
  const prevTabForReloadRef = useRef(tab);
  useEffect(() => {
    const prevTab = prevTabForReloadRef.current;
    const changed = prevTab !== tab;
    prevTabForReloadRef.current = tab;
    if (changed && MAIN_TABS.includes(tab) && !LIVE_ENTRY_TABS.includes(prevTab) && needReload && initialLoadDone && !celebrate) {
      persistNavAndUpdate(currentNavState, updateServiceWorker);
    }
  }, [tab, needReload, initialLoadDone, celebrate, currentNavState, updateServiceWorker]);
  // Trigger E: Reload waehrend die App im Hintergrund ist - fuer den Nutzer
  // unsichtbar, ausser auf einem Live-Eingabe-Screen (LIVE_ENTRY_TABS), wo
  // trotz Unsichtbarkeit unbestaetigte Eingabe im Speicher liegt. Faengt vor
  // allem den Desktop-Fall auf: ein einzelner, lange offener Tab, der nie
  // A-D auslöst.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState !== "hidden") return;
      if (!needReload || !initialLoadDone || celebrate) return;
      if (LIVE_ENTRY_TABS.includes(tab)) return;
      persistNavAndUpdate(currentNavState, updateServiceWorker, { immediate: true });
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => document.removeEventListener("visibilitychange", onHidden);
  }, [needReload, initialLoadDone, celebrate, tab, currentNavState, updateServiceWorker]);
  // Trigger B: explizite Nutzeranfrage ("Nach Updates suchen" in den
  // Profileinstellungen) - wendet sofort an, falls schon ein Update wartet;
  // sonst wird forceApplyRef gesetzt und der Effekt darunter greift, sobald
  // onNeedRefresh (asynchron, nach dem Laden von sw.js) tatsaechlich feuert.
  // Die LIVE_ENTRY_TABS-Sperre bleibt, obwohl der einzige verbliebene
  // Aufrufer auf "profil" sitzt und sie damit derzeit nie greift: sie ist
  // die Absicherung dafuer, dass ein kuenftiger Aufrufer von einem Live-
  // Eingabe-Screen aus nur PRUEFT und nicht unbestaetigte Eingabe wegreisst.
  const forceApplyRef = useRef(false);
  // Liefert das Ergebnis fuer die Update-Zeile im Profil: "found" (neue Version
  // gefunden, wird gleich eingespielt), "current" (bereits aktuell), "error"
  // (Pruefung fehlgeschlagen/offline), "unavailable" (kein Service Worker,
  // z. B. im Browser ohne PWA-Unterstuetzung). Die Anwendung selbst erfolgt
  // bewusst erst ~1,8 s spaeter, damit das Ergebnis noch lesbar ist.
  const requestUpdateNow = useCallback(async () => {
    if (LIVE_ENTRY_TABS.includes(tab)) { checkForUpdate(); return "current"; }
    if (needReload) {
      setTimeout(() => persistNavAndUpdate(currentNavState, updateServiceWorker), 1800);
      return "found";
    }
    const reg = swRegistration.current;
    if (!reg) return "unavailable";
    forceApplyRef.current = true;
    try {
      await Promise.race([
        reg.update(),
        new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 15000)),
      ]);
      if (reg.waiting) return "found";
      const w = reg.installing;
      if (w) {
        await new Promise((res) => {
          const f = () => { if (["installed", "activated", "redundant"].includes(w.state)) { w.removeEventListener("statechange", f); res(); } };
          w.addEventListener("statechange", f);
          f();
        });
        if (w.state === "redundant") { forceApplyRef.current = false; return "error"; }
        return "found";
      }
      forceApplyRef.current = false;
      return "current";
    } catch {
      forceApplyRef.current = false;
      return "error";
    }
  }, [tab, needReload, currentNavState, updateServiceWorker, checkForUpdate]);
  useEffect(() => {
    if (!needReload || !forceApplyRef.current) return;
    const id = setTimeout(() => {
      forceApplyRef.current = false;
      if (LIVE_ENTRY_TABS.includes(tab)) return;
      persistNavAndUpdate(currentNavState, updateServiceWorker);
    }, 1800);
    return () => clearTimeout(id);
  }, [needReload, tab, currentNavState, updateServiceWorker]);
  // Trigger C: direkt nach jedem loadData()-Durchlauf (siehe loadGen dort) -
  // deckt "Match/Turnier gespeichert" ab, respektiert aber weiterhin
  // LIVE_ENTRY_TABS (ein laufendes Winner-Stays-Spiel ruft pro Spielergebnis
  // ebenfalls loadData() auf, ohne dass die Session schon vorbei ist). MUSS
  // pruefen, ob loadGen sich WIRKLICH gerade veraendert hat (nicht nur, ob es
  // > 0 ist) - sonst wuerde dieser Effekt bei JEDER Aenderung von needReload/
  // celebrate/tab erneut laufen und faelschlich auf einen laengst vergangenen
  // loadData()-Aufruf reagieren (z.B. sofort feuern, sobald ein Update
  // irgendwann spaeter erkannt wird, auch ohne dass gerade etwas gespeichert
  // wurde) - exakt das Gegenteil von "nur direkt nach dem Speichern".
  const prevLoadGenRef = useRef(loadGen);
  useEffect(() => {
    const changed = prevLoadGenRef.current !== loadGen;
    prevLoadGenRef.current = loadGen;
    if (!changed || loadGen === 0) return;
    if (!needReload || !initialLoadDone || celebrate) return;
    if (LIVE_ENTRY_TABS.includes(tab)) return;
    persistNavAndUpdate(currentNavState, updateServiceWorker);
  }, [loadGen, needReload, initialLoadDone, celebrate, tab, currentNavState, updateServiceWorker]);

  // Erzwungenes Update (supabase/2026-09-23b_app_version_gate.sql): beim Start
  // und beim Zurueckholen der App (hoechstens alle 10 Min) die eigene Version
  // melden - die Antwort ist die Mindestversion aus app_settings. Liegt
  // APP_VERSION darunter, sperrt ein Overlay die App und das Update wird
  // angewendet, sobald der neue Service Worker bereitliegt - ohne auf die
  // Ausloeser A-E zu warten, aber weiterhin NICHT auf LIVE_ENTRY_TABS (dort
  // erst beim Verlassen). Wirkt naturgemaess nur ab der Version, die diesen
  // Code enthaelt. Fehler (z.B. Migration noch nicht eingespielt, offline)
  // werden ignoriert - im Zweifel lieber weiterarbeiten lassen.
  const [mustUpdate, setMustUpdate] = useState(false);
  const lastVersionReportRef = useRef(0);
  useEffect(() => {
    if (!player?.id) return;
    const report = async () => {
      if (Date.now() - lastVersionReportRef.current < 10 * 60000) return;
      lastVersionReportRef.current = Date.now();
      // Die Spalte ist eine ganze Zahl: Test-Staende ("391.25") melden ihre
      // Prod-Basis (391), sonst schluege der Aufruf mit einem Typfehler fehl.
      // Zusaetzlich die volle Nummer ("391.25", Spalte app_version_full), damit
      // der Admin auch Minor-Staende sieht. Kennt die DB p_full noch nicht
      // (Migration 2026-10-01_app_version_full.sql nicht eingespielt), faellt
      // der Aufruf auf die alte Form zurueck - sonst gaebe es gar keine
      // Meldung und keine Mindestversion-Pruefung mehr.
      const major = Math.floor(Number(APP_VERSION));
      let { data, error } = await supabase.rpc("report_app_version", { p_version: major, p_full: APP_VERSION });
      if (error) ({ data, error } = await supabase.rpc("report_app_version", { p_version: major }));
      if (!error && typeof data === "number" && Number(APP_VERSION) < data) setMustUpdate(true);
    };
    report();
    const onVis = () => { if (document.visibilityState === "visible") report(); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [player?.id]);
  // Solange kein Update bereitliegt, alle 30 s nachsehen (sw.js kann kurz nach
  // dem Deploy noch im CDN-Cache haengen).
  useEffect(() => {
    if (!mustUpdate || needReload) return;
    checkForUpdate();
    const id = setInterval(checkForUpdate, 30000);
    return () => clearInterval(id);
  }, [mustUpdate, needReload, checkForUpdate]);
  useEffect(() => {
    if (!mustUpdate || !needReload || LIVE_ENTRY_TABS.includes(tab)) return;
    persistNavAndUpdate(currentNavState, updateServiceWorker);
  }, [mustUpdate, needReload, tab, currentNavState, updateServiceWorker]);

  // Zweiter Parameter (optional): eine Aktion IM Toast, z.B. "Rueckgaengig"
  // nach dem Ausblenden einer Karte (Nutzer-Feedback: "mach ein Rueckgaengig
  // moeglich"). Mit Aktion bleibt der Toast laenger stehen - 3,2 s reichen
  // zum Lesen, aber nicht zum Lesen UND Entscheiden UND Treffen.
  // Der Timer haengt an einem Ref und wird bei jedem neuen Toast neu
  // gesetzt: sonst raeumt der Timer des VORIGEN Toasts den neuen schon nach
  // dessen Restlaufzeit wieder weg (faellt besonders auf, wenn direkt nach
  // dem Ausblenden-Toast noch einer kommt).
  const toastTimerRef = useRef(null);
  const toast = useCallback((msg, action = null) => {
    setToastMsg({ msg, action });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), action ? 6500 : 3200);
  }, []);

  useEffect(() => {
    // Mit Timeout abgesichert (siehe persistNavAndUpdate oben fuer den
    // gleichen Grund): haengt getSession() beim Start (z.B. eine intern
    // haengende Sperre nach einem abgebrochenen vorherigen Aufruf), blieb
    // die App bisher fuer immer auf dem Lade-Screen stehen - ein normaler
    // Browser-Refresh brachte dann nichts, weil authReady nie true wurde.
    // 15s statt kurz bemessen: auf iOS ist das erneute Oeffnen einer aus der
    // App-Uebersicht weggewischten Home-Screen-PWA ein echter Kaltstart -
    // WebKits Storage-Engine (wo die Sitzung in localStorage liegt) kann
    // dabei messbar laenger zum Hochfahren brauchen als bei einem simplen
    // Fortsetzen. Ein zu kurzes Timeout hier wuerde faelschlich "keine
    // Sitzung" annehmen, OBWOHL eine gueltige nur noch nicht geladen war -
    // das sah aus wie "nach jedem Schliessen der App muss ich mich neu
    // anmelden", war aber dieses Timeout selbst, nicht der Speicher-Verlust.
    Promise.race([
      supabase.auth.getSession(),
      new Promise((resolve) => setTimeout(() => resolve({ data: { session: null } }), 15000)),
    ]).then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Neue Erfolge erkennen -> Popup (gesehene je Spieler in localStorage)
  useEffect(() => {
    if (!player || Object.keys(badgesByPlayer).length === 0) return;
    const earned = Array.from(badgesByPlayer[player.id] || []);
    const key = "seenBadges:" + player.id;
    let raw = null;
    try { raw = localStorage.getItem(key); } catch { return; }
    if (raw == null) {                       // Erststart: alles als gesehen, kein Popup
      try { localStorage.setItem(key, JSON.stringify(earned)); } catch {}
      return;
    }
    let seen;
    try { seen = new Set(JSON.parse(raw)); } catch { seen = new Set(); }
    // Nur mit bekanntem Katalogeintrag feiern: sonst zeigte das Popup das Ersatz-Emoji (🏅) statt des Bildes, das man spaeter als Avatar waehlt,
    // und der Erfolg galt trotzdem als gesehen. Fehlt er noch, laeuft der Effekt nach dem naechsten Laden (catalog) erneut.
    const fresh = earned.filter((k) => !seen.has(k) && BADGE_INFO[k]);
    if (fresh.length > 0) {
      setCelebrate(fresh);
      const done = earned.filter((k) => seen.has(k) || fresh.includes(k));
      try { localStorage.setItem(key, JSON.stringify(done)); } catch {}
    }
  }, [player, badgesByPlayer, catalog]);

  // Turnier "du bist dran"-Popup: pollt (kein Realtime, siehe CLAUDE.md),
  // ob fuer mich irgendwo eine Turnierpaarung bereitsteht - beide Spieler
  // UND der Tisch feststehen, noch kein Ergebnis gemeldet (Nutzer-Feedback:
  // ohne die table_number-Pruefung feuerte der Hinweis bei Jeder-gegen-jeden
  // sofort bei Turnierstart, weil dort ALLE Paarungen von Anfang an beide
  // Spieler kennen, aber Tische erst nach und nach frei werden - das zeigte
  // dann eine beliebige spaetere Paarung statt der tatsaechlich anstehenden
  // mit zugeteiltem Tisch) - damit die Turnierleitung Spielpartien nicht
  // manuell zuteilen/ankuendigen muss. Einmal gezeigte Paarungen merkt sich
  // der Client geraeteweise in localStorage (wie seenBadges oben), damit das
  // Popup nicht bei jedem Poll erneut aufploppt, solange noch kein Ergebnis
  // gemeldet wurde - das vollstaendige tourneyReadyList (siehe unten) ist
  // davon unabhaengig und speist stattdessen den Turniere-Badge in
  // ProfilScreen, der erst verschwindet, wenn tatsaechlich gespielt wurde.
  const checkTourneyReady = useCallback(async () => {
    if (!player) return;
    const { data } = await supabase.from("tournament_matches")
      .select("id, tournament_id, table_number, player1_id, player2_id, tournament:tournaments!tournament_matches_tournament_id_fkey(name, status, discipline), player1:players!tournament_matches_player1_id_fkey(nickname), player2:players!tournament_matches_player2_id_fkey(nickname)")
      .eq("is_bye", false)
      .is("match_id", null)
      .not("table_number", "is", null)
      .or(`player1_id.eq.${player.id},player2_id.eq.${player.id}`);
    const candidates = (data ?? []).filter((tm) => tm.player1_id && tm.player2_id && tm.tournament?.status === "running");
    setTourneyReadyList(candidates);
    if (candidates.length === 0) return;
    let dismissed = [];
    try { dismissed = JSON.parse(localStorage.getItem("dismissedTourneyMatches:" + player.id) || "[]"); } catch { /* ignore */ }
    const next = candidates.find((tm) => !dismissed.includes(tm.id));
    if (!next) return;
    setTourneyReady((prev) => prev || next);
  }, [player]);

  useEffect(() => {
    if (!player) return;
    checkTourneyReady();
    // Alle 45 s (jeder Abruf ist eine Logzeile, Supabase Log Ingestion); bewusst auch im Hintergrund, damit "Du bist dran" nicht auf die Rueckkehr wartet
    const id = setInterval(checkTourneyReady, 45000);
    const onVis = () => { if (document.visibilityState === "visible") checkTourneyReady(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [player, checkTourneyReady]);

  const dismissTourneyReady = useCallback(() => {
    if (!tourneyReady || !player) return;
    try {
      const key = "dismissedTourneyMatches:" + player.id;
      const cur = JSON.parse(localStorage.getItem(key) || "[]");
      localStorage.setItem(key, JSON.stringify([...cur, tourneyReady.id]));
    } catch { /* ignore */ }
    setTourneyReady(null);
  }, [tourneyReady, player]);

  const goToTourneyReady = useCallback(() => {
    if (!tourneyReady) return;
    navPush({ tab: "turnierdetail", tournamentId: tourneyReady.tournament_id });
    dismissTourneyReady();
  }, [tourneyReady, dismissTourneyReady, navPush]);

  // Wie checkTourneyReady oben, nur fuer Winner Stays (Nutzer-Feedback: "wie
  // bei den anderen Turniermodi eine Information geben, dass die Person
  // dran ist"). Anders als ein Turnier-Bracket-Match (das genau EINMAL
  // bereit wird, bis es gemeldet ist) rotiert die Warteschlange bei Winner
  // Stays nach JEDEM Rack neu - Position 0/1 ("am Tisch") ist also kein
  // stabiler Bezeichner fuer "diese eine Gelegenheit". Als eindeutiger
  // Dismiss-Schluessel dient stattdessen "Session + hoechste bisher
  // gemeldete game_no" - das aendert sich garantiert bei jeder Rotation,
  // aber nicht bei jedem Poll derselben Partie.
  const checkWinnerStaysReady = useCallback(async () => {
    if (!player) return;
    const { data: mine } = await supabase.from("winner_stays_entries")
      .select("id, session_id, player1_id, player2_id")
      .in("queue_position", [0, 1])
      .or(`player1_id.eq.${player.id},player2_id.eq.${player.id}`);
    const myEntries = mine ?? [];
    if (myEntries.length === 0) { setWsReadyList([]); return; }
    const sessionIds = [...new Set(myEntries.map((e) => e.session_id))];
    const [{ data: sessions }, { data: allEntries }, { data: recentGames }] = await Promise.all([
      supabase.from("winner_stays_sessions").select("id, name, status, table_number").in("id", sessionIds),
      supabase.from("winner_stays_entries").select("id, session_id, player1_id, player2_id").in("session_id", sessionIds).in("queue_position", [0, 1]),
      supabase.from("winner_stays_games").select("session_id, game_no").in("session_id", sessionIds).order("game_no", { ascending: false }),
    ]);
    const sessById = Object.fromEntries((sessions ?? []).map((s) => [s.id, s]));
    const maxGameNoBySession = {};
    for (const g of (recentGames ?? [])) { if (!(g.session_id in maxGameNoBySession)) maxGameNoBySession[g.session_id] = g.game_no; }
    const candidates = myEntries.map((e) => {
      const sess = sessById[e.session_id];
      const opp = (allEntries ?? []).find((o) => o.session_id === e.session_id && o.id !== e.id);
      if (!sess || sess.status !== "running" || !opp) return null;
      return { id: `${e.session_id}:${maxGameNoBySession[e.session_id] ?? 0}`, session_id: e.session_id, session: sess, oppPlayer1Id: opp.player1_id, oppPlayer2Id: opp.player2_id };
    }).filter(Boolean);
    setWsReadyList(candidates);
    if (candidates.length === 0) return;
    let dismissed = [];
    try { dismissed = JSON.parse(localStorage.getItem("dismissedWinnerStaysReady:" + player.id) || "[]"); } catch { /* ignore */ }
    const next = candidates.find((c) => !dismissed.includes(c.id));
    if (!next) return;
    setWsReady((prev) => prev || next);
  }, [player]);

  useEffect(() => {
    if (!player) return;
    checkWinnerStaysReady();
    const id = setInterval(checkWinnerStaysReady, 45000);
    const onVis = () => { if (document.visibilityState === "visible") checkWinnerStaysReady(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [player, checkWinnerStaysReady]);

  const dismissWsReady = useCallback(() => {
    if (!wsReady || !player) return;
    try {
      const key = "dismissedWinnerStaysReady:" + player.id;
      const cur = JSON.parse(localStorage.getItem(key) || "[]");
      localStorage.setItem(key, JSON.stringify([...cur, wsReady.id]));
    } catch { /* ignore */ }
    setWsReady(null);
  }, [wsReady, player]);

  const goToWsReady = useCallback(() => {
    if (!wsReady) return;
    navPush({ tab: "winnerstays", winnerStaysId: wsReady.session_id });
    dismissWsReady();
  }, [wsReady, dismissWsReady, navPush]);

  // Turniere-Menuepunkt (Tabbar + Profil-Button): springt bei einer
  // bereiten Paarung direkt ins BETROFFENE Turnier statt in die allgemeine
  // Liste - sonst sieht man zwar das Badge ("hier ist etwas zu tun"), muss
  // aber selbst raten, in welchem der ggf. vielen Turniere (Nutzer-
  // Feedback: "weiß ich nicht, in welches Turnier ich einsteigen muss").
  // Bei mehreren gleichzeitig bereiten Paarungen (moeglich, wenn man in
  // mehreren Turnieren gleichzeitig mitspielt) fuehrt das zur ERSTEN -
  // realistischerweise ein seltener Randfall in einem kleinen Verein.
  // Bewusst NUR beim Wechsel AUS einem anderen Tab (Profil/Statistik/Live)
  // - ist man BEREITS im Turnierbereich (tab "turnier"/"turnierdetail"),
  // heisst ein Klick hier "zurueck zur Uebersicht", nicht "wieder zur
  // bereiten Paarung springen" (Bug-Report: bei bereiter Paarung liess sich
  // aus einem Turnier heraus gar nicht mehr zur Liste navigieren, weil
  // dieser Klick einen immer wieder ins selbe/ein Turnier zurueckwarf).
  const openTurniereMenu = useCallback(() => {
    const alreadyInTurnierBereich = tab === "turnier" || tab === "turnierdetail" || tab === "winnerstays";
    if (alreadyInTurnierBereich) {
      navPush({ tab: "turnier" });
    } else if (tourneyReadyList.length > 0) {
      navPush({ tab: "turnierdetail", tournamentId: tourneyReadyList[0].tournament_id });
    } else if (wsReadyList.length > 0) {
      navPush({ tab: "winnerstays", winnerStaysId: wsReadyList[0].session_id });
    } else {
      navPush({ tab: "turnier" });
    }
  }, [tab, tourneyReadyList, wsReadyList, navPush]);

  // Fuer die Startseiten-Option "Zuletzt geoeffnet": merkt sich den zuletzt
  // besuchten Hauptmenuepunkt geraeteweise (nicht Unterseiten wie Match/
  // Protokoll/Admin/Einladen - die sollen beim Neustart nicht "Startseite" sein).
  useEffect(() => {
    if (["stats", "turnier", "live", "profil"].includes(tab)) {
      try { localStorage.setItem("lastMainTab", tab); } catch { /* ignore */ }
    }
  }, [tab]);

  useEffect(() => {
    if (!session) { setPlayer(null); setPlayerChecked(false); return; }
    (async () => {
      const { data, error } = await supabase.from("players").select("*")
        .eq("auth_user_id", session.user.id).maybeSingle();
      if (error) { setLoadErr(true); setPlayerChecked(false); return; }  // offline/Fehler: NICHT als neuer Nutzer behandeln
      setLoadErr(false);
      setPlayer(data ?? null);
      setPlayerChecked(true);
      if (data && !startTabAppliedRef.current) {
        startTabAppliedRef.current = true;
        let target = data.start_tab;
        if (target === "last") target = lastMainTabAtStart || "stats";
        // Faengt veraltete gespeicherte Werte ab (z.B. "rang" von vor dem
        // Uebersicht/Statistik-Menue-Umbau) - sonst landet man auf einem
        // tab-Wert, den kein Screen mehr rendert (leere Seite mit Tabbar).
        if (!START_TABS.includes(target)) target = null;
        if (urlNavAtStart) {
          navReplace(urlNavAtStart);
          try { window.history.replaceState(urlNavAtStart, "", window.location.pathname); } catch { /* ignore */ }
        } else if (target === "settings") { navReplace({ tab: "einstellungen" }); }
        else if (target && target !== "stats") navReplace({ tab: target });
        // Trigger D: direkt nachdem sich der Spieler zum ersten Mal in
        // diesem Seitenaufruf angemeldet hat (egal ob frischer Login oder
        // eine bestehende Session, die hier zum ersten Mal geladen wird) -
        // vorher war noch nichts vom eigentlichen Inhalt zu sehen, also ein
        // ebenso unauffaelliger Moment wie ein echter Bildschirmwechsel.
        // Deckt zusaetzlich ab, dass Spieler nach einem Update nicht erneut
        // durch einen weiteren Reload "herausgerissen" werden, sobald sie
        // sich naechstes Mal anmelden.
        if (needReload && !LIVE_ENTRY_TABS.includes(tab)) persistNavAndUpdate(currentNavState, updateServiceWorker);
      }
      const { data: all } = await supabase.from("players")
        .select("id, nickname, role, auth_user_id, avatar_color, avatar_photo_at, motto, selected_badge, is_ghost, is_guest, blocked, invited_by, created_at");
      setPlayers(all ?? []);
    })();
  }, [session]);

  // Nach-unten-Wischen laedt die Seite neu (seit 2026-09-21 bewusst DIE Geste
  // zum Aktualisieren) - mitten in einer Match-/Winner-Stays-Eingabe waere
  // der ganze Spielstand weg, ein Wischer beim Tippen reicht dafuer. Auf
  // diesen Screens deshalb abgeschaltet (Klasse live-entry, siehe App.css).
  useEffect(() => {
    const on = LIVE_ENTRY_TABS.includes(tab);
    document.documentElement.classList.toggle("live-entry", on);
    return () => document.documentElement.classList.remove("live-entry");
  }, [tab]);

  // Unfertiges Match nach einem unfreiwilligen Neuladen (Handy hat die App
  // beendet, zweite Instanz hat ein Update eingespielt, Anmeldung verloren -
  // siehe lib/matchDraft.js): ausserhalb der Match-Eingabe nachfragen, ob es
  // fortgesetzt werden soll. resumeDraft geht beim Fortsetzen an MatchScreen
  // und wird beim Verlassen der Match-Eingabe wieder geleert.
  const [draftOffer, setDraftOffer] = useState(null);
  useEffect(() => {
    if (!player?.id) { setParkedMatch(null); return; }
    if (tab === "match") { setParkedMatch(null); return; }
    if (!initialLoadDone) return;
    const d = loadMatchDraft(player.id);
    setResumeDraft(null);
    setParkedMatch(d?.parked ? d : null);
    setDraftOffer(d && !d.parked ? d : null);
  }, [player?.id, initialLoadDone, tab]);
  const backToMatch = () => navPush({ tab: "match" });
  // Wer bei geparktem Match ein anderes beginnen will, landet beim laufenden und erfaehrt, warum
  const openMatch = (s) => {
    const d = loadMatchDraft(player?.id)?.match;
    const same = d && (s.matchTournamentCtx ? d.tournamentCtx?.tournamentMatchId === s.matchTournamentCtx.tournamentMatchId : !s.vsOpp || d.opp?.id === s.vsOpp.id);
    if (d && !same) toast(t("Du hast noch ein laufendes Match. Beende es zuerst."));
    navPush({ tab: "match", ...s });
  };
  const resumeMatch = () => {
    const d = draftOffer;
    setDraftOffer(null); setResumeDraft(d);
    navPush({ tab: "match", vsOpp: d.match.opp, matchTournamentCtx: d.match.tournamentCtx || null });
  };
  const discardDraft = () => { clearMatchDraft(player?.id); setDraftOffer(null); };

  const lastLoadAtRef = useRef(0); // Zeitpunkt des letzten loadData() - fuers Neuladen im Vordergrund (siehe unten)
  const loadData = useCallback(async () => {
    // Snapshots (koennen >1000 Zeilen sein: Wochen x Spieler) parallel zum
    // Rest anstossen statt hinterher - sonst wartet die ganze Uebersicht auf
    // die langsamste Abfrage, obwohl sie fuer die Rangliste selbst gar nicht
    // gebraucht wird (nur fuer die Rang/Rating-Pfeile und die Statistik-Seite).
    // Nur ab dem juengsten lokal bekannten Tag nachladen statt jedes Mal alles
    // (siehe lib/snapshotCache.js - der volle Abruf hat das Egress-Limit gesprengt).
    const snapPromise = loadSnapshots();
    lastLoadAtRef.current = Date.now();
    // Matches nur noch seit dem letzten Abgleich (lib/matchCache.js) - die
    // komplette Liste war nach dem Rating-Verlauf der groesste Egress-Posten.
    const [rang, m, pl, pi, bg, mc, ch, pn, ac] = await Promise.all([
      supabase.from("rangliste").select("*"),
      loadMatches(),
      supabase.from("players").select("id, nickname, role, auth_user_id, avatar_color, avatar_photo_at, motto, selected_badge, theme_key, is_ghost, is_guest, blocked, invited_by, created_at"),
      supabase.from("pings")
        .select("id, location, message, created_at, expires_at, player_id, player:players!pings_player_id_fkey(nickname), replies:ping_replies(id, message, created_at, player_id, player:players!ping_replies_player_id_fkey(nickname))")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false }),
      // seitenweise: PostgREST kappt eine Abfrage bei 1000 Zeilen, die Testdatenbank hat laengst mehr (Erfolge am Ende fehlten still)
      fetchAll((from, to) => supabase.from("player_badges").select("player_id, badge_key").order("player_id").order("badge_key").range(from, to)),
      supabase.from("match_confirmations").select("match_id, player_id, status"),
      supabase.from("challenges")
        .select("id, challenger_id, challenged_id, status, created_at, expires_at, resolved_match_id, message, message_updated_at, reply, reply_updated_at, challenger:players!challenges_challenger_id_fkey(nickname), challenged:players!challenges_challenged_id_fkey(nickname)")
        .order("created_at", { ascending: false }),
      supabase.from("plannings")
        .select("id, planned_date, message, created_at, expires_at, player_id, player:players!plannings_player_id_fkey(nickname), replies:planning_replies(id, message, created_at, player_id, player:players!planning_replies_player_id_fkey(nickname))")
        .gt("expires_at", new Date().toISOString())
        .order("planned_date", { ascending: true }),
      supabase.rpc("my_achievement_counters").maybeSingle(),
    ]);
    // Katalog aus dem lokalen Cache, ausser ein vergebener Erfolg fehlt darin
    // (siehe lib/catalogCache.js) - deshalb erst nach player_badges.
    const ct = await loadBadgeCatalog([...new Set((bg.data ?? []).map((r) => r.badge_key))]);
    const err = rang.error || m.error || pl.error || pi.error || bg.error || ct.error || pn.error;
    if (err) toast(isNetworkError(err) ? t("Keine Verbindung – zeige die zuletzt geladenen Daten.") : t("Fehler beim Laden: ") + err.message);
    setRangliste(withRatingDecimals(rang.data ?? []));
    const allMatches = attachMatchPlayers(m.data ?? [], pl.data ?? []);
    setMatches(allMatches.filter((x) => x.confirmed));
    setUnconfirmed(allMatches.filter((x) => !x.confirmed));
    setPlayers(pl.data ?? []);
    setPings(pi.data ?? []);
    setPlannings(pn.data ?? []);
    setChallenges(ch.data ?? []);
    const byPlayer = {};
    (bg.data ?? []).forEach((r) => {
      (byPlayer[r.player_id] ||= new Set()).add(r.badge_key);
    });
    setBadgesByPlayer(byPlayer);
    const cat = ct.data ?? [];
    setCatalog(cat);
    // modulweite Map füllen, damit auch die Ball-Komponente Emojis kennt (bei einem Ladefehler die alte behalten)
    if (cat.length) Object.keys(BADGE_INFO).forEach((k) => delete BADGE_INFO[k]);
    cat.forEach((b) => { BADGE_INFO[b.badge_key] = { emoji: b.emoji, name: b.name, description: b.description }; });
    registerSeasonBadges(BADGE_INFO);   // Saison-Symbole auf der Kugel (lib/seasonSkins.js)
    setConfirmations(mc.data ?? []);
    // Kein harter Fehler, falls die RPC (noch) nicht existiert (Migration nicht
    // eingespielt) oder scheitert - Fortschrittsanzeige faellt dann einfach weg.
    setAchievementCounters(ac?.data ?? null);
    loadClubs();   // eigenstaendig: fehlende Tabelle (Migration) darf das Laden nie stoeren
    loadBonusLedger();   // Fleisstopf-Boni fuer die Match-Historie; eigenstaendig, laedt nur Neues (lib/activityBonus.js)
    setInitialLoadDone(true);
    const snap = await snapPromise;
    if (snap.error && !err) toast(isNetworkError(snap.error) ? t("Keine Verbindung – zeige die zuletzt geladenen Daten.") : t("Fehler beim Laden: ") + snap.error.message);
    setSnapshots(snap.data ?? []);
    setLoadGen((g) => g + 1);
  }, [toast]);

  useEffect(() => { if (player) loadData(); }, [player, loadData]);

  // Regelkunde: ein aufgeklappter Fall zaehlt fuer die Erfolge "Regeln angesehen" (record_rule_view, siehe
  // supabase/2026-10-08_rules_achievements.sql). Jeder Fall wird je Geraet nur einmal gemeldet; fehlt die RPC
  // (Migration nicht eingespielt) oder scheitert sie, passiert nichts weiter - die Regeln lesen geht immer.
  // Quiz (445.12): beendetes Quiz melden (Erfolge + Bestenliste). Fehlt die Migration, bleibt es still bei einer Warnung.
  const recordQuizResult = useCallback(async (discs, n, right) => {
    if (!player) return null;
    const { data, error } = await supabase.rpc("record_quiz_result", { p_discs: discs, p_n: n, p_right: right });
    if (error) { console.warn("record_quiz_result:", error.message); return null; }
    if (data?.awarded > 0) loadData(); // neuer Erfolg: das Popup kommt mit dem Neuladen
    return data;
  }, [player, loadData]);
  const recordRuleView = useCallback(async (caseId) => {
    if (!player || !caseId) return;
    const key = "ruleViewsSent:" + player.id;
    let sent;
    try { sent = new Set(JSON.parse(localStorage.getItem(key) || "[]")); } catch { sent = new Set(); }
    if (sent.has(caseId)) return;
    const { data, error } = await supabase.rpc("record_rule_view", { p_case_id: caseId, p_total: RULES_TOTAL });
    if (error) { console.warn("record_rule_view:", error.message); return; }
    sent.add(caseId);
    try { localStorage.setItem(key, JSON.stringify([...sent])); } catch { /* Privatmodus */ }
    if (data?.awarded > 0) loadData(); // neuer Erfolg: Badges neu laden, das Popup kommt von selbst
    else if (data?.count != null) setAchievementCounters((c) => (c ? { ...c, rules_viewed: data.count } : c));
  }, [player, loadData]);

  // Beim Zurueckholen der App in den Vordergrund neu laden (hoechstens einmal
  // pro Minute). Vorher lud eine offene App NUR bei eigenen Aktionen neu -
  // Ergebnisse anderer Spieler tauchten erst nach einem Neustart auf. Dank der
  // lokalen Caches (Matches, Verlauf, Katalog) kostet ein Durchlauf nur noch
  // ~90 KB statt ~5 MB. Nicht auf LIVE_ENTRY_TABS: dort soll sich unter der
  // laufenden Eingabe nichts veraendern (Winner Stays laedt ohnehin nach
  // jedem Spiel).
  useEffect(() => {
    if (!player) return;
    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      if (LIVE_ENTRY_TABS.includes(tabRef.current)) return;
      if (Date.now() - lastLoadAtRef.current < 60000) return;
      loadData();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [player, loadData]);

  // Ausfallsicherheit: ein Match, das mangels Internetverbindung nicht gemeldet
  // werden konnte (siehe lib/offlineReport.js), wird hier automatisch nachgesendet -
  // beim App-Start, sobald die Verbindung zurückkommt, oder wenn die App wieder
  // in den Vordergrund kommt (Mobile-PWAs verpassen das "online"-Event oft im Hintergrund).
  useEffect(() => {
    if (!player) return;
    const retry = async () => {
      if (!getPendingReport()) return;
      const res = await sendPendingReport();
      if (res?.ok) { toast(t("Nachgemeldetes Match uebertragen.")); loadData(); }
    };
    retry();
    const onVisible = () => { if (document.visibilityState === "visible") retry(); };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [player, loadData, toast]);
  useEffect(() => { if (player) applyTheme(player.theme_key || "green", player.theme_custom); }, [player]);

  // Bildschirm waehrend einer laufenden Match-/Winner-Stays-Eingabe wachhalten
  // (siehe lib/wakeLock.js). Dieselben Screens wie LIVE_ENTRY_TABS: dort liegt
  // das Handy waehrend des Spiels ungenutzt herum und soll trotzdem an bleiben.
  //
  // Zwei Ebenen, mit Absicht: keepAwakeDefault ist die dauerhafte Einstellung
  // aus dem Profil (Standard: an, siehe lib/wakeLock.js), keepAwakeNow gilt
  // nur fuer die gerade laufende Eingabe und haengt am Schnellschalter oben
  // im Match-/Winner-Stays-Kopf. Beim BETRETEN eines Live-Eingabe-Screens
  // wird keepAwakeNow wieder auf den Standard gesetzt - ein "hier einmal
  // aus" soll nicht ungefragt beim naechsten Match weitergelten, sonst waere
  // es eine heimliche zweite Dauereinstellung neben der im Profil.
  const [keepAwakeDefault, setKeepAwakeDefaultState] = useState(getKeepAwake);
  const setKeepAwakeDefault = useCallback((on) => { setKeepAwakeDefaultState(on); storeKeepAwake(on); }, []);
  const [keepAwakeNow, setKeepAwakeNow] = useState(keepAwakeDefault);
  // Bildschirm-an gilt in der Live-Eingabe UND solange ein Turnier offen ist (turnierdetail: man wartet dort auf die naechste Partie, 417.9);
  // das Turnier ist bewusst KEIN LIVE_ENTRY_TAB (es haelt keinen ungespeicherten Stand, Updates duerfen dort einspielen).
  const inLiveEntry = LIVE_ENTRY_TABS.includes(tab) || tab === "turnierdetail";
  const wasInLiveEntry = useRef(inLiveEntry);
  useEffect(() => {
    if (inLiveEntry && !wasInLiveEntry.current) setKeepAwakeNow(keepAwakeDefault);
    wasInLiveEntry.current = inLiveEntry;
  }, [inLiveEntry, keepAwakeDefault]);
  useWakeLock(keepAwakeNow && inLiveEntry);

  // Tabbar beim Runterscrollen ausblenden (Geraete-Einstellung, Standard aus -
  // siehe lib/uiPrefs.js und lib/useHideTabbar.js). Der Hook haengt am
  // Scroll-Container .content, nicht am Fenster: gescrollt wird in der App
  // immer dort drin, das Fenster selbst bewegt sich nie.
  const [hideTabbarPref, setHideTabbarPrefState] = useState(getHideTabbar);
  const setHideTabbarPref = useCallback((on) => { setHideTabbarPrefState(on); storeHideTabbar(on); }, []);
  const [contentEl, setContentEl] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const clubsMenu = useClubData();
  // offene Club-Post (Einladungen an mich, Anfragen an meine Clubs) als Zaehler am Menuepunkt
  const clubPostCount = (clubsMenu.requests || []).filter((r) => r.status === "pending" && ((r.kind === "invite" && r.player_id === player?.id)
    || (r.kind === "request" && ["owner", "admin"].includes(roleIn(clubsMenu, r.club_id, player?.id))))).length;
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [listChoiceOpen, setListChoiceOpen] = useState(false);
  useEffect(() => { applyListPrefs(); applyFontScale(); }, []);
  // Ein Tipp auf die EIGENE Kugel (egal wo) oeffnet das Profilbild-Fenster. Ausgenommen: die Match-Eingabe (dort waehlt man
  // sich selbst als Spieler aus), das Fenster selbst und Filter-Chips (".chip", z. B. "Meine Umgebung" in der Statistik: dort ist die
  // Kugel ein Filter-Knopf, kein Profilbild).
  useEffect(() => {
    if (!player) return undefined;
    const onClick = (e) => {
      const el = e.target instanceof Element ? e.target.closest(".ball[data-nick]") : null;
      if (!el || el.dataset.nick !== player.nickname) return;
      if (["match", "winnerstays"].includes(tab) || el.closest(".avatar-sheet, .tour-root, .login-balls, .chip, [data-no-avatar]")) return;
      e.preventDefault();
      e.stopPropagation();
      setAvatarOpen(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [player, tab]);
  useEffect(() => { setDrawerOpen(false); }, [tab]);
  const tabbarHidden = useHideTabbar(hideTabbarPref, contentEl, tab);
  // Menuepunkte: EINE Liste fuer Hamburger-Menue und Leiste unten. Reihenfolge und Anheften (lib/menuPrefs.js)
  // bestimmen, was wo steht; die Leiste zeigt die angehefteten in derselben Reihenfolge wie das Menue.
  const [menuPrefs, setMenuPrefs] = useState(loadMenuPrefs);
  const updateMenuPrefs = (p) => { const next = { ...menuPrefs, ...p }; setMenuPrefs(next); storeMenuPrefs(next); };
  // "Alle Einstellungen zuruecksetzen" (Profil -> Einstellungen): Menue-Reihenfolge, angeheftete Punkte, Segment-Reihenfolgen.
  const resetMenuLocal = () => {
    clearListPrefs();
    setListChoiceOpen(true);
    updateMenuPrefs(sanitizeMenuPrefs(null));
    try { Object.keys(localStorage).filter((k) => k.startsWith("segOrder:") || k === "statSeg" || k === "profilSeg").forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
  };
  // Eigene Herunterziehen-Geste, NUR in der iPhone-Home-Bildschirm-App
  // (dort gibt es keine native) - siehe lib/usePullToRefresh.js.
  const ptr = usePullToRefresh(contentEl);
  // Seitenwechsel-Animation und Wischgesten (siehe lib/usePageTransition.js und
  // lib/useSwipeNav.js). Gewischt wird auf den vier Hauptmenuepunkten zwischen
  // den Nachbarn der Leiste und auf Unterseiten zurueck - NIE waehrend einer
  // Matcheingabe (dort kostet eine versehentliche Geste das Ergebnis) und nicht
  // hinter dem Zwangs-Update-Overlay.
  // Wischreihenfolge = die in der Leiste unten angehefteten Menuepunkte in ihrer Reihenfolge (nicht mehr fest Statistik <
  // Turniere < Live < Profil): wer die Leiste umbaut, wischt auch in dieser Reihenfolge. Nur Punkte, die ein eigener
  // Bildschirm sind, zaehlen (das Tutorial ist eine Aktion); Unterseiten (Fremdprofil, Turnierdetail, ...) gehen per Wisch zurueck.
  // = die Punkte der Leiste unten (die obersten MAX_PINNED sichtbaren); im neuen Layout fehlen "Meine Erfolge"/"Meine Zahlen" (Kapitel von "Ich")
  const swipeIds = menuPrefs.order.filter((id) => !hiddenInLayout(id)).slice(0, MAX_PINNED)
    .filter((id) => TAB_OF[id]);
  const swipeTabs = swipeIds.map((id) => TAB_OF[id]);
  // Die Verwaltung ist kein eigener Bildschirm mehr (452.16): ein gemerkter alter Stand landet in den Einstellungen
  useEffect(() => { if (tab === "admin") navReplace({ tab: "einstellungen" }); }, [tab]);
  const openSub = tab === "einstellungen" ? settingsSection : subPage;
  usePageTransition(contentEl, tab, swipeTabs, openSub);
  useStuckHeads(contentEl, tab);
  const swipeIdx = swipeTabs.indexOf(tab);
  // Unterseiten, die die Menuesuche findet (Erfolgs-Kategorien kommen aus dem Katalog)
  const subpages = [
    ...Object.entries(BOOK_CHAPTERS).map(([g, label]) => ({ tab: "regeln", sub: "book:" + g, label, hint: "Regelkunde" })),
    ...NUMBER_PAGES.map(([id, label]) => ({ tab: "zahlen", sub: id, label, hint: "Meine Zahlen" })),
    ...[...new Set(Object.values(BADGE_INFO).map((b) => b.category).filter(Boolean))].map((c) => ({ tab: "erfolge", sub: c, label: c, hint: "Meine Erfolge" })),
    ...TUTORIAL_PAGES.map((st) => ({ tab: "tutorial", sub: st.id, label: st.title, hint: "Tutorial" })),
  ];
  const goSwipe = (i) => {
    const target = swipeTabs[i];
    if (!target || target === tab) return;
    if (target === "turnier") openTurniereMenu(); else navPush({ tab: target });
  };
  useSwipeNav(contentEl, {
    enabled: !!player && !mustUpdate && !LIVE_ENTRY_TABS.includes(tab),
    onBack: openSub || swipeIdx === -1 ? () => window.history.back() : undefined,
    onPrev: !openSub && swipeIdx > 0 ? () => goSwipe(swipeIdx - 1) : undefined,
    onNext: !openSub && swipeIdx !== -1 && swipeIdx < swipeTabs.length - 1 ? () => goSwipe(swipeIdx + 1) : undefined,
  });

  // --- Benachrichtigungen (siehe lib/notifications.js) -------------------
  // Stufe pro Geraet: "off" / "inapp" (Posteingang abfragen, solange die App
  // offen ist) / "push" (zusaetzlich echte Push-Nachrichten). Die Texte
  // kommen fertig aus der Datenbank (deutsch + englisch).
  const [notifyMode, setNotifyModeState] = useState(getNotifyMode);
  // Popup "Match bestaetigen" ein/aus (pro Geraet, unabhaengig von notifyMode).
  const [pendingPopupOn, setPendingPopupOn] = useState(getPendingPopup);
  const pendingPopupOnRef = useRef(pendingPopupOn);
  pendingPopupOnRef.current = pendingPopupOn;
  const setPendingPopup = useCallback((on) => { storePendingPopup(on); setPendingPopupOn(on); }, []);
  const setNotifyMode = useCallback(async (mode) => {
    if (mode === "push") {
      try { await enablePush(getLang()); }
      catch (e) {
        const why = e?.message;
        toast(why === "denied" ? t("Benachrichtigungen sind für diese App im Browser/System blockiert.")
          : why === "ios-install" ? t("Auf dem iPhone gehen Push-Nachrichten nur, wenn die App auf dem Home-Bildschirm installiert ist.")
          : why === "unsupported" ? t("Dieser Browser unterstützt keine Push-Nachrichten.")
          : t("Fehler: ") + (why || "?"));
        return;
      }
    } else if (notifyMode === "push") {
      await disablePush();
    }
    // Beim Wechsel auf "inapp" den Posteingang neu einlesen, statt alles seit
    // dem letzten In-App-Betrieb auf einmal als Toasts nachzuliefern.
    if (mode === "inapp" && player) { try { localStorage.removeItem("notifySeen:" + player.id); } catch { /* ignore */ } }
    storeNotifyMode(mode);
    setNotifyModeState(mode);
  }, [notifyMode, player, toast]);

  // Abo dieses Geraets dem angemeldeten Spieler + seiner Sprache zuordnen
  // (anderer Nutzer auf demselben Geraet, Sprache gewechselt). Ist die
  // Erlaubnis inzwischen weg, still auf "inapp" zurueckfallen.
  useEffect(() => {
    if (!player || notifyMode !== "push") return;
    syncPush(lang).then((ok) => {
      if (!ok) { storeNotifyMode("inapp"); setNotifyModeState("inapp"); }
    });
  }, [player?.id, notifyMode, lang]);

  // Toast fuer eine Benachrichtigung. Mitten in einer Match-/Winner-Stays-
  // Eingabe ohne "Ansehen": ein Sprung weg wuerde die ungespeicherte Eingabe
  // verwerfen.
  const showNotice = useCallback((n) => {
    if (n.kind === "match_confirm" && pendingPopupOnRef.current) {
      // Neues Match zum Bestaetigen: sofort nachladen, das Popup (showPendingPopup)
      // erscheint dann von selbst - kein zusaetzlicher Toast.
      loadData();
      return;
    }
    if (POPUP_KINDS.has(n.kind)) {
      // Eigene "Du bist dran"-Popups - nur sofort nachsehen statt erst beim
      // naechsten 20s-Poll.
      if (n.kind === "tourney_ready") checkTourneyReady(); else checkWinnerStaysReady();
      return;
    }
    const nav = safeNav(n.nav);
    const text = n.body ? `${n.title} – ${n.body}` : n.title;
    toast(text, nav && !LIVE_ENTRY_TABS.includes(tabRef.current)
      ? { label: t("Ansehen"), onAction: () => navPush(nav) } : null);
  }, [toast, navPush, checkTourneyReady, checkWinnerStaysReady, loadData]);

  // Nachrichten vom Service Worker: Push bei offener App (statt System-
  // Benachrichtigung) und Klick auf eine Benachrichtigung.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMsg = (e) => {
      const d = e.data || {};
      if (d.type === "push-notification" && d.notification) showNotice(d.notification);
      if (d.type === "push-nav") {
        const nav = safeNav(d.nav);
        if (nav && !LIVE_ENTRY_TABS.includes(tabRef.current)) navPush(nav);
      }
    };
    navigator.serviceWorker.addEventListener("message", onMsg);
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }, [showNotice, navPush]);

  // Modus "inapp": Posteingang alle 30s (und beim Zurueckkommen in die App)
  // abfragen. Beim allerersten Mal nur den Stand merken, nichts anzeigen.
  // Was aelter als 15 Minuten ist, wird still als gelesen markiert - "X ist
  // live" von gestern Abend waere beim Oeffnen am naechsten Tag irrefuehrend,
  // und Offenes (Herausforderung, Bestaetigung) zeigen die Badges ohnehin.
  useEffect(() => {
    if (!player || notifyMode !== "inapp") return;
    const key = "notifySeen:" + player.id;
    let busy = false;
    const poll = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        let raw = null;
        try { raw = localStorage.getItem(key); } catch { /* ignore */ }
        const seen = raw == null ? NaN : Number(raw);
        if (!Number.isFinite(seen)) {
          const { data, error } = await supabase.from("notifications").select("id")
            .eq("player_id", player.id).order("id", { ascending: false }).limit(1);
          if (error) return;
          try { localStorage.setItem(key, String(data?.[0]?.id ?? 0)); } catch { /* ignore */ }
          return;
        }
        const { data, error } = await supabase.from("notifications")
          .select("id, kind, title_de, body_de, title_en, body_en, nav, created_at")
          .eq("player_id", player.id).gt("id", seen).order("id", { ascending: true }).limit(20);
        if (error || !data?.length) return;
        try { localStorage.setItem(key, String(data[data.length - 1].id)); } catch { /* ignore */ }
        const en = getLang() === "en";
        const fresh = data.filter((n) => Date.now() - new Date(n.created_at) < 15 * 60000);
        if (fresh.length === 0) return;
        const shown = fresh.filter((n) => !POPUP_KINDS.has(n.kind));
        fresh.filter((n) => POPUP_KINDS.has(n.kind)).forEach((n) => showNotice({ kind: n.kind }));
        if (shown.length === 0) return;
        const last = shown[shown.length - 1];
        const more = shown.length > 1 ? ` (${t("+{n} weitere", { n: shown.length - 1 })})` : "";
        showNotice({
          kind: last.kind, nav: last.nav,
          title: en ? last.title_en : last.title_de,
          body: (en ? last.body_en : last.body_de) + more,
        });
      } finally { busy = false; }
    };
    poll();
    const id = setInterval(() => { if (document.visibilityState === "visible") poll(); }, 30000);
    const onVis = () => { if (document.visibilityState === "visible") poll(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, [player, notifyMode, showNotice]);
  // Wer schon ein Konto hat und einen Einladungs-Link scannt, hat den Code
  // (?ref=) unnoetig gemerkt - er soll weder am Login als "eingeladen" noch
  // spaeter irgendwo gutgeschrieben werden. Ein Neuer hat noch keinen
  // "player", dessen Code bleibt also bis zur Registrierung erhalten.
  useEffect(() => { if (player) { clearRef(); clearGuestSession(); } }, [player]);
  // Clubs (supabase/2026-10-19b_clubs.sql): Clubs, Mitglieder und Hauptclub je Spieler. Fehlt die Tabelle noch, bleibt der
  // Speicher leer und alle Club-Stellen der App erscheinen gar nicht. Spieler OHNE Club sind der Normalfall.
  const loadClubs = useCallback(async () => {
    try {
      const [c, m, h, rq] = await Promise.all([
        supabase.from("clubs").select("id, name, tag, color, logo_at, motto, created_by, created_at")
          .then((r) => (r.error ? supabase.from("clubs").select("id, name, tag, color, logo_at, created_by, created_at") : r))   // motto fehlt vor Migration 19f
          .then((r) => (r.error ? supabase.from("clubs").select("id, name, tag, color, created_by, created_at") : r)),   // logo_at fehlt vor Migration 19e
        supabase.from("club_members").select("club_id, player_id, role, joined_at"),
        supabase.from("players").select("id, nickname, home_club_id"),
        supabase.from("club_requests").select("id, club_id, player_id, kind, status, created_by, created_at, decided_at"),   // fehlt die Tabelle (Migration 19c): leer
      ]);
      if (c.error || m.error) return;
      const home = {};
      (h.data ?? []).forEach((r) => { if (r.home_club_id) home[r.id] = r.home_club_id; });
      setClubData(c.data ?? [], m.data ?? [], home, rq.error ? [] : (rq.data ?? []), h.data ?? []);
    } catch { /* offline: alter Stand bleibt */ }
  }, []);
  useEffect(() => { setClubLoader(loadClubs); }, [loadClubs]);
  // Einladungs-Link /?club=CODE: sobald ein Spieler da ist, beitreten (einmalig), dann Code verwerfen
  useEffect(() => {
    const code = getClubCode();
    if (!code || !player) return;
    clearClubCode();
    supabase.rpc("join_club", { p_code: code }).then(({ data, error }) => {
      if (error) toast(error.message);
      else { toast(t("Du bist dem Club „{name}“ beigetreten.", { name: data?.name || "" })); reloadClubs(); }
    });
  }, [player]);
  // Gast-Uebernahme /?claim=CODE (oder Knopf im Gast-Dashboard): sobald ein echtes Konto da ist, alle Matches des Gastes uebernehmen
  useEffect(() => {
    const code = getClaimCode();
    if (!code || !player || player.is_guest || player.must_change_password) return;
    clearClaimCode();
    supabase.rpc("claim_guest", { p_claim: code }).then(({ data, error }) => {
      if (error) { toast(error.message); return; }
      try { clearGuestSession(); setGuestSess(null); } catch { /* ignore */ }
      toast(t("{n} Matches aus deiner Gast-Zeit wurden in dein Konto übernommen.", { n: data?.matches ?? 0 }));
      loadData();
    });
  }, [player]);
  // Turnier-Einladung /?turnier=ID: wer angemeldet ist (auch frisch registriert), wird sofort fuer das Turnier angemeldet und landet dort.
  useEffect(() => {
    const id = getTurnierInvite();
    if (!id || !player || player.must_change_password || turnierJoinBusy.current) return;
    // Der Wert bleibt gespeichert, bis das Turnier wirklich offen ist (naechster Effekt): ein Neuladen durch ein wartendes Update oder die
    // Startseiten-Weiche wuerde die Navigation sonst verschlucken (der erste Scan landete dann auf einem Hauptmenue). Anmelden ist idempotent.
    turnierJoinBusy.current = true;
    (async () => {
      const { error } = await supabase.rpc("tournament_register", { p_tournament_id: id });
      // Anmeldung nicht mehr moeglich (Turnier laeuft schon)? Wer dabei ist, kommt trotzdem hinein; sonst Fehler zeigen.
      let isIn = !error;
      if (error) {
        const { data: rows } = await supabase.from("tournament_players").select("player_id").eq("tournament_id", id).eq("player_id", player.id);
        isIn = (rows?.length ?? 0) > 0;
      }
      turnierJoinBusy.current = false;
      if (!isIn) { clearTurnierInvite(); toast(error?.message || t("Dieses Turnier wurde nicht gefunden.")); return; }
      // Hat man gerade eine Partie am Tisch, geht es direkt dorthin, sonst ins Turnier.
      const { data: tms } = await supabase.from("tournament_matches")
        .select("id, table_number, player1_id, player2_id, tournament:tournaments!tournament_matches_tournament_id_fkey(discipline, status)")
        .eq("tournament_id", id).eq("is_bye", false).is("match_id", null).not("table_number", "is", null)
        .or(`player1_id.eq.${player.id},player2_id.eq.${player.id}`);
      const mine = (tms ?? []).find((tm) => tm.player1_id && tm.player2_id && tm.tournament?.status === "running");
      if (mine) {
        navPush({ tab: "match", matchTournamentCtx: { tournamentMatchId: mine.id, discipline: mine.tournament?.discipline, player1Id: mine.player1_id, player2Id: mine.player2_id } });
        clearTurnierInvite();
        return;
      }
      toast(error ? t("Du bist im Turnier.") : t("Du bist für das Turnier angemeldet."));
      navPush({ tab: "turnierdetail", tournamentId: id });
    })();
  }, [player, toast, navPush]);
  useEffect(() => {
    const id = getTurnierInvite();
    if (id && tab === "turnierdetail" && tournamentId === id) clearTurnierInvite();
  }, [tab, tournamentId]);
  // Winner-Stays-Einladung /?ws=ID: Angemeldete reihen sich (auch nach dem Start der Runde) selbst ein und landen dort
  const wsJoinBusy = useRef(false);
  useEffect(() => {
    const id = getWsInvite();
    if (!id || !player || player.must_change_password || wsJoinBusy.current) return;
    wsJoinBusy.current = true;
    (async () => {
      const { error } = await supabase.rpc("winner_stays_join_self", { p_session_id: id });
      wsJoinBusy.current = false;
      if (error) { clearWsInvite(); toast(error.message); return; }
      toast(t("Du bist in der Warteschlange."));
      navPush({ tab: "winnerstays", winnerStaysId: id });
    })();
  }, [player, toast, navPush]);
  useEffect(() => {
    const id = getWsInvite();
    if (id && tab === "winnerstays" && winnerStaysId === id) clearWsInvite();
  }, [tab, winnerStaysId]);
  useEffect(() => {
    const vs = getVs();
    if (!vs || !player || players.length === 0) return;
    clearVs();
    const o = players.find((p) => p.id === vs && p.id !== player.id && !p.is_ghost && !p.blocked);
    if (o) { openMatch({ vsOpp: o }); }
    else toast(t("Der gescannte Spieler wurde nicht gefunden."));
  }, [player, players, toast, navPush]);

  const disciplines = useMemo(() => {
    const found = new Set(rangliste.map((r) => r.discipline).filter((d) => d !== "Gesamt" && d !== "Einzel" && !d.includes(":")));
    DEFAULT_DISCIPLINES.forEach((d) => found.add(d));
    found.add(HEYBALL);
    found.add(ONE_POCKET);
    return [...found].sort();
  }, [rangliste]);

  const ratingOf = useCallback((nick, disc = "Gesamt") => {
    const r = rangliste.find((x) => x.nickname === nick && x.discipline === disc);
    return r ? r.rating : 500;
  }, [rangliste]);

  const colorOf = useCallback((nick) => {
    const p = players.find((x) => x.nickname === nick);
    return p?.avatar_color || hashColor(nick);
  }, [players]);

  // Laufendes Saison-Design (lib/seasonSkins.js) zeigt sein Symbol auf der Kugel - fuer alle, aber nur ohne eigenen Avatar:
  // ein gewaehlter Erfolg geht vor (447.1, Nutzer: "lass bei den speziellen Skins die eigenen Avatare zu")
  const badgeOf = useCallback((nick) => {
    const p = players.find((x) => x.nickname === nick);
    if (p?.selected_badge) return p.selected_badge;
    if (p?.theme_key && isSeasonActive(p.theme_key)) return seasonBadgeKey(p.theme_key);
    return null;
  }, [players]);

  const photoOf = useCallback((nick) => {
    const p = players.find((x) => x.nickname === nick);
    if (!p?.avatar_photo_at || !p?.auth_user_id) return null;
    const { data } = supabase.storage.from("avatars").getPublicUrl(`${p.auth_user_id}/avatar.jpg`);
    return `${data.publicUrl}?v=${encodeURIComponent(p.avatar_photo_at)}`;
  }, [players]);

  const badgesOfId = useCallback((id) => badgesByPlayer[id] || new Set(), [badgesByPlayer]);
  // Versteckte Erfolge (Easteregg) erscheinen in keiner Liste, bis der Spieler sie selbst hat; BADGE_INFO kennt sie trotzdem (Popup, Avatar)
  const catalogShown = useMemo(() => catalog.filter((b) => !HIDDEN_BADGE_KEYS.includes(b.badge_key) || badgesByPlayer[player?.id]?.has(b.badge_key)),
    [catalog, badgesByPlayer, player?.id]);
  const findSanta = async () => {
    const { data, error } = await supabase.rpc("find_santa");
    if (!error && data) loadData();
  };

  const MATCH_EXPIRY_DAYS = 7;
  const notExpired = (m) => (Date.now() - new Date(m.played_at)) < MATCH_EXPIRY_DAYS * 86400000;
  const myPendingIds = player
    ? new Set(confirmations.filter((c) => c.player_id === player.id && c.status === "pending").map((c) => c.match_id))
    : new Set();
  const pendingForMe = player
    ? unconfirmed.filter((m) => notExpired(m) && (
        m.player1b_id
          ? myPendingIds.has(m.id)                                   // Doppel: nur wenn ich noch bestätigen muss
          : (m.player1_id === player.id || m.player2_id === player.id) && m.reported_by !== player.id))
    : [];
  const myOpenReports = player
    ? unconfirmed.filter((m) => notExpired(m) && m.reported_by === player.id)
    : [];
  const openChallengesToMe = player
    ? challenges.filter((c) => c.challenged_id === player.id && c.status === "open" && new Date(c.expires_at) > new Date())
    : [];
  // Fuer das Live-Tab-Badge im Hauptmenue: alle aktuellen Herausforderungen
  // (an mich UND von mir), nicht nur die an mich - sonst verschwindet eine
  // gerade verschickte Herausforderung aus der Zaehlung, bis sie beantwortet wird.
  const openChallengesAll = challenges.filter((c) => c.status === "open" && new Date(c.expires_at) > new Date());

  const confirmMatch = async (id, ok) => {
    const { error } = await rpcRetry("confirm_match", { p_match_id: id, p_ok: ok });
    if (error) toast(t("Fehler: ") + error.message);
    else toast(t(ok ? "Match bestaetigt - Ranking wird neu berechnet." : "Match zurueckgewiesen."));
    loadData();
  };

  // Popup "Match bestaetigen": welche offenen Bestaetigungen seit dem Einstieg
  // schon weggeschoben ("Später") wurden. Bewusst NUR im Arbeitsspeicher: jeder
  // Seitenaufruf (App-Start, Update-Reload, Neuladen) zaehlt als neuer Einstieg
  // und zeigt das Popup erneut, solange etwas offen ist (Nutzer-Feedback
  // 2026-10-04). Ebenso das Zurueckkehren aus dem Hintergrund nach >= 2 Minuten.
  // Neu eintreffende Matches (andere ids) loesen es sofort aus.
  const [pendingSeen, setPendingSeen] = useState([]);
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (document.visibilityState === "hidden") { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt >= 2 * 60000) setPendingSeen([]);
      hiddenAt = 0;
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  const dismissPending = useCallback(() => {
    setPendingSeen((prev) => [...new Set([...prev, ...pendingForMe.map((m) => m.id)])]);
  }, [pendingForMe]);
  // Tutorial (lib/tutorial/, components/TutorialOverlay.jsx): tutorialRun =
  // { steps, news } waehrend es laeuft. Automatisch nur auf Hauptbildschirmen
  // und wenn kein anderes Popup offen ist; neue Nutzer bekommen die ganze Tour,
  // Bestehende nach einem Update nur die ungesehenen Schritte. Einmal pro
  // Seitenaufruf geprueft (tutorialCheckedRef), danach nur noch auf Wunsch
  // ("Tutorial ansehen" im Profil).
  const [tutorialRun, setTutorialRun] = useState(null);
  const tutorialCheckedRef = useRef(false);
  const tutorialBlocked = !player || !initialLoadDone || !MAIN_TABS.includes(tab) || mustUpdate
    || !!celebrate || !!tourneyReady || !!wsReady || !!draftOffer;
  useEffect(() => {
    if (tutorialCheckedRef.current || tutorialBlocked || tutorialRun) return undefined;
    const timer = setTimeout(() => {
      tutorialCheckedRef.current = true;
      const hasOwnMatch = matches.some((m) => [m.player1_id, m.player1b_id, m.player2_id, m.player2b_id].includes(player.id));
      const run = initialRun(player.id, hasOwnMatch);
      if (run.steps.length > 0) { setTutorialRun(run); setStartPopupShown(true); }
    }, 1200);   // kurz warten, damit die Startseite zuerst zu sehen ist
    return () => clearTimeout(timer);
  }, [tutorialBlocked, tutorialRun, player, matches]);
  const startTutorial = useCallback((onlyId) => {
    const only = typeof onlyId === "string" ? TUTORIAL_STEPS.filter((st) => st.id === onlyId) : null;
    setTutorialRun({ steps: only && only.length ? only : TUTORIAL_STEPS, news: false });
  }, []);
  const finishTutorial = useCallback(() => {
    if (tutorialRun && player) markSeen(player.id, tutorialRun.steps.map((s) => s.id));
    setTutorialRun(null);
  }, [tutorialRun, player]);
  // "Neu in dieser Version" (lib/releaseNotes.js): einmal pro Seitenaufruf nach einem Update, wartet
  // auf Tutorial und andere Popups. Wer gerade die volle Tour bekommt, sieht es nicht.
  const [newsItems, setNewsItems] = useState(null);
  // Neues Layout: hoechstens EIN Popup beim Start (Tutorial oder Neuigkeiten, danach kein Bestaetigungs-Popup mehr - der Hinweis in
  // Statistik/Profil bleibt). newsDot = ungelesene Neuigkeiten ohne Popup (Punkt am Menue, verschwindet mit "Was ist neu?").
  const [startPopupShown, setStartPopupShown] = useState(false);
  const [newsDot, setNewsDot] = useState(false);
  // Effekte der Saison-Designs (lib/seasonFx.js): Schalter pro Geraet, die Einstellungen melden Aenderungen per "season-fx"
  const [fxPrefs, setFxPrefs] = useState(() => ({ on: getSeasonFx(), tilt: getSeasonTilt() }));
  useEffect(() => {
    const re = () => setFxPrefs({ on: getSeasonFx(), tilt: getSeasonTilt() });
    window.addEventListener("season-fx", re);
    return () => window.removeEventListener("season-fx", re);
  }, []);
  useEffect(() => {
    const off = () => setNewsDot(false);
    window.addEventListener("release-seen", off);
    return () => window.removeEventListener("release-seen", off);
  }, []);
  const newsCheckedRef = useRef(false);
  useEffect(() => {
    if (tutorialRun && !tutorialRun.news && !newsCheckedRef.current) { newsCheckedRef.current = true; markReleaseSeen(); }
  }, [tutorialRun]);
  useEffect(() => {
    if (newsCheckedRef.current || tutorialBlocked || tutorialRun || !!draftOffer) return undefined;
    const timer = setTimeout(() => {
      newsCheckedRef.current = true;
      const items = pendingReleaseItems();
      if (items.length === 0) return;
      // Neues Layout (445.4): nur Wichtiges kommt als Popup; sonst ein Punkt am Menue/Einstellungen ("Was ist neu?" markiert gesehen)
      if (NEW_LAYOUT && !items.some((x) => x.important)) { setNewsDot(true); return; }
      setNewsItems(items);
      setStartPopupShown(true);
    }, 2200);
    return () => clearTimeout(timer);
  }, [tutorialBlocked, tutorialRun, draftOffer]);
  const closeNews = () => { markReleaseSeen(); setNewsItems(null); };
  // Einmalige Wahl Tab-Freak / Doomscroller: erst wenn kein anderes Popup und kein Tutorial offen ist, nur wenn auf diesem Geraet
  // noch nie gewaehlt wurde (neues Geraet; nach "Alle Einstellungen zuruecksetzen" oeffnet es direkt, siehe resetMenuLocal).
  useEffect(() => {
    if (listChoiceOpen || tutorialBlocked || tutorialRun || newsItems || hasListModeChoice()) return undefined;
    const id = setTimeout(() => setListChoiceOpen(true), 1500);
    return () => clearTimeout(id);
  }, [listChoiceOpen, tutorialBlocked, tutorialRun, newsItems]);
  // Saison-Design anbieten (445.7, lib/seasonSkins.js seasonToOffer): einmal je Saison-Fenster, nach Tutorial/Neuigkeiten, nur auf
  // Hauptseiten. Im neuen Layout zaehlt es als das EINE Start-Popup (kommt also nicht, wenn schon Neuigkeiten kamen - dann beim
  // naechsten Start). Ja wie Nein werden gemerkt; aendern geht jederzeit unter Einstellungen -> Aussehen.
  const [seasonOffer, setSeasonOffer] = useState(null);
  const seasonCheckedRef = useRef(false);
  const seasonTimerRef = useRef(null);
  // Ein Timer, der NICHT bei jeder Aenderung neu startet (player/loadGen aendern sich bei jedem Nachladen - so lief er nie ab):
  // gestartet, sobald nichts blockiert; geprueft wird erst beim Ausloesen mit den aktuellen Werten aus dem Ref.
  const seasonBlocked = !player || !!tutorialRun || !!newsItems || !!draftOffer || mustUpdate || !MAIN_TABS.includes(tab) || (NEW_LAYOUT && startPopupShown);
  const seasonStateRef = useRef({});
  seasonStateRef.current = { player, blocked: seasonBlocked };
  useEffect(() => {
    if (seasonCheckedRef.current || seasonTimerRef.current || seasonBlocked) return;
    // 3,2 s: nach der Neuigkeiten-Pruefung (2,2 s), damit ein Neuigkeiten-Popup Vorrang hat
    seasonTimerRef.current = setTimeout(() => {
      seasonTimerRef.current = null;
      const st = seasonStateRef.current;
      if (seasonCheckedRef.current || st.blocked) return;   // spaeter erneut, sobald seasonBlocked wieder false wird
      seasonCheckedRef.current = true;
      const sOffer = seasonToOffer(st.player);
      if (sOffer) { setSeasonOffer(sOffer); setStartPopupShown(true); }
    }, 3200);
  }, [seasonBlocked]);
  useEffect(() => () => clearTimeout(seasonTimerRef.current), []);
  const answerSeasonOffer = async (use) => {
    const s = seasonOffer;
    setSeasonOffer(null);
    if (!s || !player) return;
    markSeasonOffered(player.id, s.key);
    if (!use) { toast(t("Du findest es jederzeit unter Einstellungen → Aussehen.")); return; }
    // iPhone: die Sensor-Erlaubnis fuer den Effekt geht nur aus einem Tipp heraus - also hier
    if (getSeasonTilt() && tiltNeedsPermission()) requestTiltPermission();
    const custom = seasonCustomFor(player.theme_key, player.theme_custom);
    applyTheme(s.key, custom);
    await setTheme(s.key, custom);
  };
  const showPendingPopup = !!player && pendingPopupOn && !newsItems && !seasonOffer && !(NEW_LAYOUT && startPopupShown) && MAIN_TABS.includes(tab) && !mustUpdate && !tutorialRun
    && !celebrate && !tourneyReady && !wsReady && !draftOffer
    && pendingForMe.some((m) => !pendingSeen.includes(m.id));

  // "Planung wird live" (428.1): ist der Zeitpunkt einer eigenen (oder zugesagten) Planung erreicht - abzueglich des in den
  // Einstellungen gewaehlten Vorlaufs -, fragt ein Popup, ob daraus eine Live-Anzeige werden soll. Pro Planung nur einmal.
  const { list: locListR, planLoc: planLocR, planTime: planTimeR, planPos: planPosR } = useLocations();
  const [planDue, setPlanDue] = useState(null);
  const [planTick, setPlanTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPlanTick((n) => n + 1), 30000);
    const vis = () => { if (document.visibilityState === "visible") setPlanTick((n) => n + 1); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", vis); };
  }, []);
  useEffect(() => {
    if (!player || planDue) return;
    const { lead, time: defTime } = getPlanRemind();
    if (lead == null) return;
    const hit = plannings.find((p) => {
      if (p.player_id !== player.id && !p.replies?.some((r) => r.player_id === player.id)) return false;
      const tm = planTimeR?.[p.id] || defTime;
      return isPlanDue(p, tm, lead) && !isPlanSeen(p, tm);
    });
    if (hit) setPlanDue(hit);
  }, [plannings, player, planDue, planTick, planTimeR]);
  const dismissPlanDue = () => {
    if (planDue) markPlanSeen(planDue, planTimeR?.[planDue.id] || getPlanRemind().time);
    setPlanDue(null);
  };
  const iAmLive = !!player && pings.some((p) => p.player_id === player.id);
  const showPlanDue = !!planDue && !!player && !newsItems && MAIN_TABS.includes(tab) && !mustUpdate && !tutorialRun
    && !celebrate && !tourneyReady && !wsReady && !draftOffer && !showPendingPopup;

  const selectBadge = async (badgeKey) => {
    const { data, error } = await supabase.rpc("select_badge", { p_badge_key: badgeKey });
    if (error) { toast(t("Fehler: ") + error.message); return false; }
    setPlayer(data);
    toast(t(badgeKey ? "Erfolg als Avatar gesetzt." : "Wieder deine Kugel."));
    loadData();
    return true;
  };

  const setTheme = async (themeKey, themeCustom) => {
    const { data, error } = await supabase.rpc("set_theme", { p_theme_key: themeKey, p_theme_custom: themeCustom ?? null });
    if (error) {
      // Saison-Design ohne Migration 2026-12-15_season_skins.sql: nur auf diesem Geraet fuer diese Sitzung
      toast(/Farbthema|theme_key/.test(error.message) ? t("Saison-Designs sind noch nicht freigeschaltet.") : t("Fehler: ") + error.message);
      return;
    }
    setPlayer(data);
    setPlayers((ps) => ps.map((p) => (p.id === data.id ? { ...p, theme_key: data.theme_key } : p)));
  };

  const setStartTab = async (startTab) => {
    const { data, error } = await supabase.rpc("set_start_tab", { p_start_tab: startTab });
    if (error) { toast(t("Fehler: ") + error.message); return; }
    setPlayer(data);
  };

  // Kartenreihenfolge (Drag & Drop, siehe StatistikScreen.jsx/SortableCard.jsx)
  // - Rueckgabewert statt "fire and forget" wie bei setTheme/setStartTab: der
  // Aufrufer setzt die Reihenfolge lokal schon optimistisch, bevor die Antwort
  // da ist, und muss bei einem Fehler wissen, ob er das wieder rueckgaengig
  // machen muss.
  // Kennt set_card_layout den Bildschirm noch nicht (supabase/2026-12-05f_card_layout_screens.sql fehlt), bleibt die Reihenfolge
  // ohne Fehlermeldung auf diesem Geraet (lib/cardLayout.js saveLocalCardLayout); mit der Migration geht sie wieder ans Profil.
  const setCardLayout = async (screen, layout) => {
    const { data, error } = await supabase.rpc("set_card_layout", { p_screen: screen, p_layout: layout });
    if (error && /Unbekannte Ansicht/.test(error.message || "")) { saveLocalCardLayout(screen, layout); return true; }
    if (error) { toast(t("Fehler: ") + error.message); return false; }
    clearLocalCardLayout(screen);
    setPlayer(data);
    return true;
  };
  const resetCardLayout = async (screen = null) => {
    const { data, error } = await supabase.rpc("reset_card_layout", { p_screen: screen });
    if (error) { toast(t("Fehler: ") + error.message); return false; }
    setPlayer(data);
    return true;
  };

  const saveProfile = async (nick, color, motto) => {
    const { data, error } = await supabase.rpc("update_profile", {
      p_nickname: nick, p_avatar_color: color, p_motto: motto || null,
    });
    if (error) { toast(t("Fehler: ") + error.message); return false; }
    setPlayer(data);
    toast(t("Profil gespeichert."));
    loadData();
    return true;
  };

  const createPing = async (loc, msg, hours, coords) => {
    const { error } = await supabase.rpc("create_ping", {
      p_location: loc.trim(), p_message: msg.trim() || null, p_hours: hours,
      // eigener Standort ohne Lokal (supabase/2026-10-28d_ping_position.sql)
      ...(coords ? { p_lat: coords.lat, p_lng: coords.lng } : {}),
    });
    if (error) toast(t("Fehler: ") + error.message);
    else toast(t("Du bist jetzt live!"));
    loadData();
  };
  const closePing = async () => {
    const { error } = await supabase.rpc("close_ping");
    if (error) toast(t("Fehler: ") + error.message);
    else toast(t("Live-Eintrag beendet."));
    loadData();
  };
  const replyPing = async (id, msg) => {
    const { error } = await supabase.rpc("reply_ping", { p_ping_id: id, p_message: msg.trim() || null });
    if (error) toast(t("Fehler: ") + error.message);
    else toast(t("Zusage gesendet!"));
    loadData();
  };
  const unreplyPing = async (id) => {
    const { error } = await supabase.rpc("unreply_ping", { p_ping_id: id });
    if (error) toast(t("Fehler: ") + error.message);
    loadData();
  };

  // eigener Ort ohne Lokal (supabase/2026-11-03b_planning_position.sql): nur senden, wenn gesetzt
  const planPosArgs = (pos) => (pos?.text ? { p_place_text: pos.text, ...(pos.lat != null ? { p_lat: pos.lat, p_lng: pos.lng } : {}) } : {});
  // Fehlt die Migration fuer den Ort (RPC kennt p_place_text nicht), wird ohne Ort gespeichert statt zu scheitern
  const rpcPlanning = async (name, args, pos) => {
    let r = await supabase.rpc(name, { ...args, ...planPosArgs(pos) });
    if (r.error && pos?.text && /function|schema cache|p_place_text/i.test(r.error.message || "")) r = await supabase.rpc(name, args);
    return r;
  };
  const createPlanning = async (date, msg, locId, time, pos) => {
    const { error } = await rpcPlanning("create_planning", { p_planned_date: date, p_message: msg.trim() || null, ...(locId ? { p_location_id: locId } : {}), ...(time ? { p_planned_time: time } : {}) }, pos);
    if (error) toast(t("Fehler: ") + error.message);
    else toast(t("Planung eingetragen!"));
    loadData();
    loadLocations(true);
  };
  const updatePlanning = async (id, date, msg, locId, time, pos) => {
    const { error } = await rpcPlanning("update_planning", { p_planning_id: id, p_planned_date: date, p_message: msg.trim() || null, ...(locId ? { p_location_id: locId } : {}), ...(time ? { p_planned_time: time } : {}) }, pos);
    if (error) toast(t("Fehler: ") + error.message);
    else toast(t("Planung geändert."));
    loadData();
    loadLocations(true);
  };
  const deletePlanning = async (id, quiet) => {
    const { error } = await supabase.rpc("close_planning", { p_planning_id: id });
    if (error) toast(t("Fehler: ") + error.message);
    else if (!quiet) toast(t("Planung geloescht."));
    loadData();
  };
  const replyPlanning = async (id, msg) => {
    const { error } = await supabase.rpc("reply_planning", { p_planning_id: id, p_message: msg.trim() || null });
    if (error) toast(t("Fehler: ") + error.message);
    else toast(t("Zusage gesendet!"));
    loadData();
  };
  const unreplyPlanning = async (id) => {
    const { error } = await supabase.rpc("unreply_planning", { p_planning_id: id });
    if (error) toast(t("Fehler: ") + error.message);
    loadData();
  };

  const createChallenge = async (playerId, message, locationId) => {
    const { data, error } = await supabase.rpc("create_challenge", { p_challenged_id: playerId, p_message: message || null });
    if (error) toast(t("Fehler: ") + error.message);
    else {
      toast(t("Herausforderung gesendet!"));
      // Ortsvorschlag (supabase/2026-10-28b_challenge_location.sql); fehlt die Migration, bleibt das Duell ohne Ort
      if (locationId && data?.id) await supabase.rpc("set_challenge_location", { p_challenge_id: data.id, p_location_id: locationId });
    }
    loadData();
  };
  const editChallengeMessage = async (id, message) => {
    const { error } = await supabase.rpc("edit_challenge_message", { p_challenge_id: id, p_message: message });
    if (error) toast(t("Fehler: ") + error.message);
    loadData();
  };
  const replyToChallenge = async (id, reply) => {
    const { error } = await supabase.rpc("reply_to_challenge", { p_challenge_id: id, p_reply: reply });
    if (error) toast(t("Fehler: ") + error.message);
    loadData();
  };
  const cancelChallenge = async (id) => {
    const { error } = await supabase.rpc("cancel_challenge", { p_challenge_id: id });
    if (error) toast(t("Fehler: ") + error.message);
    loadData();
  };
  const declineChallenge = async (id) => {
    const { error } = await supabase.rpc("decline_challenge", { p_challenge_id: id });
    if (error) toast(t("Fehler: ") + error.message);
    loadData();
  };

  const openProfile = (nick) => navPush({ tab: "fremdprofil", profileName: nick });
  const openProtokoll = (m) => navPush({ tab: "protokoll", protokollMatch: m, protokollBackTab: tab });
  const startMatchVs = (opponent) => openMatch({ vsOpp: opponent });
  // Push-Abo vor dem Abmelden loeschen (braucht noch die Sitzung) - sonst
  // bekaeme dieses Geraet weiter die Nachrichten des abgemeldeten Spielers.
  // Die Stufe selbst bleibt stehen; nach dem naechsten Anmelden legt
  // syncPush() das Abo fuer den dann angemeldeten Spieler neu an.
  const logout = async () => {
    if (notifyMode === "push") await disablePush();
    await supabase.auth.signOut(); navReplace({ tab: "stats" });
  };

  const submitFeedback = async (category, message) => {
    let { error } = await supabase.rpc("submit_feedback", { p_category: category, p_message: message });
    // Ohne die Migration 2027-01-01_feedback_categories.sql kennt die DB Lob/Kritik noch nicht (23514 = Pruefregel)
    if (error?.code === "23514") ({ error } = await supabase.rpc("submit_feedback", { p_category: "other", p_message: `[${feedbackLabel(category)}] ${message}` }));
    if (error) { toast(t("Fehler: ") + error.message); return false; }
    toast(t("Danke für dein Feedback!"));
    return true;
  };
  const deleteAccount = async () => {
    // Profilfoto zuerst ueber die Storage-API entfernen - ein direktes
    // SQL-DELETE auf storage.objects blockiert Supabase inzwischen (siehe
    // 2026-09-09d_fix_avatar_storage_delete.sql). Muss VOR dem RPC-Aufruf
    // passieren, da dieser auth_user_id auf null setzt und danach die
    // "avatar_delete_own"-Policy nicht mehr greift.
    if (player?.id) await supabase.storage.from("avatars").remove([`${player.id}.jpg`]);
    const { error } = await supabase.rpc("self_delete_account");
    if (error) { toast(t("Fehler: ") + error.message); return; }
    await supabase.auth.signOut();
    navReplace({ tab: "stats" });
  };

  if (!authReady) {
    return (<div className="stage"><div className="phone"><div className="center-load">{t("Lade ...")}</div></div>
      {splash && <SplashScreen ready={false} userId={null} onDone={closeSplash} onOff={() => setSplash(false)} />}</div>);
  }

  // Menuepunkte aus dem Katalog (lib/features.js); hier steht nur, was Laufzeitdaten braucht: Zaehler, Aktiv-Zustand, Sonderaktionen
  // Kachel "Aktuell": Zahl der neuen Matches seit dem letzten Besuch ("Neu", solange die Seite nie offen war)
  const newsSince = player ? readNewsSeen(player.id) : null;
  const newsCount = !player || tab === "aktuell" ? 0 : !newsSince ? t("Neu") : newsMatches(matches).filter((m) => new Date(m.played_at) > new Date(newsSince)).length;
  const menuBadges = {
    news: newsCount,
    stats: pendingForMe.length,
    turnier: tourneyReadyList.length + wsReadyList.length,
    live: pings.length + openChallengesAll.length + plannings.length,
    clubs: clubPostCount,
    settings: player?.role === "admin" && unconfirmed.length ? unconfirmed.length : newsDot ? t("Neu") : 0,
  };
  const menuRun = { turnier: openTurniereMenu };
  // "Ich" leuchtet auch bei seinen Kapiteln - bei den Erfolgen nur, solange sie nicht selbst in der Leiste stehen
  const ichTabs = !NEW_LAYOUT ? [] : barOrder(menuPrefs).includes("achievements") ? ["zahlen"] : ["zahlen", "erfolge"];
  const menuMeta = Object.fromEntries(FEATURES.map((f) => [f.id, {
    icon: f.icon, label: labelOf(f.id, NEW_LAYOUT), tour: f.tour, badge: menuBadges[f.id],
    on: !!f.tab && (tab === f.tab || !!f.also?.includes(tab) || (f.id === "profil" && ichTabs.includes(tab))),
    run: menuRun[f.id] || (() => navPush({ tab: f.tab })),
  }]));
  const orderedEntries = menuPrefs.order.filter((id) => !hiddenInLayout(id) && isAvailable(id, { admin: player?.role === "admin", clubs: clubsMenu.loaded })).map((id) => ({ id, ...menuMeta[id] }));
  const pinnedEntries = orderedEntries.slice(0, MAX_PINNED);
  // Neues Layout: "Ich" = Identitaet, Zahlen und Erfolge als drei Kapitel EINES Bereichs (445.4). Jedes Kapitel bleibt ein eigener Tab
  // (Deep-Links wie "zahlen"/"erfolge" funktionieren weiter), die Leiste wechselt per navReplace.
  const ichBar = NEW_LAYOUT ? (
    <SegmentBar segments={[{ id: "profil", label: t("Überblick") }, { id: "zahlen", label: t("Zahlen§Ich") }, { id: "erfolge", label: t("Erfolge") }]}
      active={tab} onChange={(id) => { if (id !== tab) navReplace({ tab: id }); }} label={t("Bereich")} />
  ) : null;

  // Avatare im Startbild: nur fuer Mitglieder, sobald die Spielerliste da ist; ohne Konto Kugel aus dem gekuerzten Namen
  const splashAvatar = (nick) => (players.some((p) => p.nickname === nick) ? { color: colorOf(nick), badge: badgeOf(nick), photo: photoOf(nick) } : null);

  // Podest und eigener Platz fuer das Startbild: Gesamt-Rating wie die Rangliste (aktiv, nicht ruhend, ohne Gaeste)
  const splashStandings = () => {
    if (!player || !rangliste.length) return { top: null, me: null };
    const out = new Set(players.filter((p) => p.is_guest || p.is_ghost || p.blocked).map((p) => p.nickname));
    const list = rangliste.filter((r) => r.discipline === "Gesamt" && r.aktiv && !r.ruhend && r.spiele > 0 && !out.has(r.nickname))
      .sort((a, b) => b.rating - a.rating || a.nickname.localeCompare(b.nickname))
      .map((r) => ({ name: r.nickname, rating: r.rating }));
    const i = list.findIndex((r) => r.name === player.nickname);
    return { top: list.slice(0, 3), me: i < 0 ? null : { place: i + 1, rating: list[i].rating } };
  };

  return (
    <div className="stage">
      {splash && <SplashScreen ready userId={session?.user?.id ?? null} avatarOf={splashAvatar} standings={session ? splashStandings() : null}
        onDone={closeSplash} onOff={() => setSplash(false)} onJoin={() => { closeSplash(); showcase.close(); }} onLook={() => { closeSplash(); showcase.open(); }} />}
      <div className={"phone" + (session && player && !player.must_change_password ? " app" : "")}>
        {!session && (turnierLogin ? <LoginScreen />
          : showcase.page ? (
              <Suspense fallback={<div className="center-load">{t("Lädt …")}</div>}>
                <ShowcaseScreen page={showcase.page} onPage={showcase.show} onClose={showcase.close} lang={getLang()} onLang={changeLang} />
              </Suspense>
            )
          : turnierInvite && !(guestSess && guestSess.kind !== "ws" && guestSess.tournamentId === turnierInvite)
            ? <TurnierInviteScreen tournamentId={turnierInvite} onLogin={() => setTurnierLogin(true)}
                onGuest={(g) => { setGuestSession(g); setGuestSess(getGuestSession()); }}
                onDone={() => { clearTurnierInvite(); setTurnierInvite(null); }} />
            : wsInvite && !(guestSess && guestSess.kind === "ws" && guestSess.tournamentId === wsInvite)
              ? <TurnierInviteScreen kind="ws" tournamentId={wsInvite} onLogin={() => setTurnierLogin(true)}
                  onGuest={(g) => { setGuestSession(g); setGuestSess(getGuestSession()); }}
                  onDone={() => { clearWsInvite(); setWsInvite(null); }} />
              : guestSess
                ? (guestSess.kind === "ws"
                    ? <GuestWsScreen session={guestSess} onSession={(g) => { setGuestSession(g); setGuestSess(getGuestSession()); }} onLogin={() => setTurnierLogin(true)} onForget={() => { clearGuestSession(); setGuestSess(null); }} />
                    : <GuestTournamentScreen session={guestSess} onSession={(g) => { setGuestSession(g); setGuestSess(getGuestSession()); }} onLogin={() => setTurnierLogin(true)} onForget={() => { clearGuestSession(); setGuestSess(null); }} />)
                : <LoginScreen onShowcase={showcase.open} />)}

        {session && !playerChecked && !loadErr && <div className="center-load">{t("Lade Profil ...")}</div>}

        {session && loadErr && !player && (
          <div className="center-load" style={{ flexDirection: "column", gap: 12, textAlign: "center", padding: "0 24px" }}>
            <b>{t("Keine Verbindung")}</b>
            <span className="hint">{t("Dein Profil konnte nicht geladen werden. Prüfe deine Internetverbindung und versuche es erneut.")}</span>
            <button className="btn primary" onClick={() => window.location.reload()}>{t("Erneut versuchen")}</button>
          </div>
        )}

        {session && playerChecked && !player && (
          <NicknameScreen existingPlayers={players}
            onRegistered={(p) => { setPlayer(p); toast(t("Willkommen, {name}!", { name: p.nickname })); }} />
        )}

        {session && player && player.must_change_password && (
          <ForcePasswordScreen
            onDone={() => setPlayer({ ...player, must_change_password: false })}
            onLogout={logout}
          />
        )}

        {session && player && mustUpdate && !LIVE_ENTRY_TABS.includes(tab) && (
          <div className="celebrate-overlay force-update">
            <div className="celebrate-card">
              <div className="celebrate-head">{t("Update erforderlich")}</div>
              <p className="hint">{t("Diese Version der App ist veraltet. Die neue Version wird geladen ...")}</p>
              <p className="hint">{t("Falls das nicht klappt: App komplett schließen und neu öffnen.")}</p>
              <button className="btn primary" onClick={() => (needReload
                ? persistNavAndUpdate(currentNavState, updateServiceWorker)
                : window.location.reload())}>{t("Jetzt neu laden")}</button>
            </div>
          </div>
        )}

        {session && player && !player.must_change_password && !initialLoadDone && <div className="center-load">{t("Lade ...")}</div>}

        {session && player && !player.must_change_password && initialLoadDone && (
          <>
            <ConfirmHost />
            <ClubMembersHost me={player} rangliste={rangliste} matches={matches} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} onOpenProfile={openProfile} toast={toast} />
            {celebrate && (
              <div className="celebrate-overlay" onClick={() => setCelebrate(null)}>
                <div className="celebrate-card scrolls" onClick={(e) => e.stopPropagation()}>
                  <div className="celebrate-head"><Emoji e="🎉" /> {t(celebrate.length > 1 ? "Neue Erfolge!" : "Neuer Erfolg!")}</div>
                  <div className="celebrate-list">
                    {celebrate.map((k) => {
                      const info = badgeInfo(k);
                      return (
                        <div key={k} className="celebrate-item">
                          <div className="celebrate-emoji"><Emoji e={info.emoji} /></div>
                          <div className="celebrate-txt">
                            <span className="celebrate-name">{t(info.name)}</span>
                            <span className="celebrate-desc">{t(info.description)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <button className="btn primary" onClick={() => setCelebrate(null)}>{t("Super!")}</button>
                </div>
              </div>
            )}
            {draftOffer && !LIVE_ENTRY_TABS.includes(tab) && (() => {
              const d = describeDraft(draftOffer);
              return (
                <div className="celebrate-overlay">
                  <div className="celebrate-card">
                    <div className="celebrate-head">{t("Unfertiges Match")}</div>
                    <p className="hint">{t("Gegen {opp} · {disc} · Stand {score}", { opp: d.opponent, disc: t(d.discipline), score: d.score })}</p>
                    <p className="hint">{t("Die App wurde während der Eingabe neu gestartet. Noch nichts davon ist gemeldet.")}</p>
                    <button className="btn primary" onClick={resumeMatch}>{t("Fortsetzen")}</button>
                    <button className="btn ghost" onClick={discardDraft}>{t("Verwerfen")}</button>
                  </div>
                </div>
              );
            })()}
            {/* Offene Bestaetigungen als Popup (Nutzer-Feedback 2026-10-01: die
                unauffaellige Ansicht im Profil finden die Leute offenbar nicht).
                Erscheint auf den Hauptmenuepunkten, sobald es etwas Neues zu
                bestaetigen gibt, und laesst sich mit "Später" fuer diese
                Sitzung wegschieben (sessionStorage - beim naechsten App-Start
                kommt es wieder, solange das Match noch offen ist). Passt/Falsch
                gehen direkt von hier. Wartet, bis ein anderes Popup (Erfolg,
                "Du bist dran", Entwurf) weg ist, damit nichts uebereinander liegt. */}
            {showPlanDue && (() => {
              const place = locListR.find((l) => l.id === planLocR?.[planDue.id]);
              const tm = planTimeR?.[planDue.id] || getPlanRemind().time;
              const own = planDue.player_id === player.id;
              // Live gehen macht aus der eigenen Planung die Live-Anzeige (die Planung wird geschlossen); wer NICHT live geht,
              // dessen eigene Planung wird geloescht. Eine fremde Planung (nur zugesagt) bleibt, es wird nur nicht mehr gefragt.
              const goLive = () => {
                const p = planDue;
                dismissPlanDue();
                const pp = planPosR?.[p.id];
                if (place) { createPing(place.name, p.message || "", 3, null); if (own) deletePlanning(p.id, true); }
                else if (pp) { createPing(pp.place_text, p.message || "", 3, pp.lat != null ? { lat: pp.lat, lng: pp.lng } : null); if (own) deletePlanning(p.id, true); }
                else { navPush({ tab: "live" }); toast(t("Wähle in Live noch einen Ort, dann bist du sichtbar.")); }
              };
              const notLive = () => {
                const p = planDue;
                dismissPlanDue();
                if (own) deletePlanning(p.id);
              };
              return (
                <div className="celebrate-overlay">
                  <div className="celebrate-card pending-card" onClick={(e) => e.stopPropagation()}>
                    <div className="plr-popup-ico" aria-hidden="true"><Emoji e="📅" /> → <Emoji e="🔴" /></div>
                    <div className="celebrate-head">{own ? t("Deine Planung ist jetzt aktuell") : t("Eine Planung, bei der du interessiert bist, ist jetzt aktuell")}</div>
                    <p className="hint" style={{ marginTop: -6, marginBottom: 12 }}>
                      {own ? "" : `${planDue.player.nickname} · `}{fmtDate(planDue.planned_date)} · {tm}{place ? ` · ${place.name}` : planPosR?.[planDue.id] ? ` · ${planPosR[planDue.id].place_text}` : ""}
                      {iAmLive ? " · " + t("Du bist schon live.") : ""}
                    </p>
                    {own && <p className="hint" style={{ marginTop: -4, marginBottom: 12 }}>{t("Gehst du nicht live, wird die Planung gelöscht.")}</p>}
                    <div className="confirm-actions">
                      {!iAmLive && <button className="chip-btn ok" onClick={goLive}><Radio size={15} /> {t("Live gehen")}</button>}
                      <button className="chip-btn no" onClick={notLive}>{own ? t("Planung löschen") : t("Nicht jetzt")}</button>
                    </div>
                  </div>
                </div>
              );
            })()}
            {showPendingPopup && (
              <div className="celebrate-overlay" onClick={dismissPending}>
                <div className="celebrate-card pending-card" onClick={(e) => e.stopPropagation()}>
                  <div className="pending-burst" aria-hidden="true"><Emoji e="🎱" /></div>
                  <div className="celebrate-head">
                    {pendingForMe.length === 1 ? t("Ein Match wartet auf deine Bestätigung") : t("{n} Matches warten auf deine Bestätigung", { n: pendingForMe.length })}
                  </div>
                  <p className="hint" style={{ marginTop: -6, marginBottom: 12 }}>{t("Stimmt das gemeldete Ergebnis? Haken = bestätigen, Kreuz = zurückweisen. Ohne Bestätigung zählt das Match nicht fürs Rating.")}</p>
                  <div className="pending-list">
                    {pendingForMe.map((m) => {
                      const dbl = isDoubles(m);
                      const other = dbl ? null : (m.player1_id === player.id ? m.p2.nickname : m.p1.nickname);
                      const myScore = m.player1_id === player.id ? m.score1 : m.score2;
                      const otherScore = m.player1_id === player.id ? m.score2 : m.score1;
                      const hasLog = m.run_log?.length > 0;
                      return (
                        <div key={m.id} className="pending-item">
                          <div className="pending-main">
                            {!dbl && <Ball nick={other} color={colorOf(other)} label={initials(other)} badge={badgeOf(other)} photo={photoOf(other)} size={40} />}
                            <div className="celebrate-txt">
                              <span className="celebrate-name">
                                {dbl
                                  ? <>{mSide(m, 1)} <b>{m.score1}:{m.score2}</b> {mSide(m, 2)}</>
                                  : <>{other} {t("meldet ein")} <b>{otherScore}:{myScore}</b> {t("gegen dich")}</>}
                              </span>
                              <span className="celebrate-desc">{dbl ? `${t("Doppel")} · ` : ""}{t(m.discipline)} · {fmtDate(m.played_at)}</span>
                            </div>
                          </div>
                          <div className="confirm-actions">
                            {hasLog && (
                              <button className="chip-btn" onClick={() => { dismissPending(); openProtokoll(m); }}
                                aria-label={t("Protokoll ansehen")} title={t("Protokoll ansehen")}><FileText size={15} /></button>
                            )}
                            <ConfirmRoundButtons onYes={() => confirmMatch(m.id, true)} onNo={() => confirmMatch(m.id, false)} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <button className="btn ghost" style={{ marginTop: 14 }} onClick={dismissPending}>{t("Später")}</button>
                </div>
              </div>
            )}
            {tourneyReady && notifyMode !== "off" && tab !== "match" && !parkedMatch && !celebrate && (() => {
              const iAmP1 = tourneyReady.player1_id === player.id;
              const oppName = (iAmP1 ? tourneyReady.player2 : tourneyReady.player1)?.nickname;
              return (
                <div className="celebrate-overlay" onClick={dismissTourneyReady}>
                  <div className="celebrate-card" onClick={(e) => e.stopPropagation()}>
                    <div className="celebrate-head"><Emoji e="🎱" /> {t("Du bist dran!")}</div>
                    <p className="hint" style={{ marginTop: -6, marginBottom: 14 }}>{tourneyReady.tournament?.name}</p>
                    <div className="celebrate-item">
                      <Ball nick={oppName} color={colorOf(oppName)} label={initials(oppName)} badge={badgeOf(oppName)} photo={photoOf(oppName)} size={40} />
                      <div className="celebrate-txt">
                        <span className="celebrate-name">{t("gegen {name}", { name: oppName || "?" })}</span>
                        <span className="celebrate-desc">
                          {tourneyReady.table_number != null ? `${t("Tisch")} ${tourneyReady.table_number}` : t("Tisch wird noch zugeteilt")}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
                      <button className="btn ghost" style={{ width: "auto", flex: 1, marginTop: 0 }} onClick={dismissTourneyReady}>{t("Später")}</button>
                      <button className="btn primary" style={{ width: "auto", flex: 1 }} onClick={goToTourneyReady}>{t("Zum Turnier")}</button>
                    </div>
                  </div>
                </div>
              );
            })()}
            {wsReady && notifyMode !== "off" && tab !== "match" && !parkedMatch && tab !== "winnerstays" && !celebrate && !tourneyReady && (() => {
              const nameOfId = (id) => players.find((p) => p.id === id)?.nickname;
              const oppName = [nameOfId(wsReady.oppPlayer1Id), nameOfId(wsReady.oppPlayer2Id)].filter(Boolean).join(" & ");
              return (
                <div className="celebrate-overlay" onClick={dismissWsReady}>
                  <div className="celebrate-card" onClick={(e) => e.stopPropagation()}>
                    <div className="celebrate-head"><Emoji e="🎱" /> {t("Du bist dran!")}</div>
                    <p className="hint" style={{ marginTop: -6, marginBottom: 14 }}>{wsReady.session.name}</p>
                    <div className="celebrate-item">
                      <Ball nick={oppName} color={colorOf(oppName)} label={initials(oppName)} badge={badgeOf(oppName)} photo={photoOf(oppName)} size={40} />
                      <div className="celebrate-txt">
                        <span className="celebrate-name">{t("gegen {name}", { name: oppName || "?" })}</span>
                        <span className="celebrate-desc">
                          {wsReady.session.table_number != null ? `${t("Tisch")} ${wsReady.session.table_number}` : t("Winner Stays")}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
                      <button className="btn ghost" style={{ width: "auto", flex: 1, marginTop: 0 }} onClick={dismissWsReady}>{t("Später")}</button>
                      <button className="btn primary" style={{ width: "auto", flex: 1 }} onClick={goToWsReady}>{t("Zum Turnier")}</button>
                    </div>
                  </div>
                </div>
              );
            })()}
            {(ptr.pull > 0 || ptr.refreshing) && (
              <div className={"ptr-indicator" + (ptr.ready || ptr.refreshing ? " ready" : "")}
                style={{ transform: `translate(-50%, ${ptr.pull - 44}px)` }} aria-hidden="true">
                <RefreshCw size={18} className={ptr.refreshing ? "ptr-spin" : ""}
                  style={ptr.refreshing ? undefined : { transform: `rotate(${(ptr.pull / ptr.threshold) * 270}deg)` }} />
              </div>
            )}
            {listChoiceOpen && <ListChoiceDialog onChoose={(m) => { storeListMode(m); setListChoiceOpen(false); }} />}
            {avatarOpen && (
              <AvatarSheet player={player} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} catalog={catalogShown}
                earned={badgesOfId(player.id)} onSelectBadge={selectBadge} onReload={loadData} toast={toast}
                onClose={() => setAvatarOpen(false)} onOpenAchievements={() => { setAvatarOpen(false); navPush({ tab: "erfolge" }); }} />
            )}
            {/* Schnee, Feuerwerk & Co. des eigenen Saison-Designs - nie waehrend einer Matcheingabe */}
            {fxPrefs.on && player?.theme_key && isSeasonActive(player.theme_key) && !LIVE_ENTRY_TABS.includes(tab) && (
              <SeasonFx key={player.theme_key + (fxPrefs.tilt ? ":t" : "")} season={player.theme_key} />
            )}
            {tab !== "match" && (
              <AppDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} player={player}
                onNewMatch={() => navPush({ tab: "match" })} onOpenProfile={() => navPush({ tab: "profil" })} onCheckUpdate={requestUpdateNow}
                colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
                entries={orderedEntries} maxPinned={MAX_PINNED} grouped={NEW_LAYOUT}
                grid={menuPrefs.grid}
                onGrid={(ids) => { // sichtbare Kacheln in neuer Folge auf die Plaetze der sichtbaren legen, ausgeblendete behalten ihren
                  const seen = new Set(ids); let k = 0;
                  updateMenuPrefs({ grid: menuPrefs.grid.map((id) => (seen.has(id) ? ids[k++] : id)) });
                }}
                admin={player.role === "admin"} onOpenSetting={(section, find) => navPush({ tab: "einstellungen", settingsSection: section, settingsFind: find })}
                subpages={subpages} onOpenSub={(x) => navPush({ tab: x.tab, sub: x.sub })}
                onReorder={(ids) => {
                  // sichtbare Punkte in neuer Reihenfolge; ausgeblendete (Verwaltung ohne Admin, Clubs ohne Tabellen) bleiben hinten erhalten
                  const order = [...ids, ...menuPrefs.order.filter((id) => !ids.includes(id) && !hiddenInLayout(id)), ...menuPrefs.order.filter((id) => !ids.includes(id) && hiddenInLayout(id))];
                  updateMenuPrefs({ order, pinned: order.slice(0, MAX_PINNED) });
                }} />
            )}
            <main ref={setContentEl} className={"content" + (tab === "match" ? " no-tabbar" : "") + ((parkedMatch || tourneyReadyList.length > 0 || wsReadyList.length > 0) && tab !== "match" ? " has-table-banner" : "")}>
              {(MAIN_TABS.includes(tab) || FEATURE_TABS.includes(tab)) && !openSub && (
                <button data-tour="burger" className="burger-btn" onClick={() => setDrawerOpen(true)} aria-label={t("Menü")} aria-expanded={drawerOpen}>
                  <Menu size={20} />
                  {newsDot && <span className="burger-dot" aria-label={t("Neuigkeiten")} />}
                </button>
              )}
              {tab === "live" && (
                <LiveScreen me={player} pings={pings} plannings={plannings} challenges={challenges} matches={matches} rangliste={rangliste}
                  players={players} catalog={catalogShown} earnedBadges={badgesOfId(player.id)}
                  colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
                  onCreate={createPing} onClose={closePing} onOpenProfile={openProfile}
                  onReply={replyPing} onUnreply={unreplyPing}
                  onCreatePlanning={createPlanning} onDeletePlanning={deletePlanning} onUpdatePlanning={updatePlanning}
                  onReplyPlanning={replyPlanning} onUnreplyPlanning={unreplyPlanning}
                  onDeclineChallenge={declineChallenge} onCancelChallenge={cancelChallenge}
                  onEditChallengeMessage={editChallengeMessage} onReplyToChallenge={replyToChallenge}
                  onSetCardLayout={setCardLayout} onCreateChallenge={createChallenge} onFoundSanta={findSanta} toast={toast}
                  onInvite={() => navPush({ tab: "invite" })} />
              )}
              {tab === "match" && (() => {
                // Turnier-Kontext (Selbst-Meldung eines Spielers über den normalen
                // MatchScreen-Flow) - Gegner ist der jeweils andere Turnierspieler.
                // Die Turnierleitung meldet/korrigiert dagegen direkt inline im
                // Turnierraster (schnelle Zähler statt vollem Match-Flow, siehe
                // TurnierMatchActions.jsx) und landet nie hier.
                const tourOpp = matchTournamentCtx
                  ? players.find((p) => p.id === (matchTournamentCtx.player1Id === player.id ? matchTournamentCtx.player2Id : matchTournamentCtx.player1Id))
                  : null;
                return (
                <MatchScreen me={player} players={players} matches={matches} disciplines={disciplines}
                  ratingOf={ratingOf} toast={toast} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
                  onReload={loadData} initialOpp={matchTournamentCtx ? tourOpp : vsOpp} onChallenge={createChallenge}
                  onOpenProtokoll={openProtokoll} tournamentCtx={matchTournamentCtx}
                  keepAwake={keepAwakeNow} onSetKeepAwake={setKeepAwakeNow} resumeDraft={resumeDraft}
                  parkRef={parkMatchRef} onBrowse={() => window.history.back()}
                  onDone={() => { clearMatchDraft(player.id); loadData(); allowLeaveMatchRef.current = true; window.history.back(); }}
                  onCancel={() => {
                    clearMatchDraft(player.id);
                    // Turnierpartie: zurueck zum Turnier (Verlauf). Sonst zum Startmenue
                    // aus den Einstellungen bzw. - bei "Zuletzt geoeffnet" - zum letzten
                    // Hauptmenuepunkt VOR der Matchauswahl (Nutzer-Feedback 2026-10-01).
                    // navReplace statt history.back(): ersetzt den Match-Eintrag, loest
                    // kein popstate aus und ist unabhaengig davon, was zuvor im Verlauf lag.
                    // allowLeaveMatchRef bleibt hier bewusst aus - es wird nur von einem
                    // popstate zurueckgesetzt und wuerde sonst offen bleiben.
                    if (matchTournamentCtx) { allowLeaveMatchRef.current = true; window.history.back(); return; }
                    let target = player.start_tab;
                    if (target === "last") { try { target = localStorage.getItem("lastMainTab"); } catch { target = null; } }
                    if (target === "settings") { navReplace({ tab: "einstellungen" }); return; }
                    navReplace({ tab: START_TABS.includes(target) ? target : "stats" });
                  }} />
                );
              })()}
              {tab === "stats" && <StatistikScreen matches={matches} onOpenProfile={openProfile}
                onOpenProtokoll={openProtokoll}
                colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} snapshots={snapshots} players={players}
                rangliste={rangliste} me={player} challenges={challenges}
                catalog={catalogShown} earnedBadges={badgesOfId(player.id)}
                onInvite={() => navPush({ tab: "invite" })} disciplines={disciplines}
                pending={pendingForMe} onConfirm={confirmMatch} myOpenReports={myOpenReports} onReload={loadData} onChallenge={createChallenge}
                onSetCardLayout={setCardLayout} toast={toast} />}
              {tab === "protokoll" && protokollMatch && (
                // Nutzer-Feedback (indirekt beim Testen der Notiz-Funktion
                // aufgefallen): protokollMatch ist eine Momentaufnahme im
                // Navigations-State - nach dem Speichern einer Notiz (oder
                // sonst einer Aenderung) lud loadData() zwar frische Daten,
                // aber die Ansicht zeigte weiter die alte Momentaufnahme.
                // matches.find() zieht die aktuelle Fassung nach, sobald sie
                // in der (nur bestaetigte Matches enthaltenden) globalen
                // Liste auftaucht, faellt sonst auf die Momentaufnahme
                // zurueck (z.B. noch unbestaetigtes eigenes Match).
                <MatchProtokollScreen match={matches.find((mm) => mm.id === protokollMatch.id) || protokollMatch} me={player} matches={matches} players={players} toast={toast} onReload={loadData} onBack={() => window.history.back()} />
              )}
              {tab === "profil" && (
                <IdentityScreen chapterBar={ichBar} nickname={player.nickname} matches={matches} rangliste={rangliste} players={players} challenges={challenges}
                  achievementCounters={achievementCounters} catalog={catalogShown} earnedBadges={badgesOfId(player.id)} meRow={player}
                  colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
                  onSetCardLayout={setCardLayout} toast={toast}
                  onOpenSettings={() => navPush({ tab: "einstellungen" })} onPreview={() => navPush({ tab: "profilvorschau" })}
                  onOpenAchievements={() => navPush({ tab: "erfolge" })} onOpenNumbers={() => navPush({ tab: "zahlen" })}
                  onOpenClubs={() => navPush({ tab: "clubs" })} onInvite={() => navPush({ tab: "invite" })} onOpenProfile={openProfile} />
              )}
              {tab === "erfolge" && (
                <AchievementsScreen chapterBar={ichBar} nickname={player.nickname} matches={matches} players={players} challenges={challenges}
                  achievementCounters={achievementCounters} catalog={catalogShown} earnedBadges={badgesOfId(player.id)} meRow={player}
                  onSelectBadge={selectBadge} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
                  page={subPage} onPage={(id) => navPush({ tab: "erfolge", sub: id })} />
              )}
              {tab === "aktuell" && (
                <NewsScreen matches={matches} players={players} snapshots={snapshots} rangliste={rangliste} catalog={catalogShown} badgesByPlayer={badgesByPlayer} me={player} pendingCount={pendingForMe.length}
                  challengeCount={openChallengesAll.filter((c) => c.challenged_id === player.id).length} challenges={challenges}
                  colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} onOpenProfile={openProfile} onOpenProtokoll={openProtokoll}
                  onOpenStats={() => navPush({ tab: "stats" })}
                  onOpenMatches={() => { try { localStorage.setItem("statSeg", "matches"); } catch { /* ignore */ } navPush({ tab: "stats" }); }} onOpenLive={() => navPush({ tab: "live" })} onChallenge={createChallenge}
                  pings={pings} plannings={plannings} onOpenTournament={(id) => navPush({ tab: "turnierdetail", tournamentId: id })}
                  onOpenWinnerStays={(id) => navPush({ tab: "winnerstays", winnerStaysId: id })} />
              )}
              {tab === "rekorde" && (
                <RecordsScreen matches={matches} players={players} challenges={challenges} snapshots={snapshots} rangliste={rangliste} me={player}
                  colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} onOpenProfile={openProfile} onOpenProtokoll={openProtokoll}
                  onSetCardLayout={setCardLayout} toast={toast} />
              )}
              {tab === "zahlen" && (
                <NumbersScreen page={subPage} onPage={(id) => navPush({ tab: "zahlen", sub: id })} chapterBar={ichBar} nickname={player.nickname} matches={matches} rangliste={rangliste} players={players} challenges={challenges}
                  catalog={catalogShown} earnedBadges={badgesOfId(player.id)} meRow={player} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
                  onOpenProfile={openProfile} onSetCardLayout={setCardLayout} toast={toast}
                  onOpenStats={NEW_LAYOUT ? () => navPush({ tab: "stats" }) : undefined} />
              )}
              {tab === "einstellungen" && (
                <SettingsScreen nickname={player.nickname} players={players} meRow={player} photoOf={photoOf} toast={toast}
                  lang={lang} onLang={changeLang} onSaveProfile={saveProfile} onSelectBadge={selectBadge} onSetTheme={setTheme}
                  onSetStartTab={setStartTab} onResetCardLayout={resetCardLayout} onSetCardLayout={setCardLayout} onResetMenu={resetMenuLocal}
                  adminPanel={player.role === "admin" ? (
                    <AdminScreen allPending={unconfirmed} players={players} onConfirm={confirmMatch}
                      me={player} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
                      toast={toast} onReload={loadData} matches={matches} onSetCardLayout={setCardLayout} />
                  ) : null}
                  section={settingsSection} find={settingsFind} onBack={() => window.history.back()}
                  onOpenSection={(id) => navPush({ tab: "einstellungen", settingsSection: id })}
                  pendingCount={unconfirmed.length} newsDot={newsDot}
                  onLogout={logout} onStartTutorial={startTutorial} onPreview={() => navPush({ tab: "profilvorschau" })}
                  updateInterval={updateInterval} onSetUpdateInterval={setUpdateCheckInterval}
                  keepAwake={keepAwakeDefault} onSetKeepAwake={setKeepAwakeDefault}
                  hideTabbar={hideTabbarPref} onSetHideTabbar={setHideTabbarPref} pings={pings} onFoundSanta={findSanta} santaKnown={badgesOfId(player.id).has("easter_santa")}
                  notifyMode={notifyMode} onSetNotifyMode={setNotifyMode}
                  pendingPopup={pendingPopupOn} onSetPendingPopup={setPendingPopup}
                  onOpenFeedback={() => navPush({ tab: "feedback" })} onDeleteAccount={deleteAccount} />
              )}
              {tab === "profilvorschau" && (
                <ProfilScreen nickname={player.nickname} matches={matches} rangliste={rangliste}
                  onBack={() => window.history.back()} isMe={false} asOthers
                  onLogout={logout} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
                  players={players} meRow={player} onSaveProfile={saveProfile}
                  earnedBadges={badgesOfId(player.id)}
                  onSelectBadge={selectBadge} catalog={catalogShown} onChallenge={createChallenge} onStartMatch={startMatchVs} challenges={challenges}
                  achievementCounters={achievementCounters} toast={toast} lang={lang} onLang={changeLang} onSetTheme={setTheme}
                  onReload={loadData} onSetCardLayout={setCardLayout} onOpenProfile={openProfile} />
              )}
              {tab === "fremdprofil" && profileName && (
                <ProfilScreen nickname={profileName} matches={matches} rangliste={rangliste}
                  onBack={() => window.history.back()} isMe={profileName === player.nickname}
                  onLogout={logout} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
                  players={players} meRow={player} onSaveProfile={saveProfile}
                  earnedBadges={badgesOfId((players.find((x) => x.nickname === profileName) || {}).id)}
                  onSelectBadge={selectBadge} catalog={catalogShown} onChallenge={createChallenge} onStartMatch={startMatchVs} challenges={challenges}
                  achievementCounters={achievementCounters}
                  onInvite={() => navPush({ tab: "invite" })} toast={toast}
                  lang={lang} onLang={changeLang} onSetTheme={setTheme}
                  onDeleteAccount={deleteAccount} onReload={loadData}
                  onSetCardLayout={setCardLayout}
                  onOpenProfile={openProfile} />
              )}
              {tab === "clubs" && <ClubsScreen meRow={players.find((p) => p.id === player.id) || player} cardLayout={player.card_layout} players={players} toast={toast} onSetCardLayout={setCardLayout} />}
              {tab === "regeln" && <RulesScreen onViewRule={recordRuleView} isAdmin={player?.role === "admin"} page={subPage} onPage={(id) => navPush({ tab: "regeln", sub: id })} />}
              {tab === "tutorial" && <TutorialScreen page={subPage} onPage={(id) => navPush({ tab: "tutorial", sub: id })} onStart={startTutorial} />}
              {tab === "feedback" && <FeedbackScreen playerId={player.id} onSubmit={submitFeedback} toast={toast} />}
              {tab === "quiz" && (
                <Suspense fallback={<div className="screen"><p className="hint">{t("Lädt …")}</p></div>}>
                  <QuizScreen isAdmin={player?.role === "admin"} me={player} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
                    onOpenProfile={openProfile} onResult={recordQuizResult} />
                </Suspense>
              )}
              {tab === "invite" && (
                <InviteScreen me={player} onBack={() => window.history.back()} toast={toast} />
              )}
              {tab === "turnier" && (
                <TurniereScreen toast={toast} me={player} colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf}
                  onOpenTournament={(id) => navPush({ tab: "turnierdetail", tournamentId: id })}
                  onOpenWinnerStays={(id) => navPush({ tab: "winnerstays", winnerStaysId: id })} />
              )}
              {tab === "turnierdetail" && tournamentId && (
                <TurnierRasterScreen tournamentId={tournamentId} me={player} players={players} matches={matches} toast={toast}
                  colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} onReload={loadData} onBack={() => navReplace({ tab: "turnier" })}
                  onReportTournamentMatch={(ctx) => openMatch({ matchTournamentCtx: ctx })}
                  keepAwake={keepAwakeNow} onSetKeepAwake={setKeepAwakeNow} />
              )}
              {tab === "winnerstays" && winnerStaysId && (
                <WinnerStaysScreen sessionId={winnerStaysId} me={player} players={players} matches={matches} toast={toast}
                  colorOf={colorOf} badgeOf={badgeOf} photoOf={photoOf} onReload={loadData} onBack={() => navReplace({ tab: "turnier" })}
                  keepAwake={keepAwakeNow} onSetKeepAwake={setKeepAwakeNow} />
              )}
            </main>

            {/* Permanenter Tisch-Hinweis (Nutzer-Feedback: "jedem Spieler muss
                zu jeder Zeit klar sein, auf welchem Tisch gespielt wird") -
                anders als das einmalige "Du bist dran!"-Popup oben (das sich
                pro Partie dauerhaft wegklicken laesst, siehe dismissTourneyReady)
                bleibt dieser Banner sichtbar, solange tourneyReadyList etwas
                enthaelt - verschwindet von selbst, sobald das Ergebnis gemeldet
                wurde (dieselbe Quelle wie der Turniere-Tabbar-Badge). */}
            {/* Laufendes, geparktes Match (452.42): ein Tipp fuehrt zurueck. Geht vor den Tisch-Hinweisen darunter - wer spielt, spielt. */}
            {parkedMatch && tab !== "match" && (() => {
              const d = describeDraft(parkedMatch);
              return (
                <button type="button" className={"tourney-table-banner running-match" + (tabbarHidden ? " tabbar-off" : "")} onClick={backToMatch}>
                  <span className="running-dot" aria-hidden="true" />
                  <span className="running-text"><small>{t("Laufendes Match")}</small><strong>{t("gegen {name}", { name: d.opponent })}</strong></span>
                  <b className="running-score">{d.score}</b>
                  <span className="running-go">{t("Zum Match")} <ChevronRight size={17} /></span>
                </button>
              );
            })()}
            {tourneyReadyList.length > 0 && tab !== "match" && !parkedMatch && (() => {
              const next = tourneyReadyList[0];
              const iAmP1 = next.player1_id === player.id;
              const oppName = (iAmP1 ? next.player2 : next.player1)?.nickname;
              return (
                <button className={"tourney-table-banner" + (tabbarHidden ? " tabbar-off" : "")}
                  onClick={() => openMatch({
                    matchTournamentCtx: {
                      tournamentMatchId: next.id, discipline: next.tournament?.discipline,
                      player1Id: next.player1_id, player2Id: next.player2_id,
                    },
                  })}>
                  <Emoji e="🎱" /> {t("Tisch")} {next.table_number} · {t("gegen {name}", { name: oppName || "?" })}
                  {tourneyReadyList.length > 1 && ` · ${t("+{n} weitere", { n: tourneyReadyList.length - 1 })}`}
                </button>
              );
            })()}

            {/* Wie der Turnier-Banner oben, nur fuer Winner Stays - auf dem
                Winner-Stays-Screen selbst weggelassen, weil "Am Tisch" dort
                schon direkt sichtbar ist. */}
            {wsReadyList.length > 0 && tab !== "match" && tab !== "winnerstays" && !parkedMatch && (() => {
              const next = wsReadyList[0];
              const nameOfId = (id) => players.find((p) => p.id === id)?.nickname;
              const oppName = [nameOfId(next.oppPlayer1Id), nameOfId(next.oppPlayer2Id)].filter(Boolean).join(" & ");
              return (
                <button className={"tourney-table-banner" + (tabbarHidden ? " tabbar-off" : "")}
                  onClick={() => navPush({ tab: "winnerstays", winnerStaysId: next.session_id })}>
                  <Emoji e="🎱" /> {next.session.table_number != null ? `${t("Tisch")} ${next.session.table_number} · ` : ""}{t("gegen {name}", { name: oppName || "?" })}
                  {wsReadyList.length > 1 && ` · ${t("+{n} weitere", { n: wsReadyList.length - 1 })}`}
                </button>
              );
            })()}

            {tab !== "match" && (
              <BottomBar entries={pinnedEntries} onNewMatch={() => navPush({ tab: "match" })} hidden={tabbarHidden} />
            )}
          </>
        )}
        {seasonOffer && !tutorialRun && (
          <div className="celebrate-overlay season-offer-overlay" onClick={() => answerSeasonOffer(false)}>
            {/* Vorschau: der Effekt laeuft schon ueber dem dunklen Hintergrund */}
            {getSeasonFx() && <SeasonFx season={seasonOffer.key} preview />}
            <div className="celebrate-card season-offer" onClick={(e) => e.stopPropagation()}
              style={{ background: seasonOffer.theme.felt2, borderColor: seasonOffer.theme.accent, color: seasonOffer.theme.ivory }}>
              <div className="season-offer-emoji" aria-hidden="true"><Emoji e={seasonOffer.emoji} /></div>
              <div className="celebrate-head" style={{ color: seasonOffer.theme.accent }}>{t("Lust auf das {name}-Design?", { name: t(seasonOffer.name) })}</div>
              <p className="season-offer-text" style={{ color: seasonOffer.theme.ivoryDim }}>
                <EmojiText>{t("Die App in den Farben der Saison, dazu {e} auf deiner Kugel für alle sichtbar. Nur bis {d} – danach kommt dein jetziges Design von selbst zurück.", {
                  e: seasonOffer.emoji,
                  d: seasonOffer.until.toLocaleDateString(lang === "en" ? "en-US" : "de-AT", { day: "numeric", month: "long" }),
                })}</EmojiText>
              </p>
              <div className="season-offer-swatch" aria-hidden="true">
                <span style={{ background: seasonOffer.theme.felt }} /><span style={{ background: seasonOffer.theme.felt3 }} /><span style={{ background: seasonOffer.theme.accent }} />
              </div>
              <div className="confirm-actions">
                <button className="btn primary" style={{ background: seasonOffer.theme.accent, color: seasonOffer.theme.felt }} onClick={() => answerSeasonOffer(true)}>{t("Verwenden")}</button>
                <button className="chip-btn" onClick={() => answerSeasonOffer(false)}>{t("Nein danke")}</button>
              </div>
            </div>
          </div>
        )}
        {newsItems && !tutorialRun && (
          <div className="celebrate-overlay" onClick={closeNews}>
            <div className="celebrate-card" onClick={(e) => e.stopPropagation()}>
              <div className="celebrate-head">{t("Neu in dieser Version")}</div>
              <ul className="news-list">
                {newsItems.map((n, i) => (
                  <li key={i} className={n.important ? "news-important" : undefined}><Emoji e={n.icon || "✨"} /> <span>{t(n.text)}</span></li>
                ))}
              </ul>
              <button className="btn primary" onClick={closeNews}>{t("Verstanden")}</button>
            </div>
          </div>
        )}
        {tutorialRun && (
          <TutorialOverlay steps={tutorialRun.steps} news={tutorialRun.news} tab={tab}
            onGoTab={(tb) => navPush({ tab: tb })} onFinish={finishTutorial} />
        )}
        {toastMsg && (
          <div className={"toast" + (toastMsg.action ? " with-action" : "")}>
            <span className="toast-text"><EmojiText>{toastMsg.msg}</EmojiText></span>
            {toastMsg.action && (
              <button className="toast-action" onClick={() => { setToastMsg(null); toastMsg.action.onAction(); }}>
                {toastMsg.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
