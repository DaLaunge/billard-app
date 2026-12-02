/* ============================================================
   KALENDER-EXPORT (.ics, Idee 2026-12-02)
   Turnier, Winner-Stays-Runde oder Planung mit einem Tipp in den eigenen
   Kalender: wir bauen eine iCalendar-Datei (RFC 5545) und reichen sie wie
   den PDF-Export weiter (Handy: Teilen-Menue -> Kalender, PC: Download).
   Keine Abfrage, nichts wird gespeichert. Die UID ist pro Termin fest, so
   ersetzt ein erneuter Export den alten Eintrag, statt ihn zu verdoppeln.
   ============================================================ */
import { fileDate, safePart } from "./pdfExport";

const pad = (n) => String(n).padStart(2, "0");
const utcStamp = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
// Text-Felder: Backslash, Komma, Strichpunkt und Zeilenumbruch maskieren (RFC 5545 3.3.11)
const esc = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
// Zeilen laenger als 75 Bytes falten (Fortsetzung beginnt mit einem Leerzeichen)
function fold(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = [];
  let cur = "";
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ch; } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}

/**
 * @param {{uid: string, title: string, start: Date|string, minutes?: number, location?: string,
 *          geo?: {lat:number,lng:number}, description?: string, url?: string, alarmMin?: number}} ev
 */
export function buildIcs(ev) {
  const start = new Date(ev.start);
  const end = new Date(start.getTime() + (ev.minutes || 180) * 60000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Break & Rank//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${ev.uid}@break-and-rank`,
    `DTSTAMP:${utcStamp(new Date())}`,
    `DTSTART:${utcStamp(start)}`,
    `DTEND:${utcStamp(end)}`,
    `SUMMARY:${esc(ev.title)}`,
  ];
  if (ev.location) lines.push(`LOCATION:${esc(ev.location)}`);
  if (ev.geo && Number.isFinite(ev.geo.lat) && Number.isFinite(ev.geo.lng)) lines.push(`GEO:${ev.geo.lat};${ev.geo.lng}`);
  if (ev.description) lines.push(`DESCRIPTION:${esc(ev.description)}`);
  if (ev.url) lines.push(`URL:${ev.url}`);
  if (ev.alarmMin != null) {
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(ev.title)}`, `TRIGGER:-PT${Math.max(0, Math.round(ev.alarmMin))}M`, "END:VALARM");
  }
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export const icsFileName = (start, title) => `${fileDate(new Date(start))}_${safePart(title) || "Termin"}.ics`;

/** Datei weiterreichen: am Handy das Teilen-Menue (dort "Kalender"), sonst normaler Download. */
export async function saveIcs(ics, filename) {
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  try {
    const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
    if (touch && navigator.canShare) {
      const file = new File([blob], filename, { type: "text/calendar" });
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: filename.replace(/\.ics$/, "") }); return; }
        catch (e) { if (e?.name === "AbortError") return; }
      }
    }
  } catch { /* faellt auf den Download zurueck */ }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
