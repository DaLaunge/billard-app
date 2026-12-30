-- Oeffentliche Top 10 im Schnupperbereich (452.3). Besucher ohne Konto bekommen NUR das Ergebnis dieser Funktion:
-- Platz, Name, Rating, Anzahl Spiele. Ohne Zustimmung (players.public_name) ist der Name schon hier gekuerzt.
-- Idempotent.

alter table public.players add column if not exists public_name boolean not null default false;

create or replace function public.public_ranking()
returns table (platz int, name text, rating numeric, spiele int)
language sql stable security definer set search_path = public
as $$
  select (row_number() over (order by r.rating_dec desc, r.nickname))::int,
         case when p.public_name then r.nickname::text
              else left(r.nickname::text, case when char_length(r.nickname::text) > 2 then 2 else 1 end) || '…' end,
         r.rating_dec,
         r.spiele::int
    from public.rangliste r
    join public.players p on p.nickname = r.nickname
   where r.discipline = 'Gesamt' and r.aktiv and not r.ruhend
     and not coalesce(p.is_guest, false) and not coalesce(p.is_ghost, false) and not coalesce(p.blocked, false)
   order by r.rating_dec desc, r.nickname
   limit 10;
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
