import { Component } from "react";

/* Unterseiten gleiten wie am iPhone (452.36, Nutzer: "wenn ich Untermenues anklicke, mach eine weiche Animation wie ein iPhone").

   Hinein: die neue Seite schiebt sich von rechts ueber die alte, die alte rueckt langsamer nach links und wird dunkler. Zurueck: umgekehrt,
   die Liste steht wieder dort, wo man sie verlassen hat. usePageTransition.js greift hier nicht: der Tab bleibt gleich, nur `pageKey`
   wechselt ("" = Liste).

   Die alte Seite ist nach dem Rendern weg, deshalb Klassenkomponente: getSnapshotBeforeUpdate laeuft VOR der Aenderung am DOM und macht
   eine Kopie. Kopie und Hintergrund liegen nur waehrend der Animation neben main.content und sind nicht bedienbar; die echte Seite ist
   sofort bedienbar, ein schneller zweiter Tipp bricht die laufende Animation ab. Am PC (Seitenleiste) nur ein kurzes Hereingleiten,
   bei reduzierter Bewegung gar nichts. */
const EASE = "cubic-bezier(.32, .72, 0, 1)";
const MS = 480;
const SHIFT = "-28%";
const media = (q) => !!window.matchMedia?.(q).matches;

// Kopie der sichtbaren Seite: ohne ids und Feldnamen (gleiche Radio-Namen wuerden die echte Auswahl aufheben)
function copyPage(main) {
  const ghost = document.createElement("div");
  ghost.className = main.className + " subpage-ghost";
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  for (const child of main.children) ghost.appendChild(child.cloneNode(true));
  const was = main.querySelectorAll("select");
  ghost.querySelectorAll("select").forEach((s, i) => { s.value = was[i].value; });
  ghost.querySelectorAll("[id], [name], [data-tour]").forEach((el) => { el.removeAttribute("id"); el.removeAttribute("name"); el.removeAttribute("data-tour"); });
  return ghost;
}

/* CSS-Animationen starten in der Kopie von vorn: einmalige sofort ans Ende, Dauerschleifen auf den Stand des Originals. (Abschalten geht
   nicht: manches bekommt seine Groesse erst durch die Animation, z.B. das Silvester-Symbol unter Aussehen.) */
const loops = (el) => el.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().endTime === Infinity);
function syncCopy(ghost, times) {
  const mine = loops(ghost);
  if (mine.length === times.length) mine.forEach((a, i) => { a.currentTime = times[i]; });
  ghost.getAnimations({ subtree: true }).forEach((a) => { if (a.effect?.getComputedTiming().endTime !== Infinity) a.finish(); });
}

export default class SubPageSlide extends Component {
  listTop = 0;
  nativeBack = false;
  stop = null;

  // Zeigt das System beim Zurueckwischen schon selbst eine Animation, kommt keine zweite dazu
  onPop = (e) => {
    this.nativeBack = !!e.hasUAVisualTransition;
    if (this.nativeBack) setTimeout(() => { this.nativeBack = false; }, 100);
  };

  componentDidMount() { window.addEventListener("popstate", this.onPop, true); }
  componentWillUnmount() { window.removeEventListener("popstate", this.onPop, true); this.stop?.(); }

  getSnapshotBeforeUpdate(prev) {
    if (prev.pageKey === this.props.pageKey) return null;
    this.stop?.();
    const main = this.props.rootRef.current?.closest("main.content");
    if (!main) return null;
    const top = main.scrollTop;
    if (!prev.pageKey) this.listTop = top;
    // Schon per Finger hinausgewischt (useSwipeNav): keine zweite Animation
    const swiped = !!main.querySelector(":scope > .screen")?.style.transform;
    const still = swiped || this.nativeBack || media("(prefers-reduced-motion: reduce)") || !main.animate;
    const wide = media("(min-width: 900px)");
    if (still || wide) return { main, top, still, wide };
    return { main, top, still, wide, ghost: copyPage(main), times: loops(main).map((a) => a.currentTime) };
  }

  componentDidUpdate(prev, _state, snap) {
    if (!snap) return;
    const { main, top, still, wide, ghost, times } = snap;
    const back = !this.props.pageKey;
    main.scrollTo({ top: back ? this.listTop : 0, behavior: "instant" });
    if (still) return;
    const opts = { duration: MS, easing: EASE };
    if (wide) {
      const a = this.props.rootRef.current.animate([{ opacity: 0, transform: `translateX(${back ? -56 : 56}px)` }, { opacity: 1, transform: "none" }], opts);
      this.stop = () => { this.stop = null; a.cancel(); };
      a.onfinish = () => this.stop?.();
      return;
    }

    const host = main.parentElement;
    const box = { left: main.offsetLeft + "px", top: main.offsetTop + "px", width: main.offsetWidth + "px", height: main.offsetHeight + "px" };
    Object.assign(ghost.style, box);
    // Die Seiten selbst sind durchsichtig: die obere bekommt denselben Verlauf wie die App, genau auf seinen Platz gerueckt
    const sheet = document.createElement("div");
    sheet.className = "subpage-sheet";
    const look = getComputedStyle(host);
    Object.assign(sheet.style, box, {
      backgroundColor: "var(--felt)", backgroundImage: look.backgroundImage, backgroundRepeat: "no-repeat",
      backgroundSize: `${host.clientWidth}px ${host.clientHeight}px`, backgroundPosition: `${-main.offsetLeft}px ${-main.offsetTop}px`,
    });
    // Reihenfolge im DOM = Stapel: hinein Kopie < Flaeche < neue Seite, zurueck Liste < Flaeche < Kopie (die Leiste unten bleibt darueber)
    if (back) main.after(sheet, ghost); else main.before(ghost, sheet);
    ghost.scrollTo({ top, behavior: "instant" });
    syncCopy(ghost, times);
    host.classList.add("subpage-moving");

    const over = [{ transform: "translateX(100%)" }, { transform: "translateX(0)" }];
    const under = [{ transform: `translateX(${SHIFT})`, opacity: .45 }, { transform: "translateX(0)", opacity: 1 }];
    const run = (el, frames, out) => el.animate(out ? [...frames].reverse() : frames, { ...opts, fill: "both" });
    const anims = back
      ? [run(main, under), run(sheet, over, true), run(ghost, over, true)]
      : [run(ghost, under, true), run(sheet, over), run(main, over)];
    this.stop = () => {
      this.stop = null;
      clearTimeout(timer);
      anims.forEach((a) => a.cancel());
      ghost.remove(); sheet.remove();
      host.classList.remove("subpage-moving");
    };
    const timer = setTimeout(() => this.stop?.(), MS + 300); // Absicherung, falls onfinish nie kommt
    anims[0].onfinish = () => this.stop?.();
  }

  render() { return null; }
}
