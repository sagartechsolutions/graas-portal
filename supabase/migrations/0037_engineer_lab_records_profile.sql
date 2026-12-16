-- 0037 (17 Dec 2026, Sagar): GRAAS line on every resume; Robo Lab for college students and professionals; records of every
-- event and training (attendance, participants, count, photos; online and physical) and the data for the GRAAS profile;
-- staff can add a chapter's logo and a coordinator's photo themselves.

-- 1. Resume: the GRAAS line is no longer a choice ------------------------------------------------------------------------------
do $do$
declare s text := pg_get_functiondef('private.clean_resume_prefs(jsonb)'::regprocedure); t text;
begin
  t := replace(s, $a$'show_brand', coalesce((p ->> 'show_brand')::boolean, true),$a$, $b$'show_brand', true,$b$);
  if t = s then raise exception 'clean_resume_prefs'; end if;
  execute t;
end $do$;

-- 2. Robo Lab, engineer level -----------------------------------------------------------------------------------------------------
-- Five hands-on parts for paid college students and professionals. School students keep their own Robo Lab (0032).
create table if not exists private.pro_lab_players (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  level text not null default 'college' check (level in ('college', 'professional')),
  certificate_no text unique,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists private.pro_lab_progress (
  user_id uuid not null references private.pro_lab_players (user_id) on delete cascade,
  part text not null check (part in ('arm', 'control', 'plc', 'vision', 'cell')),
  first_right int not null default 0,
  asked int not null default 0,
  plays int not null default 1,
  completed_at timestamptz not null default now(),
  primary key (user_id, part)
);
alter table private.pro_lab_players enable row level security;
alter table private.pro_lab_progress enable row level security;
revoke all on private.pro_lab_players, private.pro_lab_progress from public, anon, authenticated;

create or replace function private.pro_lab_json(p_user uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('level', coalesce(l.level, private.member_audience(p_user)), 'certificate_no', l.certificate_no, 'completed_at', l.completed_at,
    'parts', coalesce((select jsonb_object_agg(s.part, jsonb_build_object('first_right', s.first_right, 'asked', s.asked, 'plays', s.plays, 'completed_at', s.completed_at))
                       from private.pro_lab_progress s where s.user_id = p_user), '{}'::jsonb))
  from (select 1) x left join private.pro_lab_players l on l.user_id = p_user
$$;

create or replace function public.pro_lab_state() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare u uuid := (select auth.uid());
begin
  if u is null or coalesce(private.member_audience(u), '') not in ('college', 'professional') then return private.err(null, 'This Robo Lab is for student and professional members.'); end if;
  return jsonb_build_object('ok', true, 'lab', private.pro_lab_json(u) || case when private.pro_lab_json(u) ->> 'certificate_no' is null then jsonb_build_object('level', private.member_audience(u)) else '{}'::jsonb end);
end $$;

create or replace function public.pro_lab_finish(p_part text, p_tasks int, p_right int, p_asked int) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare u uuid := (select auth.uid()); v_level text; a int := least(greatest(coalesce(p_asked, 0), 0), 30); n int; v_no text; v_new boolean := false;
begin
  v_level := private.member_audience(u);
  if u is null or coalesce(v_level, '') not in ('college', 'professional') then return private.err(null, 'This Robo Lab is for student and professional members.'); end if;
  if coalesce(p_part, '') not in ('arm', 'control', 'plc', 'vision', 'cell') then return private.err(null, 'Unknown part.'); end if;
  if coalesce(p_tasks, 0) < 3 then return private.err(null, 'Finish the three tasks on the bench first.'); end if;
  if a < 5 then return private.err(null, 'Please answer all the questions first.'); end if;
  insert into private.pro_lab_players (user_id, level) values (u, v_level) on conflict (user_id) do nothing;
  perform 1 from private.pro_lab_players where user_id = u for update;
  if not exists (select 1 from private.pro_lab_progress where user_id = u and part = p_part)
     and exists (select 1 from private.pro_lab_progress where user_id = u and completed_at > now() - interval '90 seconds') then
    return private.err(null, 'That was very quick. Wait a few seconds, then press Finish again.');
  end if;
  insert into private.pro_lab_progress as s (user_id, part, first_right, asked) values (u, p_part, least(greatest(coalesce(p_right, 0), 0), a), a)
  on conflict (user_id, part) do update set first_right = greatest(s.first_right, excluded.first_right), asked = greatest(s.asked, excluded.asked), plays = least(s.plays + 1, 100000);
  select count(*) into n from private.pro_lab_progress where user_id = u;
  if n = 5 and exists (select 1 from private.pro_lab_players where user_id = u and certificate_no is null) then
    loop
      v_no := 'GRAAS-RP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      exit when not exists (select 1 from private.pro_lab_players where certificate_no = v_no);
    end loop;
    update private.pro_lab_players set certificate_no = v_no, completed_at = now(), level = v_level where user_id = u;
    perform private.give_points(u, 'skill', 'robo-lab', private.reward_points('skill'), 'Robo Lab completed');
    v_new := true;
  end if;
  return jsonb_build_object('ok', true, 'lab', private.pro_lab_json(u), 'certificate_new', v_new);
end $$;

do $do$
declare s text; t text;
begin
  s := pg_get_functiondef('public.verify_certificate(text)'::regprocedure);
  t := replace(s, $a$  elsif v like 'GRAAS-QZ-%' then$a$, $b$  elsif v ~ '^GRAAS-RP-[0-9A-F]{8}$' then
    select jsonb_build_object('found', true, 'kind', 'lab', 'no', l.certificate_no, 'title', 'GRAAS Robo Lab, ' || case l.level when 'professional' then 'professional level' else 'engineering student level' end,
      'detail', 'All five hands-on parts completed', 'valid', true, 'on', (l.completed_at at time zone 'Asia/Kolkata')::date,
      'name', case when coalesce(private.is_minor(p.dob), false) then private.young_name(p.full_name) else p.full_name end) into r
    from private.pro_lab_players l join public.profiles p on p.id = l.user_id where l.certificate_no = v;
  elsif v like 'GRAAS-QZ-%' then$b$);
  if t = s then raise exception 'verify_certificate'; end if;
  execute t;

  s := pg_get_functiondef('public.staff_user_record(uuid)'::regprocedure);
  t := replace(s, $a$'skill', private.skill_json(p_user)$a$, $b$'skill', private.skill_json(p_user), 'pro_lab', private.pro_lab_json(p_user)$b$);
  if t = s then raise exception 'staff_user_record'; end if;
  execute t;

  -- a Robo Lab certificate fixes the name, like every other certificate
  s := pg_get_functiondef('private.lock_level(uuid)'::regprocedure);
  t := replace(s, $a$or exists (select 1 from private.lab_players l where l.user_id = p_user and l.certificate_no is not null) then 1$a$,
    $b$or exists (select 1 from private.lab_players l where l.user_id = p_user and l.certificate_no is not null)
      or exists (select 1 from private.pro_lab_players l where l.user_id = p_user and l.certificate_no is not null) then 1$b$);
  if t = s then raise exception 'lock_level'; end if;
  execute t;
end $do$;

-- 3. Records of events and training ---------------------------------------------------------------------------------------------------
-- One record for each event of the portal (made when it is first opened) and one for each activity held outside it.
create sequence if not exists private.activity_no_seq;
create table if not exists private.activities (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('GRAAS-ACT-' || lpad(nextval('private.activity_no_seq')::text, 5, '0')),
  event_id uuid unique references public.events (id) on delete cascade,
  title text, kind text, mode text check (mode in ('online', 'offline', 'hybrid')),
  days date[], timing text, hours numeric(6, 1),
  venue text, city text, state text, organiser text, partner text, trainer text, trainer_title text, audience text,
  summary text, outcomes text,
  headcount int check (headcount between 0 and 1000000),
  in_profile boolean not null default true,
  photo_ok boolean not null default false,
  created_by uuid, created_at timestamptz not null default now(), updated_by uuid, updated_at timestamptz not null default now(),
  removed_at timestamptz,
  check (event_id is not null or (title is not null and kind is not null and mode is not null and cardinality(days) > 0))
);
create table if not exists private.activity_people (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references private.activities (id) on delete cascade,
  name text not null, organisation text, detail text, phone text, email text,
  days date[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists activity_people_of on private.activity_people (activity_id);
create table if not exists private.activity_files (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references private.activities (id) on delete cascade,
  kind text not null check (kind in ('photo', 'sheet')),
  path text not null unique, caption text, cover boolean not null default false, sort int not null default 0,
  w int, h int, created_by uuid, created_at timestamptz not null default now()
);
create index if not exists activity_files_of on private.activity_files (activity_id);
alter table private.activities enable row level security;
alter table private.activity_people enable row level security;
alter table private.activity_files enable row level security;
revoke all on private.activities, private.activity_people, private.activity_files from public, anon, authenticated;
revoke all on sequence private.activity_no_seq from public, anon, authenticated;

create or replace function private.record_staff() returns boolean
language sql stable security definer set search_path to '' as $$
  select private.is_staff(array['event_manager', 'chapter_manager', 'membership_desk', 'communications']::public.staff_role[])
$$;
-- Staff keep every record. A chapter coordinator or expert keeps the records of the events they hosted.
create or replace function private.record_can(p_event uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select private.record_staff() or exists (select 1 from public.events e where e.id = p_event and e.status in ('approved', 'completed') and private.can_manage_event(e))
$$;
create or replace function private.record_folder(p_folder text) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from private.activities a where a.id::text = p_folder and a.removed_at is null and private.record_can(a.event_id))
$$;
create or replace function private.record_file_used(p_name text) returns boolean
language sql stable security definer set search_path to '' as $$ select exists (select 1 from private.activity_files f where f.path = p_name) $$;

create or replace function private.record_kind_label(p text) returns text language sql immutable set search_path to '' as $$
  select case p when 'training' then 'Training programme' when 'seminar' then 'Seminar' when 'outreach' then 'School or community outreach' when 'mou' then 'MoU signing' when 'other' then 'Activity'
    else private.event_kind_label(p) end
$$;

-- The card of one record: the event's own details where there is an event, the typed ones where there is not.
create or replace function private.record_json(p_event uuid, p_activity uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', a.id, 'event_id', e.id, 'ref', coalesce(e.ref, a.ref),
      'title', coalesce(e.title, a.title), 'kind', coalesce(e.kind, a.kind), 'kind_label', private.record_kind_label(coalesce(e.kind, a.kind)), 'mode', coalesce(e.mode, a.mode),
      'days', to_jsonb(d.days), 'timing', coalesce(a.timing, case when e.id is not null then to_char(e.starts_at at time zone 'Asia/Kolkata', 'FMHH12:MI am') || coalesce(' to ' || to_char(e.ends_at at time zone 'Asia/Kolkata', 'FMHH12:MI am'), '') end),
      'hours', a.hours, 'venue', coalesce(e.venue, a.venue), 'city', coalesce(e.city, a.city), 'state', a.state,
      'organiser', coalesce(a.organiser, case e.host_type when 'chapter' then (select private.chapter_label(c) from public.chapters c where c.id = e.chapter_id) when 'expert' then (select x.full_name from public.experts x where x.user_id = e.host_user) else 'GRAAS' end),
      'partner', a.partner, 'trainer', coalesce(a.trainer, e.speaker_name), 'trainer_title', coalesce(a.trainer_title, e.speaker_title), 'audience', a.audience,
      'summary', coalesce(a.summary, e.summary), 'outcomes', a.outcomes, 'headcount', a.headcount, 'in_profile', coalesce(a.in_profile, true), 'photo_ok', coalesce(a.photo_ok, false),
      'registered', n.reg, 'attended', n.att, 'listed', n.listed, 'present', n.present,
      'participants', greatest(coalesce(a.headcount, 0), n.att + n.present),
      'photos', n.photos, 'sheets', n.sheets,
      'cover', (select f.path from private.activity_files f where f.activity_id = a.id and f.kind = 'photo' order by f.cover desc, f.sort, f.created_at limit 1))
  from (select 1) one
  left join private.activities a on a.id = p_activity or (p_activity is null and p_event is not null and a.event_id = p_event)
  left join public.events e on e.id = coalesce(p_event, a.event_id)
  cross join lateral (select coalesce(a.days, (select array_agg(g::date order by g) from generate_series((e.starts_at at time zone 'Asia/Kolkata')::date,
      least(coalesce((e.ends_at at time zone 'Asia/Kolkata')::date, (e.starts_at at time zone 'Asia/Kolkata')::date), (e.starts_at at time zone 'Asia/Kolkata')::date + 30), interval '1 day') g)) as days) d
  cross join lateral (select
      (select count(*)::int from public.event_registrations r where r.event_id = e.id and r.status in ('registered', 'attended', 'absent')) as reg,
      (select count(*)::int from public.event_registrations r where r.event_id = e.id and r.status = 'attended') as att,
      (select count(*)::int from private.activity_people q where q.activity_id = a.id) as listed,
      (select count(*)::int from private.activity_people q where q.activity_id = a.id and cardinality(q.days) > 0) as present,
      (select count(*)::int from private.activity_files f where f.activity_id = a.id and f.kind = 'photo') as photos,
      (select count(*)::int from private.activity_files f where f.activity_id = a.id and f.kind = 'sheet') as sheets) n
$$;

-- All records: events that have started, and activities held outside the portal.
create or replace function public.records_list() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.record_staff() then return private.err(null, 'Your role cannot open the records.'); end if;
  return jsonb_build_object('ok', true, 'records', coalesce((select jsonb_agg(x.j order by x.j -> 'days' ->> 0 desc) from (
      select private.record_json(e.id, null) j from public.events e where e.status in ('approved', 'completed') and e.starts_at <= now()
      union all select private.record_json(null, a.id) from private.activities a where a.event_id is null and a.removed_at is null) x), '[]'::jsonb),
    'coming', (select count(*) from public.events e where e.status = 'approved' and e.starts_at > now()));
end $$;

-- One record with its people and files. The first opening of an event makes its record.
create or replace function public.record_open(p_id uuid default null, p_event uuid default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare a private.activities; e public.events;
begin
  if p_id is not null then select * into a from private.activities where id = p_id and removed_at is null; else select * into a from private.activities where event_id = p_event; end if;
  if not private.record_can(coalesce(a.event_id, p_event)) then return private.err(null, 'You cannot open this record.'); end if;
  if a.id is null then
    select * into e from public.events where id = p_event and status in ('approved', 'completed');
    if e.id is null then return private.err(null, 'Record not found.'); end if;
    if e.starts_at > now() then return private.err(null, 'The record opens when the event starts.'); end if;
    insert into private.activities (event_id, created_by) values (e.id, (select auth.uid())) on conflict (event_id) do update set updated_at = now() returning * into a;
  end if;
  return jsonb_build_object('ok', true, 'staff', private.record_staff(), 'record', private.record_json(a.event_id, a.id),
    'registrations', case when a.event_id is null then '[]'::jsonb else public.host_registrations(a.event_id) end,
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'name', q.name, 'organisation', q.organisation, 'detail', q.detail, 'phone', q.phone, 'email', q.email, 'days', to_jsonb(q.days)) order by lower(q.name), q.created_at)
                        from private.activity_people q where q.activity_id = a.id), '[]'::jsonb),
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'path', f.path, 'caption', f.caption, 'cover', f.cover, 'w', f.w, 'h', f.h) order by f.cover desc, f.sort, f.created_at)
                       from private.activity_files f where f.activity_id = a.id), '[]'::jsonb));
end $$;

create or replace function public.record_save(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare a private.activities; v_new boolean := p_id is null; v_days date[]; n int;
  t text := nullif(left(btrim(coalesce(p ->> 'title', '')), 160), ''); k text := p ->> 'kind'; m text := p ->> 'mode'; v_count text := nullif(btrim(coalesce(p ->> 'headcount', '')), ''); v_hours text := nullif(btrim(coalesce(p ->> 'hours', '')), '');
begin
  if v_new then
    if not private.record_staff() then return private.err(null, 'Only GRAAS staff can add an activity.'); end if;
  else
    select * into a from private.activities where id = p_id and removed_at is null for update;
    if a.id is null or not private.record_can(a.event_id) then return private.err(null, 'You cannot change this record.'); end if;
  end if;
  if a.event_id is null then
    if char_length(coalesce(t, '')) < 5 then return private.err('title', 'Give the activity a title of at least 5 letters.'); end if;
    if coalesce(k, '') not in ('training', 'workshop', 'seminar', 'webinar', 'live_session', 'lecture', 'conference', 'competition', 'meetup', 'industrial_visit', 'outreach', 'mou', 'other') then return private.err('kind', 'Choose the kind of activity.'); end if;
    if coalesce(m, '') not in ('online', 'offline', 'hybrid') then return private.err('mode', 'Choose online, at a place, or both.'); end if;
    begin
      select array_agg(distinct x::date order by x::date) into v_days from jsonb_array_elements_text(case when jsonb_typeof(p -> 'days') = 'array' then p -> 'days' else '[]'::jsonb end) x;
    exception when others then return private.err('days', 'Check the dates.'); end;
    if coalesce(cardinality(v_days), 0) = 0 then return private.err('days', 'Give the date.'); end if;
    if cardinality(v_days) > 60 then return private.err('days', 'One record holds up to 60 days. Make a second record for the rest.'); end if;
    if v_days[cardinality(v_days)] > private.today() then return private.err('days', 'The date has not come yet. Announce a coming event under Events and experts; its record opens when it starts.'); end if;
    if v_days[1] < date '2000-01-01' then return private.err('days', 'Check the date.'); end if;
  end if;
  if v_count is not null and (v_count !~ '^[0-9]{1,6}$') then return private.err('headcount', 'Write the number of participants in figures.'); end if;
  if v_hours is not null and (v_hours !~ '^[0-9]{1,4}(\.[0-9])?$') then return private.err('hours', 'Write the hours in figures, for example 6 or 2.5.'); end if;
  if v_new then
    insert into private.activities (title, kind, mode, days, created_by) values (t, k, m, v_days, (select auth.uid())) returning * into a;
  end if;
  update private.activities set
    title = case when a.event_id is null then t end, kind = case when a.event_id is null then k end, mode = case when a.event_id is null then m end, days = case when a.event_id is null then v_days else days end,
    timing = nullif(left(btrim(coalesce(p ->> 'timing', '')), 60), ''), hours = v_hours::numeric,
    venue = case when a.event_id is null then nullif(left(btrim(coalesce(p ->> 'venue', '')), 200), '') end, city = case when a.event_id is null then nullif(left(btrim(coalesce(p ->> 'city', '')), 80), '') end,
    state = nullif(left(btrim(coalesce(p ->> 'state', '')), 80), ''), organiser = nullif(left(btrim(coalesce(p ->> 'organiser', '')), 160), ''), partner = nullif(left(btrim(coalesce(p ->> 'partner', '')), 200), ''),
    trainer = nullif(left(btrim(coalesce(p ->> 'trainer', '')), 160), ''), trainer_title = nullif(left(btrim(coalesce(p ->> 'trainer_title', '')), 160), ''), audience = nullif(left(btrim(coalesce(p ->> 'audience', '')), 200), ''),
    summary = nullif(left(btrim(coalesce(p ->> 'summary', '')), 2000), ''), outcomes = nullif(left(btrim(coalesce(p ->> 'outcomes', '')), 1500), ''), headcount = v_count::int,
    photo_ok = coalesce((p ->> 'photo_ok')::boolean, photo_ok),
    in_profile = case when private.record_staff() then coalesce((p ->> 'in_profile')::boolean, in_profile) else in_profile end,
    updated_by = (select auth.uid()), updated_at = now()
  where id = a.id;
  -- attendance on a day that is no longer part of the activity goes with it
  if a.event_id is null and not v_new then
    update private.activity_people q set days = array(select x from unnest(q.days) x where x = any (v_days) order by x) where q.activity_id = a.id and not (q.days <@ v_days);
  end if;
  return jsonb_build_object('ok', true, 'id', a.id, 'record', private.record_json(a.event_id, a.id));
end $$;

-- People who were there without registering on the portal. The same person is not added twice.
create or replace function public.record_people_add(p_id uuid, p_rows jsonb, p_present boolean default true) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare a private.activities; v_days date[]; n int; v_total int; v_same int := 0;
begin
  select * into a from private.activities where id = p_id and removed_at is null for update;
  if a.id is null or not private.record_can(a.event_id) then return private.err(null, 'You cannot change this record.'); end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then return private.err(null, 'There are no names to add.'); end if;
  if jsonb_array_length(p_rows) > 2000 then return private.err(null, 'Add up to 2,000 people at a time.'); end if;
  if (select count(*) from private.activity_people where activity_id = a.id) + jsonb_array_length(p_rows) > 5000 then return private.err(null, 'One record holds up to 5,000 names.'); end if;
  select array(select x::date from jsonb_array_elements_text(private.record_json(a.event_id, a.id) -> 'days') x) into v_days;
  select count(*) into v_total from jsonb_array_elements(p_rows) x where char_length(btrim(coalesce(x ->> 'name', ''))) >= 2;
  with raw as (
    select distinct on (lower(btrim(x ->> 'name')), coalesce(nullif(right(regexp_replace(coalesce(x ->> 'phone', ''), '\D', '', 'g'), 10), ''), lower(btrim(coalesce(x ->> 'email', ''))), ''), lower(btrim(coalesce(x ->> 'organisation', ''))))
      left(regexp_replace(btrim(x ->> 'name'), '\s+', ' ', 'g'), 100) as name, nullif(left(btrim(coalesce(x ->> 'organisation', '')), 160), '') as organisation, nullif(left(btrim(coalesce(x ->> 'detail', '')), 120), '') as detail,
      nullif(left(regexp_replace(coalesce(x ->> 'phone', ''), '\D', '', 'g'), 15), '') as phone, nullif(left(lower(btrim(coalesce(x ->> 'email', ''))), 160), '') as email
    from jsonb_array_elements(p_rows) x where char_length(btrim(coalesce(x ->> 'name', ''))) >= 2),
  fresh as (
    select r.* from raw r
    where not exists (select 1 from private.activity_people q where q.activity_id = a.id and lower(q.name) = lower(r.name)
                        and coalesce(right(q.phone, 10), q.email, '') = coalesce(right(r.phone, 10), r.email, '') and lower(coalesce(q.organisation, '')) = lower(coalesce(r.organisation, '')))
      and not exists (select 1 from public.event_registrations g join public.profiles p on p.id = g.user_id where g.event_id = a.event_id and g.status in ('registered', 'attended', 'absent')
                        and ((r.email is not null and lower(p.email) = r.email) or (r.phone is not null and right(p.phone, 10) = right(r.phone, 10) and lower(p.full_name) = lower(r.name))))),
  done as (
    insert into private.activity_people (activity_id, name, organisation, detail, phone, email, days)
    select a.id, name, organisation, detail, phone, email, case when coalesce(p_present, true) then v_days else '{}'::date[] end from fresh returning 1)
  select count(*) into n from done;
  return jsonb_build_object('ok', true, 'added', n, 'same', v_total - n);
end $$;

-- Attendance on one day, or on every day when no day is given.
create or replace function public.record_people_mark(p_id uuid, p_ids uuid[], p_present boolean, p_day date default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare a private.activities; v_days date[]; n int;
begin
  select * into a from private.activities where id = p_id and removed_at is null;
  if a.id is null or not private.record_can(a.event_id) then return private.err(null, 'You cannot change this record.'); end if;
  select array(select x::date from jsonb_array_elements_text(private.record_json(a.event_id, a.id) -> 'days') x) into v_days;
  if p_day is not null then
    if not (p_day = any (v_days)) then return private.err(null, 'The activity was not held on that day.'); end if;
    v_days := array[p_day];
  end if;
  update private.activity_people q set days = case when p_present then array(select distinct x from unnest(q.days || v_days) x order by x) else array(select x from unnest(q.days) x where not (x = any (v_days)) order by x) end
  where q.activity_id = a.id and q.id = any (coalesce(p_ids, '{}'));
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'updated', n);
end $$;
create or replace function public.record_people_remove(p_id uuid, p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare a private.activities; n int;
begin
  select * into a from private.activities where id = p_id and removed_at is null;
  if a.id is null or not private.record_can(a.event_id) then return private.err(null, 'You cannot change this record.'); end if;
  delete from private.activity_people where activity_id = a.id and id = any (coalesce(p_ids, '{}'));
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'removed', n);
end $$;

create or replace function public.record_file_add(p_id uuid, p_kind text, p_path text, p_caption text default null, p_w int default null, p_h int default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare a private.activities; f private.activity_files;
begin
  select * into a from private.activities where id = p_id and removed_at is null for update;
  if a.id is null or not private.record_can(a.event_id) then return private.err(null, 'You cannot change this record.'); end if;
  if p_kind = 'photo' and coalesce(p_path, '') !~ ('^' || a.id || '/photo-[0-9]{10,18}\.jpg$') or p_kind = 'sheet' and coalesce(p_path, '') !~ ('^' || a.id || '/sheet-[0-9]{10,18}\.(pdf|jpg|png)$') or p_kind not in ('photo', 'sheet')
     or not private.file_there('activity-files', p_path) then return private.err(null, 'The file did not finish uploading. Please try again.'); end if;
  if p_kind = 'photo' and not a.photo_ok then return private.err(null, 'First confirm that the people in the photos agreed to be shown.'); end if;
  if (select count(*) from private.activity_files where activity_id = a.id) >= 40 then return private.err(null, 'One record holds up to 40 files.'); end if;
  insert into private.activity_files (activity_id, kind, path, caption, w, h, sort, created_by)
  values (a.id, p_kind, p_path, nullif(left(btrim(coalesce(p_caption, '')), 140), ''), p_w, p_h, (select coalesce(max(sort), 0) + 1 from private.activity_files where activity_id = a.id), (select auth.uid())) returning * into f;
  return jsonb_build_object('ok', true, 'id', f.id);
end $$;
create or replace function public.record_file_save(p_file uuid, p_caption text default null, p_cover boolean default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare f private.activity_files; a private.activities;
begin
  select * into f from private.activity_files where id = p_file; select * into a from private.activities where id = f.activity_id and removed_at is null;
  if a.id is null or not private.record_can(a.event_id) then return private.err(null, 'You cannot change this record.'); end if;
  if p_cover then update private.activity_files set cover = (id = f.id) where activity_id = a.id; end if;
  if p_caption is not null then update private.activity_files set caption = nullif(left(btrim(p_caption), 140), '') where id = f.id; end if;
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.record_file_remove(p_file uuid) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare f private.activity_files; a private.activities;
begin
  select * into f from private.activity_files where id = p_file; select * into a from private.activities where id = f.activity_id and removed_at is null;
  if a.id is null or not private.record_can(a.event_id) then return private.err(null, 'You cannot change this record.'); end if;
  delete from private.activity_files where id = f.id;
  return jsonb_build_object('ok', true, 'path', f.path);
end $$;
create or replace function public.record_remove(p_id uuid) returns jsonb
language plpgsql security definer set search_path to '' as $$
begin
  if not private.is_staff(array['event_manager']::public.staff_role[]) then return private.err(null, 'Only the event manager or a super admin can remove a record.'); end if;
  update private.activities set removed_at = now(), updated_by = (select auth.uid()) where id = p_id and event_id is null and removed_at is null;
  if not found then return private.err(null, 'Only an activity that was typed in can be removed. The record of a portal event stays.'); end if;
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'record_removed', 'activities', p_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

-- 4. Everything the GRAAS profile is made from. Only counts and public names: no phone, email or list of participants. ---------------------
create or replace function public.graas_profile(p_from date default null, p_to date default null) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare v_from date := coalesce(p_from, date '2000-01-01'); v_to date := coalesce(p_to, private.today());
begin
  if not private.record_staff() then return private.err(null, 'Your role cannot make the GRAAS profile.'); end if;
  return jsonb_build_object('ok', true, 'as_of', private.today(),
    'org', (select value from public.site_settings where key = 'org'),
    'members', (select jsonb_build_object('total', count(*), 'students', count(*) filter (where pl.audience = 'student' and pl.code <> 'school-student'), 'school_students', count(*) filter (where pl.code = 'school-student'),
        'professionals', count(*) filter (where pl.audience = 'professional'), 'institutions', count(*) filter (where pl.audience = 'institution'), 'industries', count(*) filter (where pl.audience = 'industry'),
        'cities', count(distinct lower(btrim(p.city))) filter (where nullif(btrim(p.city), '') is not null))
      from public.memberships m join public.membership_plans pl on pl.id = m.plan_id join public.profiles p on p.id = m.user_id
      where m.status = 'active' and (m.ends_on is null or m.ends_on >= private.today())),
    'chapters', coalesce((select jsonb_agg(jsonb_build_object('label', private.chapter_label(c), 'institution', c.institution, 'branch', case when c.branch = 'Other' then c.branch_other else c.branch end, 'kind', c.kind, 'city', c.city, 'state', c.state, 'code', c.code,
        'since', (c.approved_at at time zone 'Asia/Kolkata')::date, 'members', (select count(*) from public.chapter_members r where r.chapter_id = c.id and r.status = 'active')) order by c.approved_at)
      from public.chapters c where c.status = 'approved' and c.removed_at is null and (c.valid_until is null or c.valid_until >= private.today())), '[]'::jsonb),
    'organisations', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(m.organisation, p.organisation), 'kind', pl.audience) order by pl.audience, coalesce(m.organisation, p.organisation))
      from public.memberships m join public.membership_plans pl on pl.id = m.plan_id join public.profiles p on p.id = m.user_id
      where m.status = 'active' and (m.ends_on is null or m.ends_on >= private.today()) and pl.audience in ('institution', 'industry') and coalesce(m.organisation, p.organisation) is not null), '[]'::jsonb),
    'experts', coalesce((select jsonb_agg(jsonb_build_object('name', x.full_name, 'headline', x.headline, 'organisation', x.organisation) order by x.full_name) from public.experts x where x.status = 'approved'), '[]'::jsonb),
    'certificates', (select jsonb_build_object(
        'events', (select count(*) from public.event_registrations g join public.events e on e.id = g.event_id where g.status = 'attended' and e.certificate and (e.starts_at at time zone 'Asia/Kolkata')::date between v_from and v_to),
        'quizzes', (select count(*) from private.quiz_attempts t where t.certificate_no is not null and (t.submitted_at at time zone 'Asia/Kolkata')::date between v_from and v_to),
        'learning', (select count(*) from private.skill_players where certificate_no is not null and (completed_at at time zone 'Asia/Kolkata')::date between v_from and v_to)
                  + (select count(*) from private.lab_players where certificate_no is not null and (completed_at at time zone 'Asia/Kolkata')::date between v_from and v_to)
                  + (select count(*) from private.pro_lab_players where certificate_no is not null and (completed_at at time zone 'Asia/Kolkata')::date between v_from and v_to),
        'awards', (select count(*) from private.awards where withdrawn_at is null and awarded_on between v_from and v_to))),
    'records', coalesce((select jsonb_agg(x.j || jsonb_build_object('files', coalesce((select jsonb_agg(jsonb_build_object('path', f.path, 'caption', f.caption, 'w', f.w, 'h', f.h) order by f.cover desc, f.sort, f.created_at)
            from private.activity_files f where f.activity_id = (x.j ->> 'id')::uuid and f.kind = 'photo'), '[]'::jsonb)) order by x.j -> 'days' ->> 0 desc)
      from (select private.record_json(e.id, null) j from public.events e where e.status in ('approved', 'completed') and e.starts_at <= now()
            union all select private.record_json(null, a.id) from private.activities a where a.event_id is null and a.removed_at is null) x
      where (x.j ->> 'in_profile')::boolean and (x.j -> 'days' ->> 0)::date between v_from and v_to), '[]'::jsonb));
end $$;

-- Photos and attendance sheets: a private folder for each record.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('activity-files', 'activity-files', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf']) on conflict (id) do nothing;
create policy activity_files_select on storage.objects for select to authenticated using (bucket_id = 'activity-files' and private.record_folder((storage.foldername(name))[1]));
create policy activity_files_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'activity-files' and name ~ '^[0-9a-f-]{36}/(photo-[0-9]{10,18}\.jpg|sheet-[0-9]{10,18}\.(pdf|jpg|png))$' and private.record_folder((storage.foldername(name))[1])
  and private.folder_room('activity-files', (storage.foldername(name))[1], 45));
create policy activity_files_delete on storage.objects for delete to authenticated using (
  bucket_id = 'activity-files' and private.record_folder((storage.foldername(name))[1]) and not private.record_file_used(name));

-- 5. Staff add the logo or the photo when it reached them another way -------------------------------------------------------------------
create or replace function public.staff_chapter_logo(p_id uuid, p_path text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare c public.chapters;
begin
  if not private.is_staff(array['chapter_manager', 'membership_desk']::public.staff_role[]) then return private.err(null, 'Your role cannot manage chapters.'); end if;
  select * into c from public.chapters where id = p_id for update;
  if c.id is null then return private.err(null, 'Chapter not found.'); end if;
  if p_path is not null and (p_path !~ ('^' || c.id || '/logo-[0-9]{10,16}\.(png|jpg)$') or not private.file_there('chapter-docs', p_path)) then return private.err(null, 'The logo did not finish uploading. Please try again.'); end if;
  update public.chapters set logo_path = p_path, logo_at = case when p_path is not null then now() end where id = c.id;
  return jsonb_build_object('ok', true, 'old', case when c.logo_path is distinct from p_path then c.logo_path end);
end $$;
create or replace function public.staff_set_photo(p_user uuid) returns jsonb
language plpgsql security definer set search_path to '' as $$
begin
  if not private.is_staff(array['membership_desk']::public.staff_role[]) then return private.err(null, 'Your role cannot change photos.'); end if;
  if not private.file_there('member-photos', p_user || '/photo.jpg', now() - interval '10 minutes') then return private.err(null, 'The photo did not finish uploading. Please try again.'); end if;
  update public.profiles set photo_updated_at = now() where id = p_user;
  if not found then return private.err(null, 'This person was not found.'); end if;
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'photo_set_by_staff', 'profiles', p_user::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;
alter policy chapter_docs_insert on storage.objects with check (
  bucket_id = 'chapter-docs' and not private.file_held(bucket_id, name) and private.folder_room('chapter-docs', (storage.foldername(name))[1], 25)
  and ((name ~ '^[0-9a-f-]{36}/logo-[0-9]{10,16}\.(jpg|png)$' and private.is_staff(array['chapter_manager', 'membership_desk']::public.staff_role[]))
    or (storage.foldername(name))[1] in (select c.id::text from public.chapters c where c.head_user = (select auth.uid())
        and (c.status in ('draft', 'rejected')
          or (c.status = 'approved' and (name ~ '/new-letter-[0-9]{10,16}\.(pdf|jpg|png)$' or name ~ '/new-logo-[0-9]{10,16}\.(jpg|png)$'
              or (c.certificate_opened_at is null and name ~ '/logo-[0-9]{10,16}\.(jpg|png)$')))))));

-- 6. Access --------------------------------------------------------------------------------------------------------------------------------
do $do$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('pro_lab_json', 'record_staff', 'record_can', 'record_folder', 'record_file_used', 'record_kind_label', 'record_json'))
       or (n.nspname = 'public' and p.proname in ('pro_lab_state', 'pro_lab_finish', 'records_list', 'record_open', 'record_save', 'record_people_add', 'record_people_mark', 'record_people_remove', 'record_file_add', 'record_file_save',
            'record_file_remove', 'record_remove', 'graas_profile', 'staff_chapter_logo', 'staff_set_photo')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' or f.proname in ('record_folder', 'record_file_used') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $do$;
