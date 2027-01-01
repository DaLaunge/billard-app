-- Wann wurde ein Erfolg vergeben? (Seite "Aktuell", 452.26). Erst Test, dann Prod. Idempotent.
-- Eigene Tabelle statt Spalte an player_badges: das ERSTE Datum bleibt, auch wenn ein Erfolg neu berechnet (geloescht und neu eingefuegt) wird.
-- Bereits vorhandene Erfolge bekommen KEIN Datum (awarded_at null) und erscheinen deshalb nicht als Neuigkeit.

create table if not exists public.badge_awards (
  player_id uuid not null references public.players(id) on delete cascade,
  badge_key text not null,
  awarded_at timestamptz default now(),
  primary key (player_id, badge_key)
);
create index if not exists badge_awards_at on public.badge_awards (awarded_at desc);

alter table public.badge_awards enable row level security;
drop policy if exists badge_awards_read on public.badge_awards;
create policy badge_awards_read on public.badge_awards for select to authenticated using (true);
revoke all on public.badge_awards from anon;
grant select on public.badge_awards to authenticated;
grant select, insert, update, delete on public.badge_awards to service_role;

insert into public.badge_awards (player_id, badge_key, awarded_at)
  select player_id, badge_key, null from public.player_badges
  on conflict do nothing;

create or replace function public.log_badge_award()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  insert into badge_awards (player_id, badge_key) values (new.player_id, new.badge_key) on conflict do nothing;
  return new;
exception when others then
  return new; -- das Vergeben eines Erfolgs darf daran nie scheitern
end
$function$;
revoke execute on function public.log_badge_award() from public, anon, authenticated;

drop trigger if exists player_badges_log_award on public.player_badges;
create trigger player_badges_log_award after insert on public.player_badges
  for each row execute function public.log_badge_award();

-- Kontrolle: Anzahl ohne Datum (= Bestand) und mit Datum (= neu seit dem Einspielen)
select count(*) filter (where awarded_at is null) as bestand, count(*) filter (where awarded_at is not null) as neu from public.badge_awards;
