-- Saison-Designs (445.5, lib/seasonSkins.js): Schneemann, Silvester, Valentinstag, Ostern, Halloween.
-- Die Zeitfenster prueft nur die App (ausserhalb faellt sie auf theme_custom.back zurueck), die Datenbank erlaubt nur die Schluessel
-- und behaelt bei Saison-Designs theme_custom ({back, backCustom} = das vorher gewaehlte Design).
--
-- Erst Test, dann Produktion. Idempotent.

alter table public.players drop constraint if exists players_theme_key_check;
alter table public.players add constraint players_theme_key_check
  check (theme_key in ('green', 'black', 'red', 'blue', 'purple', 'brown', 'teal', 'berry', 'pink', 'custom',
                       'snowman', 'newyear', 'valentine', 'easter', 'halloween'));

create or replace function public.set_theme(p_theme_key text, p_theme_custom jsonb default null)
 returns players
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_me  uuid := current_player_id();
  v_row players;
begin
  if v_me is null then
    raise exception 'Kein Spielerprofil zu diesem Login.';
  end if;
  if p_theme_key not in ('green', 'black', 'red', 'blue', 'purple', 'brown', 'teal', 'berry', 'pink', 'custom',
                         'snowman', 'newyear', 'valentine', 'easter', 'halloween') then
    raise exception 'Unbekanntes Farbthema.';
  end if;

  update players
     set theme_key    = p_theme_key,
         theme_custom = case when p_theme_key in ('custom', 'snowman', 'newyear', 'valentine', 'easter', 'halloween')
                             then p_theme_custom else null end
   where id = v_me
  returning * into v_row;

  return v_row;
end;
$function$;

-- Kontrolle
select theme_key, count(*) from players group by 1 order by 1;
