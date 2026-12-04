-- Karten per Ziehen sortierbar in allen Menuepunkten mit mehreren Karten (APP_VERSION 442.17).
--
-- set_card_layout() kannte bisher nur 'stats', 'live' und 'profil'. Neu dazu kommen die Bildschirme
--   identitaet    (Meine Identitaet: "Auf einen Blick", "Bereiche")
--   clubs         (Club-Post, Club-Verwaltung)
--   einstellungen (Profil, Aussehen, Allgemein, App-Verhalten, Konto & Hilfe)
--   verwaltung    (alle Karten der Verwaltung)
-- Ohne diese Migration speichert die App die Reihenfolge dieser Bildschirme nur auf dem Geraet (localStorage), ohne Fehlermeldung;
-- danach am Profil (players.card_layout) und damit auf jedem Geraet gleich.
--
-- reset_card_layout(p_screen) braucht keine Aenderung: es entfernt jeden Schluessel, auch die neuen.
-- Idempotent (create or replace), keine neue Tabelle, daher keine neuen Grants noetig. Erst Test, dann Prod einspielen.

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
  if p_screen not in ('stats', 'live', 'profil', 'identitaet', 'clubs', 'einstellungen', 'verwaltung') then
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
