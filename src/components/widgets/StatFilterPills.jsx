import { useMemo, useState } from "react";
import { ChevronDown, Users, Trophy, Search, X } from "lucide-react";
import { t } from "../../lib/i18n";
import { initials } from "../../lib/format";
import { useClubData, clubsOfPlayer } from "../../lib/clubStore";
import DiscBall, { DiscAll, DiscPickRow } from "./DiscBall";
import { ModeGlyph, MODES } from "./ModePick";
import ClubTag from "./ClubTag";
import Ball from "../Ball";

/* Filterleiste der Statistik als DREI Pillen in einer Zeile (443.3, Nutzer: "sehr viele Elemente fuer die Auswahl ... uebersichtlicher
   und dennoch platzsparender"): Disziplin, Einzel/Doppel, Spieler. Jede Pille zeigt die aktuelle Wahl; ein Tipp klappt ihre Auswahl
   unter der Zeile auf (.collapsible, animiert), ein zweiter Tipp oder eine Wahl schliesst sie wieder. Aenderungen wirken sofort.
   Der Spieler-Filter (Bestenlisten, Verlauf-Diagramm und Letzte Matches) ist { clubs: [ids], players: [ids] }: leer = alle; sonst
   die Mitglieder der Clubs plus die einzelnen Spieler. Dazu "Highscore / Meine Umgebung" als Ausschnitt der Listen.
   Gespeichert wird die Spielerauswahl IMMER (lib/statPlayerFilter.js), damit sie gleich bleibt. */

const pfKey = (pf) => (pf.clubs.length + pf.players.length);

export function allowedNicks(pf, d, players) {
  if (!pfKey(pf)) return null;
  const set = new Set();
  const nickOf = new Map((players || []).map((p) => [p.id, p.nickname]));
  d.members.filter((m) => pf.clubs.includes(m.club_id)).forEach((m) => { const n = nickOf.get(m.player_id) || d.nickById?.[m.player_id]; if (n) set.add(n); });
  pf.players.forEach((id) => { const n = nickOf.get(id); if (n) set.add(n); });
  return set;
}

export default function StatFilterPills({ disc, disciplines, onDisc, mode, onMode, pf, onPf, nearby, onNearby, open, onOpen,
  me, players, matches, colorOf, badgeOf, photoOf, pinned, barRef, additive }) {
  const d = useClubData();
  const [q, setQ] = useState("");
  const myClubs = useMemo(() => clubsOfPlayer(d, me?.id), [d, me?.id]);
  const clubById = useMemo(() => new Map(d.clubs.map((c) => [c.id, c])), [d.clubs]);
  const playerById = useMemo(() => new Map((players || []).map((p) => [p.id, p])), [players]);
  const toggleOpen = (k) => { setQ(""); onOpen(open === k ? null : k); };

  // Haeufigste Gegner zuerst (wie frueher im Verlauf-Diagramm)
  const freq = useMemo(() => {
    const f = {};
    (matches || []).forEach((m) => {
      const ids = [m.player1_id, m.player1b_id, m.player2_id, m.player2b_id];
      if (!ids.includes(me?.id)) return;
      ids.forEach((id) => { if (id && id !== me?.id) f[id] = (f[id] || 0) + 1; });
    });
    return f;
  }, [matches, me?.id]);

  const query = q.trim().toLowerCase();
  const clubHits = query ? d.clubs.filter((c) => !pf.clubs.includes(c.id) && !myClubs.some((m) => m.id === c.id)
    && (c.name.toLowerCase().includes(query) || (c.tag || "").toLowerCase().includes(query))).slice(0, 6) : [];
  const playerHits = (players || []).filter((p) => !p.is_guest && !p.is_ghost && !pf.players.includes(p.id)
    && (query ? p.nickname.toLowerCase().includes(query) : true))
    .sort((a, b) => (freq[b.id] || 0) - (freq[a.id] || 0) || a.nickname.localeCompare(b.nickname))
    .slice(0, query ? 10 : 8);

  const setClubs = (clubs) => onPf({ ...pf, clubs });
  const setPlayers = (ps) => onPf({ ...pf, players: ps });
  const toggleClub = (id) => setClubs(pf.clubs.includes(id) ? pf.clubs.filter((x) => x !== id) : [...pf.clubs, id]);

  // --- Beschriftung der drei Pillen ---
  const discLabel = disc === "Gesamt" ? t("Alle") : t(disc);
  const modeLabel = t(MODES.find(([k]) => k === mode)?.[1] || "Beides");
  const oneClub = pf.clubs.length === 1 && !pf.players.length ? clubById.get(pf.clubs[0]) : null;
  const n = pfKey(pf);
  const count = useMemo(() => allowedNicks(pf, d, players)?.size || 0, [pf, d, players]);
  // additive (Verlauf-Diagramm): gewaehlte Spieler kommen zur Umgebung DAZU
  const whoLabel = additive && !pf.clubs.length ? t("Umgebung") + (pf.players.length ? " +" + pf.players.length : "")
    : !n ? (nearby ? t("Umgebung") : t("Alle"))
    : pf.players.length === 1 && !pf.clubs.length ? playerById.get(pf.players[0])?.nickname || t("1 Spieler")
    : count === 1 ? t("1 Spieler") : t("{n} Spieler", { n: count });
  const whoIcon = oneClub ? <ClubTag club={oneClub} compact />
    : n && !(additive && !pf.clubs.length) ? <Users size={16} />
    : nearby || additive ? <Ball nick={me?.nickname} color={colorOf(me?.nickname)} label={initials(me?.nickname)} badge={badgeOf(me?.nickname)} photo={photoOf(me?.nickname)} size={18} />
    : <Users size={16} />;

  // Disziplin und Einzel/Doppel erkennt man an Kugel bzw. Figur (der Name steht in title/aria-label) - so bleibt der Spieler-Pille Platz
  const pill = (k, icon, label, aria, active, iconOnly) => (
    <button type="button" className={"sf-pill" + (iconOnly ? " icon-only" : "") + (open === k ? " open" : "") + (active ? " on" : "")} aria-expanded={open === k}
      onClick={() => toggleOpen(k)} title={aria} aria-label={aria + ": " + label}>
      <span className="sf-pill-ico">{icon}</span>
      {!iconOnly && <span className="sf-pill-label">{label}</span>}
      <ChevronDown size={14} className="sf-chev" />
    </button>
  );

  return (
    <div className={"stat-filterbar sf-bar" + (pinned ? " pinned" : "")} ref={barRef}>
      <div className="sf-row">
        {pill("disc", disc === "Gesamt" ? <DiscAll size={24} /> : <DiscBall disc={disc} size={22} />, discLabel, t("Disziplin"), disc !== "Gesamt", true)}
        {pill("mode", <ModeGlyph mode={mode} size={24} />, modeLabel, t("Einzel/Doppel"), mode !== "both", true)}
        {pill("who", whoIcon, whoLabel, t("Spieler"), n > 0 || nearby)}
      </div>

      <div className={"collapsible" + (open ? " open" : "")} inert={open ? undefined : ""}>
        <div className="collapsible-inner">
          {open === "disc" && (
            <div className="sf-panel">
              <DiscPickRow all="Gesamt" discs={disciplines.filter((x) => x !== "Doppel")} value={disc} onChange={(v) => { onDisc(v); onOpen(null); }} />
            </div>
          )}
          {open === "mode" && (
            <div className="sf-panel sf-choices">
              {MODES.map(([k, label]) => (
                <button key={k} type="button" className={"chip-btn sf-choice" + (mode === k ? " sel" : "")} aria-pressed={mode === k}
                  onClick={() => { onMode(k); onOpen(null); }}>
                  <ModeGlyph mode={k} size={20} /> {t(label)}
                </button>
              ))}
            </div>
          )}
          {open === "who" && (
            <div className="sf-panel sf-who">
              <div className="sf-choices">
                <button type="button" className={"chip-btn sf-choice" + (!nearby ? " sel" : "")} aria-pressed={!nearby} onClick={() => onNearby(false)}>
                  <Trophy size={16} /> {t("Highscore")}
                </button>
                <button type="button" className={"chip-btn sf-choice" + (nearby ? " sel" : "")} aria-pressed={nearby} onClick={() => onNearby(true)}>
                  <Ball nick={me?.nickname} color={colorOf(me?.nickname)} label={initials(me?.nickname)} badge={badgeOf(me?.nickname)} photo={photoOf(me?.nickname)} size={18} /> {t("Meine Umgebung")}
                </button>
              </div>

              {/* Auswahl: eigene Clubs zum Antippen, gewaehlte fremde Clubs und Spieler als Chips (Tipp = entfernen) */}
              <div className="sf-sel">
                <button type="button" className={"chip-btn sf-choice" + (!n ? " sel" : "")} aria-pressed={!n} onClick={() => onPf({ clubs: [], players: [] })}>
                  <Users size={15} /> {t("Alle Spieler")}
                </button>
                {myClubs.map((c) => (
                  <button key={c.id} type="button" className={"chip-btn sf-choice" + (pf.clubs.includes(c.id) ? " sel" : "")} aria-pressed={pf.clubs.includes(c.id)}
                    onClick={() => toggleClub(c.id)} title={c.name}>
                    <ClubTag club={c} compact /> <span className="sf-name">{c.name}</span>
                  </button>
                ))}
                {pf.clubs.filter((id) => !myClubs.some((c) => c.id === id)).map((id) => clubById.get(id)).filter(Boolean).map((c) => (
                  <button key={c.id} type="button" className="chip-btn sf-choice sel" aria-pressed="true" onClick={() => toggleClub(c.id)} title={t("Entfernen")}>
                    <ClubTag club={c} compact /> <span className="sf-name">{c.name}</span> <X size={13} />
                  </button>
                ))}
                {pf.players.map((id) => playerById.get(id)).filter(Boolean).map((p) => (
                  <button key={p.id} type="button" className="chip-btn sf-choice sel" aria-pressed="true" onClick={() => setPlayers(pf.players.filter((x) => x !== p.id))} title={t("Entfernen")}>
                    <Ball nick={p.nickname} color={colorOf(p.nickname)} label={initials(p.nickname)} badge={badgeOf(p.nickname)} photo={photoOf(p.nickname)} size={18} />
                    <span className="sf-name">{p.nickname}</span> <X size={13} />
                  </button>
                ))}
              </div>

              <div className="search-row sf-search">
                <Search size={16} className="mail-ico" />
                <input placeholder={t("Spieler oder Club suchen …")} value={q} onChange={(e) => setQ(e.target.value)} />
                {q && <button type="button" className="clear-btn" onClick={() => setQ("")} aria-label={t("Leeren")}><X size={15} /></button>}
              </div>
              {(clubHits.length > 0 || playerHits.length > 0) && (
                <div className="sf-hits">
                  {clubHits.map((c) => (
                    <button key={c.id} type="button" className="cand-chip" onClick={() => { toggleClub(c.id); setQ(""); }} title={c.name}>
                      <ClubTag club={c} compact /> {c.name}
                    </button>
                  ))}
                  {playerHits.map((p) => (
                    <button key={p.id} type="button" className="cand-chip" onClick={() => { setPlayers([...pf.players, p.id]); setQ(""); }}>
                      <Ball nick={p.nickname} color={colorOf(p.nickname)} label={initials(p.nickname)} badge={badgeOf(p.nickname)} photo={photoOf(p.nickname)} size={20} /> {p.nickname}
                    </button>
                  ))}
                </div>
              )}
              {query && !clubHits.length && !playerHits.length && <p className="hint">{t("Nichts gefunden.")}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
