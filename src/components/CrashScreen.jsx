import { Component } from "react";

/* Faengt Abstuerze beim Rendern ab (452.54, Nutzer hatte nur eine weisse Seite): statt nichts steht die Meldung da, dazu "Reparieren"
   (window.__repair aus index.html: Service Worker und Zwischenspeicher weg, neu laden; die Anmeldung bleibt). Bewusst ohne i18n/CSS. */
export default class CrashScreen extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="boot">
        <b>Da ist etwas schiefgelaufen.<br />Something went wrong.</b>
        <code>{String(error?.message || error).slice(0, 300)}</code>
        <button type="button" onClick={() => window.__repair?.()}>Reparieren / Repair</button>
      </div>
    );
  }
}
