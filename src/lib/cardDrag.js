import { MouseSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";

/* Gemeinsame Zieh-Mechanik fuer alle Bildschirme mit verschiebbaren Karten (Statistik seit 2026-09, alle anderen Menuepunkte seit 442.16).

   - Aktivierung erst nach 300 ms Halten mit hoechstens 8 px Bewegung, fuer Maus UND Finger (Nutzer-Feedback zur Statistik: "lange
     druecken, dann verschieben, damit es nicht mit einem Wischen verwechselt wird"). Bewegt sich der Zeiger vorher weiter, bricht
     @dnd-kit ab und die Geste bleibt ein normales Scrollen/Wischen. MouseSensor + TouchSensor statt PointerSensor: siehe den Kommentar
     in StatistikScreen.jsx (am Handy scrollte sonst die Seite statt die Karte zu ziehen).
   - Nie aus Eingabefeldern, Auswahllisten, Schiebereglern, Karten oder Elementen mit data-no-drag heraus: wer im Namensfeld der
     Einstellungen Text markieren oder einen Schieberegler halten will, soll nicht stattdessen die ganze Karte anheben.
   - Waehrend eines Zugs (und kurz danach) melden isCardDragging() true - useSwipeNav ignoriert dann die Geste, sonst koennte ein schneller
     waagerechter Zug nach der Haltezeit als Wischen zum Nachbar-Menuepunkt gelten. */
const NO_DRAG = "input, textarea, select, option, [contenteditable='true'], [data-no-drag], .leaflet-container, .maplibregl-map";

const blockedTarget = (target) => target instanceof Element && !!target.closest(NO_DRAG);

class CardMouseSensor extends MouseSensor {
  static activators = [{
    eventName: "onMouseDown",
    handler: (ev, opts) => !blockedTarget(ev.nativeEvent.target) && MouseSensor.activators[0].handler(ev, opts),
  }];
}

class CardTouchSensor extends TouchSensor {
  static activators = [{
    eventName: "onTouchStart",
    handler: (ev, opts) => !blockedTarget(ev.nativeEvent.target) && TouchSensor.activators[0].handler(ev, opts),
  }];
}

const ACTIVATION = { delay: 300, tolerance: 8 };

export function useCardSensors() {
  return useSensors(
    useSensor(CardMouseSensor, { activationConstraint: ACTIVATION }),
    useSensor(CardTouchSensor, { activationConstraint: ACTIVATION }),
  );
}

let dragging = false;
let endedAt = 0;
export function markCardDrag(active) {
  dragging = active;
  if (!active) endedAt = Date.now();
}
// true waehrend eines Zugs und 400 ms danach (touchend des Zugs erreicht den Wisch-Listener erst nach dem Ende in @dnd-kit)
export function isCardDragging() {
  return dragging || Date.now() - endedAt < 400;
}
