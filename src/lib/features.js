import { Newspaper, BarChart3, Trophy, Radio, User, Award, Activity, Medal, UserPlus, Users, BookOpen, BrainCircuit, GraduationCap, Settings, MessageSquarePlus } from "lucide-react";

/* KATALOG aller Menuefunktionen (452.17, Nutzer: skalierbar). EINE Funktion = EIN Eintrag; Menue, Leiste, Wischen, Gruppen,
   Startseiten-Wahl und der Burger-Knopf entstehen daraus. Neue Funktion: hier eintragen (ans Ende bzw. an die gewuenschte Stelle -
   die Reihenfolge ist die Standard-Reihenfolge), Bildschirm in App.jsx rendern, englischen Namen in i18n.js, fertig.

   id       fester Schluessel (steht in localStorage menuPrefs - nie umbenennen)
   label    deutscher Name (Uebersetzungsschluessel); newLabel = abweichender Name im neuen Layout
   tab      Bildschirm; also = weitere Bildschirme, bei denen der Punkt als aktiv gilt
   group    "play" | "me" | "community" | "app" (GROUPS: Seite "Alles" und neues Layout)
   tour     data-tour-Anker fuers Tutorial
   start    Wert in players.start_tab, wenn als Startseite waehlbar (neuer Wert braucht eine Migration der DB-Pruefung)
   needs    "clubs": nur, wenn die Club-Tabellen da sind; "admin": nur fuer Admins
   chapter  im neuen Layout nur ein Kapitel von "Ich" und kein eigener Menuepunkt (Zahlen; die Erfolge sind seit 452.37 beides)
   keywords Suchwoerter (deutsch und englisch) fuer die Suche auf der Seite "Alles" */
export const FEATURES = [
  { id: "stats", label: "Statistik", icon: BarChart3, tab: "stats", also: ["fremdprofil"], group: "play", tour: "tab-stats", start: "stats",
    keywords: "rangliste rating siege tempo verlauf matches jackpot ranking statistics" },
  { id: "turnier", label: "Turniere", icon: Trophy, tab: "turnier", also: ["turnierdetail", "winnerstays"], group: "play", tour: "tab-turnier", start: "turnier",
    keywords: "turnier winner stays bracket tournament" },
  { id: "live", label: "Live", icon: Radio, tab: "live", group: "play", tour: "tab-live", start: "live",
    keywords: "tisch duell herausforderung planung lokal orte challenge venue" },
  { id: "profil", label: "Identität", newLabel: "Ich", icon: User, tab: "profil", also: ["profilvorschau"], group: "me", tour: "tab-profil", start: "profil",
    keywords: "profil ich profile me" },
  { id: "news", label: "Aktuell", icon: Newspaper, tab: "aktuell", group: "community", tour: "tab-aktuell",
    keywords: "aktuell neuigkeiten heute news feed hoehepunkte" },
  { id: "achievements", label: "Meine Erfolge", icon: Award, tab: "erfolge", group: "me", tour: "tab-erfolge", start: "erfolge",
    keywords: "erfolge abzeichen badges achievements" },
  { id: "mystats", label: "Meine Zahlen", icon: Activity, tab: "zahlen", group: "me", tour: "tab-zahlen", start: "zahlen", chapter: true,
    keywords: "zahlen historie head to head numbers history" },
  { id: "records", label: "Rekorde", icon: Medal, tab: "rekorde", group: "play", tour: "tab-rekorde", start: "rekorde",
    keywords: "rekorde auszeichnungen monat records awards" },
  { id: "invite", label: "Spieler einladen", icon: UserPlus, tab: "invite", group: "community", start: "invite",
    keywords: "einladen qr code freund invite friend" },
  { id: "clubs", label: "Clubs", icon: Users, tab: "clubs", group: "community", tour: "clubs-entry", start: "clubs", needs: "clubs",
    keywords: "club verein clan team" },
  { id: "regeln", label: "Regelkunde", icon: BookOpen, tab: "regeln", group: "play", start: "regeln",
    keywords: "regeln foul anstoss rules" },
  { id: "quiz", label: "Quiz", icon: BrainCircuit, tab: "quiz", group: "play", tour: "tab-quiz",
    keywords: "quiz fragen regeln questions" },
  { id: "feedback", label: "Deine Meinung", icon: MessageSquarePlus, tab: "feedback", group: "app",
    keywords: "feedback lob kritik wunsch wuensche idee vorschlag bug fehler melden ticket praise suggestion" },
  { id: "tutorial", label: "Tutorial", icon: GraduationCap, tab: "tutorial", group: "app",
    keywords: "tutorial tour hilfe anleitung help guide" },
  { id: "settings", label: "Einstellungen", icon: Settings, tab: "einstellungen", group: "app", start: "settings",
    keywords: "einstellungen design sprache konto admin verwaltung settings language account" },
];
export const GROUPS = [{ key: "play", label: "Spielen" }, { key: "me", label: "Meins" }, { key: "community", label: "Gemeinschaft" }, { key: "app", label: "App" }];
export const FEATURE_BY_ID = Object.fromEntries(FEATURES.map((f) => [f.id, f]));
export const FEATURE_TABS = FEATURES.filter((f) => f.tab).map((f) => f.tab);
export const TAB_OF = Object.fromEntries(FEATURES.filter((f) => f.tab).map((f) => [f.id, f.tab]));
export const labelOf = (id, newLayout) => (newLayout && FEATURE_BY_ID[id]?.newLabel) || FEATURE_BY_ID[id]?.label || id;
export const isAvailable = (id, { admin = false, clubs = false } = {}) => {
  const needs = FEATURE_BY_ID[id]?.needs;
  return needs === "clubs" ? clubs : needs === "admin" ? admin : true;
};

// Suche auf der Seite "Alles": Name (beide Sprachen) und Suchwoerter, alle Woerter muessen vorkommen; Umlaute und Akzente egal
const fold = (x) => String(x).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
export const matchesQuery = (query, ...texts) => {
  const hay = fold(texts.join(" "));
  return fold(query).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
};
