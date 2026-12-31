-- Admin-Schalter fuer das Startbild als Story (APP_VERSION 452.12, Nutzer 2026-12-31: erst ausgiebig testen).
-- app_settings.splash_story: Standard AUS. splash_story_enabled() ist auch ohne Anmeldung lesbar (die Story
-- erscheint vor dem Login) und gibt nur dieses Ja/Nein heraus; gesetzt wird nur von Admins.
-- Idempotent. Erst Test, dann Prod.

alter table public.app_settings
  add column if not exists splash_story boolean not null default false;

create or replace function public.splash_story_enabled()
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select splash_story from app_settings where id), false);
$$;
revoke all on function public.splash_story_enabled() from public;
grant execute on function public.splash_story_enabled() to anon, authenticated, service_role;

create or replace function public.admin_set_splash_story(p_on boolean)
returns boolean
language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_admin() then raise exception 'Nur für Admins.'; end if;
  update app_settings set splash_story = coalesce(p_on, false) where id;
  return coalesce(p_on, false);
end;
$$;
revoke all on function public.admin_set_splash_story(boolean) from public, anon;
grant execute on function public.admin_set_splash_story(boolean) to authenticated, service_role;

-- Kontrolle: Schalter steht (Standard false)
select (select splash_story from app_settings where id) as story_an;
