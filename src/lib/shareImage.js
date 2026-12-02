/* ============================================================
   ERGEBNISBILD ZUM TEILEN (Paket 2, 2026-12-02)
   Zeichnet nach dem Match ein Bild (1080 x 1350, Hochformat fuer Status/
   Story/Chat) mit Disziplin-Kugel, beiden Seiten als Kugeln mit Initialen,
   dem Ergebnis und dem Datum - und reicht es ueber das Teilen-Menue weiter
   (am PC: Download). Keine Profilfotos: fremde Bilder wuerden das Canvas
   "verschmutzen" (CORS) und den Export verhindern; Kugelfarbe + Initialen
   sind ohnehin das Erkennungszeichen der App.
   ============================================================ */
import { POOL_COLORS, DISC_BALL, DISC_BALL_TEXT } from "./pool";
import { initials } from "./format";
import { fileDate, safePart } from "./pdfExport";

const W = 1080, H = 1350;

function cssVar(name, fallback) {
  try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch { return fallback; }
}

function ball(ctx, x, y, r, color, label, { stripe = false } = {}) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.closePath();
  ctx.fillStyle = stripe ? "#F2EDE0" : color; ctx.fill();
  if (stripe) {
    ctx.save(); ctx.clip();
    ctx.fillStyle = color; ctx.fillRect(x - r, y - r * 0.42, r * 2, r * 0.84);
    ctx.restore();
  }
  // Glanzlicht
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x - r * 0.2, y - r * 0.2, r * 1.1);
  g.addColorStop(0, "rgba(255,255,255,0.45)"); g.addColorStop(0.35, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(0,0,0,0.25)");
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
  if (label != null) {
    ctx.beginPath(); ctx.arc(x, y, r * 0.52, 0, Math.PI * 2); ctx.fillStyle = "#F2EDE0"; ctx.fill();
    ctx.fillStyle = "#1E1E1E"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `800 ${Math.round(r * (String(label).length > 2 ? 0.36 : 0.5))}px ${ctx.__font}`;
    ctx.fillText(String(label), x, y + r * 0.03);
  }
  ctx.restore();
}

function fitText(ctx, text, maxW, size, weight = 700) {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${ctx.__font}`; s -= 2; } while (ctx.measureText(text).width > maxW && s > 18);
  return text;
}

/**
 * @param {{disc: string, discLabel: string, sideA: {nickname:string,color:string}[], sideB: {nickname:string,color:string}[],
 *          s1: number, s2: number, date?: Date|string, caption?: string, footer?: string}} o
 * @returns {Promise<Blob>}
 */
export async function drawMatchImage(o) {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  try { await document.fonts?.ready; } catch { /* ignore */ }
  // Feste Schriftliste (die App-Schrift haengt an .app, nicht an body - dort stuende "Times New Roman").
  ctx.__font = "'Archivo', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  const felt = cssVar("--felt", "#0B2B22"), felt2 = cssVar("--felt-2", "#123A2E"), accent = cssVar("--accent", "#8FD3FF");
  const ivory = "#F2EDE0", dim = "rgba(242,237,224,0.62)", win = "#4CC38A";

  // Hintergrund: Tuch mit leichtem Verlauf und Bandenrahmen
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, felt2); bg.addColorStop(1, felt);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = accent; ctx.globalAlpha = 0.35; ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, W - 72, H - 72); ctx.globalAlpha = 1;

  // Kopf: Disziplin-Kugel + Name
  const n = DISC_BALL[o.disc];
  const top = 170;
  if (n) ball(ctx, W / 2, top, 62, POOL_COLORS[n] || "#C8102E", DISC_BALL_TEXT[o.disc] || n, { stripe: n > 8 });
  ctx.fillStyle = ivory; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.font = `800 50px ${ctx.__font}`; ctx.fillText(o.discLabel || o.disc, W / 2, top + 125);
  if (o.caption) { ctx.fillStyle = dim; ctx.font = `600 34px ${ctx.__font}`; ctx.fillText(o.caption, W / 2, top + 172); }

  // Seiten: links A, rechts B (Doppel: zwei Kugeln je Seite, leicht versetzt)
  const aWon = o.s1 > o.s2, bWon = o.s2 > o.s1;
  const side = (people, cx, won) => {
    const y = 600, r = people.length > 1 ? 92 : 120;
    people.forEach((p, i) => {
      const dx = people.length > 1 ? (i === 0 ? -62 : 62) : 0, dy = people.length > 1 ? (i === 0 ? -40 : 40) : 0;
      ball(ctx, cx + dx, y + dy, r, p.color || "#6C4AB0", initials(p.nickname));
    });
    ctx.fillStyle = won ? win : ivory; ctx.textAlign = "center";
    people.forEach((p, i) => {
      const y2 = 790 + i * 54;
      fitText(ctx, p.nickname, 420, 46, 800);
      ctx.fillText(p.nickname, cx, y2);
    });
    if (won) {
      // "SIEG" als Pille statt Emoji (Emoji im Canvas sehen je Geraet anders aus)
      const label = o.winLabel || "SIEG", py = 790 + (people.length - 1) * 54 + 34;
      ctx.font = `800 28px ${ctx.__font}`;
      const pw = ctx.measureText(label).width + 40;
      ctx.fillStyle = win; ctx.beginPath(); ctx.roundRect?.(cx - pw / 2, py, pw, 46, 23); ctx.fill();
      ctx.fillStyle = "#0B2B22"; ctx.textBaseline = "middle"; ctx.fillText(label, cx, py + 24); ctx.textBaseline = "alphabetic";
    }
  };
  side(o.sideA, W * 0.27, aWon);
  side(o.sideB, W * 0.73, bWon);

  // Ergebnis gross in der Mitte unten
  ctx.textAlign = "center"; ctx.fillStyle = ivory;
  ctx.font = `900 230px ${ctx.__font}`;
  const score = `${o.s1}:${o.s2}`;
  ctx.fillText(score, W / 2, 1120);
  ctx.font = `700 40px ${ctx.__font}`; ctx.fillStyle = dim;
  ctx.fillText("vs", W / 2, 620);

  // Fuss: Datum + App
  const d = o.date ? new Date(o.date) : new Date();
  ctx.font = `600 32px ${ctx.__font}`; ctx.fillStyle = dim;
  ctx.fillText(d.toLocaleDateString(undefined, { day: "2-digit", month: "2-digit", year: "numeric" }), W / 2, 1200);
  ctx.font = `800 36px ${ctx.__font}`; ctx.fillStyle = accent;
  ctx.fillText(o.footer || "Break & Rank", W / 2, 1270);

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/png"));
}

export const matchImageName = (date, a, b) => `${fileDate(date ? new Date(date) : new Date())}_${safePart(a)}_gegen_${safePart(b)}.png`;

/** Teilen-Menue mit dem Bild (Handy und Browser, die Dateien teilen koennen), sonst Download. */
export async function shareImage(blob, filename, text) {
  try {
    const file = new File([blob], filename, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text }); return "shared"; }
      catch (e) { if (e?.name === "AbortError") return "aborted"; }
    }
  } catch { /* faellt auf den Download zurueck */ }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}
