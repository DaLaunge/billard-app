/* Turnier-Testset (Browser-Pane, Testprojekt!). Laedt man im Dev-Server als eingeloggter Admin:
     const T = await import("/scripts/turnierTestset.browser.js"); await T.runAll();   // alles
     await T.runOne("ko-5");                                                          // ein Szenario
   Es nutzt den Supabase-Client der App (Admin = Turnierleitung) und einen zweiten, anonymen Client fuer Gaeste (QR-Weg).
   Jedes Szenario hat eine Zeit- und Schrittgrenze: haengt etwas (keine spielbare Partie, aber Turnier nicht fertig),
   wird das als HANG gemeldet statt ewig zu warten. Testdaten heissen "ZZ Claude ..." und werden am Ende geloescht. */
import { supabase } from "/src/supabase.js";
import { createClient } from "@supabase/supabase-js";

const URL_ = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const anon = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "zz-anon-" + Math.random() } });
const DISC = "8 Ball";
const MAX_STEPS = 200;
const results = [];
const created = [];

const rpc = async (c, name, args) => { const { data, error } = await c.rpc(name, args); if (error) throw Object.assign(new Error(name + ": " + error.message), { rpc: name }); return data; };
const tryRpc = async (c, name, args) => { try { return { ok: true, data: await rpc(c, name, args) }; } catch (e) { return { ok: false, error: e.message }; } };
/* wie rpcRetry der App: voruebergehende Datenbankfehler (Zeitgrenze, Sperre) bis zu 4x wiederholen */
const transient = (m) => /statement timeout|deadlock|lock|could not serialize|ratings_pkey/i.test(m || "");
const rpcR = async (c, name, args) => { let last; for (let i = 0; i < 5; i++) { try { return await rpc(c, name, args); } catch (e) { last = e; if (!transient(e.message)) throw e; await sleep(400 * (i + 1) + Math.random() * 400); } } throw last; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (m) => { throw new Error(m); };
const expect = (c, m) => { if (!c) fail("ERWARTET: " + m); };

let memberPool = null;
async function members(n) {
  if (!memberPool) {
    const { data } = await supabase.from("players").select("id, nickname, is_guest, blocked").eq("is_guest", false).eq("is_ghost", false).limit(60);
    memberPool = (data || []).filter((p) => !/^ZZ /.test(p.nickname) && p.nickname !== "TestClaudeAdmin" && !p.blocked);
  }
  return memberPool.slice(0, n);
}
let guestSeq = 0;
const stamp = Date.now().toString(36).slice(-4);

async function newTournament(name, format, opts = {}) {
  const t = await rpc(supabase, "create_tournament", { p_name: "ZZ Claude " + name, p_format: format, p_discipline: opts.disc || DISC, p_table_numbers: opts.tables || [1, 2], p_playoff_size: opts.playoff ?? null, p_double_round_robin: !!opts.double });
  created.push(t.id);
  return t;
}
/* Teilnehmer: nGuests ueber den anonymen QR-Weg (tournament_join_guest ohne Login), nMembers ueber die Turnierleitung. */
/* n Spieler: hoechstens 2 ueber den anonymen QR-Weg, der Rest Mitglieder (die Datenbank erlaubt nur 40 neue Gaeste je 10 Minuten). */
const mix = (n) => ({ guests: Math.min(1, n), members: Math.max(0, n - 1), soft: true });
async function guestBudget(n) {
  for (let i = 0; i < 80; i++) {
    const since = new Date(Date.now() - 10 * 60000).toISOString();
    const { count } = await supabase.from("players").select("id", { count: "exact", head: true }).eq("is_guest", true).gt("created_at", since);
    if ((count || 0) + n <= 38) return;
    await sleep(15000);
  }
}
async function budgetLeft() {
  const since = new Date(Date.now() - 10 * 60000).toISOString();
  const { count } = await supabase.from("players").select("id", { count: "exact", head: true }).eq("is_guest", true).gt("created_at", since);
  return 38 - (count || 0);
}
async function fill(t, { guests = 0, members: nm = 0, soft = false }) {
  // "soft": nur wenn die Datenbank-Grenze (40 neue Gaeste je 10 Minuten) noch Platz laesst, sonst ersatzweise Mitglied
  if (soft && guests > 0 && (await budgetLeft()) < guests) { nm += guests; guests = 0; }
  else if (!soft) await guestBudget(guests);
  const out = { guests: [], members: [] };
  const info = await rpc(anon(), "tournament_invite_info", { p_tournament_id: t.id });   // QR-Seite, ohne Login
  expect(info && info.status && info.name, "QR-Info ohne Login lesbar");
  for (let i = 0; i < guests; i++) {
    const g = await rpc(anon(), "tournament_join_guest", { p_tournament_id: t.id, p_nickname: `ZZ Claude Gast ${i + 1}` });
    expect(g.token && g.player_id, "Gast bekommt Token");
    out.guests.push(g);
  }
  if (nm) {
    const ms = await members(nm);
    expect(ms.length >= nm, "genug Mitglieder auf dem Testprojekt: " + ms.length);
    await rpc(supabase, "tournament_organizer_add_players", { p_tournament_id: t.id, p_player_ids: ms.map((m) => m.id) });
    out.members = ms;
  }
  return out;
}
const matchesOf = async (t) => (await supabase.from("tournament_matches").select("*").eq("tournament_id", t.id)).data || [];
const statusOf = async (t) => (await supabase.from("tournaments").select("status, results_confirmed_at").eq("id", t.id).single()).data;
const playable = (m) => !m.void && !m.is_bye && m.player1_id && m.player2_id && !m.match_id && !m.winner_id;

/* Spielt ein Turnier durch (Turnierleitung meldet). pick(m, i) -> [s1, s2]. Gibt die Anzahl Schritte zurueck. Erkennt Haenger. */
async function playOut(t, pick = (m, i) => (i % 2 ? [8, 5] : [3, 8]), { onStep, custom } = {}) {
  let steps = 0;
  for (;;) {
    const st = await statusOf(t);
    if (st.status === "finished") return steps;
    const ms = await matchesOf(t);
    const todo = ms.filter(playable);
    if (!todo.length) {
      // Alles gemeldet, aber nicht beendet: Turnier muss sich selbst abschliessen koennen - sonst Haenger.
      await sleep(300);
      const st2 = await statusOf(t);
      if (st2.status === "finished") return steps;
      fail(`HANG: keine spielbare Partie, Status "${st2.status}", ${ms.length} Partien (${ms.filter((m) => m.winner_id).length} entschieden)`);
    }
    const m = todo[0];
    const [a, b] = pick(m, steps);
    if (!(custom && await custom(m))) await rpcR(supabase, "tournament_organizer_report_match", { p_tournament_match_id: m.id, p_score1: a, p_score2: b });
    steps++;
    if (onStep) await onStep(m, steps);
    if (steps > MAX_STEPS) fail("HANG: mehr als " + MAX_STEPS + " Schritte");
  }
}
async function confirmAndCheck(t) {
  const st = await statusOf(t);
  if (!st.results_confirmed_at) await rpc(supabase, "tournament_confirm_results", { p_tournament_id: t.id });
  const fs = await rpc(supabase, "tournament_final_standings", { p_tournament_id: t.id });
  expect(Array.isArray(fs) ? fs.length > 0 : !!fs, "Endplatzierung vorhanden");
  return fs;
}
async function startIt(t) {
  const r = await rpc(supabase, "tournament_start", { p_tournament_id: t.id });
  const st = await statusOf(t);
  expect(st.status === "running" || st.status === "finished", "gestartet: " + st.status);
  return r;
}

/* ---------- Szenarien ---------- */
const SC = {};
const ko = (n, format) => async () => {
  const t = await newTournament(`${format} ${n}`, format, { tables: [1, 2, 3] });
  await fill(t, mix(n));
  await startIt(t);
  const steps = await playOut(t);
  await confirmAndCheck(t);
  return `${steps} Partien`;
};
for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 12, 14]) SC["ko-" + n] = ko(n, "ko");
for (const n of [3, 4, 5, 6, 8, 9]) SC["dko-" + n] = ko(n, "double_ko");

const rr = (n, opts) => async () => {
  const t = await newTournament(`RR ${n} ${opts.label}`, "round_robin", { tables: [1, 2], playoff: opts.playoff, double: opts.double });
  await fill(t, mix(n));
  await startIt(t);
  const steps = await playOut(t, (m, i) => (i % 3 ? [8, 4] : [2, 8]));
  await confirmAndCheck(t);
  return `${steps} Partien`;
};
for (const n of [3, 4, 5, 6]) SC["rr-" + n] = rr(n, { label: "einfach" });
SC["rr-4-doppel"] = rr(4, { label: "doppelt", double: true });
SC["rr-6-playoff4"] = rr(6, { label: "playoff4", playoff: 4 });
SC["rr-5-playoff2"] = rr(5, { label: "playoff2", playoff: 2 });
SC["dko-9-final4"] = async () => {
  const t = await newTournament("DKO 9 Finalrunde 4", "double_ko", { playoff: 4, tables: [1, 2] });
  await fill(t, mix(9));
  await startIt(t);
  const s = await playOut(t); await confirmAndCheck(t); return s + " Partien";
};

/* Nichterscheinen: einer / beide fehlen; im K.O., Doppel-K.O. und Jeder gegen jeden. Das Turnier muss trotzdem enden. */
const noShow = (format, n, mode) => async () => {
  const t = await newTournament(`NoShow ${format} ${mode}`, format, { tables: [1, 2] });
  await fill(t, mix(n));
  await startIt(t);
  let done = false;
  const steps = await playOut(t, undefined, {
    onStep: async () => {
      if (done) return; done = true;
      const m = (await matchesOf(t)).find(playable);
      if (!m) return;
      const absent = mode === "beide" ? [m.player1_id, m.player2_id] : [m.player2_id];
      await rpc(supabase, "tournament_mark_no_show", { p_tournament_match_id: m.id, p_absent_player_ids: absent });
    },
  });
  await confirmAndCheck(t);
  return `${steps} gemeldet`;
};
SC["noshow-ko-einer"] = noShow("ko", 6, "einer");
SC["noshow-ko-beide"] = noShow("ko", 6, "beide");
SC["noshow-dko-einer"] = noShow("double_ko", 5, "einer");
SC["noshow-dko-beide"] = noShow("double_ko", 5, "beide");
SC["noshow-rr-einer"] = noShow("round_robin", 4, "einer");
SC["noshow-rr-beide"] = noShow("round_robin", 4, "beide");
/* Mehrere Nichterscheinen hintereinander (Kette von Freilosen) */
SC["noshow-ko-kette"] = async () => {
  const t = await newTournament("NoShow Kette", "ko", { tables: [1, 2] });
  await fill(t, mix(8));
  await startIt(t);
  let k = 0;
  await playOut(t, undefined, { onStep: async () => { if (k++ > 3) return; const m = (await matchesOf(t)).find(playable); if (m) await rpc(supabase, "tournament_mark_no_show", { p_tournament_match_id: m.id, p_absent_player_ids: [m.player1_id] }); } });
  await confirmAndCheck(t); return "ok";
};

/* Gaeste: eigene Partien ueber das Token melden und bestaetigen (kein Login). */
SC["gast-meldet-und-bestaetigt"] = async () => {
  const t = await newTournament("Gast meldet", "ko", { tables: [1, 2] });
  const f = await fill(t, { guests: 4 });
  await startIt(t);
  const byId = Object.fromEntries(f.guests.map((g) => [g.player_id, g]));
  let steps = 0;
  for (; steps < 20; steps++) {
    const st = await statusOf(t); if (st.status === "finished") break;
    const m = (await matchesOf(t)).find((x) => playable(x) && byId[x.player1_id] && byId[x.player2_id]);
    if (!m) break;
    const g1 = byId[m.player1_id], g2 = byId[m.player2_id];
    const state = await rpc(anon(), "guest_tournament_state", { p_token: g1.token });
    expect(state, "Gast-Dashboard liefert Stand");
    await rpc(anon(), "guest_report_match", { p_token: g1.token, p_tournament_match_id: m.id, p_my_score: 8, p_opp_score: 5 });
    await rpc(anon(), "guest_confirm_match", { p_token: g2.token, p_tournament_match_id: m.id });
  }
  expect(steps >= 3, "alle Partien ueber Gast-Token: " + steps);
  expect((await statusOf(t)).status === "finished", "Turnier nach Gast-Meldungen beendet");
  return steps + " Partien von Gaesten";
};
/* Gast-Rechte: fremde Partie melden darf nicht gehen. Gast-Token falsch. Doppelter Name. */
SC["gast-sicherheit"] = async () => {
  const t = await newTournament("Gast Sicherheit", "ko", { tables: [1, 2] });
  const f = await fill(t, { guests: 4 });
  await startIt(t);
  const ms = (await matchesOf(t)).filter(playable);
  const other = ms.find((m) => ![m.player1_id, m.player2_id].includes(f.guests[0].player_id));
  const r1 = await tryRpc(anon(), "guest_report_match", { p_token: f.guests[0].token, p_tournament_match_id: other.id, p_my_score: 8, p_opp_score: 1 });
  expect(!r1.ok, "Gast darf fremde Partie NICHT melden");
  const r2 = await tryRpc(anon(), "guest_report_match", { p_token: "falsch", p_tournament_match_id: ms[0].id, p_my_score: 8, p_opp_score: 1 });
  expect(!r2.ok, "falsches Token wird abgelehnt");
  const r3 = await tryRpc(anon(), "tournament_join_guest", { p_tournament_id: t.id, p_nickname: "ZZ Claude Spaet" });
  expect(!r3.ok, "Beitritt nach Start abgelehnt");
  const r4 = await tryRpc(anon(), "guest_report_match", { p_token: f.guests[0].token, p_tournament_match_id: ms.find((m) => [m.player1_id, m.player2_id].includes(f.guests[0].player_id)).id, p_my_score: 5, p_opp_score: 5 });
  expect(!r4.ok, "Unentschieden wird abgelehnt");
  await rpc(supabase, "tournament_delete", { p_tournament_id: t.id });
  return "ok";
};
SC["qr-beitritt"] = async () => {
  const t = await newTournament("QR Beitritt", "ko");
  const a = anon();
  const g = await rpc(a, "tournament_join_guest", { p_tournament_id: t.id, p_nickname: `ZZ Claude QR 1` });
  const dup = await tryRpc(anon(), "tournament_join_guest", { p_tournament_id: t.id, p_nickname: `ZZ Claude QR 1` });
  expect(dup.ok && dup.data.player_id !== g.player_id && dup.data.nickname !== g.nickname, "doppelter Gastname bekommt einen freien Namen (kein Identitaetsklau): " + (dup.ok ? dup.data.nickname : dup.error));
  expect(dup.data.token !== g.token, "anderes Token");
  const short = await tryRpc(anon(), "tournament_join_guest", { p_tournament_id: t.id, p_nickname: "x" });
  expect(!short.ok, "zu kurzer Name abgelehnt");
  const none = await tryRpc(anon(), "tournament_invite_info", { p_tournament_id: "00000000-0000-0000-0000-000000000000" });
  expect(!none.ok || !none.data, "unbekanntes Turnier: kein Treffer");
  const wd = await tryRpc(a, "guest_withdraw", { p_token: g.token });
  expect(wd.ok, "Gast kann sich abmelden");
  const me = await tryRpc(supabase, "tournament_register", { p_tournament_id: t.id });   // angemeldeter Spieler ueber den QR-Weg
  expect(me.ok, "Mitglied meldet sich selbst an: " + me.error);
  const me2 = await tryRpc(supabase, "tournament_unregister", { p_tournament_id: t.id });
  expect(me2.ok, "Mitglied meldet sich wieder ab");
  return "ok";
};

/* Abbruch und Leitungsrechte */
SC["leitung-korrigiert"] = async () => {
  const t = await newTournament("Leitung Korrektur", "ko", { tables: [1, 2] });
  await fill(t, mix(6));
  await startIt(t);
  const m = (await matchesOf(t)).find(playable);
  await rpc(supabase, "tournament_organizer_report_match", { p_tournament_match_id: m.id, p_score1: 8, p_score2: 3 });
  const e = await tryRpc(supabase, "tournament_organizer_edit_match", { p_tournament_match_id: m.id, p_score1: 3, p_score2: 8 });
  expect(e.ok, "Ergebnis nachtraeglich aendern (Sieger drehen): " + e.error);
  const after = (await matchesOf(t)).find((x) => x.id === m.id);
  expect(after.winner_id === m.player2_id, "Sieger wurde gedreht");
  const steps = await playOut(t);
  const st = await statusOf(t);
  expect(st.status === "finished", "Ende erreicht");
  const e2 = await tryRpc(supabase, "tournament_organizer_edit_match", { p_tournament_match_id: m.id, p_score1: 8, p_score2: 3 });   // vor Bestaetigung noch korrigierbar
  await confirmAndCheck(t);
  const e3 = await tryRpc(supabase, "tournament_organizer_edit_match", { p_tournament_match_id: m.id, p_score1: 8, p_score2: 1 });
  expect(!e3.ok, "nach Bestaetigung gesperrt");
  return `edit vor Ende ok, vor Bestaetigung ${e2.ok ? "ok" : "gesperrt"}, danach gesperrt`;
};
SC["leitung-force-confirm"] = async () => {
  const t = await newTournament("Leitung Force", "ko", { tables: [1, 2] });
  await fill(t, mix(4));
  await startIt(t);
  const m = (await matchesOf(t)).find(playable);
  await rpc(supabase, "tournament_organizer_report_match", { p_tournament_match_id: m.id, p_score1: 8, p_score2: 2 });
  const r = await tryRpc(supabase, "tournament_force_confirm_match", { p_tournament_match_id: m.id });
  // Organizer-Meldung ist bereits bestaetigt - force_confirm darf keinen Fehler-Haenger erzeugen
  const steps = await playOut(t); await confirmAndCheck(t);
  return "force: " + (r.ok ? "ok" : r.error);
};
SC["abbruch-end-early"] = async () => {
  const t = await newTournament("Abbruch frueh", "ko", { tables: [1, 2] });
  await fill(t, mix(8));
  await startIt(t);
  for (let i = 0; i < 2; i++) { const m = (await matchesOf(t)).find(playable); await rpc(supabase, "tournament_organizer_report_match", { p_tournament_match_id: m.id, p_score1: 8, p_score2: 4 }); }
  await rpc(supabase, "tournament_end_early", { p_tournament_id: t.id });
  const st = await statusOf(t);
  expect(st.status === "finished", "vorzeitig beendet: " + st.status);
  await rpc(supabase, "tournament_confirm_results", { p_tournament_id: t.id });   // ohne Endplatzierung: ein vorzeitig beendetes K.O. hat keinen Sieger
  return "ok";
};
SC["abbruch-end-early-rr"] = async () => {
  const t = await newTournament("Abbruch RR", "round_robin", { tables: [1, 2] });
  await fill(t, mix(5));
  await startIt(t);
  const m = (await matchesOf(t)).find(playable);
  await rpc(supabase, "tournament_organizer_report_match", { p_tournament_match_id: m.id, p_score1: 8, p_score2: 4 });
  await rpc(supabase, "tournament_end_early", { p_tournament_id: t.id });
  expect((await statusOf(t)).status === "finished", "RR vorzeitig beendet");
  await confirmAndCheck(t);
  return "ok";
};
SC["abbruch-sofort-nach-start"] = async () => {
  const t = await newTournament("Abbruch sofort", "double_ko", { tables: [1] });
  await fill(t, mix(4));
  await startIt(t);
  const r = await tryRpc(supabase, "tournament_end_early", { p_tournament_id: t.id });
  const st = await statusOf(t);
  return `end_early ohne Partie: ${r.ok ? "ok" : r.error}; Status ${st.status}`;
};
SC["start-abbrechen-und-neu"] = async () => {
  const t = await newTournament("Start zurueck", "ko", { tables: [1, 2] });
  await fill(t, { guests: 5 });
  await startIt(t);
  await rpc(supabase, "tournament_cancel_start", { p_tournament_id: t.id });
  expect((await statusOf(t)).status === "registration" || (await statusOf(t)).status === "setup", "zurueck in Anmeldung: " + (await statusOf(t)).status);
  const extra = await rpc(anon(), "tournament_join_guest", { p_tournament_id: t.id, p_nickname: `ZZ Claude Nachzuegler` });
  await startIt(t);
  const s = await playOut(t); await confirmAndCheck(t);
  return s + " Partien nach Neustart";
};
SC["spieler-entfernen-vor-start"] = async () => {
  const t = await newTournament("Spieler weg", "ko");
  const f = await fill(t, mix(5));
  await rpc(supabase, "tournament_organizer_remove_player", { p_tournament_id: t.id, p_player_id: f.guests[0].player_id });
  await startIt(t);
  const s = await playOut(t); await confirmAndCheck(t); return s + " Partien mit 4";
};
SC["zu-wenige-spieler"] = async () => {
  const t = await newTournament("Zu wenig", "ko");
  const r0 = await tryRpc(supabase, "tournament_start", { p_tournament_id: t.id });
  expect(!r0.ok, "Start mit 0 Spielern abgelehnt");
  await fill(t, mix(1));
  const r1 = await tryRpc(supabase, "tournament_start", { p_tournament_id: t.id });
  expect(!r1.ok, "Start mit 1 Spieler abgelehnt: " + (r1.error || "WURDE GESTARTET"));
  await rpc(supabase, "tournament_delete", { p_tournament_id: t.id });
  return "ok";
};
SC["loeschen-laufendes"] = async () => {
  const t = await newTournament("Loeschen", "double_ko");
  await fill(t, mix(4));
  await startIt(t);
  await rpc(supabase, "tournament_delete", { p_tournament_id: t.id });
  const { data } = await supabase.from("tournaments").select("id").eq("id", t.id);
  expect(!data || data.length === 0, "Turnier geloescht");
  const left = await supabase.from("tournament_matches").select("id").eq("tournament_id", t.id);
  expect(!left.data || left.data.length === 0, "keine Waisenpartien");
  return "ok";
};
/* Spieler steigt waehrend des Turniers aus (guest_withdraw nach Start) */
SC["gast-zieht-zurueck-im-lauf"] = async () => {
  const t = await newTournament("Gast zurueck", "ko", { tables: [1, 2] });
  const f = await fill(t, { guests: 6 });
  await startIt(t);
  const wd = await tryRpc(anon(), "guest_withdraw", { p_token: f.guests[1].token });
  // egal ob erlaubt oder nicht: danach darf nichts haengen
  if (wd.ok) {
    const m = (await matchesOf(t)).find((x) => [x.player1_id, x.player2_id].includes(f.guests[1].player_id) && !x.winner_id);
    if (m && m.player1_id && m.player2_id) await rpc(supabase, "tournament_mark_no_show", { p_tournament_match_id: m.id, p_absent_player_ids: [f.guests[1].player_id] });
  }
  await playOut(t); await confirmAndCheck(t);
  return "Rueckzug " + (wd.ok ? "erlaubt" : "abgelehnt: " + wd.error);
};
/* Tischzuteilung: weniger Tische als Partien, nie zwei Partien desselben Spielers am Tisch, nie Tisch doppelt belegt. */
SC["tische-konsistent"] = async () => {
  const t = await newTournament("Tische", "double_ko", { tables: [1, 2] });
  await fill(t, mix(8));
  await startIt(t);
  let worst = 0;
  await playOut(t, undefined, { onStep: async () => {
    const ms = (await matchesOf(t)).filter((m) => m.table_number && !m.match_id && !m.void);
    const tabs = ms.map((m) => m.table_number);
    expect(new Set(tabs).size === tabs.length, "Tisch doppelt belegt: " + tabs);
    const ps = ms.flatMap((m) => [m.player1_id, m.player2_id]).filter(Boolean);
    expect(new Set(ps).size === ps.length, "Spieler an zwei Tischen");
    worst = Math.max(worst, ms.length);
  } });
  await confirmAndCheck(t);
  return `max ${worst} Tische gleichzeitig`;
};
/* Parallele Meldungen (Haenger/Sperren): alle spielbaren Partien gleichzeitig melden */
SC["parallel-melden"] = async () => {
  const t = await newTournament("Parallel", "ko", { tables: [1, 2, 3, 4] });
  await fill(t, mix(8));
  await startIt(t);
  for (let round = 0; round < 6; round++) {
    const st = await statusOf(t); if (st.status === "finished") break;
    const todo = (await matchesOf(t)).filter(playable);
    if (!todo.length) fail("HANG in Runde " + round);
    const res = await Promise.all(todo.map((m) => rpcR(supabase, "tournament_organizer_report_match", { p_tournament_match_id: m.id, p_score1: 8, p_score2: 2 }).then(() => ({ ok: true }), (e) => ({ ok: false, error: e.message }))));
    const bad = res.filter((r) => !r.ok);
    if (bad.length) fail("parallel gescheitert: " + bad[0].error);
  }
  await playOut(t); await confirmAndCheck(t);
  return "ok";
};
/* Doppelmeldung / Meldung ohne beide Spieler / Unentschieden */
SC["falschmeldungen"] = async () => {
  const t = await newTournament("Falsch", "ko");
  await fill(t, mix(4));
  await startIt(t);
  const ms = await matchesOf(t);
  const m = ms.find(playable);
  const tie = await tryRpc(supabase, "tournament_organizer_report_match", { p_tournament_match_id: m.id, p_score1: 5, p_score2: 5 });
  expect(!tie.ok, "Unentschieden abgelehnt");
  await rpc(supabase, "tournament_organizer_report_match", { p_tournament_match_id: m.id, p_score1: 8, p_score2: 5 });
  const twice = await tryRpc(supabase, "tournament_organizer_report_match", { p_tournament_match_id: m.id, p_score1: 8, p_score2: 6 });
  expect(!twice.ok, "zweite Meldung derselben Partie abgelehnt: " + (twice.error || "WURDE ANGENOMMEN"));
  const open = ms.find((x) => !x.player1_id || !x.player2_id);
  if (open) { const r = await tryRpc(supabase, "tournament_organizer_report_match", { p_tournament_match_id: open.id, p_score1: 8, p_score2: 1 }); expect(!r.ok, "Meldung ohne beide Spieler abgelehnt"); }
  await playOut(t); await confirmAndCheck(t);
  return "ok";
};
/* Gleichzeitig viele Turniere / Anmeldung nach Turnierende */
SC["anmeldung-nach-ende"] = async () => {
  const t = await newTournament("Spaete Anmeldung", "ko");
  await fill(t, mix(4));
  await startIt(t); await playOut(t); await confirmAndCheck(t);
  const r = await tryRpc(anon(), "tournament_join_guest", { p_tournament_id: t.id, p_nickname: "ZZ Claude Zuspaet" });
  expect(!r.ok, "Beitritt nach Ende abgelehnt");
  const r2 = await tryRpc(supabase, "tournament_register", { p_tournament_id: t.id });
  expect(!r2.ok, "Selbstanmeldung nach Ende abgelehnt");
  return "ok";
};
/* Gemischt: Mitglieder + Gaeste, Mitglied meldet sich selbst (QR/Link), Leitung meldet */
SC["gemischt-selbstmelder"] = async () => {
  const t = await newTournament("Gemischt", "round_robin", { tables: [1, 2] });
  await rpc(supabase, "tournament_register", { p_tournament_id: t.id });   // Admin als Spieler (Leitung + Teilnehmer)
  await fill(t, mix(3));
  await startIt(t);
  const adminId = (await supabase.from("players").select("id").eq("nickname", "TestClaudeAdmin").single()).data.id;
  const own = (await matchesOf(t)).find((m) => playable(m) && [m.player1_id, m.player2_id].includes(adminId));
  expect(own, "Leitung hat eine eigene Partie");
  const asOrg = await tryRpc(supabase, "tournament_organizer_report_match", { p_tournament_match_id: own.id, p_score1: 8, p_score2: 3 });
  expect(!asOrg.ok, "Leitung darf die EIGENE Partie nicht als Leitung eintragen (Interessenkonflikt)");
  const mine = own.player1_id === adminId;
  await rpc(supabase, "tournament_report_match", { p_tournament_match_id: own.id, p_my_score: mine ? 8 : 3, p_opp_score: mine ? 3 : 8 });
  const f = await tryRpc(supabase, "tournament_force_confirm_match", { p_tournament_match_id: own.id });
  expect(!f.ok, "Leitung darf die eigene Partie nicht selbst erzwingen - der Gegner bestaetigt");
  // alle fremden Partien spielt die Leitung normal, danach beendet sie das Turnier (eigene Partien warten auf die Gegner-Bestaetigung)
  for (const m of (await matchesOf(t)).filter((x) => playable(x) && ![x.player1_id, x.player2_id].includes(adminId))) await rpcR(supabase, "tournament_organizer_report_match", { p_tournament_match_id: m.id, p_score1: 8, p_score2: 2 });
  await rpc(supabase, "tournament_end_early", { p_tournament_id: t.id });
  await rpc(supabase, "tournament_confirm_results", { p_tournament_id: t.id });
  return "Leitung als Spieler: meldet selbst, Gegner bestaetigt, Rest ueber Leitung";
};
/* Leitung greift im Lauf ein: Spieler entfernen/hinzufuegen, Start zurueck nach Ergebnis */
SC["leitung-im-lauf"] = async () => {
  const t = await newTournament("Leitung im Lauf", "ko", { tables: [1, 2] });
  const f = await fill(t, mix(6));
  await startIt(t);
  const extra = (await members(14)).pop();
  const add = await tryRpc(supabase, "tournament_organizer_add_players", { p_tournament_id: t.id, p_player_ids: [extra.id] });
  const m = (await matchesOf(t)).find(playable);
  await rpcR(supabase, "tournament_organizer_report_match", { p_tournament_match_id: m.id, p_score1: 8, p_score2: 1 });
  const cancel = await tryRpc(supabase, "tournament_cancel_start", { p_tournament_id: t.id });
  expect(!cancel.ok, "Start zurueck nach gemeldetem Ergebnis abgelehnt");
  const rem = await tryRpc(supabase, "tournament_organizer_remove_player", { p_tournament_id: t.id, p_player_id: (await members(1))[0].id });
  const s = await playOut(t); await confirmAndCheck(t);
  return `Spieler dazu im Lauf: ${add.ok ? "erlaubt" : "abgelehnt"}; entfernen im Lauf: ${rem.ok ? "erlaubt" : "abgelehnt"}; danach ${s} Partien ohne Haenger`;
};
SC["anderer-spielt-leitung"] = async () => {
  // ein Mitglied (nicht Leitung, nicht Admin) darf nichts verwalten: geprueft ueber anon (kein Login) - Leitungsfunktionen muessen ablehnen
  const t = await newTournament("Fremder Zugriff", "ko");
  await fill(t, mix(4));
  await startIt(t);
  const m = (await matchesOf(t)).find(playable);
  const a = anon();
  for (const [fn, args] of [["tournament_organizer_report_match", { p_tournament_match_id: m.id, p_score1: 8, p_score2: 1 }], ["tournament_mark_no_show", { p_tournament_match_id: m.id, p_absent_player_ids: [m.player1_id] }], ["tournament_end_early", { p_tournament_id: t.id }], ["tournament_delete", { p_tournament_id: t.id }], ["tournament_organizer_add_players", { p_tournament_id: t.id, p_player_ids: [m.player1_id] }]]) {
    const r = await tryRpc(a, fn, args);
    expect(!r.ok, `${fn} ohne Login abgelehnt`);
  }
  const still = (await statusOf(t)).status; expect(still === "running", "Turnier unveraendert: " + still);
  await playOut(t); await confirmAndCheck(t);
  return "ok";
};

/* ---------- Winner Stays (Einzel und Doppel/Teams) ---------- */
async function wsNew(name, doubles) {
  const r = await rpc(supabase, "winner_stays_create_session", { p_name: "ZZ Claude WS " + name, p_discipline: DISC, p_is_doubles: doubles, p_table_number: 1 });
  const s = Array.isArray(r) ? r[0] : r;
  wsCreated.push(s.id);
  return s;
}
const wsCreated = [];
const wsEntries = async (s) => (await supabase.from("winner_stays_entries").select("*").eq("session_id", s.id)).data || [];
const wsGames = async (s) => (await supabase.from("winner_stays_games").select("*").eq("session_id", s.id).order("game_no")).data || [];
const wsActive = async (s) => (await wsEntries(s)).filter((e) => !e.left_at && e.queue_position >= 0).sort((a, b) => a.queue_position - b.queue_position);
async function wsInvariants(s, label) {
  const act = await wsActive(s);
  const pos = act.map((e) => e.queue_position);
  expect(pos.every((p, i) => p === i), `${label}: Warteschlange lueckenlos 0..n-1, ist ${pos.join(",")}`);
  const people = act.flatMap((e) => [e.player1_id, e.player2_id]).filter(Boolean);
  expect(new Set(people).size === people.length, `${label}: keine Person doppelt in der Runde`);
  return act;
}
const wsReport = (s, a, b) => rpc(supabase, "winner_stays_report_game", { p_session_id: s.id, p_score_a: a, p_score_b: b });
async function wsPlay(s, n, label) {
  for (let i = 0; i < n; i++) { await wsReport(s, i % 3 ? 8 : 4, i % 3 ? 5 : 8); await wsInvariants(s, `${label} nach Spiel ${i + 1}`); }
}
SC["ws-einzel"] = async () => {
  const s = await wsNew("Einzel", false);
  const ms = await members(5);
  await rpc(supabase, "winner_stays_add_entries", { p_session_id: s.id, p_player_ids: ms.map((m) => m.id) });
  await wsInvariants(s, "Start");
  await wsPlay(s, 10, "Einzel");
  const g = await wsGames(s); expect(g.length === 10, "10 Spiele gespeichert: " + g.length);
  const dupe = await tryRpc(supabase, "winner_stays_add_entries", { p_session_id: s.id, p_player_ids: [ms[0].id] });
  expect(!dupe.ok, "Spieler doppelt hinzufuegen abgelehnt");
  const tie = await tryRpc(supabase, "winner_stays_report_game", { p_session_id: s.id, p_score_a: 5, p_score_b: 5 });
  expect(!tie.ok, "Unentschieden abgelehnt");
  await rpc(supabase, "winner_stays_finish_session", { p_session_id: s.id });
  const after = await tryRpc(supabase, "winner_stays_report_game", { p_session_id: s.id, p_score_a: 8, p_score_b: 1 });
  expect(!after.ok, "nach Ende kein Spiel mehr");
  return "10 Spiele, Ende ok";
};
SC["ws-doppel"] = async () => {
  const s = await wsNew("Doppel", true);
  const ms = await members(8);
  for (let i = 0; i < 6; i += 2) await rpc(supabase, "winner_stays_add_team", { p_session_id: s.id, p_player1_id: ms[i].id, p_player2_id: ms[i + 1].id });
  await wsInvariants(s, "Start");
  const same = await tryRpc(supabase, "winner_stays_add_team", { p_session_id: s.id, p_player1_id: ms[6].id, p_player2_id: ms[6].id });
  expect(!same.ok, "Team aus derselben Person abgelehnt");
  const dup = await tryRpc(supabase, "winner_stays_add_team", { p_session_id: s.id, p_player1_id: ms[0].id, p_player2_id: ms[7].id });
  expect(!dup.ok, "Person schon in anderem Team abgelehnt");
  const single = await tryRpc(supabase, "winner_stays_add_entries", { p_session_id: s.id, p_player_ids: [ms[6].id] });
  expect(!single.ok, "Einzel-Eintrag in Doppel-Runde abgelehnt");
  await wsPlay(s, 4, "Doppel");
  await rpc(supabase, "winner_stays_add_team", { p_session_id: s.id, p_player1_id: ms[6].id, p_player2_id: ms[7].id });   // 4. Team mitten im Lauf
  await wsPlay(s, 5, "Doppel+Team");
  const act = await wsActive(s); expect(act.length === 4, "4 Teams: " + act.length);
  const g = await wsGames(s); expect(g.length === 9, "9 Spiele: " + g.length);
  await rpc(supabase, "winner_stays_finish_session", { p_session_id: s.id });
  return "3+1 Teams, 9 Spiele";
};
SC["ws-doppel-minimal"] = async () => {
  const s = await wsNew("Doppel 2 Teams", true);
  const ms = await members(4);
  await rpc(supabase, "winner_stays_add_team", { p_session_id: s.id, p_player1_id: ms[0].id, p_player2_id: ms[1].id });
  const early = await tryRpc(supabase, "winner_stays_report_game", { p_session_id: s.id, p_score_a: 8, p_score_b: 2 });
  expect(!early.ok, "Spiel mit nur einem Team abgelehnt");
  await rpc(supabase, "winner_stays_add_team", { p_session_id: s.id, p_player1_id: ms[2].id, p_player2_id: ms[3].id });
  await wsPlay(s, 4, "2 Teams");
  await rpc(supabase, "winner_stays_finish_session", { p_session_id: s.id });
  return "ok";
};
SC["ws-doppel-gast-qr"] = async () => {
  const s = await wsNew("Doppel QR", true);
  const info = await tryRpc(anon(), "winner_stays_invite_info", { p_session_id: s.id });
  expect(info.ok, "QR-Info der Doppel-Runde lesbar: " + info.error);
  const g = await tryRpc(anon(), "winner_stays_join_guest", { p_session_id: s.id, p_nickname: "ZZ Claude WSD" });
  expect(!g.ok, "Gast kann sich in Doppel-Runde nicht allein anmelden (Leitung bildet Teams)");
  const ms = await members(4);
  const guest = await tryRpc(supabase, "add_guest_player", { p_nickname: "ZZ Claude WSD Gast" });
  // Teams mit Gast: Leitung legt Gast an und bildet damit ein Team
  if (guest.ok) {
    const gd = Array.isArray(guest.data) ? guest.data[0] : guest.data; const gid = gd.id;
    await rpc(supabase, "winner_stays_add_team", { p_session_id: s.id, p_player1_id: ms[0].id, p_player2_id: gid });
    await rpc(supabase, "winner_stays_add_team", { p_session_id: s.id, p_player1_id: ms[1].id, p_player2_id: ms[2].id });
    await wsPlay(s, 3, "Team mit Gast");
  }
  await rpc(supabase, "winner_stays_finish_session", { p_session_id: s.id });
  return guest.ok ? "Team mit Gast gespielt" : "Gast anlegen im Doppel: " + guest.error;
};
SC["ws-gast-qr"] = async () => {
  const s = await wsNew("Gast QR", false);
  const a = anon(), b = anon();
  const info = await rpc(a, "winner_stays_invite_info", { p_session_id: s.id });
  expect(info, "QR-Info ohne Login");
  const g1 = await rpc(a, "winner_stays_join_guest", { p_session_id: s.id, p_nickname: "ZZ Claude WSG" });
  const g2 = await rpc(b, "winner_stays_join_guest", { p_session_id: s.id, p_nickname: "ZZ Claude WSG" });
  expect(g1.token && g2.token && g1.player_id !== g2.player_id && g1.nickname !== g2.nickname, "zwei Gaeste mit gleichem Wunschnamen bekommen verschiedene Namen: " + g1.nickname + " / " + g2.nickname);
  const ms = await members(2);
  await rpc(supabase, "winner_stays_add_entries", { p_session_id: s.id, p_player_ids: ms.map((m) => m.id) });
  const st1 = await rpc(a, "guest_ws_state", { p_token: g1.token }); expect(st1, "Gast-Dashboard");
  // Gast meldet sein Spiel, solange er am Tisch steht; wer nicht am Tisch steht, darf nicht
  for (let i = 0; i < 6; i++) {
    const act = await wsActive(s);
    const atTable = act.slice(0, 2).map((e) => e.player1_id);
    const gu = [[g1, a], [g2, b]].find(([g]) => atTable.includes(g.player_id));
    const notAt = [[g1, a], [g2, b]].find(([g]) => !atTable.includes(g.player_id));
    if (notAt) { const r = await tryRpc(notAt[1], "guest_ws_report_game", { p_token: notAt[0].token, p_my_score: 8, p_opp_score: 1 }); expect(!r.ok, "Gast ausserhalb des Tisches darf nicht melden"); }
    if (gu) await rpc(gu[1], "guest_ws_report_game", { p_token: gu[0].token, p_my_score: 8, p_opp_score: 3 }); else await wsReport(s, 8, 3);
    await wsInvariants(s, "Gastspiel " + (i + 1));
  }
  const bad = await tryRpc(a, "guest_ws_report_game", { p_token: "falsch", p_my_score: 8, p_opp_score: 1 });
  expect(!bad.ok, "falsches Token abgelehnt");
  const wd = await tryRpc(a, "guest_ws_withdraw", { p_token: g1.token });
  expect(wd.ok, "Gast zieht sich zurueck: " + wd.error);
  await wsInvariants(s, "nach Rueckzug");
  await wsPlay(s, 2, "danach");
  await rpc(supabase, "winner_stays_finish_session", { p_session_id: s.id });
  return "ok";
};
SC["ws-pause-skip-move"] = async () => {
  const s = await wsNew("Pause", false);
  const ms = await members(5);
  await rpc(supabase, "winner_stays_add_entries", { p_session_id: s.id, p_player_ids: ms.map((m) => m.id) });
  let act = await wsInvariants(s, "Start");
  await rpc(supabase, "winner_stays_set_paused", { p_session_id: s.id, p_entry_id: act[2].id, p_paused: true });
  await wsPlay(s, 4, "mit Pause");
  // alle ausser zwei pausieren: darf nicht haengen
  act = await wsActive(s);
  for (const e of act.slice(2)) await tryRpc(supabase, "winner_stays_set_paused", { p_session_id: s.id, p_entry_id: e.id, p_paused: true });
  await wsPlay(s, 3, "fast alle pausiert");
  // am Tisch pausieren
  act = await wsActive(s);
  const p = await tryRpc(supabase, "winner_stays_set_paused", { p_session_id: s.id, p_entry_id: act[0].id, p_paused: true });
  await wsInvariants(s, "Tisch-Pause (" + (p.ok ? "erlaubt" : p.error) + ")");
  for (const e of await wsActive(s)) await tryRpc(supabase, "winner_stays_set_paused", { p_session_id: s.id, p_entry_id: e.id, p_paused: false });
  await wsInvariants(s, "alle zurueck");
  await rpc(supabase, "winner_stays_skip_next", { p_session_id: s.id });
  await wsInvariants(s, "skip_next");
  act = await wsActive(s);
  await rpc(supabase, "winner_stays_move_entry", { p_session_id: s.id, p_entry_id: act[act.length - 1].id, p_delta: -1 });
  await wsInvariants(s, "move");
  await wsPlay(s, 3, "danach");
  await rpc(supabase, "winner_stays_finish_session", { p_session_id: s.id });
  return "ok";
};
SC["ws-entfernen-abbruch"] = async () => {
  const s = await wsNew("Entfernen", false);
  const ms = await members(5);
  await rpc(supabase, "winner_stays_add_entries", { p_session_id: s.id, p_player_ids: ms.map((m) => m.id) });
  await wsPlay(s, 2, "Start");
  let act = await wsActive(s);
  await rpc(supabase, "winner_stays_remove_entry", { p_session_id: s.id, p_entry_id: act[0].id });   // Spieler am Tisch bricht ab
  act = await wsInvariants(s, "Tischspieler entfernt"); expect(act.length === 4, "4 uebrig: " + act.length);
  await rpc(supabase, "winner_stays_remove_entry", { p_session_id: s.id, p_entry_id: act[3].id });
  await rpc(supabase, "winner_stays_remove_entry", { p_session_id: s.id, p_entry_id: (await wsActive(s))[1].id });
  act = await wsInvariants(s, "auf 2 reduziert"); expect(act.length === 2, "2 uebrig");
  await tryRpc(supabase, "winner_stays_remove_entry", { p_session_id: s.id, p_entry_id: act[0].id });   // tut bei 2 Teilnehmern still nichts (Absicht)
  expect((await wsActive(s)).length === 2, "unter 2 Teilnehmer nicht moeglich");
  await wsPlay(s, 2, "zu zweit");
  const del = await tryRpc(supabase, "winner_stays_delete_session", { p_session_id: s.id });
  expect(!del.ok, "Loeschen mit gespielten Spielen abgelehnt (stattdessen beenden)");
  await rpc(supabase, "winner_stays_finish_session", { p_session_id: s.id });
  const again = await tryRpc(supabase, "winner_stays_finish_session", { p_session_id: s.id });
  expect(!again.ok, "zweites Beenden abgelehnt");
  return "ok";
};
SC["ws-loeschen-leer"] = async () => {
  const s = await wsNew("Leer", false);
  await rpc(supabase, "winner_stays_delete_session", { p_session_id: s.id });
  return "ok";
};

/* ---------- Laufwerk ---------- */
export const names = () => Object.keys(SC);
export async function runOne(name) {
  const t0 = performance.now();
  let row;
  try { const note = await Promise.race([SC[name](), new Promise((_, rej) => setTimeout(() => rej(new Error("HANG: Zeitlimit 240 s")), 240000))]); row = { name, ok: true, note, ms: Math.round(performance.now() - t0) }; }
  catch (e) { row = { name, ok: false, error: e.message, ms: Math.round(performance.now() - t0) }; }
  results.push(row);
  return row;
}
export async function runAll(filter) {
  results.length = 0;
  for (const n of names().filter((x) => !filter || x.includes(filter))) await runOne(n);
  return summary();
}
export async function runList(list) { results.length = 0; for (const n of list) await runOne(n); return summary(); }
export const summary = () => ({ ok: results.filter((r) => r.ok).length, fail: results.filter((r) => !r.ok).map((r) => r.name + " -> " + r.error), all: results.map((r) => `${r.ok ? "OK  " : "FAIL"} ${r.name} (${r.ms} ms) ${r.ok ? r.note : r.error}`) });
export async function cleanup() {
  let n = 0;
  for (const id of wsCreated) { const r = await tryRpc(supabase, "winner_stays_delete_session", { p_session_id: id }); if (r.ok) n++; }
  wsCreated.length = 0;
  for (const id of created) { const r = await tryRpc(supabase, "tournament_delete", { p_tournament_id: id }); if (r.ok) n++; }
  created.length = 0;
  return n;
}
export { anon, supabase, rpc, tryRpc };
export { newTournament, fill, startIt, playOut, matchesOf, statusOf, mix, SC };
