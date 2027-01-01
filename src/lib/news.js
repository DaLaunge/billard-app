import { isDoubles } from "./format";

/* Seite "Aktuell" (452.25, Nutzer: neugierig halten - was ist an welchem Tag passiert?). Reine Rechnung im Geraet aus den ohnehin geladenen
   Matches und Rating-Snapshots, rueckwirkend, ohne eigene Datenbank-Abfrage. Ein Durchlauf in zeitlicher Folge: nur bestaetigte Matches ohne
   Gaeste; Rekorde und Serien nur aus Einzeln. */
const DAY = 86400000;
export const dayKey = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const sides = (m) => (isDoubles(m) ? [[m.p1, m.p1b], [m.p2, m.p2b]] : [[m.p1], [m.p2]]);
const counts = (m) => m.confirmed && sides(m).flat().every((p) => p && !p.is_guest);
export const newsMatches = (matches) => matches.filter(counts).sort((a, b) => new Date(a.played_at) - new Date(b.played_at));

// Gesamt-Ratings je Snapshot-Tag (nach Datum aufsteigend)
const byDate = (snapshots, nickById) => {
  const days = new Map();
  snapshots.forEach((s) => {
    const nick = s.discipline === "Gesamt" && nickById.get(s.player_id);
    if (!nick) return;
    if (!days.has(s.snap_date)) days.set(s.snap_date, new Map());
    days.get(s.snap_date).set(nick, Number(s.rating));
  });
  return [...days.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
};
// Letzter Stand vor (bzw. bis einschliesslich) einem Tag
const snapAt = (snaps, key, inclusive) => {
  let hit = null;
  for (const [d, map] of snaps) { if (d < key || (inclusive && d === key)) hit = [d, map]; else break; }
  return hit;
};
// Rangliste eines Stands: nur wer in den 60 Tagen davor gespielt hat (wie "ruhend")
const ranking = (ratings, lastPlayed, at) => new Map([...ratings.entries()]
  .filter(([n]) => (lastPlayed.get(n) || []).some((ts) => ts <= at && at - ts <= 60 * DAY))
  .sort((a, b) => b[1] - a[1]).map(([n], i) => [n, i + 1]));

const prepare = (matches, players, snapshots) => {
  const list = newsMatches(matches);
  const nickById = new Map(players.filter((p) => !p.is_guest).map((p) => [p.id, p.nickname]));
  const snaps = byDate(snapshots, nickById);
  const lastPlayed = new Map();
  list.forEach((m) => sides(m).flat().forEach((p) => {
    if (!lastPlayed.has(p.nickname)) lastPlayed.set(p.nickname, []);
    lastPlayed.get(p.nickname).push(new Date(m.played_at).getTime());
  }));
  return { list, snaps, lastPlayed };
};
const endOfDay = (key) => new Date(key + "T23:59:59").getTime();

const ORDER = { record: 0, jackpot: 0.5, rank: 1, upset: 2, badge: 3, streak: 4, debut: 5 };

/* Naehe (452.26, Nutzer: sonst wird es zu viel): 0 = ich, 1 = eigener Club, 2 = Leute in der Naehe (bis 3 Plaetze in der Rangliste
   entfernt oder in den letzten 90 Tagen gegen mich gespielt), 3 = alle anderen. */
export function circles({ me, matches, rangliste, clubNicks }) {
  const mine = me.nickname;
  const ranked = rangliste.filter((r) => r.discipline === "Gesamt" && !r.is_guest && !r.ruhend && r.aktiv !== false)
    .sort((a, b) => Number(b.rating) - Number(a.rating)).map((r) => r.nickname);
  const at = ranked.indexOf(mine);
  const near = new Set(at < 0 ? [] : ranked.slice(Math.max(0, at - 3), at + 4));
  const from = Date.now() - 90 * DAY;
  newsMatches(matches).forEach((m) => {
    if (new Date(m.played_at).getTime() < from) return;
    const names = sides(m).flat().map((p) => p.nickname);
    if (names.includes(mine)) names.forEach((n) => near.add(n));
  });
  return (nick) => (nick === mine ? 0 : clubNicks.has(nick) ? 1 : near.has(nick) ? 2 : 3);
}

/* Herausragend = sehr schwer zu erreichen (452.27, Nutzer): die zwei hoechsten Stufen einer Erfolgs-Familie bzw. die grossen Marken
   ohne Familie. Solche Erfolge stehen ganz oben, auch wenn die Person nicht zu meinem Kreis gehoert. */
const HARD_KEYS = /^(wins(100|250|500)|streak(10|15|20)|matches250|shutout(25|50|100)|king12|rules_all|quiz_all)$/;
export function hardBadges(catalog) {
  const families = new Map();
  catalog.filter((b) => b.family).forEach((b) => {
    const k = b.family + "|" + (b.discipline || b.subcategory || "");
    if (!families.has(k)) families.set(k, []);
    families.get(k).push(b);
  });
  const hard = new Set(catalog.filter((b) => !b.family && HARD_KEYS.test(b.badge_key)).map((b) => b.badge_key));
  families.forEach((list) => list.sort((a, b) => b.threshold - a.threshold).slice(0, 2).forEach((b) => hard.add(b.badge_key)));
  return hard;
}

// Nur die besonderen Erfolge: hoechstens ein Viertel der Spieler (mindestens 3) hat sie. Je Person und Tag der schwerste bzw. seltenste, der Rest als Zahl.
const badgeHits = ({ awards, holders, nickById, known, hard }) => {
  const limit = Math.max(3, Math.ceil(nickById.size * 0.25));
  const map = new Map();
  awards.forEach((a) => {
    const nick = nickById.get(a.player_id);
    if (!nick || !a.awarded_at || !known.has(a.badge_key) || (holders.get(a.badge_key) || 1) > limit) return;
    const key = dayKey(a.awarded_at), id = key + "|" + nick;
    const cur = map.get(id);
    const hit = { type: "badge", nick, key, badge: a.badge_key, holders: holders.get(a.badge_key) || 1, big: hard.has(a.badge_key), more: cur ? cur.more + 1 : 0 };
    const better = !cur || (hit.big !== cur.big ? hit.big : hit.holders < cur.holders);
    map.set(id, better ? hit : { ...cur, more: cur.more + 1 });
  });
  return [...map.values()];
};

export function computeNews({ matches, players, snapshots, awards = [], holders = new Map(), known = new Set(), hard = new Set(), circle = () => 3, bonuses = [] }) {
  const { list, snaps, lastPlayed } = prepare(matches, players, snapshots);
  if (!list.length) return [];
  const nickById = new Map(players.filter((p) => !p.is_guest).map((p) => [p.id, p.nickname]));
  const badges = badgeHits({ awards, holders, nickById, known, hard });
  const newDay = (key) => ({ key, matches: [], hits: [], perPlayer: new Map(), records: {}, hot: new Map(), upset: null });
  const first = new Date(list[0].played_at).getTime();
  const streak = new Map();
  const seen = new Set();
  const best = { streak: 0, margin: 0, run: 0, day: 0 };
  const days = new Map();
  list.forEach((m) => {
    const key = dayKey(m.played_at);
    if (!days.has(key)) days.set(key, newDay(key));
    const d = days.get(key);
    d.matches.push(m);
    const settled = new Date(m.played_at).getTime() - first > 14 * DAY; // am Anfang waere alles "neu" und "Rekord"
    sides(m).flat().forEach((p) => {
      if (!seen.has(p.nickname) && settled) d.hits.push({ type: "debut", nick: p.nickname });
      seen.add(p.nickname);
    });
    if (isDoubles(m) || m.walkover) return;
    const a = m.p1.nickname, b = m.p2.nickname;
    const winner = m.score1 > m.score2 ? a : m.score2 > m.score1 ? b : null;
    const record = (kind, value, min, nick, match) => {
      if (value <= best[kind]) return;
      if (settled && best[kind] > 0 && value >= min) d.records[kind] = { type: "record", kind, value, nick, match };
      best[kind] = value;
    };
    [a, b].forEach((n) => {
      const c = (d.perPlayer.get(n) || 0) + 1;
      d.perPlayer.set(n, c);
      record("day", c, 5, n);
      const s = n === winner ? (streak.get(n) || 0) + 1 : 0;
      streak.set(n, s);
      if (n === winner) { record("streak", s, 5, n); if (s >= 3) d.hot.set(n, s); } else d.hot.delete(n);
    });
    if (m.discipline === "14/1 Endlos") {
      record("run", m.high_run1 || 0, 15, a, m);
      record("run", m.high_run2 || 0, 15, b, m);
    } else if (winner) record("margin", Math.abs(m.score1 - m.score2), 5, winner, m);
    if (winner) {
      const before = snapAt(snaps, key, false)?.[1];
      const loser = winner === a ? b : a;
      const gap = before ? (before.get(loser) ?? 500) - (before.get(winner) ?? 500) : 0;
      if (gap >= 10 && gap > (d.upset?.gap || 0)) d.upset = { type: "upset", nick: winner, other: loser, gap, match: m };
    }
  });
  let peak = 0, peakNick = null;
  snaps.forEach(([key, map]) => {
    const d = days.get(key);
    map.forEach((r, n) => {
      if (r <= peak) return;
      if (d && peak > 500 && endOfDay(key) - first > 30 * DAY) d.records.rating = { type: "record", kind: "rating", value: r, nick: n, holder: peakNick };
      peak = r; peakNick = n;
    });
  });
  badges.forEach((h) => { if (!days.has(h.key)) days.set(h.key, newDay(h.key)); days.get(h.key).hits.push(h); });
  // Jackpot-Auszahlungen (452.53): am Tag der Auszahlung, je Person der Gesamt-Anteil
  bonuses.forEach((b) => {
    const nick = nickById.get(b.player_id);
    if (!nick || b.discipline !== "Gesamt" || !(b.amount >= 0.05) || !/^\d{4}-\d{2}/.test(b.month)) return;
    const [y, m] = b.month.split("-").map(Number);
    const key = dayKey(new Date(y, m, 1)); // der Monatserste danach, unabhaengig von der Zeitzone des Geraets
    if (!days.has(key)) days.set(key, newDay(key));
    days.get(key).hits.push({ type: "jackpot", nick, value: b.amount, month: b.month });
  });
  const closeness = (h) => Math.min(circle(h.nick), h.other ? circle(h.other) : 3);
  const matchCircle = (m) => Math.min(...sides(m).flat().map((p) => circle(p.nickname)));
  return [...days.values()].sort((x, y) => (x.key < y.key ? 1 : -1)).map((d) => {
    const before = snapAt(snaps, d.key, false), after = snapAt(snaps, d.key, true);
    const rises = [];
    if (before && after && after[0] === d.key) {
      const was = ranking(before[1], lastPlayed, endOfDay(before[0])), now = ranking(after[1], lastPlayed, endOfDay(d.key));
      const active = new Set(d.matches.flatMap((m) => sides(m).flat().map((p) => p.nickname)));
      active.forEach((n) => { if (was.get(n) && now.get(n) && now.get(n) < was.get(n)) rises.push({ type: "rank", nick: n, from: was.get(n), to: now.get(n) }); });
      rises.sort((x, y) => (y.from - y.to) - (x.from - x.to) || x.to - y.to);
    }
    const hits = [...Object.values(d.records), ...rises.slice(0, 3), ...(d.upset ? [d.upset] : []),
      ...[...d.hot.entries()].filter(([n]) => d.records.streak?.nick !== n).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([nick, value]) => ({ type: "streak", nick, value })),
      ...d.hits].map((h) => ({ ...h, circle: closeness(h) })).sort((x, y) => !!y.big - !!x.big || x.circle - y.circle || ORDER[x.type] - ORDER[y.type] || (x.type === "jackpot" ? y.value - x.value : 0));
    // Zugeklappt: mein Kreis; von allen anderen nur, was fuer die ganze Gruppe zaehlt
    const top = hits.filter((h) => h.big || h.circle < 3 || ["record", "rank", "upset", "debut", "jackpot"].includes(h.type));
    return { key: d.key, matches: [...d.matches].reverse().sort((x, y) => matchCircle(x) - matchCircle(y)), hits, top };
  });
}

// Der Block "Seit deinem letzten Besuch": neue Matches, wer mich ueberholt hat und wohin ich selbst gerueckt bin
export function computeSince({ matches, players, snapshots, me, since }) {
  const { list, snaps, lastPlayed } = prepare(matches, players, snapshots);
  const from = new Date(since).getTime();
  const fresh = list.filter((m) => new Date(m.played_at).getTime() > from).length;
  const out = { fresh, passedBy: [], from: null, to: null };
  const last = snaps[snaps.length - 1];
  const then = snapAt(snaps, dayKey(since), true);
  if (!last || !then || then[0] === last[0]) return out;
  const was = ranking(then[1], lastPlayed, endOfDay(then[0])), now = ranking(last[1], lastPlayed, endOfDay(last[0]));
  const mine = me.nickname;
  if (!was.get(mine) || !now.get(mine)) return out;
  if (was.get(mine) !== now.get(mine)) { out.from = was.get(mine); out.to = now.get(mine); }
  out.passedBy = [...now.entries()].filter(([n, r]) => r < now.get(mine) && was.get(n) > was.get(mine)).map(([n]) => n);
  return out;
}

export const newsSeenKey = (playerId) => `newsSeen:${playerId}`;
export const readNewsSeen = (playerId) => { try { return localStorage.getItem(newsSeenKey(playerId)); } catch { return null; } };
export const storeNewsSeen = (playerId) => { try { localStorage.setItem(newsSeenKey(playerId), new Date().toISOString()); } catch { /* ignore */ } };
