import { useState, useEffect } from "react";
import { ChevronLeft, Check, X, Plus, RotateCcw, Award, User, Download, Pencil, Shield, MessageCircle, ChevronDown, Lock, Mail, Send, ArrowUp, ArrowDown, Users, Trash2, Search, MapPin } from "lucide-react";
import { supabase, DB_REF } from "../supabase";
import { t } from "../lib/i18n";
import { appConfirm } from "../lib/confirmDialog";
import { fmtDate, fmtDateTime, fmtAgo, mSide, initials } from "../lib/format";
import { fileDate } from "../lib/pdfExport";
import { activeDisciplines, APP_VERSION } from "../lib/constants";
import Ball from "./Ball";
import PlayerPicker from "./PlayerPicker";
import FeedbackThread from "./FeedbackThread";
import { rpcRetry } from "../lib/rpcRetry";
import { EmojiText } from "./Emoji";
import ClubTag from "./widgets/ClubTag";
import { useClubData, reloadClubs } from "../lib/clubStore";
import { useChapters, ChapterBar } from "../lib/useChapters";
import { useCardLayout } from "../lib/useCardLayout";
import SortableCards, { CardItem, chaptersInOrder } from "./widgets/SortableCards";
import ImprintFooter from "./widgets/ImprintFooter";
import AdminLocations from "./widgets/AdminLocations";
import AdminMatchEditor from "./widgets/AdminMatchEditor";
import AdminFold from "./widgets/AdminFold";
import AdminFeatures from "./widgets/AdminFeatures";
import InfoButton from "./widgets/InfoButton";
import { useLocations } from "../lib/locationStore";


// Kapitel je Karte der Verwaltung (Katalog-ids siehe cardLayout.js "verwaltung")
const ADMIN_CHAP = {
  offeneMatches: "matches", matchNachtragen: "matches", matchBearbeiten: "matches", feedback: "feedback",
  mitglieder: "mitglieder", gaeste: "mitglieder", neuerNutzer: "mitglieder", clubs: "clubs", standorte: "standorte",
  statistikErfolge: "system", funktionen: "system", smtp: "system", diagnose: "system",
};

export default function AdminScreen({ allPending, players, onConfirm, me, onBack, colorOf, badgeOf, photoOf, toast, onReload, matches, onSetCardLayout, embedded = false }) {
  const clubData = useClubData();
  const locData = useLocations();
  // Kapitel der Verwaltung (Tab-Freak: Leiste + ein Kapitel, Doomscroller: alles untereinander, lib/useChapters.jsx)
  // Karten per Ziehen sortierbar (442.17, widgets/SortableCards.jsx); die Kapitel-Leiste folgt der Reihenfolge der Karten
  const cards = useCardLayout("verwaltung", me?.card_layout, onSetCardLayout, toast);
  const adminChap = useChapters("admin", chaptersInOrder([
    { id: "matches", label: t("Matches") },
    { id: "feedback", label: t("Feedback") },
    { id: "mitglieder", label: t("Mitglieder") },
    ...(clubData.loaded ? [{ id: "clubs", label: t("Clubs") }] : []),
    ...(locData.available ? [{ id: "standorte", label: t("Standorte") }] : []),
    { id: "system", label: t("System") },
  ], cards.order, (id) => ADMIN_CHAP[id]));
  // Gaeste: Name, Matches, zuletzt gespielt, angelegt - plus Loeschen. Nur Anzeige und Aufraeumen; Gaeste zaehlen nicht fuers Rating.
  const guestRows = (() => {
    const stat = {};
    (matches || []).forEach((m) => {
      [m.p1, m.p1b, m.p2, m.p2b].forEach((p) => {
        if (!p?.is_guest) return;
        const e = (stat[p.nickname] ||= { n: 0, last: null });
        e.n++;
        if (!e.last || new Date(m.played_at) > new Date(e.last)) e.last = m.played_at;
      });
    });
    return players.filter((p) => p.is_guest)
      .map((p) => ({ p, n: stat[p.nickname]?.n || 0, last: stat[p.nickname]?.last || null }))
      .sort((a, b) => (new Date(b.last || b.p.created_at)) - (new Date(a.last || a.p.created_at)));
  })();
  // Gaeste loeschen: mehrere auswaehlen (einzeln, "Alle", "Ohne Matches") und gemeinsam mit EINER Rueckfrage loeschen
  const [selGuests, setSelGuests] = useState(() => new Set());
  const [busyGuests, setBusyGuests] = useState(false);
  const toggleGuest = (id) => setSelGuests((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allGuestsSel = guestRows.length > 0 && guestRows.every((g) => selGuests.has(g.p.id));
  const selectAllGuests = () => setSelGuests(allGuestsSel ? new Set() : new Set(guestRows.map((g) => g.p.id)));
  const selectEmptyGuests = () => setSelGuests(new Set(guestRows.filter((g) => g.n === 0).map((g) => g.p.id)));
  const deleteSelectedGuests = async () => {
    const sel = guestRows.filter((g) => selGuests.has(g.p.id));
    if (sel.length === 0) return;
    const matchesN = sel.reduce((a, g) => a + g.n, 0);
    if (!(await appConfirm(t("{n} Gäste mit {m} Matches löschen? Die Matches der Gäste werden mit gelöscht.", { n: sel.length, m: matchesN })))) return;
    setBusyGuests(true);
    let ok = 0, fail = null;
    for (const g of sel) {
      const { error } = await supabase.rpc("admin_delete_player", { p_player: g.p.id, p_confirm_nickname: g.p.nickname });
      if (error) fail = error.message; else ok++;
    }
    setBusyGuests(false);
    setSelGuests(new Set());
    await onReload();
    toast(fail ? t("{n} gelöscht, Fehler: {e}", { n: ok, e: fail }) : t("{n} Gäste gelöscht.", { n: ok }));
  };
  const deleteClub = async (c) => {
    if (!(await appConfirm(t("Den Club „{name}“ endgültig löschen? Alle Mitglieder verlieren den Tag.", { name: c.name })))) return;
    if (c.logo_at) { try { await supabase.storage.from("club-logos").remove([`${c.id}/logo`]); } catch { /* egal */ } }
    const { error } = await supabase.rpc("delete_club", { p_club: c.id });
    if (error) { toast(error.message); return; }
    await reloadClubs();
    toast(t("Club gelöscht."));
  };
  const [busy, setBusy] = useState(false);
  const [busyBadges, setBusyBadges] = useState(false);
  const [nu, setNu] = useState({ email: "", password: "", nickname: "" });
  const [busyUser, setBusyUser] = useState(false);
  const [am, setAm] = useState({ p1: "", p2: "", s1: "", s2: "", disc: "9 Ball", date: "" });
  const [busyAdd, setBusyAdd] = useState(false);
  const [logins, setLogins] = useState(null);
  const loadLogins = async () => {
    const { data, error } = await supabase.rpc("admin_player_logins");
    if (!error) setLogins(data || []);
  };
  useEffect(() => { loadLogins(); }, []);

  // App-Versionen der Spieler (supabase/2026-09-23b_app_version_gate.sql) -
  // nur hier geladen, damit nicht jeder Spieler diese Daten mitbekommt.
  // null = RPC fehlt (Migration noch nicht eingespielt) oder Fehler.
  const [versions, setVersions] = useState(null);
  useEffect(() => {
    supabase.rpc("admin_app_versions").then(({ data, error }) => { if (!error) setVersions(data || []); });
  }, []);

  // Gemeldet wird nur die ganze Nummer (siehe App.jsx), daher auch hier die
  // Prod-Basis eines Test-Standes ("391.25" -> 391) zum Vergleichen.
  const currentVersion = Math.floor(Number(APP_VERSION));
  const versionOf = {};
  (versions || []).forEach((v) => {
    versionOf[v.player_id] = v;
  });
  const minVersion = versions?.[0]?.min_app_version || 0;

  // Mitgliederliste: Suche ueber alle Felder, Sortierung nach Name/Version/Login
  // (Klick auf die Spaltenueberschrift: aufsteigend, nochmal: absteigend).
  const [memQuery, setMemQuery] = useState("");
  const [memSort, setMemSort] = useState(null); // { key, dir }
  const clickSort = (key) => setMemSort((c) => c?.key === key ? { key, dir: -c.dir } : { key, dir: 1 });
  const verKey = (v) => {
    const [a, b] = String(v?.app_version_full || v?.app_version || "").split(".");
    return v && v.app_version != null ? Number(a) * 1e6 + Number(b || 0) : -1;
  };

  // Gaeste (Platzhalter ohne Login) haben einen eigenen Abschnitt und stehen nicht in der Mitgliederliste
  const guestIds = new Set(players.filter((p) => p.is_guest).map((p) => p.id));
  const memberLogins = (logins || []).filter((l) => !guestIds.has(l.player_id));
  const visibleLogins = (() => {
    let rows = memberLogins;
    const q = memQuery.trim().toLowerCase();
    if (q) {
      rows = rows.filter((p) => {
        const pr = players.find((x) => x.id === p.player_id);
        const inviter = pr?.invited_by ? players.find((x) => x.id === pr.invited_by) : null;
        const v = versionOf[p.player_id];
        const hay = [p.nickname, p.email, p.role, p.blocked ? "blockiert blocked" : "", p.is_ghost ? "ghost" : "",
          pr && !pr.auth_user_id && !p.is_ghost ? "ohne login" : "", p.must_change_password ? "passwort-reset" : "",
          inviter?.nickname, v?.app_version_full, v?.app_version, p.last_seen && fmtDate(p.last_seen),
          p.created_at && fmtDate(p.created_at)].filter(Boolean).join(" ").toLowerCase();
        return q.split(/\s+/).every((w) => hay.includes(w));
      });
    }
    if (memSort) {
      const key = (p) => memSort.key === "name" ? (p.nickname || "").toLowerCase()
        : memSort.key === "version" ? verKey(versionOf[p.player_id])
        : p.last_seen ? new Date(p.last_seen).getTime() : -1;
      rows = [...rows].sort((a, b) => {
        const x = key(a), y = key(b);
        return (x < y ? -1 : x > y ? 1 : 0) * memSort.dir;
      });
    }
    return rows;
  })();

  const [feedback, setFeedback] = useState(null);
  const [feedbackMsgs, setFeedbackMsgs] = useState({}); // feedback_id -> Nachrichten
  const [openThread, setOpenThread] = useState(null);
  const [seenThreads, setSeenThreads] = useState(() => {
    try { return JSON.parse(localStorage.getItem("seenFeedbackAdmin") || "{}"); } catch { return {}; }
  });
  const loadFeedback = async () => {
    const { data, error } = await supabase.from("feedback")
      .select("id, category, message, status, created_at, player:players!feedback_player_id_fkey(nickname)")
      .order("created_at", { ascending: false });
    if (!error) setFeedback(data || []);
    const { data: msgs } = await supabase.from("feedback_messages")
      .select("id, feedback_id, sender_id, message, created_at, sender:players!feedback_messages_sender_id_fkey(nickname)")
      .order("created_at");
    const grouped = {};
    (msgs || []).forEach((m) => { (grouped[m.feedback_id] ||= []).push(m); });
    setFeedbackMsgs(grouped);
  };
  useEffect(() => { loadFeedback(); }, []);
  const setFeedbackStatus = async (id, status) => {
    const { error } = await supabase.rpc("admin_set_feedback_status", { p_id: id, p_status: status });
    if (error) { toast(t("Fehler: ") + error.message); return; }
    await loadFeedback();
  };
  const toggleThread = (id) => {
    setOpenThread(openThread === id ? null : id);
    const next = { ...seenThreads, [id]: new Date().toISOString() };
    setSeenThreads(next);
    try { localStorage.setItem("seenFeedbackAdmin", JSON.stringify(next)); } catch { /* ignore */ }
  };
  const sendFeedbackMsg = async (feedbackId, message) => {
    const { error } = await supabase.rpc("send_feedback_message", { p_feedback_id: feedbackId, p_message: message });
    if (error) { toast(t("Fehler: ") + error.message); return false; }
    await loadFeedback();
    return true;
  };
  const threadHasNew = (id) => {
    const msgs = feedbackMsgs[id] || [];
    const lastFromPlayer = [...msgs].reverse().find((m) => m.sender_id !== me.id);
    if (!lastFromPlayer) return false;
    const seenAt = seenThreads[id];
    return !seenAt || new Date(lastFromPlayer.created_at) > new Date(seenAt);
  };

  const setRole = async (p, role) => {
    const msg = role === "admin"
      ? t("{name} zum Admin machen?", { name: p.nickname })
      : t("{name} die Admin-Rolle entziehen?", { name: p.nickname });
    if (!(await appConfirm(msg))) return;
    const { error } = await supabase.rpc("admin_set_role", { p_player: p.player_id, p_role: role });
    if (error) { toast(t("Fehler: ") + error.message); return; }
    await loadLogins();
    if (onReload) await onReload();
    toast(role === "admin" ? t("Zum Admin gemacht.") : t("Admin-Rolle entfernt."));
  };
  const [editId, setEditId] = useState(null);
  const [pwPlayerId, setPwPlayerId] = useState(null);
  const [newPw, setNewPw] = useState("");
  const [busyPw, setBusyPw] = useState(false);
  const setPlayerPassword = async (p) => {
    if (newPw.length < 6) { toast(t("Mindestens 6 Zeichen.")); return; }
    if (!(await appConfirm(t("Neues Passwort für {name} setzen? Muss beim nächsten Login sofort geändert werden.", { name: p.nickname })))) return;
    setBusyPw(true);
    const { error } = await supabase.rpc("admin_set_password", { p_player: p.player_id, p_new_password: newPw });
    setBusyPw(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    setNewPw(""); setPwPlayerId(null);
    await loadLogins();
    toast(t("Neues Passwort gesetzt – muss beim nächsten Login geändert werden."));
  };
  const [loginPlayerId, setLoginPlayerId] = useState(null);
  const [newLoginEmail, setNewLoginEmail] = useState("");
  const [newLoginPw, setNewLoginPw] = useState("");
  const [busyLogin, setBusyLogin] = useState(false);
  const createLogin = async (p) => {
    if (!newLoginEmail.includes("@") || newLoginPw.length < 6) {
      toast(t("E-Mail und Passwort (min. 6 Zeichen) nötig.")); return;
    }
    if (!(await appConfirm(t("Login für {name} mit {email} anlegen? Muss beim ersten Login das Passwort ändern.", { name: p.nickname, email: newLoginEmail.trim() })))) return;
    setBusyLogin(true);
    const { error } = await supabase.rpc("admin_create_login", {
      p_player: p.player_id, p_email: newLoginEmail.trim(), p_new_password: newLoginPw,
    });
    setBusyLogin(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    setNewLoginEmail(""); setNewLoginPw(""); setLoginPlayerId(null);
    await loadLogins();
    if (onReload) await onReload();
    toast(t("Login angelegt – muss beim ersten Login geändert werden."));
  };
  const [emailPlayerId, setEmailPlayerId] = useState(null);
  const [newEmail, setNewEmail] = useState("");
  const [busyEmail, setBusyEmail] = useState(false);
  const setPlayerEmail = async (p) => {
    if (!newEmail.includes("@")) { toast(t("Ungültige E-Mail-Adresse.")); return; }
    if (!(await appConfirm(t("E-Mail für {name} auf {email} ändern? Der Spieler muss sich künftig damit anmelden.", { name: p.nickname, email: newEmail.trim() })))) return;
    setBusyEmail(true);
    const { error } = await supabase.rpc("admin_set_email", { p_player: p.player_id, p_new_email: newEmail.trim() });
    setBusyEmail(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    setNewEmail(""); setEmailPlayerId(null);
    await loadLogins();
    toast(t("E-Mail geändert."));
  };
  const [deletePlayerId, setDeletePlayerId] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [busyDelete, setBusyDelete] = useState(false);
  const deletePlayer = async (p) => {
    if (deleteConfirmText.trim() !== p.nickname) { toast(t("Spielername stimmt nicht überein.")); return; }
    if (!(await appConfirm(t("Bist du sicher? {name} wird UNWIDERRUFLICH mit der kompletten Historie (Matches, Erfolge, Ratings, Turnierteilnahmen, ...) gelöscht.", { name: p.nickname })))) return;
    setBusyDelete(true);
    // Profilfoto zuerst ueber die Storage-API entfernen - ein direktes
    // SQL-DELETE auf storage.objects blockiert Supabase inzwischen
    // (siehe 2026-09-09d_fix_avatar_storage_delete.sql). Bestfall-Aufruf:
    // schlaegt er fehl (z.B. kein Foto vorhanden), wird trotzdem geloescht.
    await supabase.storage.from("avatars").remove([`${p.player_id}.jpg`]);
    const { error } = await supabase.rpc("admin_delete_player", { p_player: p.player_id, p_confirm_nickname: deleteConfirmText.trim() });
    setBusyDelete(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    setDeletePlayerId(null); setDeleteConfirmText("");
    await loadLogins();
    if (onReload) await onReload();
    toast(t("Spieler und komplette Historie gelöscht."));
  };
  const setBlocked = async (p, blocked) => {
    const msg = blocked ? t("{name} blockieren?", { name: p.nickname }) : t("{name} entsperren?", { name: p.nickname });
    if (!(await appConfirm(msg))) return;
    const { error } = await supabase.rpc("admin_set_blocked", { p_player: p.player_id, p_blocked: blocked });
    if (error) { toast(t("Fehler: ") + error.message); return; }
    await loadLogins();
    if (onReload) await onReload();
    toast(blocked ? t("Blockiert.") : t("Entsperrt."));
  };
  const downloadCsv = () => {
    if (!logins) return;
    const sep = ";";
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = [t("Name"), t("Rolle"), t("Blockiert"), t("Letzte Aktivität"), t("Registriert am")].map(esc).join(sep);
    const rows = logins.map((p) => {
      const role = p.is_ghost ? "Special" : p.blocked ? "Blocked" : p.role === "admin" ? "Admin" : "User";
      return [p.nickname, role, p.blocked ? t("ja") : t("nein"),
        p.last_seen ? fmtDate(p.last_seen) : "", p.created_at ? fmtDate(p.created_at) : ""].map(esc).join(sep);
    });
    const csv = "\uFEFF" + [head, ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${fileDate()}_Mitglieder.csv`; a.click();
    URL.revokeObjectURL(url);
  };
  const addMatch = async () => {
    const s1 = parseInt(am.s1, 10) || 0, s2 = parseInt(am.s2, 10) || 0;
    if (!am.p1 || !am.p2 || am.p1 === am.p2) { toast(t("Zwei verschiedene Spieler wählen.")); return; }
    if (s1 < 0 || s2 < 0 || s1 + s2 === 0 || s1 === s2) { toast(t("Ungültiges Ergebnis.")); return; }
    setBusyAdd(true);
    const played = am.date ? new Date(am.date + "T12:00:00").toISOString() : null;
    const { error } = await rpcRetry("admin_add_match", {
      p_player1: am.p1, p_player2: am.p2, p_score1: s1, p_score2: s2,
      p_discipline: am.disc, p_played_at: played,
    });
    setBusyAdd(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    toast(t("Match nachgetragen."));
    setAm({ p1: "", p2: "", s1: "", s2: "", disc: am.disc, date: "" });
    if (onReload) await onReload();
  };

  const refresh = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("admin_refresh_stats");
    setBusy(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    if (onReload) await onReload();
    toast(t("Statistik neu berechnet."));
  };
  const recomputeBadges = async () => {
    setBusyBadges(true);
    const { error } = await supabase.rpc("admin_recompute_badges");
    setBusyBadges(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    if (onReload) await onReload();
    toast(t("Erfolge neu berechnet."));
  };
  const [testMailTo, setTestMailTo] = useState("");
  const [testMailSubject, setTestMailSubject] = useState("");
  const [testMailText, setTestMailText] = useState("");
  const [busyTestMail, setBusyTestMail] = useState(false);
  const [testMailLog, setTestMailLog] = useState([]);
  const sendTestMail = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testMailTo)) { toast(t("Gültige Empfänger-Adresse nötig.")); return; }
    setBusyTestMail(true);
    const { data: { session } } = await supabase.auth.getSession();
    let entry;
    try {
      const res = await fetch("/api/send-test-mail", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || ""}` },
        body: JSON.stringify({ to: testMailTo.trim(), subject: testMailSubject.trim(), text: testMailText.trim() }),
      });
      const data = await res.json();
      entry = { at: new Date(), ok: res.ok, msg: res.ok ? data.subject : (data.error || res.statusText) };
      toast(res.ok ? t("Testmail gesendet.") : t("Fehler: ") + entry.msg);
    } catch (err) {
      entry = { at: new Date(), ok: false, msg: err.message };
      toast(t("Fehler: ") + err.message);
    }
    setTestMailLog((log) => [entry, ...log]);
    setBusyTestMail(false);
  };

  const createUser = async () => {
    if (!nu.email.includes("@") || nu.password.length < 6 || nu.nickname.trim().length < 2) {
      toast(t("E-Mail, Passwort (min. 6 Zeichen) und Spielername (min. 2 Zeichen) nötig.")); return;
    }
    setBusyUser(true);
    const { error } = await supabase.rpc("admin_create_user", {
      p_email: nu.email.trim(), p_password: nu.password, p_nickname: nu.nickname.trim(),
    });
    setBusyUser(false);
    if (error) { toast(t("Fehler: ") + error.message); return; }
    toast(t("Nutzer angelegt – muss beim ersten Login das Passwort ändern."));
    setNu({ email: "", password: "", nickname: "" });
    if (onReload) await onReload();
  };

  return (
    <div className={embedded ? "admin-embed" : "screen"}>
      {!embedded && (
        <header className="screen-head">
          <h2>{t("Verwaltung")}</h2>
        </header>
      )}

      <ChapterBar c={adminChap} label={t("Kapitel")} />
      <div className="admin-grid">
      <SortableCards layout={cards} chapters={adminChap} undoToast={toast}>
      <CardItem id="offeneMatches" chap="matches"><section className="stat-block">
        <div className="stat-block-head"><h3><Check size={17} /> {t("Offene Matches")} ({allPending.length})</h3></div>
        {allPending.length === 0 && <p className="hint">{t("Alles erledigt - keine offenen Matches.")}</p>}
        {allPending.map((m) => (
          <div key={m.id} className="pending-row">
            <span className="m-date">{fmtDate(m.played_at).slice(0, 6)}</span>
            <span className="m-txt">{mSide(m, 1)} <b>{m.score1}:{m.score2}</b> {mSide(m, 2)} - {t(m.discipline)}</span>
            <div className="confirm-actions">
              <button className="chip-btn ok" onClick={() => onConfirm(m.id, true)} aria-label={t("freigeben")}><Check size={15} /></button>
              <button className="chip-btn no" onClick={() => onConfirm(m.id, false)} aria-label={t("verwerfen")}><X size={15} /></button>
            </div>
          </div>
        ))}
      </section></CardItem>

      <CardItem id="feedback" chap="feedback"><section className="stat-block">
        <div className="stat-block-head"><h3><MessageCircle size={17} /> {t("Feedback")} ({feedback ? feedback.filter((f) => f.status === "open").length : 0})</h3></div>
        {feedback == null ? (
          <p className="hint">{t("Lade ...")}</p>
        ) : feedback.length === 0 ? (
          <p className="hint">{t("Noch kein Feedback.")}</p>
        ) : (
          feedback.map((f) => (
            <div key={f.id} className={"pending-row" + (f.status === "done" ? " done" : "")} style={{ display: "block" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <span className="m-txt">
                    <b>{f.category === "bug" ? t("Bug") : f.category === "idea" ? t("Idee") : t("Sonstiges")}</b>
                    {" · "}{f.player?.nickname || t("Unbekannt")}{" · "}{fmtDateTime(f.created_at)}
                  </span>
                  <p className="hint" style={{ marginTop: 2, marginBottom: 0 }}><EmojiText>{f.message}</EmojiText></p>
                </div>
                {f.status === "open" ? (
                  <button className="chip-btn ok" onClick={() => setFeedbackStatus(f.id, "done")} aria-label={t("erledigt")}>
                    <Check size={15} />
                  </button>
                ) : (
                  <button className="chip-btn" onClick={() => setFeedbackStatus(f.id, "open")} aria-label={t("wieder oeffnen")}>
                    <RotateCcw size={15} />
                  </button>
                )}
              </div>
              <button className="ticket-head" onClick={() => toggleThread(f.id)}>
                <MessageCircle size={14} />
                <span className="ticket-msg">
                  {t("Chat")}{(feedbackMsgs[f.id]?.length || 0) > 0 ? ` (${feedbackMsgs[f.id].length})` : ""}
                </span>
                {threadHasNew(f.id) && <span className="new-dot" />}
                <ChevronDown size={15} className={"cat-chev" + (openThread === f.id ? " open" : "")} />
              </button>
              {openThread === f.id && (
                <FeedbackThread messages={feedbackMsgs[f.id] || []} meId={me.id}
                  onSend={(msg) => sendFeedbackMsg(f.id, msg)} />
              )}
            </div>
          ))
        )}
      </section></CardItem>

      <CardItem id="matchNachtragen" chap="matches"><AdminFold id="addmatch" icon={<Plus size={17} />} title={t("Match nachtragen")}
        info={t("Als Admin ein bereits gespieltes Match eintragen – gilt sofort als bestätigt.")}>
        <div className="add-match">
          <PlayerPicker players={players} matches={matches} me={me} getKey={(p) => p.id}
            value={am.p1} exclude={am.p2 ? [am.p2] : []} placeholder={t("Spieler 1")}
            onSelect={(id) => setAm({ ...am, p1: id })} />
          <div className="am-scores">
            <input type="number" inputMode="numeric" min="0" placeholder="0" value={am.s1} onChange={(e) => setAm({ ...am, s1: e.target.value })} />
            <span>:</span>
            <input type="number" inputMode="numeric" min="0" placeholder="0" value={am.s2} onChange={(e) => setAm({ ...am, s2: e.target.value })} />
          </div>
          <PlayerPicker players={players} matches={matches} me={me} getKey={(p) => p.id}
            value={am.p2} exclude={am.p1 ? [am.p1] : []} placeholder={t("Spieler 2")}
            onSelect={(id) => setAm({ ...am, p2: id })} />
          <div className="am-row">
            <select value={am.disc} onChange={(e) => setAm({ ...am, disc: e.target.value })}>
              {activeDisciplines().map((d) => <option key={d} value={d}>{t(d)}</option>)}
            </select>
            <input type="date" value={am.date} onChange={(e) => setAm({ ...am, date: e.target.value })} />
          </div>
          <button className="btn primary small" disabled={busyAdd} onClick={addMatch}>
            {busyAdd ? t("Speichere ...") : <>{t("Match nachtragen")} <Check size={16} /></>}
          </button>
        </div>
      </AdminFold></CardItem>

      {me?.role === "admin" && (
        <CardItem id="matchBearbeiten" chap="matches">
          <AdminMatchEditor matches={matches} toast={toast} onReload={onReload} />
        </CardItem>
      )}

      <CardItem id="statistikErfolge" chap="system"><section className="stat-block">
        <div className="stat-block-head">
          <h3><RotateCcw size={17} /> {t("Statistik & Erfolge")}</h3>
          <InfoButton title={t("Statistik & Erfolge")}>{t("Rechnet Ratings, Verlauf und Erfolge sofort neu – nützlich nach nachträglich eingetragenen Matches. Kann ein paar Sekunden dauern.")}</InfoButton>
        </div>
        <div className="admin-actions">
          <button className="btn primary small" disabled={busy} onClick={refresh}>
            {busy ? "Rechne neu …" : <><RotateCcw size={15} /> {t("Statistik jetzt aktualisieren")}</>}
          </button>
          <button className="btn ghost small" disabled={busyBadges} onClick={recomputeBadges}>
            {busyBadges ? "Rechne neu …" : <><Award size={15} /> {t("Nur Erfolge neu berechnen")}</>}
          </button>
        </div>
      </section></CardItem>

      <CardItem id="funktionen" chap="system"><AdminFeatures toast={toast} /></CardItem>

      <CardItem id="smtp" chap="system"><AdminFold id="smtp" icon={<Send size={17} />} title={t("SMTP-Testmail")}
        info={t("Verschickt eine einzelne Mail direkt über das konfigurierte SMTP-Konto (unabhängig von den Supabase-Auth-Mails) – zum gezielten Testen von Zustellung und Sendekapazität. Betreff/Text leer lassen für automatische Werte.")}>
        <div className="pw-box">
          <input type="email" placeholder={t("Empfänger-Adresse")} value={testMailTo} autoComplete="off"
            onChange={(e) => setTestMailTo(e.target.value)} />
          <input type="text" placeholder={t("Betreff (optional)")} value={testMailSubject} autoComplete="off"
            onChange={(e) => setTestMailSubject(e.target.value)} />
          <input type="text" placeholder={t("Mailtext (optional)")} value={testMailText} autoComplete="off"
            onChange={(e) => setTestMailText(e.target.value)} />
          <button className="btn primary small" disabled={busyTestMail} onClick={sendTestMail}>
            {busyTestMail ? t("Sende ...") : <><Send size={16} /> {t("Testmail versenden")}</>}
          </button>
        </div>
        {testMailLog.length > 0 && (
          <div className="mem-list" style={{ marginTop: 10 }}>
            {testMailLog.map((e, i) => (
              <div key={i} className="pending-row">
                <span className="m-date">{fmtDateTime(e.at)}</span>
                <span className="m-txt">{e.ok ? <Check size={14} /> : <X size={14} />} {e.msg}</span>
              </div>
            ))}
          </div>
        )}
      </AdminFold></CardItem>

      <CardItem id="mitglieder" chap="mitglieder"><AdminFold id="members" defaultOpen icon={<User size={17} />} title={t("Mitglieder")} count={logins ? memberLogins.length : players.length - guestIds.size}
        info={t("Neue Mitglieder registrieren sich selbst: einfach den App-Link teilen.")}
        actions={logins && memberLogins.length > 0 ? <button className="csv-btn" onClick={downloadCsv}><Download size={14} /> CSV</button> : null}>
        {logins && memberLogins.length > 0 && (
          <div className="mem-tools">
            <div className="search-row">
              <Search size={16} className="mail-ico" />
              <input placeholder={t("Suchen in allen Daten …")} value={memQuery} onChange={(e) => setMemQuery(e.target.value)} />
              {memQuery && <button className="clear-btn" onClick={() => setMemQuery("")} aria-label={t("Suche loeschen")}><X size={15} /></button>}
            </div>
          </div>
        )}
        {logins == null ? (
          <p className="hint">{t("Lade ...")}</p>
        ) : memberLogins.length === 0 ? (
          <p className="hint">{t("Noch keine Daten.")}</p>
        ) : (
          <div className="mem-list">
            <div className="mem-line mem-headrow">
              <span className="mem-hspace" />
              {[["name", t("Name"), "mem-hname"], ["version", t("Version"), "mem-ver"], ["login", t("Login"), "mem-when"]].map(([k, label, cls]) => (
                <button key={k} className={"mem-th " + cls + (memSort?.key === k ? " on" : "")} onClick={() => clickSort(k)}
                  aria-sort={memSort?.key === k ? (memSort.dir > 0 ? "ascending" : "descending") : "none"}>
                  {label}{memSort?.key === k && (memSort.dir > 0 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                </button>
              ))}
              <span className="mem-hspace-r" />
            </div>
            {visibleLogins.map((p) => {
              const isGhost = p.is_ghost;
              const isSelf = p.player_id === me.id;
              const pr = players.find((x) => x.id === p.player_id);
              const noLogin = pr && !pr.auth_user_id && !isGhost;
              const letter = p.blocked ? "B" : isGhost ? "S" : p.role === "admin" ? "A" : "U";
              const lclass = p.blocked ? "blocked" : isGhost ? "special" : p.role === "admin" ? "admin" : "user";
              const open = editId === p.player_id;
              const inviter = pr?.invited_by ? players.find((x) => x.id === pr.invited_by) : null;
              const ver = versionOf[p.player_id];
              const joinedRecently = p.created_at && (Date.now() - new Date(p.created_at).getTime()) < 7 * 86400000;
              return (
                <div key={p.player_id} className={"mem-row" + (p.blocked ? " is-blocked" : "")}>
                  <div className="mem-line">
                    <Ball nick={p.nickname} color={colorOf(p.nickname)} label={initials(p.nickname)} badge={badgeOf(p.nickname)} photo={photoOf(p.nickname)} size={28} />
                    <span className={"role-letter role-" + lclass}>{letter}</span>
                    <span className="mem-nick">{p.nickname}{isSelf ? " " + t("(du)") : ""}</span>
                    {inviter && joinedRecently && <span className="new-dot" title={t("Neu über Einladung von {name}", { name: inviter.nickname })} />}
                    {versions && (isGhost ? <span className="mem-ver" /> : (
                      <code className={"mem-ver" + ((ver?.app_version_full ? ver.app_version_full === APP_VERSION : ver?.app_version === currentVersion) ? "" : " outdated")}
                        title={ver?.app_version_at ? fmtAgo(ver.app_version_at) : ""}>
                        {ver?.app_version != null ? "v" + (ver.app_version_full || ver.app_version) : "–"}
                      </code>
                    ))}
                    <span className="mem-when">{isGhost ? "—" : fmtAgo(p.last_seen)}</span>
                    <button className={"mem-edit" + (open ? " on" : "")} aria-label={t("Bearbeiten")}
                      onClick={() => setEditId(open ? null : p.player_id)}><Pencil size={14} /></button>
                  </div>
                  {open && (
                    <div className="mem-panel">
                      <div className="mem-info">
                        {p.last_seen ? fmtDate(p.last_seen) : t("nie")}{noLogin ? " · " + t("ohne Login") : ""}
                        {p.must_change_password ? " · " + t("Passwort-Reset ausstehend") : ""}
                        {p.email && <><br />{t("Login-Mail")}: {p.email}</>}
                        {inviter && <><br />{t("Eingeladen von {name}", { name: inviter.nickname })}</>}
                      </div>
                      {isSelf ? (
                        <span className="hint">{t("Das bist du.")}</span>
                      ) : isGhost ? (
                        <span className="hint">{t("Ghost-Spieler – keine Aktionen.")}</span>
                      ) : (
                        <>
                          {p.role !== "admin"
                            ? <button className="user-act" onClick={() => setRole(p, "admin")}>{t("Zum Admin machen")}</button>
                            : <button className="user-act danger" onClick={() => setRole(p, "user")}>{t("Admin entfernen")}</button>}
                          {!p.blocked
                            ? <button className="user-act danger" onClick={() => setBlocked(p, true)}>{t("Blockieren")}</button>
                            : <button className="user-act" onClick={() => setBlocked(p, false)}>{t("Entsperren")}</button>}
                          {!noLogin ? (
                            <>
                              <button className="user-act" onClick={() => {
                                setPwPlayerId(pwPlayerId === p.player_id ? null : p.player_id); setNewPw("");
                              }}><Lock size={13} /> {t("Neues Passwort setzen")}</button>
                              <button className="user-act" onClick={() => {
                                setEmailPlayerId(emailPlayerId === p.player_id ? null : p.player_id); setNewEmail("");
                              }}><Mail size={13} /> {t("E-Mail ändern")}</button>
                            </>
                          ) : (
                            <button className="user-act" onClick={() => {
                              setLoginPlayerId(loginPlayerId === p.player_id ? null : p.player_id);
                              setNewLoginEmail(""); setNewLoginPw("");
                            }}><Lock size={13} /> {t("Login einrichten")}</button>
                          )}
                          {pwPlayerId === p.player_id && (
                            <div className="pw-box">
                              <input type="text" placeholder={t("Neues Passwort (min. 6 Zeichen)")} value={newPw} autoComplete="off"
                                onChange={(e) => setNewPw(e.target.value)} />
                              <button className="btn primary small" disabled={busyPw} onClick={() => setPlayerPassword(p)}>
                                {busyPw ? t("Speichere ...") : t("Passwort speichern")}
                              </button>
                              <p className="hint">{t("Der Spieler muss dieses Passwort beim nächsten Login sofort durch ein eigenes ersetzen.")}</p>
                            </div>
                          )}
                          {loginPlayerId === p.player_id && (
                            <div className="pw-box">
                              <input type="email" placeholder="E-Mail" value={newLoginEmail} autoComplete="off"
                                onChange={(e) => setNewLoginEmail(e.target.value)} />
                              <input type="text" placeholder={t("Passwort (min. 6 Zeichen)")} value={newLoginPw} autoComplete="off"
                                onChange={(e) => setNewLoginPw(e.target.value)} />
                              <button className="btn primary small" disabled={busyLogin} onClick={() => createLogin(p)}>
                                {busyLogin ? t("Lege an …") : t("Login anlegen")}
                              </button>
                              <p className="hint">{t("Übersteuert bewusst \"ohne Login\" – der Spieler muss dieses Passwort beim ersten Login sofort durch ein eigenes ersetzen.")}</p>
                            </div>
                          )}
                          {emailPlayerId === p.player_id && (
                            <div className="pw-box">
                              <input type="email" placeholder="E-Mail" value={newEmail} autoComplete="off"
                                onChange={(e) => setNewEmail(e.target.value)} />
                              <button className="btn primary small" disabled={busyEmail} onClick={() => setPlayerEmail(p)}>
                                {busyEmail ? t("Speichere ...") : t("E-Mail speichern")}
                              </button>
                              <p className="hint">{t("Der Spieler muss sich künftig mit dieser E-Mail anmelden. Muss nicht echt/erreichbar sein.")}</p>
                            </div>
                          )}
                          <button className="user-act danger" onClick={() => {
                            setDeletePlayerId(deletePlayerId === p.player_id ? null : p.player_id); setDeleteConfirmText("");
                          }}><X size={13} /> {t("Spieler löschen")}</button>
                          {deletePlayerId === p.player_id && (
                            <div className="pw-box danger-box">
                              <p className="hint">
                                {t("Löscht {name} UNWIDERRUFLICH samt kompletter Historie (Matches, Erfolge, Ratings, Turnierteilnahmen, Nachrichten, ...) - anders als Blockieren gibt es danach kein Zurück.", { name: p.nickname })}
                              </p>
                              <label className="field-label">{t("Zum Bestätigen Spielername eintippen: {name}", { name: p.nickname })}</label>
                              <input type="text" placeholder={p.nickname} value={deleteConfirmText} autoComplete="off"
                                onChange={(e) => setDeleteConfirmText(e.target.value)} />
                              <button className="btn danger small" disabled={busyDelete || deleteConfirmText.trim() !== p.nickname}
                                onClick={() => deletePlayer(p)}>
                                {busyDelete ? t("Lösche ...") : t("Endgültig löschen")}
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {versions && (
          <p className="hint">
            {t("Aktuell: v{v}.", { v: APP_VERSION })} {minVersion ? t("Mindestversion: v{v}.", { v: minVersion }) : t("Keine Mindestversion gesetzt.")}{" "}
            {t("„–“ = App seit v377 nicht geöffnet oder noch eine ältere Version.")}
          </p>
        )}
        {logins && memberLogins.length > 0 && visibleLogins.length === 0 && <p className="hint">{t("Keine Treffer.")}</p>}
      </AdminFold></CardItem>

      {clubData.loaded && (
        <CardItem id="clubs" chap="clubs"><section className="stat-block">
          <div className="stat-block-head">
            <h3><Users size={17} /> {t("Clubs")} ({clubData.clubs.length})</h3>
            <InfoButton title={t("Clubs")}>{t("Moderation: Clubs gründet jeder selbst (Profil bearbeiten → Clubs). Hier lassen sich Clubs bei Missbrauch löschen.")}</InfoButton>
          </div>
          {clubData.clubs.length === 0 && <p className="hint">{t("Noch keine Clubs.")}</p>}
          {clubData.clubs.map((c) => {
            const members = clubData.members.filter((m) => m.club_id === c.id);
            const owner = players.find((p) => p.id === members.find((m) => m.role === "owner")?.player_id);
            return (
              <div key={c.id} className="club-row admin-club-row">
                <ClubTag club={c} />
                <span className="club-row-name">{c.name}</span>
                <span className="club-row-meta">{owner?.nickname || "?"} · {members.length}</span>
                <button className="icon-btn small warn" title={t("Club löschen")} aria-label={t("Club löschen")} onClick={() => deleteClub(c)}><Trash2 size={15} /></button>
              </div>
            );
          })}
        </section></CardItem>
      )}

      {locData.available && (
        <CardItem id="standorte" chap="standorte"><section className="stat-block">
          <div className="stat-block-head"><h3><MapPin size={17} /> {t("Standorte")} ({locData.list.length})</h3></div>
          <AdminLocations players={players} toast={toast} />
        </section></CardItem>
      )}

      <CardItem id="gaeste" chap="mitglieder"><AdminFold id="guests" icon={<User size={17} />} title={t("Gäste")} count={guestRows.length}
        info={t("Gäste sind Platzhalter ohne Login, werden im Match immer von Hand eingetippt und zählen nicht fürs Rating.")}>
        {guestRows.length === 0 && <p className="hint">{t("Noch keine Gäste.")}</p>}
        {guestRows.length > 0 && (
          <div className="admin-guest-tools">
            <label className="admin-guest-all"><input type="checkbox" checked={allGuestsSel} onChange={selectAllGuests} /> {t("Alle")}</label>
            <button type="button" className="chip" onClick={selectEmptyGuests}>{t("Ohne Matches")}</button>
            <span className="rank-meta admin-guest-count">{selGuests.size} {t("ausgewählt")}</span>
            <button type="button" className="btn danger small" disabled={selGuests.size === 0 || busyGuests} onClick={deleteSelectedGuests}><Trash2 size={14} /> {t("Löschen")}</button>
          </div>
        )}
        <div className="admin-guests">
          {guestRows.map((g) => (
            <label key={g.p.id} className={"admin-guest-row" + (selGuests.has(g.p.id) ? " on" : "")}>
              <input type="checkbox" checked={selGuests.has(g.p.id)} onChange={() => toggleGuest(g.p.id)} />
              <span className="admin-guest-name">{g.p.nickname}</span>
              <span className="admin-guest-meta">{g.n} {t("Matches")}{g.last ? ` · ${fmtDate(g.last)}` : ` · ${t("angelegt")} ${fmtDate(g.p.created_at)}`}</span>
            </label>
          ))}
        </div>
      </AdminFold></CardItem>

      <CardItem id="neuerNutzer" chap="mitglieder"><AdminFold id="newuser" icon={<User size={17} />} title={t("Neuen Nutzer anlegen")}
        info={t("Legt einen Login mit E-Mail, Passwort und Spielername an – sofort nutzbar, ohne dass eine Mail verschickt wird. Muss beim ersten Login das Passwort ändern.")}>
        <div className="pw-box">
          <input type="email" placeholder="E-Mail" value={nu.email} autoComplete="off"
            onChange={(e) => setNu({ ...nu, email: e.target.value })} />
          <input type="text" placeholder={t("Passwort (min. 6 Zeichen)")} value={nu.password} autoComplete="off"
            onChange={(e) => setNu({ ...nu, password: e.target.value })} />
          <input type="text" placeholder={t("Spielername")} value={nu.nickname} autoComplete="off"
            onChange={(e) => setNu({ ...nu, nickname: e.target.value })} />
          <button className="btn primary small" disabled={busyUser} onClick={createUser}>
            {busyUser ? t("Lege an …") : t("Nutzer anlegen")}
          </button>
        </div>
      </AdminFold></CardItem>

      <CardItem id="diagnose" chap="system"><section className="stat-block">
        <div className="stat-block-head">
          <h3><Shield size={17} /> {t("Diagnose")}</h3>
          <InfoButton title={t("Diagnose")}>{t("Diese Kennung muss sich zwischen Test und Produktion unterscheiden. Ist sie gleich, greifen beide auf dieselbe Datenbank zu.")}</InfoButton>
        </div>
        <div className="diag-row"><span>{t("Datenbank")}</span><code>{DB_REF}</code></div>
      </section></CardItem>
      </SortableCards>
      </div>

      {!embedded && <ImprintFooter />}
    </div>
  );
}
