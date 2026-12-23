-- Eigene Ghost-Spiele lesen (fuer die Statistik "Ghost" unter Meine Zahlen).
--
-- ghost_games hat RLS ohne Policies, vom Client aus ist die Tabelle nicht lesbar. Diese Funktion liefert nur die
-- Zeilen des angemeldeten Spielers. Beruehrt weder matches noch Ratings. Idempotent. Test, dann Produktion.

create or replace function public.my_ghost_games()
returns table(played_at timestamptz, discipline text, score1 integer, score2 integer, counters jsonb)
language sql stable security definer set search_path = public as $$
  select g.played_at, g.discipline, g.score1, g.score2, g.counters
  from ghost_games g
  join players p on p.id = g.player_id
  where p.auth_user_id = auth.uid()
  order by g.played_at desc
  limit 2000;
$$;

revoke all on function public.my_ghost_games() from public, anon;
grant execute on function public.my_ghost_games() to authenticated;
