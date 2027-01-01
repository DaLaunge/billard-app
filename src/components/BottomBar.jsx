import { useLayoutEffect, useRef } from "react";
import { Plus } from "lucide-react";
import { t } from "../lib/i18n";

/* Schwebende Leiste unten: die angehefteten Menuepunkte (siehe lib/menuPrefs.js), das runde "+" immer in der
   Mitte - links ceil(n/2) Punkte, rechts der Rest. Auf der Menueseite "Alles" (AppDrawer) liegt dieselbe Leiste
   noch einmal obenauf: inMenu + Slot (macht jeden Platz zum Ziel und ziehbar; ohne Tutorial-Anker). */
function Tab({ e, drag, tour }) {
  const Icon = e.icon;
  return (
    <button ref={drag?.ref} {...drag?.props} data-tour={tour} className={"tab" + (e.on ? " on" : "") + (drag?.className || "")} onClick={e.run}>
      <Icon size={21} /><span>{t(e.label)}</span>
      {e.badge ? (
        <span className={"badge" + (e.id === "live" ? " live" : "")}
          aria-label={e.badge === "!" ? t("Offene Herausforderung") : undefined}
          title={e.badge === "!" ? t("Offene Herausforderung") : undefined}>{e.badge}</span>
      ) : null}
    </button>
  );
}

export default function BottomBar({ entries, onNewMatch, hidden, inMenu, arranging, Slot }) {
  const split = Math.ceil(entries.length / 2);
  /* Die Hoehe haengt an der Beschriftung (zweizeilig, Schriftgroesse): der Balken ueber der Leiste (laufendes Match, Tisch bereit)
     richtet sich ueber --tabbar-h danach aus. Das "+" ragt oben heraus und zaehlt mit. */
  const ref = useRef(null);
  useLayoutEffect(() => {
    const nav = ref.current;
    if (inMenu || !nav || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const fab = nav.querySelector(".fab");
      const h = nav.offsetHeight ? nav.offsetHeight + Math.max(0, -(fab?.offsetTop ?? 0)) : 0;
      if (h) document.documentElement.style.setProperty("--tabbar-h", h + "px");
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [inMenu, entries.length]);
  const btn = (e) => (Slot
    ? <Slot key={e.id} e={e}>{(drag) => <Tab e={e} drag={drag} />}</Slot>
    : <Tab key={e.id} e={e} tour={e.tour} />);
  return (
    <nav ref={ref} className={"tabbar" + (hidden ? " tabbar-off" : "") + (inMenu ? " in-menu" : "") + (arranging ? " arranging" : "")}>
      {entries.slice(0, split).map(btn)}
      <button data-tour={inMenu ? undefined : "tab-fab"} className="tab fab" onClick={onNewMatch} aria-label={t("Neues Match")}>
        <span className="fab-shine" />
        <Plus size={26} className="fab-plus" />
      </button>
      {entries.slice(split).map(btn)}
    </nav>
  );
}
