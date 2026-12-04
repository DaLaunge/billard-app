-- Telefonnummer im Profil (APP_VERSION 442.16, Nutzer 2026-12-04).
--
-- Optional: leer = keine Nummer. Der Spieler entscheidet selbst, wer sie sieht
-- (Nutzer-Entscheidung "Spieler waehlt selbst"):
--   public = false  -> nur er selbst und App-Admins
--   public = true   -> zusaetzlich alle angemeldeten Mitspieler
--
-- Bewusst eine EIGENE Tabelle und keine Spalte auf `players`: `players` ist fuer
-- alle lesbar (auch `update_profile()` gibt die ganze Zeile zurueck), eine
-- Spalte dort waere nur mit Spalten-Grants zu verstecken, und jedes kuenftige
-- `select *` wuerde sie wieder offenlegen. Hier regelt RLS je Zeile, wer liest.
-- Geschrieben wird nur ueber set_my_phone() (SECURITY DEFINER).
--
-- Idempotent, darf mehrfach laufen. Erst Test, dann Prod einspielen.

create table if not exists public.player_phones (
  player_id  uuid primary key references public.players(id) on delete cascade,
  phone      text not null,
  public     boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint player_phones_format check (
    char_length(phone) between 5 and 24
    and phone ~ '^\+?[0-9][0-9 ()/.-]*[0-9]$'
    and char_length(regexp_replace(phone, '[^0-9]', '', 'g')) between 5 and 15
  )
);

alter table public.player_phones enable row level security;

drop policy if exists player_phones_read on public.player_phones;
create policy player_phones_read on public.player_phones
  for select to authenticated
  using (player_id = current_player_id() or public or is_admin());

-- Seit 2026-10-30 vergibt Supabase fuer neue Tabellen keine Rechte mehr von selbst.
-- Kein insert/update/delete fuer Clients: Schreiben nur ueber set_my_phone().
revoke all on public.player_phones from anon, authenticated;
grant select on public.player_phones to authenticated;
grant select, insert, update, delete on public.player_phones to service_role;

-- Nummer setzen/aendern/loeschen. Leer (oder nur Leerzeichen) = Nummer loeschen.
-- Gibt die gespeicherte (bereinigte) Nummer zurueck, null nach dem Loeschen.
create or replace function public.set_my_phone(p_phone text, p_public boolean default false)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_me uuid := current_player_id();
  v_phone text := regexp_replace(trim(coalesce(p_phone, '')), '\s+', ' ', 'g');
begin
  if v_me is null then raise exception 'Kein Spielerprofil zu diesem Login.'; end if;
  if v_phone = '' then
    delete from player_phones where player_id = v_me;
    return null;
  end if;
  if char_length(v_phone) > 24
     or v_phone !~ '^\+?[0-9][0-9 ()/.-]*[0-9]$'
     or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) not between 5 and 15 then
    raise exception 'Ungültige Telefonnummer.';
  end if;
  insert into player_phones (player_id, phone, public, updated_at)
  values (v_me, v_phone, coalesce(p_public, false), now())
  on conflict (player_id) do update
    set phone = excluded.phone, public = excluded.public, updated_at = now();
  return v_phone;
end;
$$;

revoke all on function public.set_my_phone(text, boolean) from public, anon;
grant execute on function public.set_my_phone(text, boolean) to authenticated, service_role;
