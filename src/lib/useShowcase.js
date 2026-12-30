import { useCallback, useEffect, useState } from "react";

/* Schnupperbereich ohne Konto (components/ShowcaseScreen.jsx): steht in der Adresse als ?entdecken (Regelkunde) bzw.
   ?entdecken=quiz, damit man den Link weitergeben kann und die Zurueck-Taste zur Anmeldeseite fuehrt. */
const PARAM = "entdecken";
const read = () => {
  const v = new URLSearchParams(window.location.search).get(PARAM);
  return v == null ? null : v === "quiz" ? "quiz" : "regeln";
};
const urlFor = (page) => {
  const url = new URL(window.location.href);
  if (page) url.searchParams.set(PARAM, page === "quiz" ? "quiz" : "");
  else url.searchParams.delete(PARAM);
  return url.pathname + url.search.replace(/=(?=&|$)/g, "") + url.hash;
};

export default function useShowcase() {
  const [page, setPage] = useState(read);
  useEffect(() => {
    const onPop = () => setPage(read());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const open = useCallback(() => {
    window.history.pushState({ showcase: true }, "", urlFor("regeln"));
    setPage("regeln");
  }, []);
  const show = useCallback((p) => {
    window.history.replaceState(window.history.state, "", urlFor(p));
    setPage(p);
  }, []);
  const close = useCallback(() => {
    if (window.history.state?.showcase) window.history.back();
    else window.history.replaceState(window.history.state, "", urlFor(null));
    setPage(null);
  }, []);
  return { page, open, show, close };
}
