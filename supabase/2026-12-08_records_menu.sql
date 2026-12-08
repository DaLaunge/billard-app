-- Neuer Menuepunkt "Rekorde" (APP_VERSION 445.1). Er bekommt den Seiten-Schluessel 'rekorde':
--   1. set_card_layout() kennt den Bildschirm 'rekorde' (Allzeit-Rekorde, Fun-Rekorde, Auszeichnungen des Monats per Ziehen sortierbar).
--      Ohne diese Migration speichert die App die Reihenfolge nur auf dem Geraet (localStorage), ohne Fehlermeldung.
--   2. players.start_tab und set_start_tab() erlauben 'rekorde' als Startseite.
--      Ohne diese Migration meldet die Startseiten-Auswahl beim Waehlen von "Rekorde" einen Fehler.
-- Idempotent (create or replace / drop constraint if exists), keine neue Tabelle, daher keine neuen Grants noetig.
-- Erst Test, dann Prod einspielen.

create or replace function public.set_card_layout(p_screen text, p_layout jsonb)
returns players
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_me  uuid := current_player_id();
  v_row players;
begin
  if v_me is null then
    raise exception 'Kein Spielerprofil zu diesem Login.';
  end if;
  if p_screen not in ('stats', 'live', 'profil', 'identitaet', 'clubs', 'einstellungen', 'verwaltung', 'rekorde') then
    raise exception 'Unbekannte Ansicht.';
  end if;

  update players
     set card_layout = jsonb_set(coalesce(card_layout, '{}'::jsonb), array[p_screen], p_layout)
   where id = v_me
  returning * into v_row;

  return v_row;
end;
$function$;

grant execute on function public.set_card_layout(text, jsonb) to authenticated;

alter table public.players drop constraint if exists players_start_tab_check;
alter table public.players
  add constraint players_start_tab_check
  check (start_tab in ('rang', 'live', 'stats', 'profil', 'last', 'turnier', 'erfolge', 'zahlen', 'rekorde', 'invite', 'clubs', 'regeln', 'settings', 'admin'));

create or replace function public.set_start_tab(p_start_tab text)
returns players
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_me  uuid := current_player_id();
  v_row players;
begin
  if v_me is null then
    raise exception 'Kein Spielerprofil zu diesem Login.';
  end if;
  if p_start_tab not in ('rang', 'live', 'stats', 'profil', 'last', 'turnier', 'erfolge', 'zahlen', 'rekorde', 'invite', 'clubs', 'regeln', 'settings', 'admin') then
    raise exception 'Unbekannte Startseite.';
  end if;

  update players
     set start_tab = p_start_tab
   where id = v_me
  returning * into v_row;

  return v_row;
end;
$function$;

grant execute on function public.set_start_tab(text) to authenticated;
