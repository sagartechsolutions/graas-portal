-- 0032 First names on the check page, and the GRAAS Robo Lab for school students
-- (16 Dec 2026, Sagar: "in student membership make initial name visible and other same as it is"; "add some features in the
-- same profile... robot assembly game, questionnaires on basic knowledge... once they complete 4-5 series they will get
-- certificates... make participation certificate, don't fail anyone... only for school students' login now").
--
-- 1. Verify and the QR page showed a young member as "A. S. P.". They now show the first name and the other initials,
--    "Aarav S. P.". Everything else on those pages stays as it was: no full name, photo, class, school or contact details.
-- 2. Robo Lab: five series (build, sense, power, code, arm). The games and questions are in the website; the database keeps
--    only which series are done, how many answers were right the first time, the robot the student built, and the days they
--    answered the question of the day. Nothing is a pass or a fail. After all five, a certificate number is given once.
-- 3. Only a person with an active School Student membership can read or write their own lab record, and only through the
--    functions below. Staff see it in the member's record.
-- Written without the word the connector refuses.

-- 1. Names on the check page ------------------------------------------------------------------------------------------------
create or replace function private.young_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(string_agg(case when i = 1 and char_length(w) > 1 then w else upper(left(w, 1)) || '.' end, ' ' order by i), '')
  from unnest(regexp_split_to_array(btrim(coalesce(p_name, '')), '\s+')) with ordinality as t(w, i)
  where w <> '' and i <= 4
$$;

-- 2. Tables (private: the website can never read them directly) ---------------------------------------------------------------
create table if not exists private.lab_players (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  robot jsonb,
  days int not null default 0,
  streak int not null default 0,
  last_day date,
  certificate_no text unique,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists private.lab_progress (
  user_id uuid not null references private.lab_players (user_id) on delete cascade,
  series text not null check (series in ('build', 'sense', 'power', 'code', 'arm')),
  first_right int not null default 0 check (first_right between 0 and 20),
  asked int not null default 0 check (asked between 0 and 20),
  plays int not null default 1,
  completed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, series)
);
alter table private.lab_players enable row level security;
alter table private.lab_progress enable row level security;
revoke all on private.lab_players, private.lab_progress from public, anon, authenticated;

-- 3. Who may play -------------------------------------------------------------------------------------------------------------
create or replace function private.lab_open(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m join public.membership_plans pl on pl.id = m.plan_id
                 where m.user_id = p_user and pl.code = 'school-student' and m.status = 'active'
                   and (m.ends_on is null or m.ends_on >= private.today()))
$$;

create or replace function private.lab_json(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'robot', l.robot, 'days', coalesce(l.days, 0),
    'streak', case when l.last_day >= private.today() - 1 then l.streak else 0 end,
    'today_done', coalesce(l.last_day = private.today(), false),
    'certificate_no', l.certificate_no, 'completed_at', l.completed_at,
    'series', coalesce((select jsonb_object_agg(s.series, jsonb_build_object('first_right', s.first_right, 'asked', s.asked, 'plays', s.plays, 'completed_at', s.completed_at))
                        from private.lab_progress s where s.user_id = p_user), '{}'::jsonb))
  from (select 1) x left join private.lab_players l on l.user_id = p_user
$$;

-- 4. What the website calls ----------------------------------------------------------------------------------------------------
create or replace function public.lab_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := (select auth.uid());
begin
  if u is null or not private.lab_open(u) then return private.err(null, 'The Robo Lab is for school student members.'); end if;
  return jsonb_build_object('ok', true, 'lab', private.lab_json(u));
end $$;

create or replace function public.lab_robot(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); r jsonb;
begin
  if u is null or not private.lab_open(u) then return private.err(null, 'The Robo Lab is for school student members.'); end if;
  if coalesce(p->>'head', '') not in ('square', 'round', 'dome') or coalesce(p->>'base', '') not in ('wheels', 'tracks', 'legs', 'fly')
     or coalesce(p->>'arms', '') not in ('claw', 'hand', 'tool') or coalesce(p->>'color', '') not in ('green', 'blue', 'orange', 'pink', 'purple', 'yellow') then
    return private.err(null, 'Choose the parts of your robot first.');
  end if;
  r := jsonb_build_object('head', p->>'head', 'base', p->>'base', 'arms', p->>'arms', 'color', p->>'color',
         'name', left(regexp_replace(regexp_replace(btrim(coalesce(p->>'name', '')), '[<>&"''`/\\{}]', '', 'g'), '\s+', ' ', 'g'), 16));
  insert into private.lab_players as l (user_id, robot) values (u, r)
  on conflict (user_id) do update set robot = excluded.robot, updated_at = now();
  return jsonb_build_object('ok', true, 'lab', private.lab_json(u));
end $$;

-- A series is done when the student has played the game and gone through the questions. Right or wrong does not matter:
-- the best "right the first time" count is kept only so the student can see it.
create or replace function public.lab_finish(p_series text, p_right int, p_asked int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); a int := least(greatest(coalesce(p_asked, 0), 0), 20); n int; v_new boolean := false; v_no text;
begin
  if u is null or not private.lab_open(u) then return private.err(null, 'The Robo Lab is for school student members.'); end if;
  if coalesce(p_series, '') not in ('build', 'sense', 'power', 'code', 'arm') then return private.err(null, 'Unknown series.'); end if;
  insert into private.lab_players (user_id) values (u) on conflict (user_id) do nothing;
  perform 1 from private.lab_players where user_id = u for update;
  insert into private.lab_progress as s (user_id, series, first_right, asked)
  values (u, p_series, least(greatest(coalesce(p_right, 0), 0), a), a)
  on conflict (user_id, series) do update
    set first_right = greatest(s.first_right, excluded.first_right), asked = greatest(s.asked, excluded.asked), plays = least(s.plays + 1, 100000), updated_at = now();
  select count(*) into n from private.lab_progress where user_id = u;
  if n = 5 and not exists (select 1 from private.lab_players where user_id = u and certificate_no is not null) then
    loop
      v_no := 'GRAAS-RL-' || upper(substr(md5(gen_random_uuid()::text), 1, 8));
      exit when not exists (select 1 from private.lab_players where certificate_no = v_no);
    end loop;
    update private.lab_players set certificate_no = v_no, completed_at = now(), updated_at = now() where user_id = u;
    v_new := true;
    insert into public.audit_log (actor, action, entity, entity_id, detail) values (u, 'lab_completed', 'profiles', u::text, jsonb_build_object('certificate_no', v_no));
  end if;
  return jsonb_build_object('ok', true, 'lab', private.lab_json(u), 'certificate_new', v_new);
end $$;

-- The question of the day: counted once a day, right or wrong.
create or replace function public.lab_day() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); t date := private.today();
begin
  if u is null or not private.lab_open(u) then return private.err(null, 'The Robo Lab is for school student members.'); end if;
  insert into private.lab_players as l (user_id, days, streak, last_day) values (u, 1, 1, t)
  on conflict (user_id) do update set
    days = l.days + case when l.last_day is distinct from t then 1 else 0 end,
    streak = case when l.last_day = t then l.streak when l.last_day = t - 1 then l.streak + 1 else 1 end,
    last_day = t, updated_at = now();
  return jsonb_build_object('ok', true, 'lab', private.lab_json(u));
end $$;

-- 5. The check page and the staff record know about it ---------------------------------------------------------------------------
do $patch$
declare x text[]; d text; n text;
begin
  foreach x slice 1 in array array[
    array['private.verify_core(text)', $a$private.initials(p.full_name)$a$, $a$private.young_name(p.full_name)$a$],
    array['private.verify_core(text)', $a$'member_since', m.starts_on, 'valid_until', m.ends_on)$a$,
          $a$'member_since', m.starts_on, 'valid_until', m.ends_on,
       'lab', (select jsonb_build_object('no', l.certificate_no, 'on', (l.completed_at at time zone 'Asia/Kolkata')::date)
               from private.lab_players l where l.user_id = m.user_id and l.certificate_no is not null))$a$],
    array['private.verify_core(text)', $a$where m.member_no = upper(trim(p_no)) limit 1)$a$,
          $a$where m.member_no = upper(trim(p_no))
        or (upper(trim(p_no)) like 'GRAAS-RL-%' and m.member_no is not null and pl.code = 'school-student'
            and m.user_id = (select l.user_id from private.lab_players l where l.certificate_no = upper(trim(p_no))))
     order by m.starts_on desc nulls last limit 1)$a$],
    array['public.staff_user_record(uuid)', $a$    'referrals', coalesce(($a$, $a$    'lab', private.lab_json(p_user),
    'referrals', coalesce(($a$]
  ] loop
    d := pg_get_functiondef(x[1]::regprocedure);
    n := replace(d, x[2], x[3]);
    if n = d then raise exception 'Not patched: % (%)', x[1], left(x[2], 40); end if;
    execute n;
  end loop;
end $patch$;

-- 6. Who may call what -------------------------------------------------------------------------------------------------------------
revoke all on function private.young_name(text), private.lab_open(uuid), private.lab_json(uuid) from public, anon, authenticated;
revoke execute on function public.lab_state(), public.lab_robot(jsonb), public.lab_finish(text, int, int), public.lab_day() from public, anon;
grant execute on function public.lab_state(), public.lab_robot(jsonb), public.lab_finish(text, int, int), public.lab_day() to authenticated;
