-- Fleisstopf (APP_VERSION 442.1, Nutzer 2026-12-04): Punkte, die durch den Verfall verschwinden, gehen an die,
-- die fleissig spielen. Simuliert am 2026-12-04 auf den Testdaten (Topf meist 0-30 Punkte im Monat, Rangliste
-- und Vorhersagekraft praktisch unveraendert; ohne Deckel bekamen in ruhigen Monaten 1-2 Spieler alles).
--
-- Regeln, je Wertung (Gesamt, Einzel, Doppel, jede Disziplin, Doppel:D, Gesamt:D) mit eigenem Topf:
--   * Topf eines Monats = Rest aus dem Vormonat + alle Punkte, die in diesem Monat durch Verfall verloren gingen.
--   * Am Monatsersten (Wiener Zeit) wird verteilt, nach Gewicht: Matches im Monat in dieser Wertung, je Gegner
--     (bzw. Gegner-Paar im Doppel) hoechstens 3, insgesamt hoechstens 20. Dabei ist nur, wer mindestens 3 hat.
--   * Anteil = Topf * eigenes Gewicht / Summe der Gewichte, hoechstens 5 Punkte je Spieler und Monat;
--     was nicht verteilt wird, bleibt im Topf fuer den naechsten Monat.
--
-- Zugleich behoben: Verfall in den Disziplin-Ratings war umkehrbar. Der Verfall wird vom letzten Match in IRGENDEINER
-- Disziplin gemessen, wurde aber nur in den gespielten Wertungen festgeschrieben - wer nach langer Pause 9 Ball
-- spielte, bekam den Verfall seines 8-Ball-Ratings zurueck. Jetzt wird beim ersten Match nach mehr als 30 Tagen
-- Pause der Verfall in ALLEN Wertungen des Spielers festgeschrieben (Anker-Art 'decay'), sonst wuerden diese
-- Punkte zweimal vergeben (einmal als Fleissbonus, einmal zurueck an den Rueckkehrer).
--
-- elo_anchors bekommt die Spalte kind ('match' | 'decay' | 'bonus'): Bonus-Anker liegen am Monatsersten und duerfen
-- den Verfall-Zeitpunkt (letztes Match ueberhaupt) NICHT verschieben, deshalb zaehlt 'bonus' dort nicht mit.
-- Neue Tabellen (nur lesbar, geschrieben von rebuild_elo()):
--   activity_bonus       (month, discipline, player_id, weight, amount, final)  - Auszahlungen; final=false = laufender Monat
--   activity_bonus_pool  (month, discipline, pool, paid, final)                 - Topf je Monat und Wertung
-- Der ganze Verlauf (rating_snapshots) wird neu geschrieben (snapshotCache CACHE_VERSION 11).
--
-- Voraussetzung: 2026-12-05_decay_slow.sql. Erst Test, dann Produktion. Idempotent.

alter table public.elo_anchors add column if not exists kind text not null default 'match';

create table if not exists public.activity_bonus (
  month      date    not null,
  discipline text    not null,
  player_id  uuid    not null references public.players(id) on delete cascade,
  weight     int     not null,
  amount     numeric not null,
  final      boolean not null,
  primary key (month, discipline, player_id)
);
create table if not exists public.activity_bonus_pool (
  month       date        not null,
  discipline  text        not null,
  pool        numeric     not null,
  paid        numeric     not null,
  final       boolean     not null,
  computed_at timestamptz not null default now(),
  primary key (month, discipline)
);
alter table public.activity_bonus enable row level security;
alter table public.activity_bonus_pool enable row level security;
drop policy if exists "activity_bonus lesen" on public.activity_bonus;
create policy "activity_bonus lesen" on public.activity_bonus for select to authenticated using (true);
drop policy if exists "activity_bonus_pool lesen" on public.activity_bonus_pool;
create policy "activity_bonus_pool lesen" on public.activity_bonus_pool for select to authenticated using (true);
grant select on public.activity_bonus, public.activity_bonus_pool to authenticated;
grant select, insert, update, delete on public.activity_bonus, public.activity_bonus_pool to service_role;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_read_only_user') then
    grant select on public.activity_bonus, public.activity_bonus_pool to supabase_read_only_user;
  end if;
end $$;

-- Rueckgabe hat neue Spalten -> neu anlegen
drop function if exists public.elo_anchor_rows();
create function public.elo_anchor_rows()
 returns table (player_id uuid, discipline text, anchor_at timestamptz, rating numeric, games int,
                kind text, month date, weight int, amount numeric, pool numeric)
 language plpgsql
 stable
 set search_path to 'public'
as $function$
declare
  K     constant numeric := 4;
  KNEW  constant numeric := 8;   -- Anfaenger-K: erste NEWG Spiele je (Spieler, Disziplin), danach K
  NEWG  constant int := 10;     -- identisch mit der Grenze fuer "vorlaeufig" (games < 10)
  GRACE constant numeric := 30;
  HALF  constant numeric := 400;   -- Halbwertszeit des Verfalls (bis 440: 200 Tage)
  SCALE constant numeric := 0.9;  -- Match-Elo: haelt die mittlere Punktbewegung auf dem alten Niveau
  -- Fleisstopf
  BCAP   constant numeric := 5;   -- hoechstens so viele Punkte je Spieler, Wertung und Monat
  BMIN   constant int := 3;       -- Mindestgewicht, um dabei zu sein
  PEROPP constant int := 3;       -- je Gegner (Gegner-Paar) zaehlen hoechstens so viele Matches
  WCAP   constant int := 20;      -- Gewicht hoechstens
  TZ     constant text := 'Europe/Vienna';
  m record;
  d int; dn text;
  n int; nf numeric; ea numeric; delta numeric; w numeric; mg numeric;
  ka numeric; kb numeric; ka2 numeric; kb2 numeric;
  sh int; a1 int; a2 int;
  s1 int; s2 int; s3 int; s4 int;
  ra numeric; rb numeric; ga int; gb int; la timestamptz; lb timestamptz;
  ra2 numeric; rb2 numeric; ga2 int; gb2 int; la2 timestamptz; lb2 timestamptz;
  tA numeric; tB numeric;
  -- letzter Match des Spielers in IRGENDEINER Disziplin (Slot Gesamt), vor diesem Match gelesen
  o_la timestamptz; o_lb timestamptz; o_la2 timestamptz; o_lb2 timestamptz;
  -- Stand je Slot = (Disziplin, Spieler); Slot = dx * Spielerzahl + Spielerindex + 1.
  -- Klasse d: 0 = Gesamt, 1 = Doppel, 2 = Einzel (alle Disziplinen), 2+k = Einzel in Disziplin k, 2+nd+k = Doppel in k,
  -- 2+2*nd+k = Einzel+Doppel in k. games null = noch nie gespielt
  st_r numeric[] := '{}'; st_g int[] := '{}'; st_t timestamptz[] := '{}';
  sl_p uuid[] := '{}'; sl_d text[] := '{}';
  -- Anker in Verarbeitungsreihenfolge
  o_s int[] := '{}'; o_t timestamptz[] := '{}'; o_r numeric[] := '{}'; o_g int[] := '{}'; o_k text[] := '{}';
  -- Fleisstopf: je Klasse (Index Klasse + 1)
  v_np int; v_nd int; v_ncl int;
  v_carry numeric[] := '{}';   -- Rest aus dem Vormonat
  v_real  numeric[] := '{}';   -- in diesem Monat fest abgezogener Verfall (Rueckkehr nach Pause)
  v_pool  numeric[]; v_paid numeric[]; v_wsum numeric[];
  v_cln   text[] := '{}';      -- Name der Wertung je Klasse
  v_cur int; v_mk int; v_bs timestamptz; v_be timestamptz; v_final boolean; v_potdone boolean := false;
  w_mk int[]; w_cl int[]; w_ix int[]; w_w int[]; v_wp int := 1; v_wq int;
  v_i int; v_j int; v_ix int; v_cl int; v_L timestamptz; v_r numeric; v_b numeric; v_pid int;
  -- Ausgabe Topf/Auszahlungen
  x_p uuid[] := '{}'; x_d text[] := '{}'; x_t timestamptz[] := '{}'; x_k text[] := '{}'; x_m date[] := '{}';
  x_w int[] := '{}'; x_a numeric[] := '{}'; x_pool numeric[] := '{}';
begin
  select count(*)::int into v_np from players;
  select count(*)::int into v_nd from (select distinct mm.discipline from matches mm
    where mm.confirmed and mm.discipline is not null and mm.discipline not in ('Gesamt', 'Doppel', 'Einzel')) x;
  v_ncl := 3 + 3 * v_nd;

  -- Gewichte je (Monat, Klasse, Spieler), vorab in einem Rutsch, nach Monat sortiert
  with pl as (select p.id, (row_number() over (order by p.id))::int - 1 as pix from players p),
       dl as (select x.dsc, (row_number() over (order by x.dsc))::int as kk
              from (select distinct mm.discipline as dsc from matches mm
                    where mm.confirmed and mm.discipline is not null and mm.discipline not in ('Gesamt', 'Doppel', 'Einzel')) x),
       mt as (
         select (extract(year from mx.played_at at time zone TZ) * 12 + extract(month from mx.played_at at time zone TZ) - 1)::int as mkey,
                dl.kk, (mx.player1b_id is not null) as dbl,
                p1.pix as i1, p2.pix as i2, p1b.pix as i1b, p2b.pix as i2b
         from matches mx
         join pl p1 on p1.id = mx.player1_id
         join pl p2 on p2.id = mx.player2_id
         left join pl p1b on p1b.id = mx.player1b_id
         left join pl p2b on p2b.id = mx.player2b_id
         left join dl on dl.dsc = mx.discipline
         where mx.confirmed and (mx.score1 <> mx.score2 or mx.winner_stays_session_id is not null) and not mx.walkover
           and not exists (select 1 from players gp
                           where gp.id in (mx.player1_id, mx.player2_id, mx.player1b_id, mx.player2b_id) and gp.is_guest)
       ),
       sides as (
         select mt.mkey, mt.kk, mt.dbl, s.who, s.opp
         from mt cross join lateral (values
           (mt.i1,  least(mt.i2, coalesce(mt.i2b, mt.i2)) || '+' || greatest(mt.i2, coalesce(mt.i2b, mt.i2))),
           (mt.i1b, least(mt.i2, coalesce(mt.i2b, mt.i2)) || '+' || greatest(mt.i2, coalesce(mt.i2b, mt.i2))),
           (mt.i2,  least(mt.i1, coalesce(mt.i1b, mt.i1)) || '+' || greatest(mt.i1, coalesce(mt.i1b, mt.i1))),
           (mt.i2b, least(mt.i1, coalesce(mt.i1b, mt.i1)) || '+' || greatest(mt.i1, coalesce(mt.i1b, mt.i1)))
         ) as s(who, opp)
         where s.who is not null
       ),
       cls as (
         select sides.mkey, sides.who, sides.opp,
                unnest(case when sides.dbl
                  then array[0, 1] || case when sides.kk is null then array[]::int[] else array[2 + v_nd + sides.kk, 2 + 2 * v_nd + sides.kk] end
                  else array[0, 2] || case when sides.kk is null then array[]::int[] else array[2 + sides.kk, 2 + 2 * v_nd + sides.kk] end end) as cl
         from sides
       ),
       per_opp as (select cls.mkey, cls.cl, cls.who, least(PEROPP, count(*))::int as cnt from cls group by cls.mkey, cls.cl, cls.who, cls.opp),
       wt as (select per_opp.mkey, per_opp.cl, per_opp.who, least(WCAP, sum(per_opp.cnt))::int as wv from per_opp group by per_opp.mkey, per_opp.cl, per_opp.who)
  select coalesce(array_agg(wt.mkey order by wt.mkey, wt.cl, wt.who), '{}'), coalesce(array_agg(wt.cl order by wt.mkey, wt.cl, wt.who), '{}'),
         coalesce(array_agg(wt.who order by wt.mkey, wt.cl, wt.who), '{}'), coalesce(array_agg(wt.wv order by wt.mkey, wt.cl, wt.who), '{}')
    into w_mk, w_cl, w_ix, w_w
  from wt;

  for m in
    with pl as (select p.id, (row_number() over (order by p.id))::int - 1 as ix from players p),
         -- alle Disziplinen mit mindestens einem bestaetigten Match (Einzel ODER Doppel); 'Gesamt'/'Doppel'/'Einzel'
         -- als Disziplinname fielen schon bisher aus
         dl as (select x.d, (row_number() over (order by x.d))::int as k, (count(*) over ())::int as nd
                from (select distinct mm.discipline as d from matches mm
                      where mm.confirmed and mm.discipline is not null and mm.discipline not in ('Gesamt', 'Doppel', 'Einzel')) x)
    select q.* from (
      select false as fin, mt.played_at, mt.score1, mt.score2, (mt.player1b_id is not null) as dbl,
             mt.player1_id, mt.player2_id, mt.player1b_id, mt.player2b_id, mt.discipline,
             c.np, p1.ix as i1, p2.ix as i2, p1b.ix as i1b, p2b.ix as i2b,
             dl.k, dl.nd, mt.id as mid
      from matches mt
      cross join (select count(*)::int as np from players) c
      join pl p1 on p1.id = mt.player1_id
      join pl p2 on p2.id = mt.player2_id
      left join pl p1b on p1b.id = mt.player1b_id
      left join pl p2b on p2b.id = mt.player2b_id
      left join dl on dl.d = mt.discipline
      where mt.confirmed and (mt.score1 <> mt.score2 or mt.winner_stays_session_id is not null) and not mt.walkover
        and not exists (
          select 1 from players p
          where p.id in (mt.player1_id, mt.player2_id, mt.player1b_id, mt.player2b_id)
            and p.is_guest
        )
      union all
      -- Schlusszeile "jetzt": schliesst die vergangenen Monate ab und rechnet den laufenden Topf
      select true, now(), 0, 0, false, null::uuid, null::uuid, null::uuid, null::uuid, null::text,
             0, null::int, null::int, null::int, null::int, null::int, null::int, null::uuid
    ) q
    order by q.fin, q.played_at, q.mid
  loop
    v_mk := (extract(year from m.played_at at time zone TZ) * 12 + extract(month from m.played_at at time zone TZ) - 1)::int;
    if v_cur is null then v_cur := v_mk; end if;
    if m.fin and v_mk < v_cur then v_potdone := true; end if;   -- Match mit Datum in der Zukunft: kein laufender Topf

    -- ===== Fleisstopf: Monat v_cur abschliessen (final) bzw. am Ende den laufenden Monat nur ausrechnen =====
    while v_mk > v_cur or (m.fin and not v_potdone) loop
      v_final := v_mk > v_cur;
      v_bs := make_date(v_cur / 12, v_cur % 12 + 1, 1)::timestamp at time zone TZ;
      v_be := case when v_final then make_date((v_cur + 1) / 12, (v_cur + 1) % 12 + 1, 1)::timestamp at time zone TZ else m.played_at end;
      v_pool := array_fill(0::numeric, array[v_ncl]); v_paid := array_fill(0::numeric, array[v_ncl]); v_wsum := array_fill(0::numeric, array[v_ncl]);
      for v_cl in 0 .. v_ncl - 1 loop
        v_pool[v_cl + 1] := coalesce(v_carry[v_cl + 1], 0) + coalesce(v_real[v_cl + 1], 0);
      end loop;
      -- Verfall im Monat, der noch nicht festgeschrieben ist (Spieler ohne Rueckkehr)
      for v_i in 1 .. coalesce(array_length(st_g, 1), 0) loop
        continue when st_g[v_i] is null or st_r[v_i] <= 500;
        v_ix := (v_i - 1) % v_np; v_cl := (v_i - 1) / v_np; v_L := st_t[v_ix + 1];
        v_pool[v_cl + 1] := v_pool[v_cl + 1]
          + (500 + (st_r[v_i]-500)*power(0.5::float8, (greatest(0, extract(epoch from (greatest(v_bs, v_L)-v_L))/86400.0 - GRACE)/HALF)::float8)::numeric)
          - (500 + (st_r[v_i]-500)*power(0.5::float8, (greatest(0, extract(epoch from (v_be-v_L))/86400.0 - GRACE)/HALF)::float8)::numeric);
      end loop;
      -- Gewichte dieses Monats
      while v_wp <= coalesce(array_length(w_mk, 1), 0) and w_mk[v_wp] < v_cur loop v_wp := v_wp + 1; end loop;
      v_wq := v_wp;
      while v_wq <= coalesce(array_length(w_mk, 1), 0) and w_mk[v_wq] = v_cur loop
        if w_w[v_wq] >= BMIN then v_wsum[w_cl[v_wq] + 1] := v_wsum[w_cl[v_wq] + 1] + w_w[v_wq]; end if;
        v_wq := v_wq + 1;
      end loop;
      for v_j in v_wp .. v_wq - 1 loop
        v_cl := w_cl[v_j]; v_i := v_cl * v_np + w_ix[v_j] + 1;
        v_b := case when w_w[v_j] >= BMIN and v_pool[v_cl + 1] > 0 and v_wsum[v_cl + 1] > 0
                    then least(BCAP, v_pool[v_cl + 1] * w_w[v_j] / v_wsum[v_cl + 1]) else 0 end;
        if v_final and v_b > 0 then
          st_r[v_i] := st_r[v_i] + v_b;
          o_s := o_s || v_i; o_t := o_t || v_be; o_r := o_r || st_r[v_i]; o_g := o_g || st_g[v_i]; o_k := o_k || 'bonus'::text;
        end if;
        if v_b > 0 or not v_final then
          x_p := x_p || sl_p[v_i]; x_d := x_d || sl_d[v_i]; x_t := x_t || v_be;
          x_k := x_k || (case when v_final then 'paid' else 'pot' end); x_m := x_m || (v_bs at time zone TZ)::date;
          x_w := x_w || w_w[v_j]; x_a := x_a || v_b; x_pool := x_pool || null::numeric;
        end if;
        v_paid[v_cl + 1] := v_paid[v_cl + 1] + v_b;
      end loop;
      for v_cl in 0 .. v_ncl - 1 loop
        if v_cln[v_cl + 1] is not null and (v_pool[v_cl + 1] > 0 or v_paid[v_cl + 1] > 0) then
          x_p := x_p || null::uuid; x_d := x_d || v_cln[v_cl + 1]; x_t := x_t || v_be;
          x_k := x_k || (case when v_final then 'pool' else 'potpool' end); x_m := x_m || (v_bs at time zone TZ)::date;
          x_w := x_w || null::int; x_a := x_a || v_paid[v_cl + 1]; x_pool := x_pool || v_pool[v_cl + 1];
        end if;
        if v_final then
          v_carry[v_cl + 1] := greatest(0, v_pool[v_cl + 1] - v_paid[v_cl + 1]);
          v_real[v_cl + 1] := 0;
        end if;
      end loop;
      if v_final then v_wp := v_wq; v_cur := v_cur + 1; else v_potdone := true; end if;
    end loop;
    exit when m.fin;
    v_bs := make_date(v_cur / 12, v_cur % 12 + 1, 1)::timestamp at time zone TZ;

    -- ===== Rueckkehr nach Pause: Verfall in ALLEN Wertungen des Spielers festschreiben =====
    foreach v_pid in array array[m.i1, m.i2, m.i1b, m.i2b] loop
      continue when v_pid is null;
      v_L := st_t[v_pid + 1];
      continue when v_L is null or extract(epoch from (m.played_at - v_L))/86400.0 <= GRACE;
      for v_cl in 0 .. v_ncl - 1 loop
        v_i := v_cl * v_np + v_pid + 1;
        continue when st_g[v_i] is null or st_r[v_i] <= 500;
        v_r := 500 + (st_r[v_i]-500)*power(0.5::float8, (greatest(0, extract(epoch from (m.played_at-v_L))/86400.0 - GRACE)/HALF)::float8)::numeric;
        v_real[v_cl + 1] := coalesce(v_real[v_cl + 1], 0)
          + (500 + (st_r[v_i]-500)*power(0.5::float8, (greatest(0, extract(epoch from (greatest(v_bs, v_L)-v_L))/86400.0 - GRACE)/HALF)::float8)::numeric)
          - v_r;
        st_r[v_i] := v_r;
        o_s := o_s || v_i; o_t := o_t || m.played_at; o_r := o_r || v_r; o_g := o_g || st_g[v_i]; o_k := o_k || 'decay'::text;
      end loop;
    end loop;

    sh := greatest(0, -least(m.score1, m.score2));
    a1 := m.score1 + sh; a2 := m.score2 + sh;
    n  := a1 + a2;
    nf := least(n, 16);
    -- Match-Ergebnis (Winner-Stays-Gleichstand = 0,5) und Abstand 0..1 (0 = knapp, 1 = zu null)
    w  := case when a1 > a2 then 1 when a1 < a2 then 0 else 0.5 end;
    mg := abs(a1 - a2)::numeric / n;
    o_la := st_t[m.i1 + 1]; o_lb := st_t[m.i2 + 1];
    if m.dbl then o_la2 := st_t[m.i1b + 1]; o_lb2 := st_t[m.i2b + 1]; end if;

    -- jeder Match zaehlt fuer Gesamt und Einzel bzw. Doppel (alle Disziplinen) und, wenn er eine Disziplin hat,
    -- fuer deren Staende (Einzel: Einzel + Einzel/Doppel-gesamt; Doppel: Doppel + Einzel/Doppel-gesamt)
    foreach d in array (case when m.dbl
        then array[0, 1] || case when m.k is null then array[]::int[] else array[2 + m.nd + m.k, 2 + 2 * m.nd + m.k] end
        else array[0, 2] || case when m.k is null then array[]::int[] else array[2 + m.k, 2 + 2 * m.nd + m.k] end end) loop
      dn := case when d = 0 then 'Gesamt' when d = 1 then 'Doppel' when d = 2 then 'Einzel'
                 when d <= 2 + m.nd then m.discipline
                 when d <= 2 + 2 * m.nd then 'Doppel:' || m.discipline
                 else 'Gesamt:' || m.discipline end;
      v_cln[d + 1] := dn;

      -- Verfall ist oben schon festgeschrieben (Rueckkehr nach Pause), hier also kein Verfall mehr
      if not m.dbl then
        s1 := d * m.np + m.i1 + 1;
        s2 := d * m.np + m.i2 + 1;
        ga := st_g[s1]; if ga is null then ra := 500; ga := 0; else ra := st_r[s1]; end if;
        gb := st_g[s2]; if gb is null then rb := 500; gb := 0; else rb := st_r[s2]; end if;

        ea := 1.0 / (1.0 + power(2.0, (rb - ra) / 100.0));
        delta := SCALE * sqrt(nf) * (1 + mg) * (w - ea);
        ka := case when ga < NEWG then KNEW else K end;
        kb := case when gb < NEWG then KNEW else K end;
        ra := ra + ka * delta; rb := rb - kb * delta;

        st_r[s1] := ra; st_g[s1] := ga+1; st_t[s1] := m.played_at; sl_p[s1] := m.player1_id; sl_d[s1] := dn;
        st_r[s2] := rb; st_g[s2] := gb+1; st_t[s2] := m.played_at; sl_p[s2] := m.player2_id; sl_d[s2] := dn;

        o_s := o_s || s1 || s2;
        o_t := o_t || m.played_at || m.played_at;
        o_r := o_r || ra || rb;
        o_g := o_g || (ga+1) || (gb+1);
        o_k := o_k || 'match'::text || 'match'::text;

      else
        s1 := d * m.np + m.i1  + 1;
        s2 := d * m.np + m.i1b + 1;
        s3 := d * m.np + m.i2  + 1;
        s4 := d * m.np + m.i2b + 1;
        ga  := st_g[s1]; if ga  is null then ra  := 500; ga  := 0; else ra  := st_r[s1]; end if;
        ga2 := st_g[s2]; if ga2 is null then ra2 := 500; ga2 := 0; else ra2 := st_r[s2]; end if;
        gb  := st_g[s3]; if gb  is null then rb  := 500; gb  := 0; else rb  := st_r[s3]; end if;
        gb2 := st_g[s4]; if gb2 is null then rb2 := 500; gb2 := 0; else rb2 := st_r[s4]; end if;

        tA := (ra + ra2) / 2.0;
        tB := (rb + rb2) / 2.0;
        ea := 1.0 / (1.0 + power(2.0, (tB - tA) / 100.0));
        delta := SCALE * sqrt(nf) * (1 + mg) * (w - ea);
        ka  := case when ga  < NEWG then KNEW else K end;
        ka2 := case when ga2 < NEWG then KNEW else K end;
        kb  := case when gb  < NEWG then KNEW else K end;
        kb2 := case when gb2 < NEWG then KNEW else K end;
        ra := ra + ka * delta; ra2 := ra2 + ka2 * delta;
        rb := rb - kb * delta; rb2 := rb2 - kb2 * delta;

        -- Schreibreihenfolge wie die UPDATEs der alten Funktion
        st_r[s1] := ra;  st_g[s1] := ga +1; st_t[s1] := m.played_at; sl_p[s1] := m.player1_id;  sl_d[s1] := dn;
        st_r[s2] := ra2; st_g[s2] := ga2+1; st_t[s2] := m.played_at; sl_p[s2] := m.player1b_id; sl_d[s2] := dn;
        st_r[s3] := rb;  st_g[s3] := gb +1; st_t[s3] := m.played_at; sl_p[s3] := m.player2_id;  sl_d[s3] := dn;
        st_r[s4] := rb2; st_g[s4] := gb2+1; st_t[s4] := m.played_at; sl_p[s4] := m.player2b_id; sl_d[s4] := dn;

        o_s := o_s || s1 || s2 || s3 || s4;
        o_t := o_t || m.played_at || m.played_at || m.played_at || m.played_at;
        o_r := o_r || ra || ra2 || rb || rb2;
        o_g := o_g || (ga+1) || (ga2+1) || (gb+1) || (gb2+1);
        o_k := o_k || 'match'::text || 'match'::text || 'match'::text || 'match'::text;
      end if;
    end loop;
  end loop;

  --<<OUT
  -- Anker: gleicher Schluessel mehrfach (zwei Ereignisse mit identischem Zeitpunkt) -> der zuletzt verarbeitete gewinnt
  return query
    select a.ap, a.ad, a.at, a.ar, a.ag, a.ak, null::date, null::int, null::numeric, null::numeric
    from (
      select distinct on (u.s, u.t) sl_p[u.s] as ap, sl_d[u.s] as ad, u.t as at, u.r as ar, u.g as ag, u.k as ak
      from unnest(o_s, o_t, o_r, o_g, o_k) with ordinality as u(s, t, r, g, k, ord)
      order by u.s, u.t, u.ord desc
    ) a
    union all
    select x.xp, x.xd, x.xt, null::numeric, null::int, x.xk, x.xm, x.xw, x.xa, x.xpool
    from unnest(x_p, x_d, x_t, x_k, x_m, x_w, x_a, x_pool) as x(xp, xd, xt, xk, xm, xw, xa, xpool);
  --OUT>>
end;
$function$;

revoke execute on function public.elo_anchor_rows() from public, anon, authenticated;
grant execute on function public.elo_anchor_rows() to service_role;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_read_only_user') then
    grant execute on function public.elo_anchor_rows() to supabase_read_only_user;
  end if;
end $$;

-- Neu rechnen: Anker + ratings + Fleisstopf
create or replace function public.rebuild_elo()
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  GRACE constant numeric := 30;
  HALF  constant numeric := 400;
  a_p uuid[]; a_d text[]; a_t timestamptz[]; a_r numeric[]; a_g int[]; a_k text[];
  a_m date[]; a_w int[]; a_a numeric[]; a_pool numeric[];
begin
  -- Aufrufer halten pg_advisory_xact_lock(hashtext('rebuild_ratings')), siehe 2026-09-24d
  select coalesce(array_agg(x.player_id), '{}'), coalesce(array_agg(x.discipline), '{}'),
         coalesce(array_agg(x.anchor_at), '{}'), coalesce(array_agg(x.rating), '{}'),
         coalesce(array_agg(x.games), '{}'), coalesce(array_agg(x.kind), '{}'),
         coalesce(array_agg(x.month), '{}'), coalesce(array_agg(x.weight), '{}'),
         coalesce(array_agg(x.amount), '{}'), coalesce(array_agg(x.pool), '{}')
    into a_p, a_d, a_t, a_r, a_g, a_k, a_m, a_w, a_a, a_pool
  from elo_anchor_rows() x;

  delete from elo_anchors e
  where not exists (
    select 1 from unnest(a_p, a_d, a_t, a_k) as n(p, d, t, k)
    where n.k in ('match', 'decay', 'bonus') and n.p = e.player_id and n.d = e.discipline and n.t = e.anchor_at
  );

  insert into elo_anchors (player_id, discipline, anchor_at, rating, games, kind)
  select n.p, n.d, n.t, n.r, n.g, n.k
  from unnest(a_p, a_d, a_t, a_r, a_g, a_k) as n(p, d, t, r, g, k)
  where n.k in ('match', 'decay', 'bonus')
  on conflict (player_id, discipline, anchor_at) do update
    set rating = excluded.rating, games = excluded.games, kind = excluded.kind
    where elo_anchors.rating::text is distinct from excluded.rating::text
       or elo_anchors.games is distinct from excluded.games
       or elo_anchors.kind is distinct from excluded.kind;

  -- ratings: Endstand = letzter Anker je (Spieler, Disziplin); Verfall nur von oben und erst nach GRACE Tagen
  -- OHNE Match in irgendeiner Disziplin (letzter Anker des Spielers, der KEIN Bonus ist)
  delete from ratings where true;
  insert into ratings (player_id, discipline, rating, games_played, provisional, updated_at)
  select distinct on (n.p, n.d) n.p, n.d,
         case when n.r > 500
              then 500 + (n.r - 500) * power(0.5::float8, (greatest(0, extract(epoch from (now() - max(case when n.k <> 'bonus' then n.t end) over (partition by n.p)))/86400.0 - GRACE)/HALF)::float8)::numeric
              else n.r end,
         n.g, n.g < 10, now()
  from unnest(a_p, a_d, a_t, a_r, a_g, a_k) as n(p, d, t, r, g, k)
  where n.k in ('match', 'decay', 'bonus')
  order by n.p, n.d, n.t desc;

  -- Fleisstopf: Auszahlungen und Toepfe (laufender Monat vorlaeufig)
  delete from activity_bonus where true;
  insert into activity_bonus (month, discipline, player_id, weight, amount, final)
  select n.m, n.d, n.p, n.w, n.a, n.k = 'paid'
  from unnest(a_p, a_d, a_k, a_m, a_w, a_a) as n(p, d, k, m, w, a)
  where n.k in ('paid', 'pot');

  delete from activity_bonus_pool where true;
  insert into activity_bonus_pool (month, discipline, pool, paid, final, computed_at)
  select n.m, n.d, n.pool, n.a, n.k = 'pool', now()
  from unnest(a_d, a_k, a_m, a_a, a_pool) as n(d, k, m, a, pool)
  where n.k in ('pool', 'potpool');
end;
$function$;

create or replace function public.snapshot_ratings()
returns void
language plpgsql security definer set search_path to 'public' as $function$
begin
  insert into rating_snapshots (player_id, snap_date, iso_week, discipline, rating, rank, provisional, taken_on)
  select a.player_id, current_date, to_char(now(), 'IYYY-"W"IW'), a.discipline,
         round(case when a.rating > 500
                    then 500 + (a.rating - 500)
                         * power(0.5, greatest(0, (current_date - a.last_any::date) - 30) / 400.0)
                    else a.rating end, 1),
         null, a.games < 10, current_date
  from (
    select distinct on (player_id, discipline) player_id, discipline, anchor_at, rating, games,
           max(case when kind <> 'bonus' then anchor_at end) over (partition by player_id) as last_any
    from elo_anchors order by player_id, discipline, anchor_at desc
  ) a
  on conflict (player_id, snap_date, discipline)
  do update set rating = excluded.rating, provisional = excluded.provisional,
                iso_week = excluded.iso_week, taken_on = excluded.taken_on;

  update rating_snapshots s set rank = sub.rnk
  from (select player_id, discipline, rank() over (partition by discipline order by rating desc) as rnk
        from rating_snapshots where snap_date = current_date) sub
  where s.player_id = sub.player_id and s.snap_date = current_date and s.discipline = sub.discipline;
end;
$function$;

select pg_advisory_xact_lock(hashtext('rebuild_ratings'));
select public.rebuild_elo();
select public.snapshot_ratings();

-- Vergangene Tage neu: Stand nach dem letzten Anker bis zu diesem (Wiener) Tag - Bonus-Anker liegen am Monatsersten
-- 0:00 Wiener Zeit -, Verfall ab dem letzten Match in irgendeiner Disziplin (Bonus-Anker zaehlen dafuer nicht)
with calc as (
  select s.snap_date as d, s.player_id, s.discipline, l.games < 10 as prov,
         round(case when l.rating > 500
                    then 500 + (l.rating - 500) * power(0.5, greatest(0, (s.snap_date - lo.last_any) - 30) / 400.0)
                    else l.rating end, 1) as neu
  from rating_snapshots s
  cross join lateral (
    select a.rating, a.games
    from elo_anchors a
    where a.player_id = s.player_id and a.discipline = s.discipline
      and (a.anchor_at at time zone 'Europe/Vienna')::date <= s.snap_date
    order by a.anchor_at desc limit 1
  ) l
  cross join lateral (
    select max(a2.anchor_at at time zone 'Europe/Vienna')::date as last_any
    from elo_anchors a2
    where a2.player_id = s.player_id and a2.kind <> 'bonus'
      and (a2.anchor_at at time zone 'Europe/Vienna')::date <= s.snap_date
  ) lo
  where s.snap_date < current_date
),
rk as (
  select c.*, rank() over (partition by c.d, c.discipline order by c.neu desc)::int as r
  from calc c
)
update rating_snapshots s
   set rating = rk.neu, provisional = rk.prov, rank = rk.r
  from rk
 where s.snap_date = rk.d and s.player_id = rk.player_id and s.discipline = rk.discipline
   and (s.rating is distinct from rk.neu or s.provisional is distinct from rk.prov or s.rank is distinct from rk.r);
