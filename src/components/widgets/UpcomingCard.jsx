import { useEffect, useState } from "react";
import { CalendarClock, ChevronDown, ChevronRight, Radio, Trophy, MapPin } from "lucide-react";
import { supabase } from "../../supabase";
import { t, getLang } from "../../lib/i18n";
import { initials } from "../../lib/format";
import { dayKey } from "../../lib/news";
import { distanceM, useLocations } from "../../lib/locationStore";
import { getPingRadiusKm, fmtRadius, normName } from "../../lib/pingRadius";
import Ball from "../Ball";

/* „Jetzt und demnaechst“ auf der Seite „Aktuell“ (452.32): Live-Meldungen, Planungen, Turniere und Winner-Stays-Runden - NUR aus der Naehe
   (Nutzer). Naehe = Ping-Radius aus den Einstellungen. Eintraege ohne Position lassen sich nicht messen: sie erscheinen nur, wenn sie von mir
   oder aus meinem Club kommen. Den Standort fragt die Karte nie von selbst an, nur per Knopf (oder wenn er schon freigegeben ist). */
const NEAR_KEY = "venueNear"; // dieselbe Merkung wie im Live-Bildschirm (VenueList)
const SHOWN = 4;
const RUNNING_DAYS = 14; // vergessene "laufende" Runden nicht ewig zeigen
const SETUP_DAYS = 30;

export default function UpcomingCard({ me, pings, plannings, circle, colorOf, badgeOf, photoOf, onOpenProfile, onOpenLive, onOpenTournament, onOpenWinnerStays }) {
  const { list, planLoc, planTime, planPos } = useLocations();
  const [events, setEvents] = useState([]);
  const [pingPos, setPingPos] = useState({});
  const [pos, setPos] = useState(null);
  const [all, setAll] = useState(false);
  const askPos = () => {
    navigator.geolocation?.getCurrentPosition(
      (p) => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); try { localStorage.setItem(NEAR_KEY, "1"); } catch { /* Privatmodus */ } },
      () => {}, { timeout: 8000, maximumAge: 60000 },
    );
  };
  useEffect(() => {
    let saved = false;
    try { saved = localStorage.getItem(NEAR_KEY) === "1"; } catch { /* ignore */ }
    if (saved) askPos();
    else navigator.permissions?.query({ name: "geolocation" }).then((r) => { if (r.state === "granted") askPos(); }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let on = true;
    const cols = "id, name, discipline, status, created_at, planned_at, location_id, location_text, organizer:players!";
    Promise.all([
      supabase.from("tournaments").select(cols + "tournaments_organizer_id_fkey(nickname)").in("status", ["setup", "running"]),
      supabase.from("winner_stays_sessions").select(cols + "winner_stays_sessions_organizer_id_fkey(nickname)").eq("status", "running"),
    ]).then(([a, b]) => { if (on) setEvents([...(a.data || []).map((x) => ({ ...x, kind: "turnier" })), ...(b.data || []).map((x) => ({ ...x, kind: "ws" }))]); });
    return () => { on = false; };
  }, []);
  const pingKey = pings.map((p) => p.id).join(",");
  useEffect(() => {
    supabase.from("pings").select("id, lat, lng").not("lat", "is", null)
      .then(({ data, error }) => { if (!error) setPingPos(Object.fromEntries((data || []).map((r) => [r.id, r]))); });
  }, [pingKey]);

  const now = Date.now();
  const today = dayKey(now);
  const age = (iso) => (now - new Date(iso)) / 86400000;
  const byId = new Map((list || []).map((l) => [l.id, l]));
  const items = [
    ...pings.filter((p) => p.player_id !== me.id && new Date(p.expires_at) > now).map((p) => ({
      key: "p" + p.id, live: true, nick: p.player.nickname, at: p.created_at, place: p.location,
      coords: (list || []).find((l) => normName(l.name) === normName(p.location)) || pingPos[p.id],
      title: t("{name} ist am Tisch", { name: p.player.nickname }),
    })),
    ...plannings.filter((p) => p.player_id !== me.id && String(p.planned_date).slice(0, 10) >= today).map((p) => {
      const venue = byId.get(planLoc[p.id]);
      return { key: "l" + p.id, nick: p.player.nickname, date: String(p.planned_date).slice(0, 10), time: planTime[p.id],
        place: venue?.name || planPos?.[p.id]?.place_text, coords: venue || planPos?.[p.id], title: t("{name} will spielen", { name: p.player.nickname }) };
    }),
    ...events.filter((e) => (e.status === "running" ? age(e.planned_at || e.created_at) <= RUNNING_DAYS
      : e.planned_at ? dayKey(e.planned_at) >= today : age(e.created_at) <= SETUP_DAYS)).map((e) => {
      const venue = byId.get(e.location_id);
      const planned = e.status === "setup" && e.planned_at ? new Date(e.planned_at) : null;
      return { key: e.kind + e.id, event: e, live: e.status === "running", nick: e.organizer?.nickname,
        date: planned ? dayKey(planned) : null, time: planned ? planned.toTimeString().slice(0, 5) : null,
        place: venue?.name || e.location_text, coords: venue, title: (e.kind === "ws" ? "Winner Stays: " : t("Turnier") + ": ") + e.name,
        state: e.status === "running" ? t("läuft") : t("Anmeldung offen") };
    }),
  ].map((x) => ({ ...x, dist: pos && x.coords?.lat != null ? distanceM(pos, x.coords) : null }));

  const radius = getPingRadiusKm();
  const near = items.filter((x) => (x.coords?.lat != null ? x.dist != null && x.dist <= radius * 1000 : circle(x.nick) <= 1))
    .sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0) || String(a.date || "9999").localeCompare(String(b.date || "9999")) || String(a.time || "").localeCompare(String(b.time || "")));
  const needPos = !pos && !!navigator.geolocation && items.some((x) => x.coords?.lat != null);
  if (!near.length && !needPos) return null;

  const dateLabel = (d) => (d === today ? t("Heute") : d === dayKey(now + 86400000) ? t("Morgen")
    : new Date(d + "T12:00:00").toLocaleDateString(getLang() === "en" ? "en-US" : "de-AT", { weekday: "short", day: "numeric", month: "short" }));
  const meta = (x) => [x.state, x.date && dateLabel(x.date), x.time, x.place, x.dist != null && fmtRadius(x.dist / 1000)].filter(Boolean).join(" · ");
  const open = (x) => (!x.event ? onOpenProfile(x.nick) : x.event.kind === "ws" ? onOpenWinnerStays(x.event.id) : onOpenTournament(x.event.id));

  return (
    <section className="stat-block news-upcoming">
      <div className="stat-block-head"><h3><CalendarClock size={17} /> {t("Jetzt und demnächst")}</h3></div>
      {(all ? near : near.slice(0, SHOWN)).map((x) => {
        const Icon = x.event ? Trophy : x.live ? Radio : CalendarClock;
        return (
          <div key={x.key} className="news-up">
            <button type="button" className={"news-row news-main" + (x.live ? " big" : "")} onClick={() => open(x)}>
              <Icon size={20} className="news-ico" />
              <span>{x.title}<small>{meta(x)}</small></span>
              {!x.event && <Ball color={colorOf(x.nick)} size={28} label={initials(x.nick)} badge={badgeOf(x.nick)} photo={photoOf?.(x.nick)} />}
            </button>
            {!x.event && <button type="button" className="news-proto" aria-label={t("Im Live-Bereich ansehen")} title={t("Im Live-Bereich ansehen")} onClick={onOpenLive}><ChevronRight size={16} /></button>}
          </div>
        );
      })}
      {near.length > SHOWN && (
        <button type="button" className="news-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          <span>{all ? t("Weniger anzeigen") : t("{n} weitere Ankündigungen", { n: near.length - SHOWN })}</span>
          <ChevronDown size={16} className={all ? "up" : ""} />
        </button>
      )}
      {needPos && (
        <button type="button" className="news-more" onClick={askPos}>
          <span>{t("Standort freigeben, um Ankündigungen in deiner Nähe zu sehen")}</span>
          <MapPin size={16} />
        </button>
      )}
    </section>
  );
}
