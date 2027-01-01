-- Splashscreen (452.6): die jeweils Ersten aller Bestenlisten.
-- Auch ohne Anmeldung aufrufbar! Ohne Konto sind die Namen gekuerzt (ausser players.public_name),
-- angemeldete Spieler bekommen den vollen Namen (den sehen sie in der App ohnehin).
alter table public.players add column if not exists public_name boolean not null default false;

create or replace function public.public_champions()
returns table (kategorie text, disziplin text, name text, wert numeric)
language sql stable security definer set search_path = public
as $$
  with sp as (  -- alle Spieler, die angezeigt werden duerfen
    select p.id, p.nickname::text as nick,
           case when public.current_player_id() is not null or p.public_name then p.nickname::text
                else left(p.nickname::text, case when char_length(p.nickname::text) > 2 then 2 else 1 end) || '…' end as name
      from public.players p
     where not coalesce(p.is_guest, false) and not coalesce(p.is_ghost, false) and not coalesce(p.blocked, false)
  ),
  rang as (  -- Rating je Wertung, wie die Rangliste (aktiv, nicht ruhend)
    select sp.id, sp.nick, sp.name, r.discipline::text as discipline, r.rating_dec
      from public.rangliste r join sp on sp.nick = r.nickname
     where r.aktiv and not r.ruhend and r.spiele > 0 and position(':' in r.discipline::text) = 0
  ),
  erg as (  -- je Spieler eine Zeile pro bestaetigtem Match ohne Gaeste (Einzel und Doppel)
    select x.pid, x.won, m.played_at, m.id
      from public.matches m
     cross join lateral (values (m.player1_id, m.score1 > m.score2), (m.player1b_id, m.score1 > m.score2),
                                (m.player2_id, m.score2 >= m.score1), (m.player2b_id, m.score2 >= m.score1)) x(pid, won)
     where m.confirmed and x.pid is not null
       and not exists (select 1 from public.players g
                        where g.id in (m.player1_id, m.player2_id, m.player1b_id, m.player2b_id) and coalesce(g.is_guest, false))
  ),
  bilanz as (
    select pid, count(*) as spiele, count(*) filter (where won) as siege from erg group by pid
  ),
  serie as (  -- Siege seit der letzten Niederlage
    select pid, count(*) filter (where verloren = 0) as serie
      from (select pid, count(*) filter (where not won) over (partition by pid order by played_at desc, id desc) as verloren from erg) v
     group by pid
  )
  (select 'rating', b.discipline, b.name, b.rating_dec
     from (select distinct on (discipline) * from rang order by discipline, rating_dec desc, nick) b)
  union all
  (select 'gewinn30', 'Gesamt', g.name, g.gewinn
     from (select r.nick, r.name, r.rating_dec - (select round(s.rating, 1) from public.rating_snapshots s
                    where s.player_id = r.id and s.discipline = 'Gesamt' and s.snap_date <= current_date - 30
                    order by s.snap_date desc limit 1) as gewinn
             from rang r where r.discipline = 'Gesamt') g
    where g.gewinn > 0 order by g.gewinn desc, g.nick limit 1)
  union all
  (select 'siege', null, sp.name, b.siege::numeric from bilanz b join sp on sp.id = b.pid
    where b.siege > 0 order by b.siege desc, sp.nick limit 1)
  union all
  (select 'quote', null, sp.name, round(100.0 * b.siege / b.spiele) from bilanz b join sp on sp.id = b.pid
    where b.spiele >= 10 order by round(100.0 * b.siege / b.spiele) desc, b.siege desc, sp.nick limit 1)
  union all
  (select 'serie', null, sp.name, s.serie::numeric from serie s join sp on sp.id = s.pid
    where s.serie > 0 order by s.serie desc, sp.nick limit 1);
$$;

revoke all on function public.public_champions() from public;
grant execute on function public.public_champions() to anon, authenticated, service_role;
