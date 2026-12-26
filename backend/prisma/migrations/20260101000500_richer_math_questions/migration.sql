-- Upgrade procedural math generation inside private.replenish_questions to medium-hard
-- mental math: 3/4/5-step mixed +/-, multiplication, exact division, squares, square roots,
-- cubes, cube roots, sum of squares (a² + b²) with solving hint, and (a + b) × c.

create or replace function private.replenish_questions(
  p_game text,
  p_difficulty smallint,
  p_count integer default 20
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted integer := 0;
  i integer;
  a integer;
  b integer;
  c integer;
  kind integer;
  steps integer;
  s_idx integer;
  term integer;
  running integer;
  do_add boolean;
  divisor integer;
  quotient integer;
  n_val integer;
  ans_num integer;
  ans_text text;
  prompt_text text;
  display_text text;
  hint_text text;
  opts jsonb;
  tiles_arr jsonb;
  cols integer;
  reveal_ms integer;
  ink_hex text;
  lit_arr jsonb;
  payload_obj jsonb;
  ans_json jsonb;
  fp text;
  spread integer[];
  colours text[] := array['Red','Blue','Green','Purple','Orange','Pink','Teal','Gold','Coral','Indigo','Lime','Crimson'];
  inks text[] := array['#e11d48','#2563eb','#16a34a','#7c3aed','#ea580c','#db2777','#0d9488','#ca8a04','#f97316','#4338ca','#65a30d','#991b1b'];
  shapes text[] := array['●','▲','◆','★','✚','☾','⬟','✦','■','♥','♣','⬢'];
  names text[] := array['Amir','Jules','Maya','Tess','Nico','Lina','Inez','Ravi','Omar','Zoe','Theo','Nora'];
  w_idx integer;
  ink_idx integer;
  step_val integer;
  start_val integer;
  pick_pos integer;
  odd_idx integer;
  pair_count integer;
  chosen_shapes text[];
  shuffled_names text[];
  seq_nums integer[];
  tmp_arr text[];
  row_added integer;
begin
  if p_difficulty is null or p_difficulty not between 1 and 3 then
    return 0;
  end if;

  for i in 1..greatest(1, least(p_count * 4, 240)) loop
    exit when inserted >= p_count;
    payload_obj := null;
    ans_json := null;
    fp := null;

    if p_game = 'math' then
      kind := floor(random() * 9)::integer;
      if kind = 0 then
        -- 3, 4, or 5 step mixed addition & subtraction
        steps := case when p_difficulty = 1 then 3 when p_difficulty = 2 then 3 + floor(random() * 2)::integer else 4 + floor(random() * 2)::integer end;
        running := 12 + floor(random() * (24 + p_difficulty * 18))::integer;
        display_text := running::text;
        for s_idx in 2..steps loop
          do_add := (running <= 10) or (random() < 0.55);
          if do_add then
            term := 4 + floor(random() * (6 + p_difficulty * 9))::integer;
            running := running + term;
            display_text := display_text || ' + ' || term;
          else
            term := 3 + floor(random() * greatest(1, least(6 + p_difficulty * 9, running - 1)))::integer;
            running := running - term;
            display_text := display_text || ' − ' || term;
          end if;
        end loop;
        ans_num := running;
        prompt_text := 'Solve the ' || steps || '-step equation';
        hint_text := 'Go left to right, or group easy pairs that make multiples of 10.';
      elsif kind = 1 then
        a := (case when p_difficulty = 1 then 8 when p_difficulty = 2 then 12 else 16 end)
          + floor(random() * (10 + p_difficulty * 8))::integer;
        b := (case when p_difficulty = 1 then 3 when p_difficulty = 2 then 6 else 9 end)
          + floor(random() * (6 + p_difficulty * 3))::integer;
        ans_num := a * b;
        prompt_text := 'Multiply the numbers';
        display_text := a || ' × ' || b;
        hint_text := 'Split the second number into tens and ones, then add the products.';
      elsif kind = 2 then
        divisor := (case when p_difficulty = 1 then 3 when p_difficulty = 2 then 6 else 8 end)
          + floor(random() * (6 + p_difficulty * 4))::integer;
        quotient := (case when p_difficulty = 1 then 4 when p_difficulty = 2 then 8 else 11 end)
          + floor(random() * (10 + p_difficulty * 6))::integer;
        ans_num := quotient;
        prompt_text := 'Divide evenly';
        display_text := (divisor * quotient) || ' ÷ ' || divisor;
        hint_text := 'Ask yourself: ' || divisor || ' times what equals ' || (divisor * quotient) || '?';
      elsif kind = 3 then
        n_val := (case when p_difficulty = 1 then 5 when p_difficulty = 2 then 11 else 17 end)
          + floor(random() * (8 + p_difficulty * 3))::integer;
        ans_num := n_val * n_val;
        prompt_text := 'Calculate the square';
        display_text := n_val || '²';
        hint_text := 'Try (a + b)² = a² + 2ab + b² by splitting ' || n_val || ' at the nearest ten.';
      elsif kind = 4 then
        n_val := (case when p_difficulty = 1 then 4 when p_difficulty = 2 then 11 else 16 end)
          + floor(random() * (9 + p_difficulty * 4))::integer;
        ans_num := n_val;
        prompt_text := 'Find the square root';
        display_text := '√' || (n_val * n_val);
        hint_text := 'Check the last digit and bracket between two easy squares (like 10², 20², 30²).';
      elsif kind = 5 then
        n_val := (case when p_difficulty = 1 then 2 when p_difficulty = 2 then 4 else 6 end)
          + floor(random() * (3 + p_difficulty))::integer;
        ans_num := n_val * n_val * n_val;
        prompt_text := 'Calculate the cube';
        display_text := n_val || '³';
        hint_text := 'Compute ' || n_val || ' × ' || n_val || ' first, then multiply that result by ' || n_val || '.';
      elsif kind = 6 then
        n_val := (case when p_difficulty = 1 then 2 when p_difficulty = 2 then 4 else 7 end)
          + floor(random() * (4 + p_difficulty))::integer;
        ans_num := n_val;
        prompt_text := 'Find the cube root';
        display_text := '∛' || (n_val * n_val * n_val);
        hint_text := 'Match the last digit of the cube and compare against 5³ (125) and 10³ (1000).';
      elsif kind = 7 then
        -- Sum of squares (2 numbers): a² + b²
        a := (case when p_difficulty = 1 then 2 when p_difficulty = 2 then 4 else 7 end)
          + floor(random() * (5 + p_difficulty * 2))::integer;
        b := (case when p_difficulty = 1 then 2 when p_difficulty = 2 then 4 else 7 end)
          + floor(random() * (5 + p_difficulty * 2))::integer;
        if b = a then b := a + 1; end if;
        ans_num := a * a + b * b;
        prompt_text := 'Find the sum of squares';
        display_text := a || '² + ' || b || '²';
        hint_text := 'Square ' || a || ' first, then square ' || b || ', and add them. Shortcut: (' || a || ' + ' || b || ')² − 2 × ' || a || ' × ' || b || '.';
      else
        a := 8 + floor(random() * (p_difficulty * 12 + 8))::integer;
        b := 4 + floor(random() * (p_difficulty * 8 + 6))::integer;
        c := 2 + floor(random() * (4 + p_difficulty * 2))::integer;
        ans_num := (a + b) * c;
        prompt_text := 'Solve the equation';
        display_text := '(' || a || ' + ' || b || ') × ' || c;
        hint_text := 'Add the numbers inside the parentheses first, then multiply.';
      end if;

      ans_text := ans_num::text;
      if ans_num >= 200 then
        spread := array[-40,-25,-20,-15,-10,-5,-2,-1,1,2,5,10,15,20,25,40];
      else
        spread := array[-12,-10,-7,-5,-3,-2,-1,1,2,3,4,6,8,10,12];
      end if;
      select jsonb_agg(val order by random()) into opts from (
        select val from (
          select ans_text as val, 0 as prio
          union
          select (ans_num + d)::text as val, 1 as prio
          from unnest(spread) as d
          where ans_num + d >= 0 and ans_num + d <> ans_num
        ) u
        order by prio, random()
        limit 4
      ) s;
      if jsonb_array_length(opts) < 4 then continue; end if;
      payload_obj := jsonb_build_object('prompt', prompt_text, 'display', display_text, 'options', opts, 'hint', hint_text);
      ans_json := to_jsonb(ans_text);
      fp := md5(p_game || '|' || prompt_text || '|' || display_text) || md5(display_text || '|' || p_game);

    elsif p_game = 'pattern' then
      start_val := 2 + floor(random() * (14 + p_difficulty * 8))::integer;
      step_val := 2 + floor(random() * (6 + p_difficulty * 3))::integer;
      if p_difficulty = 3 then
        seq_nums := array[
          start_val,
          start_val + step_val + 1,
          start_val + 2 * step_val + 4,
          start_val + 3 * step_val + 9
        ];
        ans_num := start_val + 4 * step_val + 16;
        hint_text := 'Compare the differences between each pair.';
      else
        seq_nums := array[
          start_val,
          start_val + step_val,
          start_val + 2 * step_val,
          start_val + 3 * step_val
        ];
        ans_num := start_val + 4 * step_val;
        hint_text := 'Find the difference between neighbouring numbers.';
      end if;
      prompt_text := 'Complete the sequence';
      display_text := array_to_string(seq_nums, '  ·  ') || '  ·  ?';
      ans_text := ans_num::text;
      select jsonb_agg(val order by random()) into opts from (
        select val from (
          select ans_text as val, 0 as prio
          union
          select (ans_num + d)::text as val, 1 as prio
          from unnest(array[-10,-6,-4,-2,-1,1,2,4,6,8,10,12]) as d
          where ans_num + d >= 0
        ) u
        order by prio, random()
        limit 4
      ) s;
      payload_obj := jsonb_build_object('prompt', prompt_text, 'display', display_text, 'options', opts, 'hint', hint_text);
      ans_json := to_jsonb(ans_text);
      fp := md5(p_game || '|' || prompt_text || '|' || display_text) || md5(display_text || '|' || p_game);

    elsif p_game = 'color' then
      w_idx := 1 + floor(random() * array_length(colours, 1))::integer;
      ink_idx := 1 + ((w_idx - 1 + 1 + floor(random() * (array_length(colours, 1) - 1))::integer) % array_length(colours, 1));
      prompt_text := 'Pick the ink colour';
      display_text := upper(colours[w_idx]);
      ans_text := colours[ink_idx];
      ink_hex := inks[ink_idx];
      hint_text := 'Look at the colour of the letters.';
      select jsonb_agg(val order by random()) into opts from (
        select val from (
          select ans_text as val, 0 as prio
          union
          select col as val, 1 as prio from unnest(colours) as col where col <> ans_text
        ) u
        order by prio, random()
        limit (p_difficulty + 3)
      ) s;
      payload_obj := jsonb_build_object('prompt', prompt_text, 'display', display_text, 'options', opts, 'ink', ink_hex, 'hint', hint_text);
      ans_json := to_jsonb(ans_text);
      fp := md5(p_game || '|' || display_text || '|' || ink_hex) || md5(ink_hex || '|' || display_text);

    elsif p_game = 'visual' then
      cols := case when p_difficulty = 3 then 4 else 3 end;
      reveal_ms := greatest(900, 2400 - p_difficulty * 200);
      select jsonb_agg(''::text) into tiles_arr from generate_series(1, cols * cols);
      select jsonb_agg(idx order by idx) into lit_arr from (
        select idx from generate_series(0, cols * cols - 1) as idx
        order by random()
        limit (p_difficulty + 2)
      ) s;
      prompt_text := 'Remember the lit tiles';
      hint_text := 'Look for groups of tiles that touch.';
      payload_obj := jsonb_build_object('prompt', prompt_text, 'display', '', 'tiles', tiles_arr, 'columns', cols, 'revealMs', reveal_ms, 'hint', hint_text);
      ans_json := lit_arr;
      fp := md5(p_game || '|' || cols || '|' || lit_arr::text) || md5(lit_arr::text || '|' || reveal_ms);

    elsif p_game = 'recall' then
      display_text := '';
      for c in 1..(3 + p_difficulty * 2) loop
        display_text := display_text || floor(random() * 10)::integer::text;
      end loop;
      prompt_text := 'Remember the digits';
      reveal_ms := 2600 + p_difficulty * 450;
      hint_text := 'Break the digits into smaller groups.';
      payload_obj := jsonb_build_object('prompt', prompt_text, 'display', display_text, 'revealMs', reveal_ms, 'hint', hint_text);
      ans_json := to_jsonb(display_text);
      fp := md5(p_game || '|' || display_text) || md5(display_text || '|' || p_difficulty);

    elsif p_game = 'odd' then
      cols := p_difficulty + 3;
      select array_agg(sh order by random()) into tmp_arr from unnest(shapes) as sh;
      odd_idx := floor(random() * (cols * cols))::integer;
      select jsonb_agg(case when idx = odd_idx then tmp_arr[2] else tmp_arr[1] end order by idx)
        into tiles_arr
        from generate_series(0, cols * cols - 1) as idx;
      prompt_text := 'Find the odd symbol';
      hint_text := 'Check one row at a time.';
      payload_obj := jsonb_build_object('prompt', prompt_text, 'display', '', 'tiles', tiles_arr, 'columns', cols, 'hint', hint_text);
      ans_json := to_jsonb(odd_idx);
      fp := md5(p_game || '|' || tiles_arr::text) || md5(odd_idx::text || '|' || cols);

    elsif p_game = 'match' then
      pair_count := p_difficulty + 2;
      cols := case when p_difficulty = 1 then 3 else 4 end;
      select array_agg(sh) into chosen_shapes from (
        select sh from unnest(shapes) as sh order by random() limit pair_count
      ) s;
      select jsonb_agg(sh order by random()) into tiles_arr from (
        select sh from unnest(chosen_shapes) as sh
        union all
        select sh from unnest(chosen_shapes) as sh
      ) pairs;
      prompt_text := 'Find all the matching pairs';
      hint_text := 'Remember the position of each card you turn over.';
      payload_obj := jsonb_build_object('prompt', prompt_text, 'display', '', 'tiles', tiles_arr, 'columns', cols, 'hint', hint_text);
      ans_json := to_jsonb(pair_count);
      fp := md5(p_game || '|' || tiles_arr::text) || md5(pair_count::text || '|' || cols);

    elsif p_game = 'reaction' then
      reveal_ms := 1200 + floor(random() * 3200)::integer;
      ans_num := 920 - p_difficulty * 120;
      prompt_text := 'Tap when it turns green';
      hint_text := 'Keep your finger ready over the pad.';
      payload_obj := jsonb_build_object('prompt', prompt_text, 'display', '', 'revealMs', reveal_ms, 'hint', hint_text);
      ans_json := to_jsonb(ans_num);
      fp := md5(p_game || '|' || reveal_ms::text || '|' || p_difficulty) || md5(ans_num::text || '|' || reveal_ms::text);

    elsif p_game in ('logic', 'advanced') then
      pair_count := case when p_game = 'advanced' then 5 when p_difficulty = 1 then 3 else 4 end;
      select array_agg(nm) into shuffled_names from (
        select nm from unnest(names) as nm order by random() limit pair_count
      ) s;
      pick_pos := case when p_game = 'advanced' then 2 + floor(random() * 3)::integer else 1 + floor(random() * pair_count)::integer end;
      prompt_text := 'Who finished ' || (array['first','second','third','fourth','fifth'])[pick_pos] || '?';
      select string_agg(clue, ' ') into display_text from (
        select shuffled_names[idx] || ' finished before ' || shuffled_names[idx + 1] || '.' as clue
        from generate_series(1, pair_count - 1) as idx
        order by random()
      ) cl;
      select jsonb_agg(nm order by random()) into opts from unnest(shuffled_names) as nm;
      ans_text := shuffled_names[pick_pos];
      hint_text := 'Draw a line from first to last and place each person.';
      payload_obj := jsonb_build_object('prompt', prompt_text, 'display', display_text, 'options', opts, 'hint', hint_text);
      ans_json := to_jsonb(ans_text);
      fp := md5(p_game || '|' || prompt_text || '|' || display_text) || md5(display_text || '|' || prompt_text);

    else
      return 0;
    end if;

    insert into private.questions (game_id, difficulty, pool, fingerprint, payload, answer)
    values (p_game, p_difficulty, 'scored', fp, payload_obj, ans_json)
    on conflict (fingerprint) do nothing;

    get diagnostics row_added = row_count;
    inserted := inserted + row_added;
  end loop;

  return inserted;
end;
$$;

revoke execute on function private.replenish_questions(text, smallint, integer)
  from public, anon, authenticated;

-- Pre-warm fresh upgraded medium-hard math batches right away.
do $$
declare
  d smallint;
begin
  for d in 1..3 loop
    perform private.replenish_questions('math', d::smallint, 30);
  end loop;
end;
$$;
