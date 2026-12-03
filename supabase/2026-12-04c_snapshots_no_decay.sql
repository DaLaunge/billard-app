-- Rating-Verlauf ohne Punkteverfall neu schreiben (APP_VERSION 440.4, Nutzer 2026-12-04: "der Punkteverfall ist bei manchen
-- immer noch da" - im Diagramm "Entwicklung ueber die Zeit").
--
-- 2026-12-04b_no_decay.sql hat den Verfall aus der Engine genommen, die vergangenen rating_snapshots-Tage aber bewusst nicht
-- angefasst; dort steckt der alte Verfall (fallende Linien zwischen zwei Matches) und die alte Formel. Hier wird jeder vergangene
-- Tag aus den aktuellen elo_anchors neu gesetzt: Rating = Stand nach dem letzten Match bis zu diesem Tag (ohne Verfall, Match-Elo),
-- vorlaeufig = unter 10 Spielen, Rang fuer alle. Damit ist der ganze Verlauf einheitlich und hat keinen Sprung am Umstellungstag.
-- Betrifft ~66.000 Zeilen (fast alle). Die App laedt den Verlauf danach einmal komplett neu (snapshotCache CACHE_VERSION 9).
--
-- Voraussetzung: 2026-12-04b_no_decay.sql. Test, dann Produktion. Idempotent (zweiter Lauf aendert nichts).

with calc as (
  select s.snap_date as d, s.player_id, s.discipline, l.games < 10 as prov, round(l.rating, 1) as neu
  from rating_snapshots s
  cross join lateral (
    select a.rating, a.games
    from elo_anchors a
    where a.player_id = s.player_id and a.discipline = s.discipline and a.anchor_at::date <= s.snap_date
    order by a.anchor_at desc limit 1
  ) l
  where s.snap_date < current_date
),
rk as (
  select c.*, rank() over (partition by c.d, c.discipline order by c.neu desc)::int as r
  from calc c
)
update rating_snapshots s
   set rating = rk.neu, provisional = rk.prov, rank = rk.r
  from rk
 where s.snap_date = rk.d and s.player_id = rk.player_id and s.discipline = rk.discipline
   and (s.rating is distinct from rk.neu or s.provisional is distinct from rk.prov or s.rank is distinct from rk.r);

-- Heutigen Tag ebenfalls frisch setzen
select public.snapshot_ratings();
