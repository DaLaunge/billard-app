-- Messenger-Knoepfe (WhatsApp, Signal, Telegram) zur Telefonnummer (APP_VERSION 443.1, Nutzer 2026-12-04).
--
-- 1) app_settings.messenger_buttons: Admin-Schalter, Standard AUS. Solange er aus ist, sieht KEIN Spieler etwas davon
--    (weder die Auswahl in den Einstellungen noch die Knoepfe im Profil). Gelesen ueber messenger_buttons_enabled(),
--    gesetzt nur von Admins ueber admin_set_messenger_buttons() (Verwaltung -> System -> Funktionen).
-- 2) player_phones.messengers: welche Dienste der Spieler anbietet (Teilmenge von whatsapp, signal, telegram).
--    Sichtbar nach denselben RLS-Regeln wie die Nummer selbst (nur bei "Fuer Mitspieler sichtbar").
--    Geschrieben ueber set_my_messengers(); set_my_phone() laesst die Spalte unveraendert.
--
-- Braucht 2026-12-05e_player_phone.sql. Idempotent. Erst Test, dann Prod einspielen.

alter table public.app_settings
  add column if not exists messenger_buttons boolean not null default false;

create or replace function public.messenger_buttons_enabled()
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select messenger_buttons from app_settings where id), false);
$$;
revoke all on function public.messenger_buttons_enabled() from public, anon;
grant execute on function public.messenger_buttons_enabled() to authenticated, service_role;

create or replace function public.admin_set_messenger_buttons(p_on boolean)
returns boolean
language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_admin() then raise exception 'Nur für Admins.'; end if;
  update app_settings set messenger_buttons = coalesce(p_on, false) where id;
  return coalesce(p_on, false);
end;
$$;
revoke all on function public.admin_set_messenger_buttons(boolean) from public, anon;
grant execute on function public.admin_set_messenger_buttons(boolean) to authenticated, service_role;

alter table public.player_phones
  add column if not exists messengers text[] not null default '{}';
alter table public.player_phones drop constraint if exists player_phones_messengers;
alter table public.player_phones add constraint player_phones_messengers
  check (messengers <@ array['whatsapp', 'signal', 'telegram']::text[]);

-- Dienste setzen. Nur moeglich, wenn eine Nummer gespeichert ist. Gibt die gespeicherte (sortierte, eindeutige) Liste zurueck.
create or replace function public.set_my_messengers(p_messengers text[])
returns text[]
language plpgsql security definer set search_path to 'public' as $$
declare
  v_me uuid := current_player_id();
  v_list text[];
begin
  if v_me is null then raise exception 'Kein Spielerprofil zu diesem Login.'; end if;
  select coalesce(array_agg(distinct m order by m), '{}') into v_list
    from unnest(coalesce(p_messengers, '{}')) m
   where m in ('whatsapp', 'signal', 'telegram');
  update player_phones set messengers = v_list, updated_at = now() where player_id = v_me;
  if not found then raise exception 'Keine Telefonnummer gespeichert.'; end if;
  return v_list;
end;
$$;
revoke all on function public.set_my_messengers(text[]) from public, anon;
grant execute on function public.set_my_messengers(text[]) to authenticated, service_role;

-- Kontrolle: Schalter steht (Standard false), Spalte existiert
select (select messenger_buttons from app_settings where id) as schalter,
       (select count(*) from information_schema.columns where table_name = 'player_phones' and column_name = 'messengers') as spalte;
