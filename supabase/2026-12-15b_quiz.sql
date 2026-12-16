-- Regel-Quiz (445.12): Ergebnisse, Erfolge und Bestenliste.
--
-- Die App meldet jedes BEENDETE Quiz einmal ueber record_quiz_result(discs, n, right). Gespeichert wird nur das
-- Ergebnis (nicht die einzelnen Fragen). Erfolge werden nur eingefuegt (on conflict do nothing), nie geloescht.
-- Schutz gegen Spielerei: n nur 1..20, right 0..n, Disziplinen nur aus der festen Liste, hoechstens ein Ergebnis
-- je 10 Sekunden und Spieler (ein Quiz mit 5 Fragen dauert mit den Animationen deutlich laenger).
--
-- Bestenliste quiz_leaderboard(n): bester Wert je Spieler fuer Quiz mit genau n Fragen (5/10/20), Gleichstand =
-- wer ihn zuerst erreicht hat. Ein Quiz nur mit One Pocket (8 Situationen, auswendig lernbar) zaehlt dort nicht.
-- Keine Gaeste, Geister, Gesperrten.
--
-- Emoji gegen den Test-Katalog geprueft (2026-12-15): keines der neun kommt vor. Kontrolle am Ende.
-- In Supabase SQL-Editor ausfuehren, erst Test, dann Produktion.

-- 1) Tabelle
create table if not exists public.quiz_results (
  id          bigserial primary key,
  player_id   uuid not null references public.players(id) on delete cascade,
  discs       text[] not null,
  n           int not null check (n between 1 and 20),
  correct     int not null check (correct between 0 and 20),
  created_at  timestamptz not null default now(),
  check (correct <= n)
);
create index if not exists quiz_results_player_idx on public.quiz_results (player_id, created_at desc);
create index if not exists quiz_results_n_idx on public.quiz_results (n, correct desc, created_at);
alter table public.quiz_results enable row level security;
drop policy if exists quiz_results_select_own on public.quiz_results;
create policy quiz_results_select_own on public.quiz_results for select to authenticated
  using (player_id = public.current_player_id());
grant select on public.quiz_results to authenticated;
grant select, insert, update, delete on public.quiz_results to service_role;
grant usage, select on sequence public.quiz_results_id_seq to service_role;

-- 2) Katalog (Kategorie "Quiz", hinter allen bisherigen)
insert into public.badge_catalog (badge_key, name, description, emoji, category, tier, sort, secret) values
  ('quiz_1',    'Quiz-Neuling',          '1 Quiz beendet',                                      '❓', 'Quiz', 1, 2001, false),
  ('quiz_10',   'Quiz-Stammgast',        '10 Quiz beendet',                                     '📝', 'Quiz', 2, 2002, false),
  ('quiz_50',   'Quiz-Marathon',         '50 Quiz beendet',                                     '🤓', 'Quiz', 3, 2003, false),
  ('quiz_c100', 'Regelfuchs',            '100 richtige Antworten im Quiz',                      '💡', 'Quiz', 2, 2004, false),
  ('quiz_c500', 'Wandelndes Regelbuch',  '500 richtige Antworten im Quiz',                      '🦉', 'Quiz', 4, 2005, false),
  ('quiz_p5',   'Fehlerfrei',            'Quiz mit 5 Fragen ohne Fehler',                       '🔖', 'Quiz', 1, 2006, false),
  ('quiz_p10',  'Regel-Ass',             'Quiz mit 10 Fragen ohne Fehler',                      '💯', 'Quiz', 3, 2007, false),
  ('quiz_p20',  'Schiedsrichter-Niveau', 'Quiz mit 20 Fragen ohne Fehler',                      '🧑‍⚖️', 'Quiz', 4, 2008, false),
  ('quiz_all',  'Allrounder',            'Quiz mit 20 Fragen aus allen 6 Disziplinen ohne Fehler', '🃏', 'Quiz', 5, 2009, false)
on conflict (badge_key) do nothing;

-- 3) Ergebnis melden, gibt {runs, correct, awarded} zurueck
create or replace function public.record_quiz_result(p_discs text[], p_n int, p_right int)
returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_me      uuid := current_player_id();
  v_allowed text[] := array['8 Ball','9 Ball','10 Ball','14/1 Endlos','Heyball','One Pocket'];
  v_discs   text[];
  v_runs    int;
  v_correct int;
  v_before  int;
  v_after   int;
begin
  if v_me is null or p_n is null or p_right is null or p_n < 1 or p_n > 20 or p_right < 0 or p_right > p_n then
    return jsonb_build_object('ok', false);
  end if;
  select coalesce(array_agg(distinct d order by d), '{}') into v_discs
    from unnest(coalesce(p_discs, '{}')) d where d = any(v_allowed);
  if cardinality(v_discs) = 0 then return jsonb_build_object('ok', false); end if;
  if exists (select 1 from quiz_results where player_id = v_me and created_at > now() - interval '10 seconds') then
    return jsonb_build_object('ok', false, 'reason', 'too_fast');
  end if;

  insert into quiz_results (player_id, discs, n, correct) values (v_me, v_discs, p_n, p_right);
  select count(*)::int, coalesce(sum(correct), 0)::int into v_runs, v_correct from quiz_results where player_id = v_me;

  select count(*)::int into v_before from player_badges where player_id = v_me and badge_key like 'quiz\_%';
  insert into player_badges (player_id, badge_key)
  select v_me, k from (values
      ('quiz_1',    v_runs >= 1),
      ('quiz_10',   v_runs >= 10),
      ('quiz_50',   v_runs >= 50),
      ('quiz_c100', v_correct >= 100),
      ('quiz_c500', v_correct >= 500),
      ('quiz_p5',   p_n = 5 and p_right = 5),
      ('quiz_p10',  p_n = 10 and p_right = 10),
      ('quiz_p20',  p_n = 20 and p_right = 20),
      ('quiz_all',  p_n = 20 and p_right = 20 and cardinality(v_discs) = cardinality(v_allowed))
    ) as t(k, ok)
   where ok
  on conflict do nothing;
  select count(*)::int into v_after from player_badges where player_id = v_me and badge_key like 'quiz\_%';

  return jsonb_build_object('ok', true, 'runs', v_runs, 'correct', v_correct, 'awarded', v_after - v_before);
end;
$function$;
grant execute on function public.record_quiz_result(text[], int, int) to authenticated;

-- 4) Bestenliste
create or replace function public.quiz_leaderboard(p_n int, p_limit int default 50)
returns table(player_id uuid, nickname text, best int, best_at timestamptz, runs int, correct int)
language sql stable security definer set search_path to 'public' as $function$
  with ok as (
    select r.* from quiz_results r
     where r.n = p_n and not (r.discs <@ array['One Pocket'])
  ), best as (
    select distinct on (ok.player_id) ok.player_id, ok.correct as best, ok.created_at as best_at
      from ok order by ok.player_id, ok.correct desc, ok.created_at asc
  ), tot as (
    select r.player_id, count(*)::int as runs, sum(r.correct)::int as correct from quiz_results r group by r.player_id
  )
  select b.player_id, p.nickname::text, b.best, b.best_at, t.runs, t.correct
    from best b
    join players p on p.id = b.player_id
    join tot t on t.player_id = b.player_id
   where current_player_id() is not null
     and not coalesce(p.is_guest, false) and not coalesce(p.is_ghost, false) and not coalesce(p.blocked, false)
   order by b.best desc, b.best_at asc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
$function$;
grant execute on function public.quiz_leaderboard(int, int) to authenticated;

-- Kontrolle: Emoji-Duplikate im Katalog (muss leer sein)
select emoji, array_agg(badge_key order by badge_key) as badge_keys, count(*)
from badge_catalog group by emoji having count(*) > 1;
