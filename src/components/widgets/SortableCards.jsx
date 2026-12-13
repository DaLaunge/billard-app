import { Children, isValidElement } from "react";
import { DndContext, closestCenter } from "@dnd-kit/core";
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { t } from "../../lib/i18n";
import { useCardSensors, markCardDrag } from "../../lib/cardDrag";
import SortableCard from "./SortableCard";

/* Verschiebbare Karten fuer jeden Bildschirm (442.16, Nutzer: "in allen Menuepunkten, in denen es Karten gibt, wie in der Statistik").

   Zwei Wege, dieselbe Mechanik:
   - <SortableCardList layout ids render segOf isOff /> - der Kern; die Statistik baut ihre Karten selbst (cardsById) und reicht die ids.
   - <SortableCards layout chapters> <CardItem id chap>…</CardItem> … </SortableCards> - fuer die uebrigen Bildschirme: jede Karte steht
     im JSX wie bisher, nur in einem <CardItem>. Bedingt gerenderte Karten ({x && <CardItem…>}) fallen einfach weg.

   layout = useCardLayout(screen, …): die Reihenfolge kommt aus layout.visibleOrder, ein Zug speichert ueber layout.setLayout() in
   players.card_layout (fehlt die Migration, lokal - siehe App.jsx setCardLayout). Ids, die nicht im Katalog stehen, haengen hinten an
   und lassen sich nicht ziehen.

   chapters = useChapters(…) (optional): im Tab-Modus sind Karten anderer Kapitel display:none. Sie bleiben gemountet (Formulare behalten
   ihren Stand, wie bei <Chap>), stehen aber NICHT in den @dnd-kit-items und sind gesperrt - ihre Null-Rechtecke wuerden sonst die
   Zieh-Animation verrechnen. Gezogen wird also immer innerhalb des sichtbaren Kapitels; gespeichert wird die ganze Reihenfolge.

   undoToast: nach dem Ablegen ein Toast mit "Rueckgaengig" (stellt die Reihenfolge VOR dem Zug wieder her). */
export function SortableCardList({ layout, ids, render, segOf, isOff, className = "", undoToast }) {
  const sensors = useCardSensors();
  const active = isOff ? ids.filter((id) => !isOff(id)) : ids;
  const onDragEnd = ({ active: a, over }) => {
    markCardDrag(false);
    if (!over || a.id === over.id) return;
    const order = layout.order;
    const from = order.indexOf(a.id);
    const to = order.indexOf(over.id);
    if (from === -1 || to === -1) return;
    const prev = order;
    layout.setLayout(arrayMove(order, from, to)).then((ok) => {
      if (ok && undoToast) undoToast(t("Karte verschoben"), { label: t("Rückgängig"), onAction: () => layout.setLayout(prev) });
    });
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={() => markCardDrag(true)}
      onDragCancel={() => markCardDrag(false)} onDragEnd={onDragEnd}>
      <SortableContext items={active} strategy={verticalListSortingStrategy}>
        <div className={"card-list " + className}>
          {ids.map((id) => {
            const off = !!isOff?.(id);
            return (
              <SortableCard key={id} id={id} seg={segOf?.(id)} off={off} disabled={off || !layout.order.includes(id)}>
                {render(id)}
              </SortableCard>
            );
          })}
        </div>
      </SortableContext>
    </DndContext>
  );
}

// Markiert eine Karte innerhalb von <SortableCards>; rendert selbst nichts Eigenes.
export function CardItem({ children }) {
  return children;
}

export default function SortableCards({ layout, chapters, className, undoToast, children }) {
  const byId = {};
  Children.toArray(children).forEach((ch) => {
    if (isValidElement(ch) && ch.props.id) byId[ch.props.id] = ch.props;
  });
  const known = layout.visibleOrder.filter((id) => byId[id]);
  const ids = [...known, ...Object.keys(byId).filter((id) => !known.includes(id))];
  const isOff = chapters?.chaptered ? (id) => byId[id].chap != null && byId[id].chap !== chapters.active : undefined;
  // Feste Bildschirme (layout.sortable === false, 445.3): dieselben Huellen (Kapitel-Ausblendung, :empty), aber ohne Ziehen
  if (layout.sortable === false) {
    return (
      <div className={"card-list " + (className || "")}>
        {ids.map((id) => (
          <div key={id} className={"sortable-card" + (isOff?.(id) ? " off" : "")}>{byId[id].children}</div>
        ))}
      </div>
    );
  }
  return (
    <SortableCardList layout={layout} ids={ids} render={(id) => byId[id].children} isOff={isOff} className={className} undoToast={undoToast} />
  );
}

// Kapitel-Leiste in der Reihenfolge der Karten: ein Kapitel steht dort, wo seine erste Karte steht.
export function chaptersInOrder(items, order, chapOf) {
  const pos = (cid) => {
    const i = order.findIndex((id) => chapOf(id) === cid);
    return i === -1 ? Infinity : i;
  };
  return items.map((x, i) => ({ x, i, p: pos(x.id) })).sort((a, b) => a.p - b.p || a.i - b.i).map((e) => e.x);
}
