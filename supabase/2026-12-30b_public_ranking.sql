-- Oeffentliche Top 10 im Schnupperbereich (452.3, 30-Tage-Liste seit 452.5). Besucher ohne Konto bekommen NUR das Ergebnis dieser Funktion:
-- Platz, Name, Rating, Gewinn in 30 Tagen, Anzahl Spiele. Ohne Zustimmung (players.public_name) ist der Name schon hier gekuerzt.
-- Idempotent.

alter table public.players add column if not exists public_name boolean not null default false;

-- drop: die Spalten haben sich mit 452.5 geaendert (zwei Listen: gesamt und 30 Tage)
drop function if exists public.public_ranking();
create function public.public_ranking()
returns table (ansicht text, platz int, name text, rating numeric, gewinn numeric, spiele int)
language sql stable security definer set search_path = public
as $$
  with basis as (
    select case when p.public_name then r.nickname::text
                else left(r.nickname::text, case when char_length(r.nickname::text) > 2 then 2 else 1 end) || '…' end as name,
           r.nickname::text as sortname,
           r.rating_dec as rating,
           r.spiele::int as spiele,
           r.rating_dec - (select round(s.rating, 1) from public.rating_snapshots s
                            where s.player_id = p.id and s.discipline = 'Gesamt' and s.snap_date <= current_date - 30
                            order by s.snap_date desc limit 1) as gewinn
      from public.rangliste r
      join public.players p on p.nickname = r.nickname
     where r.discipline = 'Gesamt' and r.aktiv and not r.ruhend
       and not coalesce(p.is_guest, false) and not coalesce(p.is_ghost, false) and not coalesce(p.blocked, false)
  )
  (select 'gesamt', (row_number() over (order by b.rating desc, b.sortname))::int, b.name, b.rating, b.gewinn, b.spiele
     from basis b order by 2 limit 10)
  union all
  (select '30t', (row_number() over (order by b.gewinn desc, b.rating desc, b.sortname))::int, b.name, b.rating, b.gewinn, b.spiele
     from basis b where b.gewinn is not null order by 2 limit 10);
$$;

-- Eigene Zustimmung setzen (nur fuer den angemeldeten Spieler selbst)
create or replace function public.set_public_name(p_on boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.current_player_id() is null then raise exception 'Nicht angemeldet'; end if;
  update public.players set public_name = coalesce(p_on, false) where id = public.current_player_id();
end;
$$;

revoke execute on function public.public_ranking() from public;
grant execute on function public.public_ranking() to anon, authenticated, service_role;
revoke execute on function public.set_public_name(boolean) from public, anon;
grant execute on function public.set_public_name(boolean) to authenticated, service_role;
