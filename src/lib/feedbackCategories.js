/* Arten von Rueckmeldungen (Tabelle feedback.category). "other" gibt es nur noch fuer alte Tickets und als Ersatz,
   solange die Migration 2027-01-01_feedback_categories.sql fehlt. */
export const FEEDBACK_CATEGORIES = [["praise", "Lob"], ["criticism", "Kritik"], ["idea", "Idee"], ["bug", "Bug"]];
export const feedbackLabel = (category) => FEEDBACK_CATEGORIES.find(([v]) => v === category)?.[1] || "Sonstiges";
