import { useEffect, useMemo, useState } from "react";
import { Hourglass } from "lucide-react";
import { t } from "../../lib/i18n";
import { initials } from "../../lib/format";
import { estimateNext } from "../../lib/turnierEta";
import { toTimeInput } from "../../lib/turnierTime";
import Ball from "../Ball";
import InfoButton from "./InfoButton";

/* "Wann bin ich dran?" im laufenden Turnier: das eigene naechste Match mit geschaetzter Uhrzeit (lib/turnierEta.js).
   Zeigt sich nur, wenn man selbst noch ein offenes Match hat. Aktualisiert sich jede halbe Minute von selbst. */
export default function TurnierEtaCard({ tour, tms, me, nameOf, colorOf, badgeOf, photoOf }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  const eta = useMemo(() => estimateNext({ tour, tms, playerId: me.id, now }), [tour, tms, me.id, now]);
  if (!eta) return null;
  const { tm } = eta;
  const oppId = tm.player1_id === me.id ? tm.player2_id : tm.player1_id;
  const opp = oppId ? nameOf(oppId) : null;
  const mins = Math.max(0, Math.round((eta.startAt - now) / 60000));
  const clock = toTimeInput(new Date(eta.startAt));
  const avgMin = Math.round(eta.avgMs / 60000);
  const feederNames = eta.feeder ? [nameOf(eta.feeder.player1_id), nameOf(eta.feeder.player2_id)] : null;

  let main, sub;
  if (eta.state === "table") {
    main = t("Du bist dran: Tisch {n}", { n: eta.table });
    sub = null;
  } else if (eta.state === "queue") {
    main = mins <= 1 ? t("Gleich bist du dran") : t("Voraussichtlich ca. {time} (in {m} Min)", { time: clock, m: mins });
    sub = eta.ahead === 0 ? t("Du bist als Nächstes dran, sobald ein Tisch frei wird.") : eta.ahead === 1 ? t("Noch eine Paarung vor dir.") : t("Noch {n} Paarungen vor dir.", { n: eta.ahead });
  } else {
    main = t("Frühestens ca. {time} (in {m} Min)", { time: clock, m: mins });
    sub = feederNames && feederNames[0] && feederNames[1]
      ? t("Dein Gegner kommt aus {a} gegen {b}.", { a: feederNames[0], b: feederNames[1] })
      : t("Dein Gegner steht noch nicht fest.");
  }

  return (
    <section className={"stat-block eta-card" + (eta.state === "table" ? " now" : "")}>
      <div className="stat-block-head">
        <h3><Hourglass size={17} /> <span className="stat-block-title-text">{t("Wann bin ich dran?")}</span></h3>
        <div className="stat-block-head-actions">
          <InfoButton title={t("Wann bin ich dran?")}>
            {t("Eine Schätzung aus der durchschnittlichen Spieldauer in diesem Turnier, den Tischen und den Paarungen, die vor dir warten. Tische werden in der Reihenfolge vergeben, in der Paarungen bereit sind.")}
            {" "}{eta.samples > 0
              ? t("Ø Spieldauer bisher: {m} Min (aus {n} Partien).", { m: avgMin, n: eta.samples })
              : t("Noch keine fertige Partie, gerechnet wird mit {m} Min pro Match.", { m: avgMin })}
          </InfoButton>
        </div>
      </div>
      <div className="eta-row">
        {opp ? (
          <Ball nick={opp} color={colorOf(opp)} label={initials(opp)} badge={badgeOf(opp)} photo={photoOf(opp)} size={40} />
        ) : <span className="eta-unknown" aria-hidden="true">?</span>}
        <div className="eta-text">
          <div className="eta-vs">{opp ? t("gegen {name}", { name: opp }) : t("Gegner offen")}</div>
          <div className="eta-main">{main}</div>
          {sub && <div className="eta-sub">{sub}</div>}
        </div>
      </div>
    </section>
  );
}
