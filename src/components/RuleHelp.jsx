import { Fragment, useState } from "react";
import { Search, X, ChevronRight, Tag } from "lucide-react";
import { RULE_CASES, ALL_DISCS, HEYBALL_RULES, HEYBALL_SOURCE, ONEPOCKET_RULES, ONEPOCKET_SOURCE, casesForDisc, searchCases, sourceLine, setsOf, setFor, sortCases, bookChapter, BOOK_CHAPTERS, displayTitle, TAGS } from "../lib/rules";
import { t } from "../lib/i18n";
import RuleScene from "./widgets/RuleScene";
import InfoButton from "./widgets/InfoButton";
import DiscBall, { DiscAll, DiscPickRow } from "./widgets/DiscBall";
import { HEYBALL, ONE_POCKET, activeDisciplines } from "../lib/constants";
import { getListMode } from "../lib/uiPrefs";
import SegmentBar from "./widgets/SegmentBar";
import SubList, { SubHead } from "./widgets/SubList";

const ALL = "alle";
const SORT_KEY = "ruleSort";
// Themenbereiche: wenige, grobe Gruppen ueber den Schlagwoertern der Faelle (meta.js TAGS); ein Fall steht unter jedem Bereich, den er beruehrt.
const AREAS = [
  { id: "anstoss", label: "Anstoß & Aufbau", tags: ["anstoss", "kopffeld", "aufbau"] },
  { id: "foul", label: "Fouls", tags: ["foul"] },
  { id: "stoss", label: "Stoß & Weiße", tags: ["weisse", "stoss", "erstkontakt", "bande", "tasche"] },
  { id: "ablauf", label: "Ansage & Ablauf", tags: ["ansage", "ablauf", "zeit", "verhalten"] },
  { id: "tisch", label: "Tisch & Kugeln", tags: ["tisch"] },
  { id: "doppel", label: "Doppel", tags: ["doppel"] },
];
const CH_KEY = "ruleChaptersOpen";
const readChapters = () => { try { return new Set(JSON.parse(localStorage.getItem(CH_KEY) || "[]")); } catch { return new Set(); } };
const readSort = () => { try { const v = localStorage.getItem(SORT_KEY); return v === "theme" ? v : "book"; } catch { return "book"; } };

/* Disziplinen eines Falls als Kugel-Tags: nur die Kugeln, ohne Text. Gilt der
   Fall fuer alle vier, genuegt der Haufen (DiscAll) - das spart Platz. Hat der
   Fall mehrere Saetze (je Disziplin eine passende Situation), sind die Kugeln
   zugleich der Umschalter: die Kugeln des gezeigten Satzes sind umrandet. */
export function DiscTags({ discs, active, onPick }) {
  const all = ALL_DISCS.every((d) => discs.includes(d)) && discs.includes(HEYBALL);
  if (all && !onPick) return <span className="rs-tags"><DiscAll size={22} /></span>;
  return (
    <span className="rs-tags">
      {discs.map((d) => (onPick
        ? <button key={d} type="button" className={"rs-tagbtn" + (active.includes(d) ? " on" : "")} onClick={() => onPick(d)}
            aria-pressed={active.includes(d)} aria-label={t(d)} title={t(d)}><DiscBall disc={d} size={16} /></button>
        : <DiscBall key={d} disc={d} size={16} />))}
    </span>
  );
}

/* Die Regelkunde als wiederverwendbare Hilfe-Seite: Suche, Disziplinfilter,
   Faelle mit Animation. Eine Komponente fuer alle Stellen:
     <RuleHelp onlyReleased={false} />            Verwaltung (alle Faelle)
     <RuleHelp disc="9 Ball" lockDisc />          Hilfe im laufenden 9-Ball-Match
     <RuleHelp disc="9 Ball" ids={["push-out"]} /> gezielt ein Streitfall
   disc      vorgewaehlte Disziplin (sonst alle)
   lockDisc  Disziplinfilter ausblenden (die Disziplin steht im Match fest)
   ids       nur diese Faelle
   onView(id) wird gemeldet, wenn alle Animationen (Varianten) des gezeigten Satzes eines freigegebenen Falls bis
             zum Urteil angesehen wurden - nur Aufklappen zaehlt nicht (Erfolge "Regeln angesehen")
   onlyReleased  nur fuer alle freigegebene Faelle (Standard); die Verwaltung
             schaltet es aus. Der Katalog selbst: lib/rules/index.js. */
/* Kleinbuchstaben, ohne Umlaut-Akzente: reicht fuer die einfache Suche in den Heyball-Textregeln. */
const searchText = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/* Heyball: Textregeln aus lib/rules/heyball.js, jede Regel eine einklappbare Zeile. */
function HeyballRules({ rules, disc = HEYBALL, source = HEYBALL_SOURCE, heading = "Alle Heyball-Regeln als Text", intro = "Regeln aus den WPA Rules of Heyball. Heyball folgt dem 8 Ball, mit eigenem Anstoß und offenem Tisch." }) {
  const [open, setOpen] = useState({});
  const few = rules.length <= 3;
  if (rules.length === 0) return null;
  return (
    <>
      <h3 className="rs-chapter" style={{ marginTop: 14 }}><span>{t(heading)}</span></h3>
      <p className="hint" style={{ marginTop: 0 }}>{t(intro)}</p>
      {rules.map((r) => {
        const isOpen = r.id in open ? open[r.id] : few;
        return (
          <div key={r.id} className="rs-case-wrap">
            <div className={"rs-case" + (isOpen ? " open" : "")}>
              <div className="rs-case-head">
                <h4>
                  <button type="button" className="rs-case-toggle" aria-expanded={isOpen} onClick={() => setOpen((m) => ({ ...m, [r.id]: !isOpen }))}>
                    <ChevronRight size={15} className="rs-chev" />
                    <span>{t(r.title)}</span>
                  </button>
                </h4>
                <span className="rs-tags"><DiscBall disc={disc} size={16} /></span>
                <InfoButton title={t(r.title)}>{t(source)}, {t("Regel")} {r.ref}</InfoButton>
              </div>
              {isOpen && <p className="hint" style={{ margin: "4px 0 6px" }}>{t(r.text)}</p>}
            </div>
          </div>
        );
      })}
    </>
  );
}

export default function RuleHelp({ disc: discProp, lockDisc = false, ids, onlyReleased = true, onView, page = null, onPage }) {
  // Mit onPage (Bildschirm "Regelkunde", 452.36): Kapitelliste, jedes Kapitel eine eigene Unterseite (page = "book:4", "theme:foul", "text")
  const paged = !!onPage;
  const [q, setQ] = useState("");
  const [disc, setDisc] = useState(discProp || ALL);
  const [watched, setWatched] = useState({}); // Fall+Satz -> Varianten, die bis zum Ende gesehen wurden
  const markWatched = (c, set, label) => {
    const key = c.id + set.discs.join();
    const cur = new Set(watched[key] || []);
    if (cur.has(label)) return;
    cur.add(label);
    setWatched((w) => ({ ...w, [key]: [...cur] }));
    if (c.released && set.variants.every((v) => cur.has(v.label))) onView?.(c.id);
  };
  const [pick, setPick] = useState({}); // Fall-id -> Disziplin, deren Satz gezeigt wird

  const [sort, setSort] = useState(readSort); // "book" = wie im Regelwerk (Standard), "theme" = nach Themenbereichen
  const pickSort = (m) => { setSort(m); try { localStorage.setItem(SORT_KEY, m); } catch { /* Privatmodus */ } };

  // Aufklappen: Kapitel (nur in der Regelwerk-Reihenfolge) und einzelne Faelle. Standard: alles zu - so sieht man
  // zuerst nur die Gliederung und kommt mit zwei Klicks zum Ergebnis. Kapitel merkt das Geraet.
  const [openCh, setOpenCh] = useState(readChapters);
  const [caseOpen, setCaseOpen] = useState({}); // Fall-id -> true/false (ueberschreibt den Standard)
  const saveCh = (set) => { setOpenCh(set); try { localStorage.setItem(CH_KEY, JSON.stringify([...set])); } catch { /* Privatmodus */ } };
  const toggleCh = (n) => { const set = new Set(openCh); if (set.has(n)) set.delete(n); else set.add(n); saveCh(set); };

  const [tag, setTag] = useState(null); // Schlagwort-Filter: nur Faelle mit diesem Tag
  const pool = casesForDisc(disc === ALL ? null : disc, { onlyReleased, ids }).filter((c) => !tag || (c.tags || []).includes(tag));
  // Mit Suchbegriff gilt die Treffer-Reihenfolge (das Beste zuerst); ohne ihn die gewaehlte Sortierung.
  const shown = q.trim() ? searchCases(pool, q) : sortCases(pool, "book");
  const grouped = !q.trim();
  const [pageSort, pageGroup] = page && page !== "text" ? page.split(":") : [null, null];
  const view = pageSort || sort;
  // Gruppen: Kapitel des Regelwerks oder Themen (Schlagwoerter). In der Themen-Ansicht steht ein Fall unter JEDEM seiner Themen.
  const items = !grouped ? shown.map((c) => ({ c, g: null }))
    : view === "theme" ? AREAS.flatMap((a) => shown.filter((c) => (c.tags || []).some((k) => a.tags.includes(k))).map((c) => ({ c, g: a.id })))
    : shown.map((c) => ({ c, g: bookChapter(c) }));
  const groupLabel = (g) => (view === "theme" ? AREAS.find((a) => a.id === g).label : BOOK_CHAPTERS[g]);
  const chapters = grouped ? [...new Set(items.map((x) => x.g))] : [];
  // Ansicht der Listen (Einstellung pro Geraet, wie ueberall): Tab-Freak = Kapitel-Leiste, ein Kapitel zur Zeit; Doomscroller = alle
  // Kapitel untereinander mit angepinnter Ueberschrift. Das Auf-/Zuklappen der Kapitel entfaellt damit; ein Schlagwort-Filter zeigt alles.
  const listMode = getListMode();
  const [chPick, setChPick] = useState(() => { try { return localStorage.getItem("ruleChapterPick") || ""; } catch { return ""; } });
  const activeCh = chapters.map(String).includes(chPick) ? chPick : String(chapters[0]);
  const pickCh = (id) => { setChPick(id); try { localStorage.setItem("ruleChapterPick", id); } catch { /* ignore */ } };
  const chaptersBar = !paged && grouped && !tag && listMode === "chapters" && chapters.length > 1;
  const chOpen = (n) => !!tag || (grouped && paged ? String(n) === pageGroup : grouped ? (listMode === "stacked" || String(n) === activeCh || chapters.length < 2) : openCh.has(n));
  const countIn = (n) => items.filter((x) => x.g === n).length;
  // Wenige Treffer (Suche) oder ein gezielt angeforderter Fall sind gleich aufgeklappt.
  const autoOpen = (q.trim() && shown.length <= 3) || (ids && ids.length <= 3);
  const isCaseOpen = (id) => (id in caseOpen ? caseOpen[id] : !!autoOpen);
  // Kapitelliste statt Faelle: solange weder Suche noch Schlagwort aktiv sind
  const listing = paged && !page && grouped && !tag;
  const onSub = paged && !!page;
  const inPage = onSub && grouped && !tag ? items.filter((x) => String(x.g) === pageGroup).map((x) => x.c) : shown;
  const allOpen = inPage.length > 0 && inPage.every((c) => isCaseOpen(c.id));
  const toggleAll = () => setCaseOpen((m) => ({ ...m, ...Object.fromEntries(inPage.map((c) => [c.id, !allOpen])) }));

  const heyball = disc === HEYBALL;
  const heyballShown = !heyball ? [] : HEYBALL_RULES.filter((r) => !q.trim() || searchText(`${t(r.title)} ${t(r.text)} ${r.ref}`).includes(searchText(q.trim())));
  const onePocket = disc === ONE_POCKET;
  const onePocketShown = !onePocket ? [] : ONEPOCKET_RULES.filter((r) => !q.trim() || searchText(`${t(r.title)} ${t(r.text)} ${r.ref}`).includes(searchText(q.trim())));
  return (
    <div className="rs-cases">
      {onSub && <SubHead title={page === "text" ? t(onePocket ? "Alle One-Pocket-Regeln als Text" : "Alle Heyball-Regeln als Text") : t((pageSort === "theme" ? AREAS.find((x) => x.id === pageGroup)?.label : BOOK_CHAPTERS[pageGroup]) || "Regelkunde")} />}
      {!onSub && (
      <div className="search-row">
        <Search size={16} className="mail-ico" />
        <input placeholder={t("Regel suchen …")} value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <button className="clear-btn" onClick={() => setQ("")} aria-label={t("Suche loeschen")}><X size={15} /></button>}
      </div>
      )}
      {page !== "text" && (
      <div className="rs-filters">
        {!lockDisc && !onSub && <DiscPickRow discs={activeDisciplines()} value={disc} onChange={setDisc} all={ALL} />}
        <div className="rs-switches">
        {!onSub && <span className="rs-sortseg" role="group" aria-label={t("Sortierung")}>
          {[["book", "Kapitel", "Wie im Regelwerk"], ["theme", "Themen", "Nach Themen, z. B. Fouls oder Anstoß"]].map(([m, label, tip]) => (
            <button key={m} type="button" className={"chip" + (sort === m ? " active" : "")} aria-pressed={sort === m} title={t(tip)} onClick={() => pickSort(m)}>{t(label)}</button>
          ))}
        </span>}
        {!listing && <label className="settings-switch rs-switch">
          <span className="settings-switch-label">{t("Alle aufgeklappt")}</span>
          <input type="checkbox" checked={allOpen} onChange={toggleAll} />
          <span className="settings-switch-track" aria-hidden="true"><span className="settings-switch-knob" /></span>
        </label>}
        </div>
      </div>
      )}
      {chaptersBar && <SegmentBar segments={chapters.map((n) => ({ id: String(n), label: t(groupLabel(n)) }))} active={activeCh} onChange={pickCh} label={t("Kapitel")} storageKey="rules" />}
      {listing && (
        <SubList label={t("Kapitel")} onOpen={onPage} items={[
          ...chapters.map((g) => ({ id: `${sort}:${g}`, label: t(groupLabel(g)), count: countIn(g) })),
          ...(heyball || onePocket ? [{ id: "text", label: t(onePocket ? "Alle One-Pocket-Regeln als Text" : "Alle Heyball-Regeln als Text"), count: (heyball ? HEYBALL_RULES : ONEPOCKET_RULES).length }] : []),
        ]} />
      )}
      {tag && (
        <div className="rs-activetag">
          <button type="button" className="chip active" onClick={() => setTag(null)} title={t("Schlagwort-Filter aufheben")} aria-label={t("Schlagwort-Filter aufheben")}>
            <Tag size={14} /> {t(TAGS[tag])} <X size={14} />
          </button>
          <span className="rs-activetag-n">{t("{n} Regeln", { n: shown.length })}</span>
        </div>
      )}
      {!listing && page !== "text" && inPage.length === 0 && !(heyball && heyballShown.length > 0) && <p className="hint">{t("Keine passende Regel gefunden.")}</p>}
      {!listing && page !== "text" && items.map(({ c, g: chap }, i) => {
        const heading = grouped && !chaptersBar && !(onSub && !tag) && (i === 0 || items[i - 1].g !== chap) ? groupLabel(chap) : null;
        const set = setFor(c, pick[c.id] || (disc === ALL ? null : disc));
        const multi = setsOf(c).length > 1;
        if (grouped && !chOpen(chap)) return null; // Fall eines nicht gezeigten Kapitels (Tab-Freak): nichts, auch keinen Abstand
        return (
          <Fragment key={(chap ?? "") + c.id}>
            {heading && (
              <h3 className="rs-chapter rs-chapter-sticky">
                <span className="rs-chapter-btn static">
                  <span>{t(heading)}</span>
                  <span className="rs-chapter-count">{countIn(chap)}</span>
                </span>
              </h3>
            )}
            <div className="rs-case-wrap">
            {(!grouped || chOpen(chap)) && (
          <div className={"rs-case" + (isCaseOpen(c.id) ? " open" : "")}>
            <div className="rs-case-head">
              <h4>
                <button type="button" className="rs-case-toggle" aria-expanded={isCaseOpen(c.id)} onClick={() => setCaseOpen((m) => ({ ...m, [c.id]: !isCaseOpen(c.id) }))}>
                  <ChevronRight size={15} className="rs-chev" />
                  <span>{displayTitle(c)}</span>
                </button>
              </h4>
              <DiscTags discs={c.discs} active={set.discs} onPick={multi ? (d) => { setPick((p) => ({ ...p, [c.id]: d })); setCaseOpen((m) => ({ ...m, [c.id]: true })); } : undefined} />
              {!c.released && <span className="rs-badge">{t("nur Verwaltung")}</span>}
              <InfoButton title={t(c.title)}>{t(c.rule)} {t("Quelle:")} {sourceLine(c)}</InfoButton>
            </div>
            {isCaseOpen(c.id) && <div className="rs-tagrow">
              {(c.tags || []).map((k) => (
                <button key={k} type="button" className={"rs-tagpill" + (tag === k ? " on" : "")} aria-pressed={tag === k}
                  onClick={() => setTag(tag === k ? null : k)} title={t("Nur Regeln mit diesem Schlagwort zeigen")}>{t(TAGS[k])}</button>
              ))}
            </div>}
            {isCaseOpen(c.id) && (
              <>
                <div className="rs-pair">
                  {set.variants.map((v) => <RuleScene key={c.id + set.discs.join() + v.label} heyball={disc === HEYBALL || (set.discs.length === 1 && set.discs[0] === HEYBALL)} scene={{ ...v, tag: v.tag || set.tag }} onEnd={() => markWatched(c, set, v.label)} />)}
                </div>
              </>
            )}
          </div>
            )}
            </div>
          </Fragment>
        );
      })}
      {!listing && (!onSub || page === "text") && heyball && heyballShown.length > 0 && <HeyballRules rules={heyballShown} />}
      {!listing && (!onSub || page === "text") && onePocket && onePocketShown.length > 0 && (
        <HeyballRules rules={onePocketShown} disc={ONE_POCKET} source={ONEPOCKET_SOURCE} heading="Alle One-Pocket-Regeln als Text"
          intro="Regeln aus den WPA Rules of Play, Kapitel 12 (One-Pocket). Die allgemeinen Fouls aus Kapitel 3 gelten auch hier." />
      )}
    </div>
  );
}

export { RULE_CASES };
