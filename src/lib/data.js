/* Holt ALLE Zeilen einer Abfrage seitenweise (Supabase liefert je
   Anfrage max. 1000 Zeilen). queryFn(from, to) muss einen Supabase-
   Range-Query zurückgeben. Ergebnis: { data, error }. */
export async function fetchAllRows(queryFn, pageSize = 1000, maxPages = 50) {
  let from = 0;
  const all = [];
  // Sicherheitslimit: standardmaessig max. 50 Seiten (50.000 Zeilen). rating_snapshots braucht mehr (snapshotCache.js).
  for (let page = 0; page < maxPages; page++) {
    const { data, error } = await queryFn(from, from + pageSize - 1);
    if (error) return { data: all, error };
    if (data && data.length) all.push(...data);
    if (!data || data.length < pageSize) break;
    from += pageSize;
  }
  return { data: all, error: null };
}
