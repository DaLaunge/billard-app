-- Ein Jackpot fuer alle (APP_VERSION 442.5, Nutzer 2026-12-04: "Punkte im Jackpot sollen unabhaengig von der
-- Disziplin sein ... zu wenige Punkte. Die zu verteilenden Punkte gleichmaessig auf die Disziplinen der jeweiligen
-- Spieler aufteilen").
-- Bisher hatte JEDE Wertung ihren eigenen Topf (Gesamt, Einzel, Doppel, jede Disziplin ...), mit jeweils nur
-- Bruchteilen eines Punktes. Jetzt:
--   * EIN Topf: Verfall der Wertung "Gesamt" (jeder Spieler hat genau einen Gesamt-Stand, so zaehlt jeder verfallene
--     Punkt einmal) + Rest aus dem Vormonat.
--   * Anteil je Spieler wie bisher aus dem Gesamt-Gewicht (Matches im Monat, je Gegner hoechstens 3, insgesamt 20,
--     ab 3 dabei, hoechstens 5 Punkte).
--   * Der Anteil b geht voll auf "Gesamt" und wird auf jeder weiteren Ebene GLEICHMAESSIG auf die Wertungen verteilt,
--     in denen der Spieler im Monat gespielt hat: Einzel/Doppel (b/Anzahl), die Disziplin-Wertungen Einzel und Doppel
--     je Disziplin (b/Anzahl) und Gesamt je Disziplin (b/Anzahl). So bekommt jede Sicht in Summe genau b.
--   * activity_bonus: Vorschau (final = false) nur noch fuer "Gesamt"; ausgezahlte Zeilen (final) je Wertung mit
--     Betrag. activity_bonus_pool: nur noch eine Zeile je Monat, discipline = 'Gesamt'.
-- Nur elo_anchor_rows() wird ersetzt (gleiche Signatur), danach einmal neu rechnen und die vergangenen Snapshot-Tage
-- nachziehen (snapshotCache CACHE_VERSION 13). Voraussetzung: 2026-12-05c. Erst Test, dann Produktion. Idempotent.

create or replace function public.elo_anchor_rows()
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
  -- Jackpot
  BCAP   constant numeric := 5;   -- hoechstens so viele Punkte je Spieler und Monat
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
  -- Jackpot (v_real je Klasse, genutzt wird nur Klasse 0 = Gesamt)
  v_np int; v_nd int; v_ncl int;
  v_real  numeric[] := '{}';   -- in diesem Monat fest abgezogener Verfall (Rueckkehr nach Pause)
  v_jp numeric; v_jpaid numeric; v_jw numeric; v_jcarry numeric := 0;   -- der eine Jackpot
  v_c1 int[]; v_c2 int[]; v_c3 int[]; v_bp numeric[];   -- je Spieler: gespielte Wertungen je Ebene, Anteil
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

    -- ===== Jackpot: Monat v_cur abschliessen (final) bzw. am Ende den laufenden Monat nur ausrechnen =====
    while v_mk > v_cur or (m.fin and not v_potdone) loop
      v_final := v_mk > v_cur;
      v_bs := make_date(v_cur / 12, v_cur % 12 + 1, 1)::timestamp at time zone TZ;
      v_be := case when v_final then make_date((v_cur + 1) / 12, (v_cur + 1) % 12 + 1, 1)::timestamp at time zone TZ else m.played_at end;
      -- EIN Topf: Rest + festgeschriebener und noch offener Verfall der Wertung Gesamt (Klasse 0)
      v_jp := coalesce(v_jcarry, 0) + coalesce(v_real[1], 0); v_jpaid := 0; v_jw := 0;
      for v_i in 1 .. least(v_np, coalesce(array_length(st_g, 1), 0)) loop
        continue when st_g[v_i] is null or st_r[v_i] <= 500;
        v_L := st_t[v_i];
        v_jp := v_jp + round(
            (500 + (st_r[v_i]-500)*power(0.5::float8, (greatest(0, extract(epoch from (greatest(v_bs, v_L)-v_L))/86400.0 - GRACE)/HALF)::float8)::numeric)
          - (500 + (st_r[v_i]-500)*power(0.5::float8, (greatest(0, extract(epoch from (v_be-v_L))/86400.0 - GRACE)/HALF)::float8)::numeric), 3);
      end loop;
      -- Gewichte dieses Monats: Summe der Gesamt-Gewichte, und je Spieler die Zahl gespielter Wertungen je Ebene
      while v_wp <= coalesce(array_length(w_mk, 1), 0) and w_mk[v_wp] < v_cur loop v_wp := v_wp + 1; end loop;
      v_wq := v_wp;
      v_c1 := array_fill(0, array[v_np]); v_c2 := array_fill(0, array[v_np]); v_c3 := array_fill(0, array[v_np]);
      v_bp := array_fill(0::numeric, array[v_np]);
      while v_wq <= coalesce(array_length(w_mk, 1), 0) and w_mk[v_wq] = v_cur loop
        v_cl := w_cl[v_wq]; v_ix := w_ix[v_wq] + 1;
        if v_cl = 0 then
          if w_w[v_wq] >= BMIN then v_jw := v_jw + w_w[v_wq]; end if;
        elsif v_cl <= 2 then v_c1[v_ix] := v_c1[v_ix] + 1;
        elsif v_cl <= 2 + 2 * v_nd then v_c2[v_ix] := v_c2[v_ix] + 1;
        else v_c3[v_ix] := v_c3[v_ix] + 1;
        end if;
        v_wq := v_wq + 1;
      end loop;
      -- Anteil je Spieler (aus der Gesamt-Zeile)
      for v_j in v_wp .. v_wq - 1 loop
        continue when w_cl[v_j] <> 0;
        v_b := case when w_w[v_j] >= BMIN and v_jp > 0 and v_jw > 0
                    then round(least(BCAP, v_jp * w_w[v_j] / v_jw), 3) else 0 end;
        v_bp[w_ix[v_j] + 1] := v_b;
        v_jpaid := v_jpaid + v_b;
        if not v_final then   -- Vorschau: jeder mit Gewicht, nur Gesamt
          x_p := x_p || sl_p[w_ix[v_j] + 1]; x_d := x_d || 'Gesamt'::text; x_t := x_t || v_be;
          x_k := x_k || 'pot'::text; x_m := x_m || (v_bs at time zone TZ)::date;
          x_w := x_w || w_w[v_j]; x_a := x_a || v_b; x_pool := x_pool || null::numeric;
        end if;
      end loop;
      -- Auszahlen: Gesamt voll, jede weitere Ebene gleichmaessig auf die gespielten Wertungen
      if v_final then
        for v_j in v_wp .. v_wq - 1 loop
          v_cl := w_cl[v_j]; v_ix := w_ix[v_j] + 1; v_i := v_cl * v_np + v_ix;
          continue when v_bp[v_ix] <= 0 or st_g[v_i] is null;
          v_b := case when v_cl = 0 then v_bp[v_ix]
                      when v_cl <= 2 then round(v_bp[v_ix] / v_c1[v_ix], 3)
                      when v_cl <= 2 + 2 * v_nd then round(v_bp[v_ix] / v_c2[v_ix], 3)
                      else round(v_bp[v_ix] / v_c3[v_ix], 3) end;
          continue when v_b <= 0;
          st_r[v_i] := st_r[v_i] + v_b;
          o_s := o_s || v_i; o_t := o_t || v_be; o_r := o_r || st_r[v_i]; o_g := o_g || st_g[v_i]; o_k := o_k || 'bonus'::text;
          x_p := x_p || sl_p[v_i]; x_d := x_d || sl_d[v_i]; x_t := x_t || v_be;
          x_k := x_k || 'paid'::text; x_m := x_m || (v_bs at time zone TZ)::date;
          x_w := x_w || w_w[v_j]; x_a := x_a || v_b; x_pool := x_pool || null::numeric;
        end loop;
      end if;
      if v_jp > 0 or v_jpaid > 0 then
        x_p := x_p || null::uuid; x_d := x_d || 'Gesamt'::text; x_t := x_t || v_be;
        x_k := x_k || (case when v_final then 'pool' else 'potpool' end); x_m := x_m || (v_bs at time zone TZ)::date;
        x_w := x_w || null::int; x_a := x_a || v_jpaid; x_pool := x_pool || v_jp;
      end if;
      if v_final then
        v_jcarry := greatest(0, v_jp - v_jpaid);
        v_real := '{}';
        v_wp := v_wq; v_cur := v_cur + 1;
      else v_potdone := true; end if;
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
        -- gerundet: sonst waechst die Zahl der Nachkommastellen bei jedem Festschreiben (bis > 1000, ~29 s Rechenzeit)
        v_r := round(500 + (st_r[v_i]-500)*power(0.5::float8, (greatest(0, extract(epoch from (m.played_at-v_L))/86400.0 - GRACE)/HALF)::float8)::numeric, 3);
        v_real[v_cl + 1] := coalesce(v_real[v_cl + 1], 0)
          + round(500 + (st_r[v_i]-500)*power(0.5::float8, (greatest(0, extract(epoch from (greatest(v_bs, v_L)-v_L))/86400.0 - GRACE)/HALF)::float8)::numeric, 3)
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
        ra := round(ra + ka * delta, 3); rb := round(rb - kb * delta, 3);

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
        ra := round(ra + ka * delta, 3); ra2 := round(ra2 + ka2 * delta, 3);
        rb := round(rb - kb * delta, 3); rb2 := round(rb2 - kb2 * delta, 3);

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

begin;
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
commit;
