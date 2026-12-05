begin;

alter table public.game_results add column if not exists first_try_correct integer
  check (first_try_correct >= 0 and first_try_correct <= score and first_try_correct <= total_questions);

create or replace function public.math_save_game_result_v3(p_session_token text,
  p_game_key text, p_score integer, p_total_questions integer, p_stars integer,
  p_time_spent_seconds integer, p_attempt_id uuid, p_played_at timestamptz, p_first_try_correct integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  identity jsonb;
  pupil_id uuid;
  pupil_class_id uuid;
  result_id uuid;
begin
  identity := public.math_student_session(p_session_token);
  if not (identity->>'ok')::boolean then return identity; end if;
  if p_attempt_id is null or p_played_at is null or not isfinite(p_played_at)
    or p_game_key is null or p_game_key not in ('training','bingo','families','robot','treasure','secret_code','balloons')
    or p_score is null or p_total_questions is null or p_stars is null or p_first_try_correct is null
    or p_score < 0 or p_total_questions < 1 or p_score > p_total_questions or p_stars < 0
    or p_first_try_correct < 0 or p_first_try_correct > p_score or p_time_spent_seconds < 0
    or (p_game_key = 'robot' and p_total_questions <> 5) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_result');
  end if;

  pupil_id := (identity->'data'->>'studentId')::uuid;
  pupil_class_id := (identity->'data'->>'classId')::uuid;
  insert into public.game_results(id, student_id, class_id, student_name, game_key,
    score, total_questions, stars, time_spent_seconds, played_at, first_try_correct)
  values (p_attempt_id, pupil_id, pupil_class_id, identity->'data'->>'studentName', p_game_key,
    p_score, p_total_questions, p_stars, p_time_spent_seconds,
    least(now(), greatest(p_played_at, (select created_at from public.students where id = pupil_id))),
    p_first_try_correct)
  on conflict (id) do nothing returning id into result_id;

  if result_id is null then
    select id into result_id from public.game_results
    where id = p_attempt_id and student_id = pupil_id and class_id = pupil_class_id
      and first_try_correct is not null;
  end if;
  if result_id is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid_result');
  end if;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('id', result_id));
end;
$$;

create or replace function public.math_class_game_counts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not math_private.is_teacher() then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  return jsonb_build_object('ok', true, 'data', coalesce((
    select jsonb_agg(to_jsonb(summary) order by assessed_games desc, school_name, class_name, id)
    from (
      select c.id, c.class_name, c.school_name, c.academic_year, count(r.id) as game_count,
        count(r.first_try_correct) as assessed_games,
        count(r.id) filter (where r.first_try_correct is null) as historical_records
      from public.classes c
      left join public.game_results r on r.class_id = c.id
      group by c.id, c.class_name, c.school_name, c.academic_year
    ) summary
  ), '[]'::jsonb));
end;
$$;

create or replace function public.math_class_assessment(p_class_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if p_class_id is null or not math_private.is_teacher() or not math_private.owns_class(p_class_id) then
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;

  return jsonb_build_object('ok', true, 'data', coalesce((
    select jsonb_agg(to_jsonb(summary) order by student_number, id)
    from (
      select s.id, s.student_number, s.display_name, count(r.id) as games,
        coalesce(sum(r.score), 0) as correct, coalesce(sum(r.total_questions), 0) as tasks,
        coalesce(sum(r.first_try_correct), 0) as first_try
      from public.students s
      left join public.game_results r on r.student_id = s.id and r.class_id = s.class_id
        and r.first_try_correct is not null
      where s.class_id = p_class_id
      group by s.id, s.student_number, s.display_name
    ) summary
  ), '[]'::jsonb));
end;
$$;

revoke all on function public.math_class_game_counts(), public.math_class_assessment(uuid)
  from public, anon, authenticated;
grant execute on function public.math_class_game_counts(), public.math_class_assessment(uuid) to authenticated;
revoke all on function public.math_save_game_result_v3(text,text,integer,integer,integer,integer,uuid,timestamptz,integer)
  from public, anon, authenticated;
grant execute on function public.math_save_game_result_v3(text,text,integer,integer,integer,integer,uuid,timestamptz,integer)
  to anon;
notify pgrst, 'reload schema';

commit;
