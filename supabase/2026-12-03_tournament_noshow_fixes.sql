-- Turnier-Testset 2026-12-03: zwei Fehler beim Nichterscheinen, gefunden mit scripts/turnierTestset.browser.js.
--
-- 1) HAENGER im Doppel-K.O.: Erscheinen BEIDE Spieler einer Partie des Gewinnerbaums nicht (void), kommt weder ein Sieger noch ein
--    Verlierer heraus. Die Stelle im Gewinnerbaum wurde zum Freilos aufgeloest, die Stelle im VERLIERERBAUM, die auf den Verlierer
--    dieser Partie wartet, aber nie (tournament_resolve_void_slot kannte nur next_match_id). Folge: der Verliererbaum wartet ewig,
--    das Turnier laeuft nie zu Ende (Testfall noshow-dko-beide: 5 Spieler, 11 Partien, keine spielbare Partie, Status "running").
--    Neu: (a) die Aufloesung erkennt auch einen Zubringer, der ueber den VERLIERER-Weg nie liefert (void, oder Freilos = hat keinen
--    Verlierer) und reicht die Freilose an Sieger- UND Verlierer-Ziel weiter; (b) ein Trigger prueft jedes Match, dessen Spielerplaetze sich
--    aendern (egal ob durch Ergebnis, Verlierer-Weitergabe oder Nichterscheinen), ob die Gegenseite schon als "kommt nie" feststeht.
-- 2) STATEMENT TIMEOUT beim Nichterscheinen im Jeder-gegen-jeden (Testfaelle noshow-rr-einer/-beide): die Kaskade legt fuer JEDE weitere
--    Partie des Ausgeschiedenen ein Walkover-Match an und bestaetigt es; jedes Statement loest eine komplette Rating-Neuberechnung aus
--    (~1 s und mehr). Bei 5+ Spielern sprengt das die 8-Sekunden-Grenze, die Leitung bekommt "canceling statement due to statement
--    timeout" und das Nichterscheinen laesst sich nie eintragen. Neu: waehrend der Kaskade ist die Neuberechnung gehalten
--    (app.rating_hold), danach genau EIN Anstoss.
--
-- Test, dann Produktion. Idempotent. Als GANZE Datei ausfuehren. Danach das Testset erneut laufen lassen.

-- ---------- 2) Neuberechnung halten ----------
create or replace function public.rating_rebuild_needed()
 returns boolean
 language plpgsql
 volatile
 set search_path to 'public'
as $function$
declare v text;
begin
  -- gehalten (Kaskade laeuft): nichts neu rechnen und die Markierung NICHT loeschen, sie sammelt sich fuer den Abschluss-Anstoss
  if coalesce(current_setting('app.rating_hold', true), '') = '1' then return false; end if;
  v := coalesce(current_setting('app.rating_dirty', true), '');
  perform set_config('app.rating_dirty', '', true);   -- gilt nur fuer dieses eine Statement
  return v = '1';
exception when others then
  return true;   -- im Zweifel lieber neu rechnen
end;
$function$;

-- ---------- 1a) Leere Baum-Stelle aufloesen, auch ueber den Verlierer-Weg ----------
create or replace function public.tournament_resolve_void_slot(p_match_id uuid)
returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_m tournament_matches;
  v_feeder1 tournament_matches;
  v_feeder2 tournament_matches;
  v_dead1 boolean;
  v_dead2 boolean;
  v_survivor uuid;
begin
  select * into v_m from tournament_matches where id = p_match_id;
  if not found or v_m.match_id is not null or v_m.is_bye or coalesce(v_m.void, false) then return; end if;
  if v_m.player1_id is not null and v_m.player2_id is not null then return; end if;

  select * into v_feeder1 from tournament_matches
    where (next_match_id = p_match_id and next_slot = 1) or (loser_next_match_id = p_match_id and loser_next_slot = 1)
    limit 1;
  select * into v_feeder2 from tournament_matches
    where (next_match_id = p_match_id and next_slot = 2) or (loser_next_match_id = p_match_id and loser_next_slot = 2)
    limit 1;

  -- Ein Zubringer "kommt nie", wenn er void ist, oder wenn er ueber den VERLIERER-Weg liefern soll und selbst ein Freilos ist (ein Freilos
  -- hat keinen Verlierer).
  v_dead1 := v_feeder1.id is not null and (coalesce(v_feeder1.void, false)
             or (v_feeder1.loser_next_match_id = p_match_id and v_feeder1.loser_next_slot = 1 and coalesce(v_feeder1.is_bye, false)));
  v_dead2 := v_feeder2.id is not null and (coalesce(v_feeder2.void, false)
             or (v_feeder2.loser_next_match_id = p_match_id and v_feeder2.loser_next_slot = 2 and coalesce(v_feeder2.is_bye, false)));

  if v_m.player1_id is null and v_dead1 and v_m.player2_id is null and v_dead2 then
    -- beide Seiten kommen nie: dieses Match wird ebenfalls void
    update tournament_matches set void = true, table_number = null where id = p_match_id;
    if v_m.next_match_id is not null then perform tournament_resolve_void_slot(v_m.next_match_id); end if;
    if v_m.loser_next_match_id is not null then perform tournament_resolve_void_slot(v_m.loser_next_match_id); end if;
    return;
  elsif v_m.player1_id is null and v_dead1 and v_m.player2_id is not null then
    v_survivor := v_m.player2_id;
  elsif v_m.player2_id is null and v_dead2 and v_m.player1_id is not null then
    v_survivor := v_m.player1_id;
  else
    return; -- noch nichts zu tun, wartet auf einen echten Zubringer
  end if;

  update tournament_matches set is_bye = true, winner_id = v_survivor, player1_id = v_survivor, player2_id = null
    where id = p_match_id;

  if v_m.next_match_id is not null then
    if v_m.next_slot = 1 then
      update tournament_matches set player1_id = v_survivor where id = v_m.next_match_id;
    else
      update tournament_matches set player2_id = v_survivor where id = v_m.next_match_id;
    end if;
    update tournament_matches set ready_at = now()
      where id = v_m.next_match_id and ready_at is null and player1_id is not null and player2_id is not null;
    perform tournament_resolve_void_slot(v_m.next_match_id);
  end if;
  -- ein Freilos hat keinen Verlierer: die Verlierer-Stelle dahinter prueft, ob sie nun ebenfalls leer bleibt
  if v_m.loser_next_match_id is not null then perform tournament_resolve_void_slot(v_m.loser_next_match_id); end if;

  perform tournament_assign_free_tables(v_m.tournament_id);
  if not exists (
    select 1 from tournament_matches
    where tournament_id = v_m.tournament_id and next_match_id is null and loser_next_match_id is null and winner_id is null
  ) then
    update tournaments set status = 'finished', finished_at = now() where id = v_m.tournament_id;
  end if;
end;
$function$;

-- ---------- 1b) Jede Aenderung der Spielerplaetze erneut pruefen ----------
create or replace function public.trg_tm_check_void_slot()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  perform tournament_resolve_void_slot(new.id);
  return null;
end;
$function$;

drop trigger if exists tm_check_void_slot on public.tournament_matches;
create trigger tm_check_void_slot
  after update of player1_id, player2_id on public.tournament_matches
  for each row
  when (coalesce(new.is_bye, false) = false and coalesce(new.void, false) = false
        and (new.player1_id is distinct from old.player1_id or new.player2_id is distinct from old.player2_id))
  execute function public.trg_tm_check_void_slot();

-- ---------- 1c + 2) Nichterscheinen: Verlierer-Weg aufloesen, Neuberechnung nur einmal ----------
create or replace function public.tournament_mark_no_show(p_tournament_match_id uuid, p_absent_player_ids uuid[])
returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_me uuid := current_player_id();
  v_tm tournament_matches;
  v_tour tournaments;
  v_absent_count int;
  v_present uuid;
  v_loser uuid;
  v_row matches;
  v_last uuid;
  v_next tournament_matches;
begin
  if v_me is null then raise exception 'Kein Spielerprofil zu diesem Login. Bitte zuerst registrieren.'; end if;
  select * into v_tm from tournament_matches where id = p_tournament_match_id;
  if not found then raise exception 'Turnier-Match nicht gefunden.'; end if;
  if v_tm.is_bye then raise exception 'Dieses Match ist ein Freilos.'; end if;
  if coalesce(v_tm.void, false) then raise exception 'Für dieses Match wurde bereits ein Nichterscheinen gemeldet.'; end if;
  if v_tm.match_id is not null then raise exception 'Für dieses Match wurde bereits ein Ergebnis gemeldet.'; end if;
  if v_tm.player1_id is null or v_tm.player2_id is null then
    raise exception 'Die Paarung für dieses Match steht noch nicht fest.';
  end if;

  select * into v_tour from tournaments where id = v_tm.tournament_id;
  if not (is_admin() or v_tour.organizer_id = v_me) then
    raise exception 'Nur der Turnierleiter oder ein Admin kann ein Nichterscheinen melden.';
  end if;
  if v_tour.status <> 'running' then raise exception 'Dieses Turnier ist nicht aktiv.'; end if;

  v_absent_count := coalesce(array_length(p_absent_player_ids, 1), 0);
  if v_absent_count < 1 or v_absent_count > 2 then
    raise exception 'Bitte einen oder beide Spieler als abwesend markieren.';
  end if;
  if exists (select 1 from unnest(p_absent_player_ids) pid where pid not in (v_tm.player1_id, v_tm.player2_id)) then
    raise exception 'Ungültige Spielerauswahl für dieses Match.';
  end if;

  if v_absent_count = 1 then
    perform set_config('app.rating_hold', '1', true);   -- Neuberechnung halten, bis die ganze Kaskade durch ist
    v_loser := p_absent_player_ids[1];
    v_present := case when v_loser = v_tm.player1_id then v_tm.player2_id else v_tm.player1_id end;

    insert into matches (player1_id, player2_id, score1, score2, discipline, reported_by, confirmed, tournament_id, walkover)
    values (
      v_tm.player1_id, v_tm.player2_id,
      case when v_tm.player1_id = v_present then 1 else 0 end,
      case when v_tm.player2_id = v_present then 1 else 0 end,
      v_tour.discipline, v_me, false, v_tour.id, false
    )
    returning * into v_row;
    v_last := v_row.id;

    update tournament_matches set match_id = v_row.id where id = p_tournament_match_id;
    perform tournament_assign_free_tables(v_tour.id);
    update matches set confirmed = true, confirmed_by = v_me where id = v_row.id;

    loop
      select * into v_next from tournament_matches
        where tournament_id = v_tour.id and match_id is null and coalesce(is_bye, false) = false and coalesce(void, false) = false
          and player1_id is not null and player2_id is not null
          and (player1_id = v_loser or player2_id = v_loser)
        limit 1;
      exit when not found;

      v_present := case when v_next.player1_id = v_loser then v_next.player2_id else v_next.player1_id end;
      insert into matches (player1_id, player2_id, score1, score2, discipline, reported_by, confirmed, tournament_id, walkover)
      values (
        v_next.player1_id, v_next.player2_id,
        case when v_next.player1_id = v_present then 1 else 0 end,
        case when v_next.player2_id = v_present then 1 else 0 end,
        v_tour.discipline, v_me, false, v_tour.id, false
      )
      returning * into v_row;
      v_last := v_row.id;

      update tournament_matches set match_id = v_row.id where id = v_next.id;
      perform tournament_assign_free_tables(v_tour.id);
      update matches set confirmed = true, confirmed_by = v_me where id = v_row.id;
    end loop;

    -- Halten aufheben und EINMAL neu rechnen (der Markierungs-Stand hat sich waehrenddessen gesammelt)
    perform set_config('app.rating_hold', '', true);
    update matches set confirmed = true where id = v_last;
  else
    -- Beide nicht erschienen: niemand kommt weiter, kein Match-Datensatz. Die Stelle wird fuer die naechste Runde zum Freilos (Sieger-Weg)
    -- und liefert auch keinen Verlierer in den Verliererbaum (Verlierer-Weg).
    update tournament_matches set void = true, table_number = null where id = p_tournament_match_id;
    perform tournament_assign_free_tables(v_tour.id);
    if v_tm.next_match_id is not null then
      perform tournament_resolve_void_slot(v_tm.next_match_id);
    end if;
    if v_tm.loser_next_match_id is not null then
      perform tournament_resolve_void_slot(v_tm.loser_next_match_id);
    end if;
  end if;
end;
$function$;

-- ---------- 3) Sieger korrigieren, solange nichts daran haengt ----------
-- Bisher lehnte tournament_organizer_edit_match JEDE Korrektur ab, die den Sieger aendert - auch wenn die Folgepartie noch gar nicht
-- gespielt war. Ein seitenverkehrt eingetragenes Ergebnis (haeufigster Eingabefehler) liess sich damit nie beheben (Testfall
-- leitung-korrigiert). Jetzt geht es, solange Sieger- und Verlierer-Ziel noch kein Ergebnis haben; die Spieler werden dort getauscht.
create or replace function public.tournament_organizer_edit_match(p_tournament_match_id uuid, p_score1 integer, p_score2 integer, p_high_run1 integer DEFAULT NULL::integer, p_high_run2 integer DEFAULT NULL::integer, p_deficit1 integer DEFAULT NULL::integer, p_deficit2 integer DEFAULT NULL::integer, p_avg1 numeric DEFAULT NULL::numeric, p_avg2 numeric DEFAULT NULL::numeric, p_twoball1 integer DEFAULT NULL::integer, p_twoball2 integer DEFAULT NULL::integer, p_run_log jsonb DEFAULT NULL::jsonb)
 returns matches
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_me uuid := current_player_id();
  v_tm tournament_matches;
  v_tour tournaments;
  v_match matches;
  v_new_winner uuid;
  v_ms1 integer; v_ms2 integer;
  v_hr1 integer; v_hr2 integer; v_d1 integer; v_d2 integer;
  v_a1 numeric; v_a2 numeric; v_tb1 integer; v_tb2 integer;
  v_row matches;
  v_old_loser uuid;
begin
  if v_me is null then raise exception 'Kein Spielerprofil zu diesem Login. Bitte zuerst registrieren.'; end if;
  select * into v_tm from tournament_matches where id = p_tournament_match_id;
  if not found then raise exception 'Turnier-Match nicht gefunden.'; end if;
  if v_tm.match_id is null then raise exception 'Für dieses Match wurde noch kein Ergebnis gemeldet.'; end if;
  select * into v_match from matches where id = v_tm.match_id;
  if not v_match.confirmed then
    raise exception 'Dieses Match ist noch nicht bestätigt - dafür gibt es die normale Bestätigung/das Erzwingen.';
  end if;
  if p_score1 = p_score2 then raise exception 'Unentschieden gibt es beim Billard nicht.'; end if;

  select * into v_tour from tournaments where id = v_tm.tournament_id;
  if not (is_admin() or v_tour.organizer_id = v_me) then
    raise exception 'Nur der Turnierleiter oder ein Admin kann ein bestätigtes Ergebnis korrigieren.';
  end if;
  -- Ausnahmsweise darf die Turnierleitung ein eigenes Match korrigieren
  -- (kleiner Verein, oft selbst Teilnehmer) - ABER nur, wenn sie zusaetzlich
  -- Admin ist. Sonst koennte sich eine Turnierleitung, die selbst mitspielt,
  -- im eigenen Match nachtraeglich die Punktedifferenz (und damit den Elo-
  -- Gewinn) schoenrechnen, ohne dass der Gegner das nochmal bestaetigen
  -- muesste - der Sieger allein laesst sich zwar nicht aendern, das reicht
  -- aber nicht als Schutz.
  if v_me in (v_tm.player1_id, v_tm.player2_id) and not is_admin() then
    raise exception 'Als Spieler dieses Matches kannst du ein bestätigtes Ergebnis nicht selbst korrigieren - das kann nur ein Admin.';
  end if;
  if v_tour.results_confirmed_at is not null then
    raise exception 'Das Turnier wurde bereits bestätigt - Korrekturen sind nicht mehr möglich.';
  end if;

  if v_match.player1_id = v_tm.player1_id then
    v_ms1 := p_score1; v_ms2 := p_score2;
    v_hr1 := p_high_run1; v_hr2 := p_high_run2; v_d1 := p_deficit1; v_d2 := p_deficit2;
    v_a1 := p_avg1; v_a2 := p_avg2; v_tb1 := p_twoball1; v_tb2 := p_twoball2;
  else
    v_ms1 := p_score2; v_ms2 := p_score1;
    v_hr1 := p_high_run2; v_hr2 := p_high_run1; v_d1 := p_deficit2; v_d2 := p_deficit1;
    v_a1 := p_avg2; v_a2 := p_avg1; v_tb1 := p_twoball2; v_tb2 := p_twoball1;
  end if;

  v_new_winner := case when v_ms1 > v_ms2 then v_match.player1_id else v_match.player2_id end;
  if v_tm.winner_id is not null and v_new_winner <> v_tm.winner_id then
    -- Sieger tauschen (z. B. Ergebnis seitenverkehrt eingetragen): nur solange NICHTS Weiteres daran haengt. Die Folgepartien
    -- (Sieger-Weg, bei Doppel-K.O. auch Verlierer-Weg) duerfen weder gespielt noch zum Freilos aufgeloest sein.
    if exists (select 1 from tournament_matches n
               where n.id in (coalesce(v_tm.next_match_id, v_tm.id), coalesce(v_tm.loser_next_match_id, v_tm.id)) and n.id <> v_tm.id
                 and (n.match_id is not null or n.winner_id is not null or coalesce(n.is_bye, false) or coalesce(n.void, false))) then
      raise exception 'Der Sieger ist schon weitergespielt - die Folgepartie hat ein Ergebnis. Erst deren Ergebnis zurücknehmen geht nicht; bitte nur die Punkte korrigieren.';
    end if;
    -- Jeder gegen jeden mit Finalrunde bzw. Doppel-K.O. mit Playoff: die Finalisten stehen nach dem letzten Gruppen-/Baumspiel fest
    if v_tm.next_match_id is null and v_tm.loser_next_match_id is null and v_tm.bracket <> 'final'
       and exists (select 1 from tournament_matches f where f.tournament_id = v_tm.tournament_id and f.bracket = 'final' and f.player1_id is not null) then
      raise exception 'Die Finalrunde steht schon fest - der Sieger dieser Partie lässt sich nicht mehr ändern.';
    end if;
    v_old_loser := case when v_tm.winner_id = v_tm.player1_id then v_tm.player2_id else v_tm.player1_id end;
    update tournament_matches set winner_id = v_new_winner where id = v_tm.id;
    if v_tm.next_match_id is not null then
      if v_tm.next_slot = 1 then update tournament_matches set player1_id = v_new_winner where id = v_tm.next_match_id;
      else update tournament_matches set player2_id = v_new_winner where id = v_tm.next_match_id; end if;
    end if;
    if v_tm.loser_next_match_id is not null then
      if v_tm.loser_next_slot = 1 then update tournament_matches set player1_id = v_old_loser where id = v_tm.loser_next_match_id;
      else update tournament_matches set player2_id = v_old_loser where id = v_tm.loser_next_match_id; end if;
    end if;
  end if;

  update matches set score1 = v_ms1, score2 = v_ms2,
    high_run1 = coalesce(v_hr1, high_run1), high_run2 = coalesce(v_hr2, high_run2),
    deficit1 = coalesce(v_d1, deficit1), deficit2 = coalesce(v_d2, deficit2),
    avg1 = coalesce(v_a1, avg1), avg2 = coalesce(v_a2, avg2),
    twoball1 = coalesce(v_tb1, twoball1), twoball2 = coalesce(v_tb2, twoball2),
    run_log = coalesce(p_run_log, run_log),
    confirmed_by = v_me
  where id = v_tm.match_id
  returning * into v_row;

  return v_row;
end;
$function$;

