-- Interne Funktionen gegen direkte Aufrufe ueber die Data API sperren.
--
-- Supabase gibt anon und authenticated auf neue Funktionen in "public" eigene
-- Ausfuehrungsrechte. "revoke ... from public" (oder gar kein revoke) laesst
-- diese bestehen. Dadurch waren interne Hilfsfunktionen direkt aufrufbar, z. B.
-- guest_claim_token_for() (Uebernahme-Code jedes Gasts),
-- winner_stays_aggregate_session() und rebuild_elo().
--
-- Die App ruft keine der Funktionen unten direkt auf. Alle Aufrufer sind selbst
-- SECURITY DEFINER (RPCs, Trigger) oder der Cron-Job und laufen mit den Rechten
-- des Besitzers - fuer sie aendert sich nichts.
--
-- Idempotent; nicht vorhandene Funktionen werden uebersprungen.
-- Erst Test, dann Prod.

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = any (array[
         -- Gaeste
         'guest_claim_token_for', 'guest_free_name', 'cleanup_guests', 'cleanup_stale_guest_players',
         -- Rating
         'rebuild_elo', 'rebuild_elo_v2', 'snapshot_ratings', 'nightly_refresh',
         -- Erfolge
         'compute_141_badges', 'compute_badges', 'compute_challenge_badges', 'compute_discipline_badges',
         'compute_explorer_badges', 'compute_heyball_badges', 'compute_membership_badges',
         'compute_opponent_streak_badges', 'compute_recruit_badges', 'compute_streak_badges',
         'compute_tournament_badges',
         -- Turniere
         'generate_double_ko_losers', 'generate_final_playoff_players', 'generate_final_playoff_shell',
         'generate_final_playoff_wired', 'generate_ko_bracket', 'generate_round_robin',
         'lb_new_match_ancestors', 'lb_no_rematch_permute', 'lb_pair', 'tm_wire',
         'tournament_assign_free_tables', 'tournament_no_rematch_pairing',
         'tournament_resolve_void_slot', 'tournament_round_robin_ranking',
         -- Winner Stays
         'winner_stays_aggregate_session', 'winner_stays_leave_core',
         'winner_stays_report_game_core', 'winner_stays_skip_paused',
         -- Benachrichtigungen, Clubs, Orte, Aufraeumen
         'all_active_player_ids', 'nick_of', 'notify_players', 'notify_tournament_match',
         'club_admit', 'loc_check', 'cleanup_expired_live_planning'
       ])
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Kontrolle: erwartet ist eine leere Ergebnisliste.
select p.oid::regprocedure as noch_offen
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and (p.proname in ('guest_claim_token_for', 'winner_stays_aggregate_session', 'rebuild_elo',
                      'snapshot_ratings', 'nightly_refresh', 'cleanup_stale_guest_players',
                      'winner_stays_skip_paused', 'tournament_resolve_void_slot')
        or p.proname like 'compute\_%')
   and (has_function_privilege('anon', p.oid, 'execute')
        or has_function_privilege('authenticated', p.oid, 'execute'));
