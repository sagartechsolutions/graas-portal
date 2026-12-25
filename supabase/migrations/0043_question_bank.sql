-- 0043 Question bank, ready quiz sets, pictures, hints, and same or different questions for each member (25 Dec 2026).
-- The questions themselves are never in this file or in GitHub, because they carry the right answers. They are loaded in
-- Admin, Engagement, Quizzes, Question bank from the file given to Sagar (GRAAS-question-bank.json).

-- 1. Tables ------------------------------------------------------------------------------------------------------------------
create table if not exists private.bank_questions (
  code text primary key check (code ~ '^[A-Z][0-9]{3,4}$'),
  level text not null check (level in ('class-1-4', 'class-5-8', 'class-9-12', 'college', 'professional')),
  difficulty int not null check (difficulty between 1 and 4),
  topic text not null,
  question text not null,
  options jsonb not null,
  answer int not null check (answer between 0 and 5),
  hint text,
  reason text,
  art jsonb,
  art_solved jsonb,
  alt text,
  set_no int check (set_no between 1 and 99),
  set_pos int,
  active boolean not null default true,
  edited_at timestamptz,
  edited_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists bank_questions_level on private.bank_questions (level, set_no, set_pos);

-- pick: 'fixed' = the same questions in the same order, 'mixed' = the same questions in a mixed order,
--       'random' = every member gets an own set of `ask` questions with the same share of each difficulty.
alter table private.quizzes add column if not exists pick text not null default 'mixed' check (pick in ('fixed', 'mixed', 'random'));
alter table private.quizzes add column if not exists hints boolean not null default false;
alter table private.quizzes add column if not exists level text;
alter table private.quizzes add column if not exists class_from int check (class_from is null or class_from between 1 and 12);
alter table private.quizzes add column if not exists class_to int check (class_to is null or class_to between 1 and 12);
alter table private.quiz_questions add column if not exists hint text;
alter table private.quiz_questions add column if not exists art jsonb;
alter table private.quiz_questions add column if not exists art_solved jsonb;
alter table private.quiz_questions add column if not exists alt text;
alter table private.quiz_questions add column if not exists difficulty int check (difficulty is null or difficulty between 1 and 4);
alter table private.quiz_questions add column if not exists topic text;
alter table private.quiz_questions add column if not exists bank_code text;
create index if not exists quiz_questions_bank on private.quiz_questions (bank_code) where bank_code is not null;
update private.quizzes set pick = 'random' where ask is not null and pick = 'mixed';

-- 2. Who a quiz is for -----------------------------------------------------------------------------------------------------------
create or replace function private.class_no(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select substring(p.study_year from '\d{1,2}')::int from public.profiles p where p.id = p_user
$$;
/* A school quiz can be kept to some classes. A student whose class is not on record still sees it. */
create or replace function private.quiz_for(q private.quizzes, p_user uuid, p_group text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_group = any (q.audience), false)
     and (p_group <> 'school' or q.class_from is null
          or coalesce(private.class_no(p_user) between q.class_from and coalesce(q.class_to, 12), true))
$$;

-- 3. An own set of questions for one member ---------------------------------------------------------------------------------------
/* Keeps the share of each difficulty (25 out of 60/60/60/20 gives 8, 7, 7 and 3), spreads the topics, and takes questions the
   member has not met in an earlier quiz first. */
create or replace function private.quiz_draw(p_quiz uuid, p_user uuid, p_ask int) returns uuid[]
language sql volatile security definer set search_path = '' as $$
  with met as (
    select distinct x.bank_code from private.quiz_attempts t cross join lateral unnest(t.questions) as o(id) join private.quiz_questions x on x.id = o.id
    where t.user_id = p_user and x.bank_code is not null
  ), own as (
    select distinct o.id from private.quiz_attempts t cross join lateral unnest(t.questions) as o(id) where t.user_id = p_user and t.quiz_id = p_quiz
  ), pool as (
    select q.id, coalesce(q.difficulty, 0) as d, coalesce(q.topic, '') as topic,
           (q.bank_code is not null and q.bank_code in (select bank_code from met)) or q.id in (select id from own) as seen
    from private.quiz_questions q where q.quiz_id = p_quiz
  ), size as (select count(*)::numeric as total, least(p_ask, count(*))::numeric as n from pool
  ), share as (
    select p.d, floor(s.n * count(*) / s.total)::int as base, s.n * count(*) / s.total - floor(s.n * count(*) / s.total) as rest, s.n
    from pool p cross join size s group by p.d, s.n, s.total
  ), quota as (
    select d, base + case when row_number() over (order by rest desc, (d = 4) desc, d) <= n - sum(base) over () then 1 else 0 end as k from share
  ), ranked as (
    select id, d, seen, row_number() over (partition by d, topic order by seen, random()) as in_topic from pool
  ), chosen as (
    select r.id, r.d, row_number() over (partition by r.d order by r.seen, r.in_topic, random()) as place from ranked r
  )
  select array_agg(c.id order by random()) from chosen c join quota q on q.d = c.d where c.place <= q.k
$$;

-- 4. Member side --------------------------------------------------------------------------------------------------------------------
create or replace function private.attempt_review(t private.quiz_attempts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('question', q.question, 'options', q.options, 'answer', q.answer, 'picked', (t.picked ->> q.id::text)::int, 'reason', q.reason,
           'art', coalesce(q.art_solved, q.art), 'alt', q.alt, 'difficulty', q.difficulty, 'topic', q.topic) order by o.n), '[]'::jsonb)
  from unnest(t.questions) with ordinality as o(id, n) join private.quiz_questions q on q.id = o.id
$$;

create or replace function public.my_quizzes() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); g text;
begin
  if u is null then return private.err(null, 'Please sign in again.'); end if;
  g := private.quiz_group(u);
  return jsonb_build_object('ok', true, 'group', g, 'now', now(),
    'quizzes', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'ref', q.ref, 'title', q.title, 'summary', q.summary, 'topic', q.topic, 'state', private.quiz_state(q),
        'opens_at', q.opens_at, 'closes_at', q.closes_at, 'minutes', q.minutes, 'attempts', q.attempts, 'certificate', q.certificate, 'merit_percent', q.merit_percent, 'answers', q.answers,
        'level', q.level, 'hints', q.hints, 'pick', q.pick,
        'questions', least(coalesce(q.ask, 1000), (select count(*) from private.quiz_questions x where x.quiz_id = q.id)),
        'points', private.reward_points('quiz'), 'merit_points', case when q.merit_percent is null then 0 else private.reward_points('quiz_merit') end,
        'mine', coalesce((select jsonb_agg(private.attempt_json(t, q) order by t.submitted_at desc) from private.quiz_attempts t where t.quiz_id = q.id and t.user_id = u and t.submitted_at is not null), '[]'::jsonb),
        'running', (select t.id from private.quiz_attempts t where t.quiz_id = q.id and t.user_id = u and t.submitted_at is null
                      and (q.minutes is null or t.started_at > now() - make_interval(mins => q.minutes)) order by t.started_at desc limit 1),
        'board', case when q.results_at is not null then private.quiz_board(q.id, 10) end)
      order by case private.quiz_state(q) when 'open' then 0 when 'upcoming' then 1 else 2 end, coalesce(q.closes_at, q.opens_at, q.created_at) desc)
      from private.quizzes q where q.status = 'published' and (private.quiz_for(q, u, g) or exists (select 1 from private.quiz_attempts t where t.quiz_id = q.id and t.user_id = u and t.submitted_at is not null))), '[]'::jsonb));
end $$;

create or replace function public.quiz_start(p_quiz uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); g text; q private.quizzes; t private.quiz_attempts; v_ids uuid[]; v_used int;
begin
  if u is null then return private.err(null, 'Please sign in again.'); end if;
  perform 1 from public.profiles where id = u for update;
  select * into q from private.quizzes where id = p_quiz;
  if not found or q.status <> 'published' then return private.err(null, 'This quiz is not available.'); end if;
  g := private.quiz_group(u);
  if not private.quiz_for(q, u, g) then
    return private.err(null, case when g = any (q.audience) then 'This quiz is for Class ' || q.class_from || ' to ' || coalesce(q.class_to, 12) || '.' else 'This quiz is for another group of members.' end);
  end if;
  if private.quiz_state(q) = 'upcoming' then return private.err(null, 'This quiz has not opened yet.'); end if;
  if private.quiz_state(q) = 'closed' then return private.err(null, 'This quiz has closed.'); end if;
  select * into t from private.quiz_attempts where quiz_id = q.id and user_id = u and submitted_at is null
     and (q.minutes is null or started_at > now() - make_interval(mins => q.minutes)) order by started_at desc limit 1;
  if t.id is null then
    select count(*) into v_used from private.quiz_attempts where quiz_id = q.id and user_id = u;
    if v_used >= q.attempts then return private.err(null, case when q.attempts = 1 then 'You have already taken this quiz.' else 'You have used all ' || q.attempts || ' tries.' end); end if;
    if q.pick = 'random' then v_ids := private.quiz_draw(q.id, u, coalesce(q.ask, 200));
    elsif q.pick = 'fixed' then select array_agg(x.id order by x.pos) into v_ids from private.quiz_questions x where x.quiz_id = q.id;
    else select array_agg(x.id order by random()) into v_ids from private.quiz_questions x where x.quiz_id = q.id; end if;
    if v_ids is null then return private.err(null, 'This quiz has no questions yet.'); end if;
    insert into private.quiz_attempts (quiz_id, user_id, questions, total) values (q.id, u, v_ids, cardinality(v_ids)) returning * into t;
  end if;
  return jsonb_build_object('ok', true, 'attempt', t.id, 'title', q.title, 'minutes', q.minutes, 'fixed', q.pick = 'fixed', 'level', q.level,
    'left', case when q.minutes is null then null else greatest(0, extract(epoch from t.started_at + make_interval(mins => q.minutes) - now()))::int end,
    'questions', (select jsonb_agg(jsonb_build_object('id', x.id, 'question', x.question, 'options', x.options, 'hint', case when q.hints then x.hint end,
                     'art', x.art, 'alt', x.alt, 'difficulty', x.difficulty, 'topic', x.topic) order by o.n)
                  from unnest(t.questions) with ordinality as o(id, n) join private.quiz_questions x on x.id = o.id));
end $$;

-- 5. Staff: save a quiz with the new parts --------------------------------------------------------------------------------------------
/* A picture is a small description, never markup. Anything else is left out. */
create or replace function private.clean_art(a jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(a) = 'object' and (a ->> 'k') ~ '^[a-z0-9]{2,12}$' and octet_length(a::text) <= 6000 then a end
$$;
create or replace function public.staff_quiz_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q private.quizzes; v_id uuid := nullif(p ->> 'id', '')::uuid; r jsonb; n int := 0; v_aud text[]; v_opts jsonb; v_taken boolean := false;
  v_ask int := nullif(p ->> 'ask', '')::int; v_pick text := nullif(p ->> 'pick', ''); v_from int := nullif(p ->> 'class_from', '')::int; v_to int := nullif(p ->> 'class_to', '')::int;
begin
  if not private.quiz_staff() then return private.err(null, 'Your role cannot manage quizzes.'); end if;
  if char_length(btrim(coalesce(p ->> 'title', ''))) < 4 then return private.err('title', 'Give the quiz a title.'); end if;
  select array_agg(distinct x) into v_aud from jsonb_array_elements_text(coalesce(p -> 'audience', '[]'::jsonb)) x where x in ('school', 'college', 'professional');
  if v_aud is null then return private.err('audience', 'Choose who can take it.'); end if;
  if v_pick is null or v_pick not in ('fixed', 'mixed', 'random') then v_pick := case when v_ask is null then 'mixed' else 'random' end; end if;
  if not ('school' = any (v_aud)) then v_from := null; v_to := null; end if;
  if v_from is null then v_to := null; elsif v_to is null then v_to := 12; end if;
  if v_from is not null and (v_from not between 1 and 12 or v_to not between v_from and 12) then return private.err('audience', 'Choose the classes from the lower to the higher one.'); end if;
  if nullif(p ->> 'opens_at', '') is not null and nullif(p ->> 'closes_at', '') is not null and (p ->> 'closes_at')::timestamptz <= (p ->> 'opens_at')::timestamptz then
    return private.err('closes_at', 'The closing time must be after the opening time.');
  end if;
  if jsonb_typeof(p -> 'questions') <> 'array' or jsonb_array_length(p -> 'questions') > 200 then return private.err(null, 'A quiz can have up to 200 questions.'); end if;
  if v_pick = 'random' and v_ask is null then return private.err('ask', 'Say how many questions each member gets.'); end if;
  if v_pick = 'random' and v_ask not between 1 and 100 then return private.err('ask', 'Each member can get 1 to 100 questions.'); end if;
  if v_pick <> 'random' then v_ask := null; end if;
  for r in select * from jsonb_array_elements(p -> 'questions') loop
    n := n + 1;
    v_opts := coalesce(r -> 'options', '[]'::jsonb);
    if char_length(btrim(coalesce(r ->> 'question', ''))) < 4 then return private.err('q' || n, 'Question ' || n || ' is empty.'); end if;
    if jsonb_array_length(v_opts) not between 2 and 6 or exists (select 1 from jsonb_array_elements_text(v_opts) o where btrim(o) = '') then return private.err('q' || n, 'Question ' || n || ' needs 2 to 6 answers, none of them empty.'); end if;
    if coalesce((r ->> 'answer')::int, -1) not between 0 and jsonb_array_length(v_opts) - 1 then return private.err('q' || n, 'Mark the right answer of question ' || n || '.'); end if;
  end loop;
  if v_id is null then
    insert into private.quizzes (ref, title, created_by) values ('GRAAS-QUIZ-' || lpad((select count(*) + 1 from private.quizzes)::text, 4, '0'), btrim(p ->> 'title'), (select auth.uid())) returning * into q;
  else
    select * into q from private.quizzes where id = v_id for update;
    if not found then return private.err(null, 'Quiz not found.'); end if;
    v_taken := exists (select 1 from private.quiz_attempts where quiz_id = q.id);
  end if;
  update private.quizzes set title = left(btrim(p ->> 'title'), 120), summary = nullif(left(btrim(coalesce(p ->> 'summary', '')), 400), ''), topic = nullif(left(btrim(coalesce(p ->> 'topic', '')), 60), ''),
    audience = v_aud, opens_at = nullif(p ->> 'opens_at', '')::timestamptz, closes_at = nullif(p ->> 'closes_at', '')::timestamptz, minutes = nullif(p ->> 'minutes', '')::int,
    ask = v_ask, attempts = coalesce(nullif(p ->> 'attempts', '')::int, 1), answers = coalesce(nullif(p ->> 'answers', ''), 'after'),
    pick = v_pick, hints = coalesce((p ->> 'hints')::boolean, false), class_from = v_from, class_to = v_to,
    level = case when p ->> 'level' in ('class-1-4', 'class-5-8', 'class-9-12', 'college', 'professional') then p ->> 'level' end,
    certificate = coalesce((p ->> 'certificate')::boolean, true), merit_percent = nullif(p ->> 'merit_percent', '')::int, updated_at = now() where id = q.id;
  -- Once someone has taken it, the questions are fixed, so every result stays correct.
  if not v_taken then
    delete from private.quiz_questions where quiz_id = q.id;
    insert into private.quiz_questions (quiz_id, pos, question, options, answer, reason, hint, art, art_solved, alt, difficulty, topic, bank_code)
    select q.id, x.n, left(btrim(x.v ->> 'question'), 600), (select jsonb_agg(left(btrim(o.t), 200) order by o.i) from jsonb_array_elements_text(x.v -> 'options') with ordinality as o(t, i)), (x.v ->> 'answer')::int, nullif(left(btrim(coalesce(x.v ->> 'reason', '')), 600), ''),
      nullif(left(btrim(coalesce(x.v ->> 'hint', '')), 300), ''), private.clean_art(x.v -> 'art'), private.clean_art(x.v -> 'art_solved'), nullif(left(coalesce(x.v ->> 'alt', ''), 900), ''),
      case when x.v ->> 'difficulty' ~ '^[1-4]$' then (x.v ->> 'difficulty')::int end, nullif(left(coalesce(x.v ->> 'topic', ''), 60), ''), case when x.v ->> 'bank_code' ~ '^[A-Z][0-9]{3,4}$' then x.v ->> 'bank_code' end
    from jsonb_array_elements(p -> 'questions') with ordinality as x(v, n);
  end if;
  return jsonb_build_object('ok', true, 'id', q.id, 'questions_fixed', v_taken);
end $$;

create or replace function public.staff_quiz_action(p_id uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q private.quizzes; n int := 0; r record;
begin
  if not private.quiz_staff() then return private.err(null, 'Your role cannot manage quizzes.'); end if;
  select * into q from private.quizzes where id = p_id for update;
  if not found then return private.err(null, 'Quiz not found.'); end if;
  if p_action = 'publish' then
    select count(*) into n from private.quiz_questions where quiz_id = q.id;
    if n < coalesce(q.ask, 1) then return private.err(null, 'Add at least ' || coalesce(q.ask, 1) || ' questions first.'); end if;
    if q.closes_at is not null and q.closes_at <= now() then return private.err(null, 'The closing time has passed. Set a new one first.'); end if;
    update private.quizzes set status = 'published', updated_at = now() where id = q.id;
  elsif p_action = 'hide' then update private.quizzes set status = 'draft', updated_at = now() where id = q.id;
  elsif p_action = 'close' then update private.quizzes set closes_at = now(), updated_at = now() where id = q.id;
  elsif p_action = 'remove' then update private.quizzes set status = 'removed', updated_at = now() where id = q.id;
  elsif p_action = 'results' then update private.quizzes set results_at = now() where id = q.id;
  elsif p_action = 'hide_results' then update private.quizzes set results_at = null where id = q.id;
  elsif p_action = 'email' then
    if q.status <> 'published' then return private.err(null, 'Publish the quiz first.'); end if;
    for r in select m.user_id from public.memberships m where m.status = 'active' and (m.ends_on is null or m.ends_on >= private.today()) and private.quiz_for(q, m.user_id, private.quiz_group(m.user_id)) loop
      n := n + private.enqueue(r.user_id, 'quiz_announced', jsonb_build_object('quiz', q.title, 'summary', coalesce(q.summary, ''),
        'when', case when q.opens_at > now() then 'It opens on ' || to_char(q.opens_at at time zone 'Asia/Kolkata', 'FMDD FMMonth YYYY, FMHH12:MI am') || ' (India time).' else 'It is open now.' end
                || case when q.closes_at is null then '' else ' It closes on ' || to_char(q.closes_at at time zone 'Asia/Kolkata', 'FMDD FMMonth YYYY, FMHH12:MI am') || ' (India time).' end,
        'link', 'https://graas.org.in/account?tab=quizzes'), 'quiz:' || q.id || ':' || r.user_id, array['email']);
    end loop;
  else return private.err(null, 'Unknown action.'); end if;
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'quiz_' || p_action, 'quizzes', q.id::text, jsonb_build_object('title', q.title, 'emails', n));
  return jsonb_build_object('ok', true, 'emails', n);
end $$;

-- 6. Staff: the question bank ------------------------------------------------------------------------------------------------------------
create or replace function public.staff_bank(p_level text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not private.quiz_staff() then private.err(null, 'Your role cannot manage quizzes.')
    when p_level is null then jsonb_build_object('ok', true, 'levels', coalesce((select jsonb_object_agg(z.level, jsonb_build_object('total', z.total, 'off', z.off, 'counts', z.counts, 'sets', z.sets))
        from (select b.level, count(*) as total, count(*) filter (where not b.active) as off, count(distinct b.set_no) as sets,
                jsonb_build_array(count(*) filter (where b.difficulty = 1), count(*) filter (where b.difficulty = 2), count(*) filter (where b.difficulty = 3), count(*) filter (where b.difficulty = 4)) as counts
              from private.bank_questions b group by b.level) z), '{}'::jsonb))
    else jsonb_build_object('ok', true, 'questions', coalesce((select jsonb_agg(to_jsonb(b) - 'edited_by' - 'created_at'
             || jsonb_build_object('used', (select count(distinct x.quiz_id) from private.quiz_questions x join private.quizzes q on q.id = x.quiz_id where x.bank_code = b.code and q.status = 'published')) order by b.code)
        from private.bank_questions b where b.level = p_level), '[]'::jsonb)) end
$$;
/* Loads the file. A question that staff have corrected keeps its correction. */
create or replace function public.staff_bank_load(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_new int; v_all int; v_kept int;
begin
  if not private.quiz_staff() then return private.err(null, 'Your role cannot manage quizzes.'); end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 250 then return private.err(null, 'This file does not look like a GRAAS question bank.'); end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r where coalesce(r ->> 'code', '') !~ '^[A-Z][0-9]{3,4}$' or char_length(btrim(coalesce(r ->> 'question', ''))) < 4 or jsonb_typeof(r -> 'options') <> 'array'
       or jsonb_array_length(r -> 'options') not between 2 and 6 or coalesce(r ->> 'answer', '') !~ '^[0-5]$' or (r ->> 'answer')::int >= jsonb_array_length(r -> 'options')
       or coalesce(r ->> 'difficulty', '') !~ '^[1-4]$' or coalesce(r ->> 'level', '') not in ('class-1-4', 'class-5-8', 'class-9-12', 'college', 'professional')) then
    return private.err(null, 'One of the questions in this file is not complete. Nothing was loaded.');
  end if;
  select count(*) into v_kept from private.bank_questions b where b.edited_at is not null and b.code in (select r ->> 'code' from jsonb_array_elements(p_rows) r);
  select count(*) into v_all from private.bank_questions;
  insert into private.bank_questions (code, level, difficulty, topic, question, options, answer, hint, reason, art, art_solved, alt, set_no, set_pos)
  select r ->> 'code', r ->> 'level', (r ->> 'difficulty')::int, left(coalesce(r ->> 'topic', 'General'), 60), left(btrim(r ->> 'question'), 600), r -> 'options', (r ->> 'answer')::int, nullif(left(btrim(coalesce(r ->> 'hint', '')), 300), ''),
    nullif(left(btrim(coalesce(r ->> 'reason', '')), 600), ''), private.clean_art(r -> 'art'), private.clean_art(r -> 'art_solved'), nullif(left(coalesce(r ->> 'alt', ''), 900), ''),
    case when r ->> 'set_no' ~ '^\d{1,2}$' then (r ->> 'set_no')::int end, case when r ->> 'set_pos' ~ '^\d{1,3}$' then (r ->> 'set_pos')::int end
  from jsonb_array_elements(p_rows) r
  on conflict (code) do update set level = excluded.level, difficulty = excluded.difficulty, topic = excluded.topic, question = excluded.question, options = excluded.options, answer = excluded.answer, hint = excluded.hint,
    reason = excluded.reason, art = excluded.art, art_solved = excluded.art_solved, alt = excluded.alt, set_no = excluded.set_no, set_pos = excluded.set_pos
    where private.bank_questions.edited_at is null;
  select count(*) - v_all into v_new from private.bank_questions;
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'question_bank_loaded', 'bank_questions', null, jsonb_build_object('rows', jsonb_array_length(p_rows), 'new', v_new));
  return jsonb_build_object('ok', true, 'new', v_new, 'kept', v_kept);
end $$;
/* Corrects a question or switches it off. Quizzes that were already made keep their own copy. */
create or replace function public.staff_bank_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b private.bank_questions; v_opts jsonb;
begin
  if not private.quiz_staff() then return private.err(null, 'Your role cannot manage quizzes.'); end if;
  select * into b from private.bank_questions where code = p ->> 'code' for update;
  if not found then return private.err(null, 'Question not found.'); end if;
  if p ? 'question' then
    select jsonb_agg(left(btrim(o.t), 200) order by o.i) into v_opts from jsonb_array_elements_text(coalesce(p -> 'options', '[]'::jsonb)) with ordinality as o(t, i);
    if char_length(btrim(coalesce(p ->> 'question', ''))) < 4 then return private.err('question', 'The question is empty.'); end if;
    if v_opts is null or jsonb_array_length(v_opts) not between 2 and 6 or exists (select 1 from jsonb_array_elements_text(v_opts) o where o = '') then return private.err('options', 'Give 2 to 6 answers, none of them empty.'); end if;
    if (select count(distinct lower(o)) from jsonb_array_elements_text(v_opts) o) < jsonb_array_length(v_opts) then return private.err('options', 'Two answers are the same.'); end if;
    if coalesce((p ->> 'answer')::int, -1) not between 0 and jsonb_array_length(v_opts) - 1 then return private.err('options', 'Mark the right answer.'); end if;
    update private.bank_questions set question = left(btrim(p ->> 'question'), 600), options = v_opts, answer = (p ->> 'answer')::int, hint = nullif(left(btrim(coalesce(p ->> 'hint', '')), 300), ''),
      reason = nullif(left(btrim(coalesce(p ->> 'reason', '')), 600), ''), edited_at = now(), edited_by = (select auth.uid()) where code = b.code;
  end if;
  if p ? 'active' then update private.bank_questions set active = coalesce((p ->> 'active')::boolean, true) where code = b.code; end if;
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'bank_question_saved', 'bank_questions', b.code, p - 'art' - 'art_solved');
  return jsonb_build_object('ok', true, 'question', (select to_jsonb(x) - 'edited_by' - 'created_at' from private.bank_questions x where x.code = b.code));
end $$;

-- 7. Who may call what ---------------------------------------------------------------------------------------------------------------------
do $lock$
declare r record;
begin
  alter table private.bank_questions enable row level security;
  revoke all on private.bank_questions from public, anon, authenticated;
  for r in select p.oid::regprocedure as f, n.nspname as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where (n.nspname = 'private' and p.proname in ('class_no', 'quiz_for', 'quiz_draw', 'clean_art', 'attempt_review'))
              or (n.nspname = 'public' and p.proname in ('my_quizzes', 'quiz_start', 'staff_quiz_save', 'staff_quiz_action', 'staff_bank', 'staff_bank_load', 'staff_bank_save'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.f);
    if r.s = 'public' then execute format('grant execute on function %s to authenticated', r.f); end if;
  end loop;
end $lock$;
