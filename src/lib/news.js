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

const ORDER = { record: 0, rank: 1, upset: 2, streak: 3, debut: 4 };

export function computeNews({ matches, players, snapshots }) {
  const { list, snaps, lastPlayed } = prepare(matches, players, snapshots);
  if (!list.length) return [];
  const first = new Date(list[0].played_at).getTime();
  const streak = new Map();
  const seen = new Set();
  const best = { streak: 0, margin: 0, run: 0, day: 0 };
  const days = new Map();
  list.forEach((m) => {
    const key = dayKey(m.played_at);
    if (!days.has(key)) days.set(key, { key, matches: [], hits: [], perPlayer: new Map(), records: {}, hot: new Map(), upset: null });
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
      ...d.hits].sort((x, y) => ORDER[x.type] - ORDER[y.type]);
    return { key: d.key, matches: [...d.matches].reverse(), hits };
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
