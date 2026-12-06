begin;

alter table public.game_results add column if not exists practice_level text;

create or replace function public.math_save_practice_result(p_session_token text,
  p_game_key text, p_score integer, p_total_questions integer, p_stars integer,
  p_time_spent_seconds integer, p_attempt_id uuid, p_played_at timestamptz,
  p_first_try_correct integer, p_practice_level text)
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
    or p_game_key is null or p_practice_level is null
    or p_total_questions is distinct from 6
    or p_score is null or p_score not between 0 and 6
    or p_first_try_correct is distinct from p_score or p_stars is distinct from p_score * 2
    or p_time_spent_seconds is null or p_time_spent_seconds < 0
    or not (case p_game_key
      when 'logic_island' then p_practice_level ~ '^grade:[1-4]$'
      when 'number_bridge' then p_practice_level ~ '^(20|100|1000|999999999999):(add|subtract|mixed):(with|without|mixed)$'
      when 'space_mail' then p_practice_level ~ '^(20|100|1000|999999999999):(add|subtract|mixed):(with|without|mixed)$'
      else false end) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_result');
  end if;

  pupil_id := (identity->'data'->>'studentId')::uuid;
  pupil_class_id := (identity->'data'->>'classId')::uuid;
  insert into public.game_results(id, student_id, class_id, student_name, game_key,
    score, total_questions, stars, time_spent_seconds, played_at, first_try_correct, practice_level)
  values (p_attempt_id, pupil_id, pupil_class_id, identity->'data'->>'studentName', p_game_key,
    p_score, p_total_questions, p_stars, p_time_spent_seconds,
    least(now(), greatest(p_played_at, (select created_at from public.students where id = pupil_id))),
    p_first_try_correct, p_practice_level)
  on conflict (id) do nothing returning id into result_id;

  if result_id is null then
    select id into result_id from public.game_results
    where id = p_attempt_id and student_id = pupil_id and class_id = pupil_class_id
      and game_key = p_game_key and practice_level = p_practice_level;
  end if;
  if result_id is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid_result');
  end if;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('id', result_id));
end;
$$;

revoke all on function public.math_save_practice_result(text,text,integer,integer,integer,integer,uuid,timestamptz,integer,text)
  from public, anon, authenticated;
grant execute on function public.math_save_practice_result(text,text,integer,integer,integer,integer,uuid,timestamptz,integer,text)
  to anon;
notify pgrst, 'reload schema';

commit;
