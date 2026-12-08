import { MessageCircle, MessageSquare, Send } from "lucide-react";
import { t } from "../../lib/i18n";
import { MESSENGERS, MESSENGER_NAME, messengerHref } from "../../lib/phone";

/* Messenger-Symbol in der Farbe des Dienstes (443.1). Bewusst schlichte Symbole statt der Marken-Logos. */
export function MessengerIcon({ kind, size = 15 }) {
  if (kind === "whatsapp") return <MessageCircle size={size} />;
  if (kind === "signal") return <MessageSquare size={size} />;
  return <Send size={size} />;
}

/* Kontakt-Knoepfe im Profil eines Mitspielers: Anruf-Pille (wird vom Aufrufer gerendert) plus je gewaehltem Dienst
   ein Knopf. Nur sichtbar, wenn der Admin die Funktion freigeschaltet hat (Aufrufer prueft messengerFlag()). */
export default function MessengerButtons({ phone, list = [] }) {
  const items = MESSENGERS.filter((k) => list.includes(k))
    .map((k) => ({ k, href: messengerHref(k, phone, k === "whatsapp" ? t("Hallo! Lust auf ein Match? (Break & Rank)") : "") }))
    .filter((x) => x.href);
  if (!items.length) return null;
  return (
    <div className="msg-btns">
      {items.map(({ k, href }) => (
        <a key={k} className={"msg-btn " + k} href={href} target="_blank" rel="noopener noreferrer"
          aria-label={t("Über {m} schreiben", { m: MESSENGER_NAME[k] })} title={t("Über {m} schreiben", { m: MESSENGER_NAME[k] })}>
          <MessengerIcon kind={k} /> <span>{MESSENGER_NAME[k]}</span>
        </a>
      ))}
    </div>
  );
}
