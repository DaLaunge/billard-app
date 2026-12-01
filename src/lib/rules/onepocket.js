/* One-Pocket-Regelwerk (WPA "Rules of Play", Kapitel 12 "One-Pocket", gültig ab 21.10.2026; `ref` = Regelnummer dort,
   Fouls nennen die Nummer aus Kapitel 3). Wie beim Heyball reine Textregeln ohne Animation; die Fälle mit Animation stehen
   in ./cases/8x-onepocket-*.js. Gezeigt von RuleHelp, wenn die Disziplin One Pocket gewählt ist. Neue Regel = neuer Eintrag
   hier mit `en`; index.js meldet die Übersetzungen selbst an (Schlüssel = deutscher Text). */

export const ONEPOCKET_SOURCE = "WPA Rules of Play, Kap. 12 One-Pocket, gültig ab 21.10.2026";

export const ONEPOCKET_RULES = [
  {
    id: "ziel", ref: "12", title: "Ziel des Spiels",
    text: "Gespielt wird mit 15 Objektkugeln und der Weißen. Jeder Spieler bekommt eine der beiden Fußtaschen, und wer als Erster acht Kugeln in seine Tasche spielt, gewinnt das Rack. Ein Match geht über eine vorher festgelegte Zahl von Racks.",
    en: { title: "Object of the game", text: "One-Pocket is played with 15 object balls and the cue ball. Each player is assigned one of the two foot pockets, and the first to pocket eight balls in their pocket wins the rack. A match is played to an agreed number of racks." },
  },
  {
    id: "anstoss-bestimmen", ref: "12.1", title: "Wer stößt an?",
    text: "Wer das Auslagen (Lag) gewinnt, entscheidet, wer das erste Rack anstößt. Die weiteren Racks folgen der allgemeinen Regel für spätere Anstöße (1.3).",
    en: { title: "Who breaks?", text: "The winner of the lag chooses who breaks the first rack. Later racks follow the general rule for subsequent breaks (1.3)." },
  },
  {
    id: "aufbau", ref: "12.2", title: "Aufbau (Rack)",
    text: "Die 15 Kugeln werden so dicht wie möglich im Dreieck aufgebaut, die Spitzenkugel auf dem Fußpunkt. Sie liegen ohne Absicht und ohne Muster. Eine Rack-Schablone wird beim One Pocket nicht verwendet.",
    en: { title: "Racking", text: "The 15 balls are racked as tightly as possible in a triangle, the apex ball on the foot spot. They are placed without purposeful or intentional pattern. A ball rack template is not used in One-Pocket." },
  },
  {
    id: "taschenwahl", ref: "12.3", title: "Taschenwahl und Anstoß",
    text: "Wer anstößt, wählt für dieses Rack seine Tasche, der Gegner bekommt die andere Fußtasche. Sagt der Anstoßende nichts, erhält er die Fußtasche, die der Seite gegenüberliegt, auf der die Weiße beim Anstoß liegt. Die Weiße liegt in Hand hinter der Kopflinie. Für den Anstoß gibt es keine besonderen Anforderungen: Er ist ein normaler Stoß.",
    en: { title: "Choosing pockets and the break", text: "The breaker of each rack chooses a pocket, the opponent gets the other foot pocket. If the breaker does not say anything, they get the foot pocket opposite to the side where the cue ball is placed for the break. The cue ball is in hand behind the head string. There are no special requirements for the break shot: it is a normal shot." },
  },
  {
    id: "weiterspielen", ref: "12.4", title: "Wer ist am Tisch?",
    text: "Der Spieler bleibt am Tisch, bis er keine Kugel in seine Tasche spielt, ein Foul macht oder das Rack mit acht Kugeln gewinnt. Der nächste Spieler spielt von der Lage, die der Vorgänger hinterlassen hat – außer er hat Ball in Hand hinter der Kopflinie.",
    en: { title: "Who is at the table?", text: "The shooter's turn continues until they fail to pocket a ball in their pocket, foul, or win the rack with eight balls. The incoming player shoots from the position left by the previous player, unless they have ball in hand behind the head string." },
  },
  {
    id: "zaehlen", ref: "12.5", title: "Kugeln zählen",
    text: "Jede legal in einer der Fußtaschen versenkte Kugel zählt einen Punkt für den Spieler, dem die Tasche gehört – auch eine Kugel, die in die Tasche des Gegners fällt, zählt für den Gegner. Fällt bei einem Foul eine Kugel in die Gegnertasche, zählt sie ebenfalls für den Gegner und wird nicht zurückgelegt. Die Ausnahme: Das einzige Foul ist, dass auch die Weiße versenkt wurde. Dann wird die Kugel zurückgelegt.",
    en: { title: "Scoring", text: "Each ball legally pocketed in one of the foot pockets counts one point for the player who owns that pocket – a ball that falls into the opponent's pocket counts for the opponent. If a ball falls into the opponent's pocket on a foul shot, it also counts for the opponent and is not re-spotted. The exception: the only foul is that the cue ball is pocketed as well. Then the ball is re-spotted." },
  },
  {
    id: "punkte-schulden", ref: "12.5", title: "Punkte mitzählen und Schulden",
    text: "Ohne Schreiber werden die Punkte mit den versenkten Kugeln selbst gezählt: Jeder Spieler hat einen Ablageplatz für seine Kugeln. Bei einem Foul wird eine der Kugeln des Foulers als Strafpunkt zurückgelegt, zusätzlich zu allen anderen Kugeln, die zurückgelegt werden müssen. Hat der Fouler keine Kugel, wird ein Marker gesetzt: Er schuldet eine Kugel. Spielt er später Kugeln in seine Tasche, werden sie zurückgelegt, bis die Schuld beglichen ist.",
    en: { title: "Keeping score and owed balls", text: "Without a score keeper, points are kept with the pocketed balls themselves: each player has a storage place for their balls. On a foul, one of the fouler's scored balls is re-spotted as the one-point penalty, in addition to any other balls that must be re-spotted. If the fouler has no ball, a marker is placed: they owe a ball. If they later pocket balls in their pocket, they are re-spotted until the debt is paid." },
  },
  {
    id: "zuruecklegen", ref: "12.6, 1.5", title: "Kugeln zurücklegen",
    text: "Zurückgelegt werden Kugeln, die bei einem Foul versenkt wurden, die in eine Seiten- oder Kopftasche gefallen sind oder die vom Tisch sprangen. Außerdem die Strafkugel für ein Foul und Kugeln, mit denen frühere Fouls bezahlt werden. Das geschieht normalerweise am Ende der Aufnahme. Räumt der Spieler aber den Tisch leer und hat noch keine acht Punkte, weil Kugeln in falschen Taschen lagen, werden alle zurückzulegenden Kugeln sofort zurückgelegt und er spielt weiter.",
    en: { title: "Re-spotting balls", text: "Balls are re-spotted if they were pocketed on a foul shot, fell into a side or head pocket, or were driven off the table. Also the penalty ball for a foul and balls that pay for earlier fouls. This is usually done at the end of the turn. If the shooter clears the table and has not reached eight points, perhaps because balls were pocketed in the wrong pockets, all balls to be re-spotted are re-spotted at that time and the shooter continues." },
  },
  {
    id: "vergessen", ref: "12.7", title: "Vergessenes Zurücklegen",
    text: "Wird eine Kugel nicht zurückgelegt, obwohl sie es sollte, und fällt das erst später auf, wird sie normalerweise zurückgelegt, wenn jeder Spieler nach der Entdeckung einmal an der Reihe war. Sind sich beide Spieler einig, kann die Kugel auch sofort zurückgelegt werden.",
    en: { title: "Forgetting to re-spot balls", text: "If a ball is not re-spotted when it should have been and this is noticed later, it is normally re-spotted after each player has had one full turn following the discovery. If both players agree, the ball is re-spotted immediately." },
  },
  {
    id: "fouls", ref: "12.8", title: "Standard-Fouls",
    text: "Bei einem Standard-Foul verliert der Spieler einen Punkt, nötige Kugeln werden zurückgelegt und der Gegner ist dran. Die Weiße bleibt liegen. Standard-Fouls sind die allgemeinen Fouls aus Kapitel 3: Weiße versenkt oder vom Tisch (dann hat der Gegner Ball in Hand hinter der Kopflinie), keine Bande nach dem Kontakt (3.3), kein Fuß am Boden (3.4), Kugel vom Tisch (3.5), Kugel berührt (3.6), Doppelstoß oder Kugeln am Kontakt (3.7), Schiebestoß (3.8), Kugeln noch in Bewegung (3.9), falsche Platzierung der Weißen (3.10), falsches Spiel aus dem Kopffeld (3.11), Spiel außer der Reihe (3.12) und Langsamspiel (3.14).",
    en: { title: "Standard fouls", text: "On a standard foul the player loses one point, balls are re-spotted as necessary, and the opponent is next. The cue ball stays where it is. Standard fouls are the general fouls from chapter 3: cue ball pocketed or off the table (then the opponent has ball in hand behind the head string), no rail after contact (3.3), no foot on the floor (3.4), ball driven off the table (3.5), touched ball (3.6), double hit or frozen balls (3.7), push shot (3.8), balls still moving (3.9), bad cue ball placement (3.10), bad play from behind the head string (3.11), playing out of turn (3.12) and slow play (3.14)." },
  },
  {
    id: "schwere-fouls", ref: "12.9, 3.13, 3.16", title: "Schwere Fouls",
    text: "Drei Fouls in Folge (3.13) kosten das laufende Rack. Bei unsportlichem Verhalten (3.16) wählt der Schiedsrichter die Strafe nach Schwere des Verstoßes.",
    en: { title: "Serious fouls", text: "Three consecutive fouls (3.13) lose the current rack. For unsportsmanlike conduct (3.16) the referee chooses an appropriate penalty depending on the offense." },
  },
  {
    id: "patt", ref: "12.10, 1.13", title: "Patt",
    text: "Bei einem Patt (1.13) werden alle 15 Kugeln neu aufgebaut, und die Spieler legen neu aus, wer den nächsten Stoß hat. Marker für Schulden bleiben erhalten, ebenso positive Teilstände des abgebrochenen Racks – sie sollten aufgeschrieben werden, weil keine Kugeln mehr als Marker dienen.",
    en: { title: "Stalemate", text: "In a stalemate (1.13) all 15 balls are re-racked and the players lag again to decide who has the next shot. Markers for owed balls are preserved, and positive partial scores from the abandoned rack are carried over – they should be written down because there are no balls left to use as markers." },
  },
  {
    id: "gleichzeitig", ref: "12.11", title: "Gleichzeitiger Sieg",
    text: "Spielt der Schütze mit einem Stoß sowohl seine eigene Siegkugel als auch die Siegkugel des Gegners, gewinnt der Schütze. (Das kann nur mit Vorgabe oder nach einem Patt-Neuaufbau vorkommen.)",
    en: { title: "Simultaneous win", text: "If a player scores both their own winning ball and the opponent's winning ball on the same shot, the shooter wins. (This can only happen with a score handicap or after a stalemate re-rack.)" },
  },
];

/* Übersetzungen im üblichen Format (Schlüssel = deutscher Text) für addTranslations(). */
export const ONEPOCKET_EN = Object.fromEntries([
  [ONEPOCKET_SOURCE, "WPA Rules of Play, ch. 12 One-Pocket, effective 21 Oct 2026"],
  ...ONEPOCKET_RULES.flatMap((r) => [[r.title, r.en.title], [r.text, r.en.text]]),
]);
