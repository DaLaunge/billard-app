import { User, Palette, SlidersHorizontal, Smartphone, UserCog, Swords, MessageCircle, Users, Shield, MapPin, Wrench } from "lucide-react";

/* KATALOG der Einstellungen (452.22, Schritt 3 von "skalierbar"): Die Einstellungen sind eine Liste dieser Bereiche, jeder mit
   eigener Unterseite; die Suche auf der Menueseite "Alles" findet Bereiche und einzelne Punkte.
   Neuer Schalter: die Karte des Bereichs in SettingsScreen ergaenzen und HIER eine Zeile in SETTING_ITEMS. label muss der sichtbare
   Text des Punkts sein (daran wird er auf der Unterseite gefunden und markiert), sonst sel = CSS-Selektor angeben.
   only: "new" | "classic" (nur in diesem Layout). Neuer Bereich: Zeile in SETTING_SECTIONS + CardItem in SettingsScreen. */
export const SETTING_SECTIONS = [
  { id: "profil", label: "Profil", icon: User, summary: "Nickname, Motto, Telefonnummer", keywords: "profil profile name" },
  { id: "aussehen", label: "Aussehen", icon: Palette, summary: "Kugel, Design, Schriftgröße", keywords: "aussehen design farbe look color theme" },
  { id: "allgemein", label: "Allgemein", icon: SlidersHorizontal, summary: "Sprache, Startseite, Karten", keywords: "allgemein general" },
  { id: "geraet", label: "App-Verhalten", icon: Smartphone, summary: "Benachrichtigungen, Listen, Updates", keywords: "verhalten geraet device behavior" },
  { id: "konto", label: "Konto & Hilfe", icon: UserCog, summary: "Anmeldung, Feedback, Abmelden", keywords: "konto hilfe account help" },
  // Verwaltung (nur Admins): die Kapitel aus AdminScreen als eigene Zeilen
  { id: "admin-matches", chap: "matches", label: "Matches", icon: Swords, admin: true, keywords: "admin verwaltung offene bestaetigen" },
  { id: "admin-feedback", chap: "feedback", label: "Feedback", icon: MessageCircle, admin: true, keywords: "admin verwaltung tickets" },
  { id: "admin-mitglieder", chap: "mitglieder", label: "Mitglieder", icon: Users, admin: true, keywords: "admin verwaltung gaeste neuer nutzer members" },
  { id: "admin-clubs", chap: "clubs", label: "Clubs", icon: Shield, admin: true, needs: "clubs", keywords: "admin verwaltung" },
  { id: "admin-standorte", chap: "standorte", label: "Standorte", icon: MapPin, admin: true, needs: "locations", keywords: "admin verwaltung lokale orte" },
  { id: "admin-system", chap: "system", label: "System", icon: Wrench, admin: true, keywords: "admin verwaltung funktionen story smtp diagnose statistik erfolge" },
];
export const SECTION_BY_ID = Object.fromEntries(SETTING_SECTIONS.map((s) => [s.id, s]));

const item = (section, label, keywords = "", extra = {}) => ({ section, label, keywords, ...extra });
export const SETTING_ITEMS = [
  item("profil", "Nickname", "name spitzname"),
  item("profil", "Meinen Namen öffentlich zeigen", "rangliste ohne konto public"),
  item("profil", "Motto (optional)", "spruch"),
  item("profil", "Telefonnummer (optional)", "handy anrufen whatsapp signal telegram phone"),
  item("aussehen", "Kugelfarbe", "ball avatar farbe color", { sel: ".swatch-row" }),
  item("aussehen", "Design", "thema hintergrund akzent theme dark", { sel: ".theme-grid" }),
  item("aussehen", "Schriftgröße", "text gross klein font size zoom", { sel: ".font-scale" }),
  item("allgemein", "Sprache", "deutsch englisch language english", { sel: ".lang-row" }),
  item("allgemein", "Startseite", "start home"),
  item("allgemein", "Zuletzt geöffnete Seite", "startseite last page"),
  item("allgemein", "Kartenreihenfolge", "karten zuruecksetzen cards order"),
  item("geraet", "Bildschirm während eines Matches anlassen", "display wach sperre screen awake"),
  item("geraet", "Erinnerung: Planung wird live", "planung reminder"),
  item("geraet", "Benachrichtigungen", "hinweise notifications"),
  item("geraet", "Push", "nachrichten notifications"),
  item("geraet", "Bestenlisten als Karten", "tabelle ansicht list cards", { only: "new" }),
  item("geraet", "Rangliste wechselt von selbst (Rating / 30 Tage)", "karussell carousel wechsel rangliste rating 30 tage automatisch"),
  item("geraet", "Stockerlplätze in den Statistiken anzeigen", "podest podium siegerpodest figuren"),
  item("geraet", "Figuren auf dem Podest bewegen", "animation tanzen podest podium bewegung"),
  item("geraet", "Menüleiste beim Scrollen ausblenden", "leiste tabbar hide"),
  item("geraet", "Ping-Radius", "entfernung standort distance", { sel: ".ping-setting-head" }),
  item("geraet", "Kugel springt in die Aufstellung", "animation kugel fliegt"),
  item("geraet", "Uhrzeit in Listen anzeigen", "zeit time"),
  item("geraet", "Popup bei offener Bestätigung", "bestaetigen popup confirm"),
  item("geraet", "Filter immer anzeigen", "trichter filter"),
  item("geraet", "Filter merken", "statistik filter remember"),
  item("geraet", "Ansicht der Listen", "tab-freak doomscroller kapitel kapitelkoepfe ueberschrift", { only: "classic" }),
  item("geraet", "Automatisch aktualisieren", "update version"),
  item("konto", "Anmeldung & Sicherheit", "passwort password login e-mail", { sel: ".acct-row:has(.lucide-lock)" }),
  item("konto", "Was ist neu?", "neuigkeiten changelog version news"),
  item("konto", "Tutorial", "tour hilfe"),
  item("konto", "Deine Meinung", "feedback lob kritik bug idee fehler melden ticket"),
  item("konto", "Abmelden", "logout sign out", { sel: ".acct-actions" }),
];
