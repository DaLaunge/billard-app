import { CalendarPlus } from "lucide-react";
import { t } from "../../lib/i18n";
import { useLocations } from "../../lib/locationStore";
import { buildIcs, icsFileName, saveIcs } from "../../lib/calendarExport";
import { ToolBtn } from "./TurnierToolbar";

/* "In den Kalender" (.ics). Ort: ein gespeichertes Lokal (Name + Adresse + Koordinaten) oder der freie Ortstext.
   variant "tool" = Knopf der Turnier-Werkzeugleiste, sonst ein kleines Icon (.icon-btn small).
   Ohne Zeitpunkt oder bei einem vergangenen Termin zeigt sich nichts. */
export default function CalendarButton({ uid, title, start, minutes, locationId, locationText, description, variant = "icon", toast }) {
  const { list } = useLocations();
  if (!start) return null;
  const d = new Date(start);
  if (Number.isNaN(d.getTime()) || d.getTime() < Date.now() - 6 * 3600000) return null;
  const place = locationId ? list.find((l) => l.id === locationId) : null;
  const label = t("In den Kalender");
  const run = async () => {
    const location = place ? [place.name, place.address].filter(Boolean).join(", ") : locationText || "";
    const ics = buildIcs({
      uid, title, start: d, minutes, location,
      geo: place ? { lat: Number(place.lat), lng: Number(place.lng) } : undefined,
      description, url: typeof window !== "undefined" ? window.location.origin : undefined,
      alarmMin: 60,
    });
    try { await saveIcs(ics, icsFileName(d, title)); }
    catch { toast?.(t("Kalender-Datei konnte nicht erstellt werden.")); }
  };
  if (variant === "tool") return <ToolBtn icon={CalendarPlus} label={label} onClick={run} />;
  return (
    <button type="button" className="icon-btn small" onClick={(e) => { e.stopPropagation(); run(); }} aria-label={label} title={label}>
      <CalendarPlus size={16} />
    </button>
  );
}
