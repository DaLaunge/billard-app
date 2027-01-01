import { useState } from "react";
import { FileDown, Share2, Loader2 } from "lucide-react";
import { t } from "../../lib/i18n";

/* Ein Match wird IMMER als PDF weitergegeben (452.52, Nutzer): "Teilen" oeffnet das Teilen-Menue, "Speichern" legt die Datei ab.
   `make(action)` baut das PDF (action = "share" | "save"). Kann das Geraet keine Dateien teilen, bleibt nur "Speichern". */
const canShareFiles = () => {
  try { return !!navigator.canShare?.({ files: [new File([""], "m.pdf", { type: "application/pdf" })] }); } catch { return false; }
};

export default function MatchPdfButtons({ make, toast }) {
  const [busy, setBusy] = useState(null);
  const [canShare] = useState(canShareFiles);
  const run = async (action) => {
    setBusy(action);
    try { await make(action); } catch (e) {
      console.warn("PDF-Export fehlgeschlagen", e);
      toast(t("PDF konnte nicht erstellt werden."));
    }
    setBusy(null);
  };
  const button = (action, Icon, label) => (
    <button type="button" className="btn ghost" disabled={!!busy} onClick={() => run(action)}>
      {busy === action ? <Loader2 size={17} className="spin" /> : <Icon size={17} />} {label}
    </button>
  );
  return (
    <div className="pdf-actions">
      {canShare && button("share", Share2, t("PDF teilen"))}
      {button("save", FileDown, t("PDF speichern"))}
    </div>
  );
}
