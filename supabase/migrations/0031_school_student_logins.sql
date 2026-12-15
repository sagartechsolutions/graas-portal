-- 0031 School students: login without an email, own member type everywhere, counted as students
-- (16 Dec 2026, Sagar: "for school students certificates should be different; they can't sign up themselves; no need of an
-- email id if they don't have one, so the school's email is acceptable for many students; remove unnecessary fields from
-- the school student's login; create a simpler user id from the data; mention School Student as member type on the
-- certificate, but count them as normal students everywhere").
--
-- 1. User ID. Every school student added from now on signs in with a simple user ID made from the name, for example
--    aarav.patil (aarav.patil2 when taken). Supabase needs an email-shaped login, so the login is stored as
--    <user id>@student.graas.org.in. That address receives no mail and is never shown or written to.
--    profiles.email stays empty for these accounts, so password reset by email, "email already used" checks and chapter
--    coordinator look-ups can never pick a school student by mistake.
-- 2. Contact email. Optional, and may repeat: profiles.contact_email and chapter_members.contact_email. Messages for the
--    student go there; a news broadcast goes to each shared address once.
-- 3. Login slips. A coordinator or GRAAS staff can make new first passwords for their school students and print them.
--    Passwords are returned once by the server function and never stored.
-- 4. Staff can add a school student directly (free, active at once), or move a free Student member to School Student.
-- 5. A member who signed up for a paid type can no longer turn into a school student from the Account form.
-- 6. Counts: school students are part of "Students" on the dashboard and in the public numbers.
-- Written without the word the connector refuses.

-- 1. Columns ------------------------------------------------------------------------------------------------------------
alter table public.profiles add column if not exists login_id text;
alter table public.profiles add column if not exists contact_email text;
alter table public.chapter_members add column if not exists login_id text;
alter table public.chapter_members add column if not exists contact_email text;
create unique index if not exists profiles_login_id on public.profiles (login_id) where login_id is not null;
create unique index if not exists chapter_members_login_id on public.chapter_members (login_id) where login_id is not null;

-- 2. User IDs -----------------------------------------------------------------------------------------------------------
create or replace function private.student_login_email(p_login text) returns text
language sql immutable set search_path = '' as $$ select lower(p_login) || '@student.graas.org.in' $$;

-- "Master Aarav S. Patil" gives aarav.patil; a name with no Latin letters gives student.
create or replace function private.login_base(p_name text) returns text
language sql immutable set search_path = '' as $$
  with w as (
    select array_agg(s.x order by s.i) a from (
      select regexp_replace(u.t, '[^a-z]', '', 'g') x, u.i
      from unnest(regexp_split_to_array(
             lower(regexp_replace(trim(coalesce(p_name, '')), '^(master|miss|mrs|mr|ms|kumari|kumar|kum|ku|shri|smt)\.?\s+(?=\S+\s)', '', 'i')), '\s+'))
           with ordinality u(t, i)) s
    where char_length(s.x) > 1)
  select case when w.a is null then 'student'
              when cardinality(w.a) = 1 then left(w.a[1], 18)
              else left(w.a[1], 14) || '.' || left(w.a[cardinality(w.a)], 14) end
  from w
$$;

create or replace function private.new_login_id(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare b text := private.login_base(p_name); v text; n int := 1;
begin
  perform pg_advisory_xact_lock(hashtext('graas.login_id'));
  loop
    v := case when n = 1 and b <> 'student' then b else b || n end;
    exit when not exists (select 1 from public.profiles p where p.login_id = v)
          and not exists (select 1 from public.chapter_members r where r.login_id = v)
          and not exists (select 1 from auth.users u where u.email = private.student_login_email(v));
    n := n + 1;
  end loop;
  return v;
end $$;

-- A user-ID login never puts its internal address on the profile, and never picks up a staff invitation.
create or replace function private.handle_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_student boolean := coalesce(new.email, '') like '%@student.graas.org.in';
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, case when v_student then null else new.email end, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'))
  on conflict (id) do update set email = excluded.email;
  if new.email_confirmed_at is not null and not v_student
     and coalesce(new.raw_app_meta_data->>'via', '') not in ('member_signup', 'chapter_roster', 'chapter_head', 'expert_signup', 'admin_created', 'chapter_transfer', 'school_student') then
    insert into public.staff_members (user_id, role)
    select new.id, i.role from private.admin_invites i where lower(i.email) = lower(new.email)
    on conflict (user_id) do nothing;
  end if;
  return new;
end $$;

-- 3. Checking one student row: a school student needs no email, and an email given may be shared -------------------------
create or replace function private.roster_row(c public.chapters, r jsonb, o jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_name text := left(regexp_replace(trim(coalesce(r->>'full_name', '')), '\s+', ' ', 'g'), 80);
  v_email text := lower(trim(coalesce(r->>'email', '')));
  v_phone text := right(regexp_replace(coalesce(r->>'phone', ''), '\D', '', 'g'), 10);
  v_gphone text := right(regexp_replace(coalesce(r->>'guardian_phone', ''), '\D', '', 'g'), 10);
  v_gname text := left(regexp_replace(trim(coalesce(r->>'guardian_name', '')), '\s+', ' ', 'g'), 80);
  v_year text := nullif(trim(coalesce(r->>'study_year', '')), '');
  v_gender text := nullif(trim(coalesce(r->>'gender', '')), '');
  v_dob date; v_course text; v_branch text; v_bother text; v_det jsonb; v_chk jsonb; v_minor boolean;
begin
  if char_length(v_name) < 2 then return private.err('full_name', 'Enter the student''s full name.'); end if;
  if c.kind = 'school' then
    if v_email <> '' and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then
      return private.err('email', 'Check the email, or leave it blank. The school''s email can be used for many students.');
    end if;
    if v_email like '%@student.graas.org.in' then return private.err('email', 'Leave the email blank if the student has none.'); end if;
  else
    if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then return private.err('email', 'Enter a valid email. The student''s login is sent to it.'); end if;
    if exists (select 1 from public.profiles where lower(email) = v_email) or exists (select 1 from auth.users where lower(email) = v_email) then
      return private.err('email', 'This email already has a GRAAS account. Use a different email for this student.');
    end if;
    if exists (select 1 from public.chapter_members where lower(email) = v_email and status not in ('rejected', 'removed', 'failed')) then
      return private.err('email', 'This email is already on a GRAAS chapter list.');
    end if;
  end if;
  if v_phone <> '' and v_phone !~ '^([6-9][0-9]{9}|[1-9][0-9]{10,14})$' then return private.err('phone', 'Enter a 10-digit mobile number, or leave it blank.'); end if;
  if c.kind = 'college' and v_phone = '' then return private.err('phone', 'Enter the student''s mobile number (10 digits in India, or with the country code).'); end if;
  begin v_dob := nullif(trim(coalesce(r->>'dob', '')), '')::date; exception when others then v_dob := null; end;
  if v_dob is null or v_dob > (private.today() - interval '4 years')::date or v_dob < date '1940-01-01' then
    return private.err('dob', 'Enter the date of birth, for example 15-06-2009.');
  end if;
  if c.kind = 'school' then
    if c.id is not null and exists (select 1 from public.chapter_members x where x.chapter_id = c.id and lower(x.full_name) = lower(v_name)
                                      and x.dob = v_dob and x.status not in ('rejected', 'removed', 'failed')) then
      return private.err('full_name', 'This student is already on the list.');
    end if;
    v_course := (select x->>'name' from jsonb_array_elements(coalesce(o->'courses', '[]'::jsonb)) x where private.is_school_course(x->>'name') limit 1);
    v_det := jsonb_build_object('gender', v_gender, 'course', v_course, 'study_year', v_year, '_via', 'school');
  else
    v_course := nullif(trim(coalesce(r->>'course', '')), '');
    v_branch := nullif(trim(coalesce(r->>'branch', '')), '');
    if v_branch is null then
      v_branch := c.branch; v_bother := c.branch_other;
    else
      v_bother := nullif(trim(coalesce(r->>'branch_other', '')), '');
    end if;
    v_det := jsonb_build_object('gender', v_gender, 'course', v_course, 'course_other', r->>'course_other',
                                'study_year', v_year, 'branch', v_branch, 'branch_other', v_bother);
  end if;
  v_chk := private.check_details('student', v_det);
  if v_chk is not null then
    return private.err(v_chk->>'field', replace(replace(v_chk->>'error', 'your gender', 'the gender'), 'your ', 'the '));
  end if;
  v_minor := private.is_minor(v_dob);
  if v_minor and char_length(v_gname) < 2 then return private.err('guardian_name', 'The student is under 18: enter a parent''s or guardian''s name.'); end if;
  if v_minor and v_gphone !~ '^([6-9][0-9]{9}|[1-9][0-9]{10,14})$' then return private.err('guardian_phone', 'The student is under 18: enter a parent''s or guardian''s mobile number (10 digits in India, or with the country code).'); end if;
  if v_gphone <> '' and v_gphone !~ '^([6-9][0-9]{9}|[1-9][0-9]{10,14})$' then return private.err('guardian_phone', 'Enter a 10-digit mobile number for the parent or guardian.'); end if;
  return jsonb_build_object('ok', true, 'row', jsonb_build_object(
      'full_name', v_name, 'email', case when c.kind = 'school' then null else v_email end,
      'contact_email', case when c.kind = 'school' then nullif(v_email, '') end,
      'phone', nullif(v_phone, ''), 'dob', v_dob,
      'roll_no', left(nullif(trim(coalesce(r->>'roll_no', '')), ''), 40),
      'guardian_name', nullif(v_gname, ''), 'guardian_phone', nullif(v_gphone, ''))
    || private.clean_details('student', v_det));
end $$;

create or replace function public.chapter_add_members(p_rows jsonb, p_commit boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.chapters; o jsonb := private.opts(); r jsonb; chk jsonb; i int := 0; res jsonb := '[]'::jsonb; seen text[] := '{}'; v_key text; v_login text;
  v_free_used int; v_seat text; v_status text; n_ok int := 0; n_bad int := 0; n_free int := 0; n_paid int := 0; n_review int := 0;
begin
  c := private.my_chapter_row();
  if c.id is null then return private.err(null, 'Save the chapter details first.'); end if;
  if c.status = 'submitted' then return private.err(null, 'Your chapter is with GRAAS for review. You can add more students once it is approved.'); end if;
  if c.status = 'suspended' then return private.err(null, 'This chapter is suspended. Please write to GRAAS.'); end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then return private.err(null, 'Add at least one student.'); end if;
  if jsonb_array_length(p_rows) > 500 then return private.err(null, 'Add up to 500 students at a time.'); end if;
  select count(*) into v_free_used from public.chapter_members
   where chapter_id = c.id and seat = 'free' and status not in ('rejected', 'removed', 'failed');
  for r in select value from jsonb_array_elements(p_rows) loop
    i := i + 1;
    chk := private.roster_row(c, r, o);
    -- A college student is recognised by email; a school student by name and date of birth, as the email may be shared.
    v_key := case when c.kind = 'school' then lower(chk->'row'->>'full_name') || '|' || (chk->'row'->>'dob') else chk->'row'->>'email' end;
    if coalesce((chk->>'ok')::boolean, false) and v_key = any (seen) then
      chk := case when c.kind = 'school' then private.err('full_name', 'This student appears twice in the list.')
                  else private.err('email', 'This email appears twice in the list.') end;
    end if;
    if not coalesce((chk->>'ok')::boolean, false) then
      n_bad := n_bad + 1;
      res := res || jsonb_build_array(jsonb_build_object('row', i, 'ok', false, 'field', chk->>'field', 'error', chk->>'error'));
      continue;
    end if;
    seen := seen || v_key;
    if c.kind = 'school' or c.free_seats is null or v_free_used < c.free_seats then
      v_seat := 'free'; v_free_used := v_free_used + 1; n_free := n_free + 1;
    else
      v_seat := 'paid'; n_paid := n_paid + 1;
    end if;
    v_status := case when v_seat = 'paid' and c.status = 'approved' then 'awaiting_payment' else 'pending' end;
    if v_status = 'pending' and c.status = 'approved' then n_review := n_review + 1; end if;
    n_ok := n_ok + 1;
    v_login := null;
    if p_commit then
      if c.kind = 'school' then v_login := private.new_login_id(chk->'row'->>'full_name'); end if;
      insert into public.chapter_members (chapter_id, full_name, email, login_id, contact_email, phone, gender, dob, course, course_other, branch, branch_other,
                                          study_year, roll_no, guardian_name, guardian_phone, seat, status, added_by)
      select c.id, x.full_name, coalesce(private.student_login_email(v_login), x.email), v_login, x.contact_email, x.phone, x.gender, x.dob, x.course, x.course_other, x.branch, x.branch_other,
             x.study_year, x.roll_no, x.guardian_name, x.guardian_phone, v_seat, v_status, (select auth.uid())
      from jsonb_to_record(chk->'row') as x(full_name text, email text, contact_email text, phone text, gender text, dob date, course text, course_other text,
                                             branch text, branch_other text, study_year text, roll_no text, guardian_name text, guardian_phone text);
    end if;
    res := res || jsonb_build_array(jsonb_build_object('row', i, 'ok', true, 'seat', v_seat, 'name', chk->'row'->>'full_name', 'login_id', v_login));
  end loop;
  if p_commit and n_review > 0 then
    perform private.enqueue_staff('staff_roster_pending', jsonb_build_object(
      'chapter', private.chapter_label(c), 'code', coalesce(c.code, ''), 'count', n_review::text, 'link', 'https://graas.org.in/admin'));
  end if;
  return jsonb_build_object('ok', true, 'committed', p_commit, 'valid', n_ok, 'invalid', n_bad, 'free', n_free, 'paid', n_paid,
    'results', res, 'free_left', case when c.kind = 'school' or c.free_seats is null then null else greatest(c.free_seats - v_free_used, 0) end);
end $$;

-- 4. Setting up the login (server only) -----------------------------------------------------------------------------------
create or replace function public.svc_roster_claim(p_chapter uuid, p_limit int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare res jsonb;
begin
  update public.chapter_members set status = 'ready' where status = 'provisioning' and updated_at < now() - interval '10 minutes';
  with picked as (
    select r.id from public.chapter_members r join public.chapters c on c.id = r.chapter_id
    where r.status = 'ready' and c.status = 'approved' and (p_chapter is null or r.chapter_id = p_chapter)
    order by r.created_at
    limit greatest(1, least(coalesce(p_limit, 10), 50))
    for update of r skip locked),
  upd as (
    update public.chapter_members r set status = 'provisioning' from picked where r.id = picked.id
    returning r.id, r.email, r.full_name, r.seat, r.chapter_id, r.login_id, r.contact_email, r.study_year)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email, 'full_name', full_name, 'seat', seat, 'chapter_id', chapter_id,
                                               'login_id', login_id, 'contact_email', contact_email, 'study_year', study_year)), '[]'::jsonb)
    into res from upd;
  return res;
end $$;

create or replace function public.svc_roster_activate(p_row uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.chapter_members; c public.chapters; pl public.membership_plans; v_mid uuid; v_no text; v_minor boolean;
begin
  select * into r from public.chapter_members where id = p_row for update;
  if not found or r.status <> 'provisioning' then return private.err(null, 'This student is not waiting for a login.'); end if;
  select * into c from public.chapters where id = r.chapter_id;
  select * into pl from public.membership_plans where code = case c.kind when 'school' then 'school-student' else 'student-annual' end;
  if not found then return private.err(null, 'The membership plan for chapter students is missing.'); end if;
  perform set_config('graas.quiet', '1', true);
  v_minor := private.is_minor(r.dob);
  update public.profiles set full_name = r.full_name, phone = r.phone, dob = r.dob, gender = r.gender,
    course = r.course, course_other = r.course_other, branch = r.branch, branch_other = r.branch_other, study_year = r.study_year,
    city = c.city, state = c.state, organisation = c.institution, kind = 'student',
    guardian_name = r.guardian_name, guardian_phone = r.guardian_phone, guardian_consent_at = case when v_minor then now() end,
    chapter_id = c.id, must_change_password = true, email_verified_at = now(),
    login_id = r.login_id, contact_email = r.contact_email,
    referral_code = coalesce(referral_code, upper(substr(md5(gen_random_uuid()::text), 1, 8)))
  where id = p_user;
  insert into public.memberships (user_id, plan_id, status, organisation, is_complimentary, approved_at, approved_by, staff_note)
  values (p_user, pl.id, 'pending_payment', c.institution, r.seat = 'free', now(), r.decided_by,
          'Chapter ' || coalesce(c.code, '') || case r.seat when 'free' then ': free seat' when 'paid' then ': paid by the chapter' else ': member pays' end)
  returning id into v_mid;
  if r.seat in ('free', 'paid') then perform private.activate_membership(v_mid, 'new'); end if;
  select member_no into v_no from public.memberships where id = v_mid;
  update public.chapter_members set status = 'active', user_id = p_user, membership_id = v_mid, login_error = null where id = p_row;
  return jsonb_build_object('ok', true, 'member_no', coalesce(v_no, ''), 'plan', pl.name || ' membership', 'chapter', private.chapter_label(c),
    'pay', r.seat = 'self',
    'amount', case when r.seat = 'self' then private.inr(((private.quote(pl.id, null, 1))->>'total_paise')::bigint) end);
end $$;

create or replace function public.svc_roster_resend_info(p_row uuid, p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r public.chapter_members; c public.chapters; p public.profiles; m public.memberships; pl public.membership_plans;
begin
  select * into r from public.chapter_members where id = p_row;
  if not found then return private.err(null, 'Student not found.'); end if;
  select * into c from public.chapters where id = r.chapter_id;
  if c.head_user is distinct from p_actor and not exists (
       select 1 from public.staff_members s where s.user_id = p_actor and s.is_active and s.role in ('super_admin', 'chapter_manager', 'membership_desk')) then
    return private.err(null, 'Only the chapter coordinator or GRAAS staff can do this.');
  end if;
  if r.status <> 'active' or r.user_id is null then return private.err(null, 'This student does not have a login yet.'); end if;
  select * into p from public.profiles where id = r.user_id;
  if p.login_id is not null then
    return private.err(null, 'School students get a login slip instead of an email. Use Login slips.');
  end if;
  if not coalesce(p.must_change_password, false) then
    return private.err(null, 'This student has already signed in and chosen a password. If they forgot it, they can use Forgot password.');
  end if;
  select * into m from public.memberships where id = r.membership_id;
  select * into pl from public.membership_plans where id = m.plan_id;
  return jsonb_build_object('ok', true, 'user_id', p.id, 'email', p.email, 'full_name', p.full_name, 'member_no', coalesce(m.member_no, ''),
    'plan', coalesce(pl.name, 'Student') || ' membership', 'chapter', private.chapter_label(c), 'pay', r.seat = 'self' and m.status = 'pending_payment',
    'amount', case when r.seat = 'self' then private.inr(((private.quote(pl.id, null, 1))->>'total_paise')::bigint) end);
end $$;

-- Which school students a person may make login slips for: their own chapter's, or any for GRAAS staff.
create or replace function public.svc_school_slips(p_users uuid[], p_actor uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', p.id, 'login_id', p.login_id, 'full_name', p.full_name, 'study_year', p.study_year,
           'school', p.organisation, 'contact_email', p.contact_email,
           'member_no', (select m.member_no from public.memberships m where m.user_id = p.id and m.member_no is not null order by m.created_at desc limit 1))
         order by p.study_year, p.full_name), '[]'::jsonb)
  from public.profiles p
  where p.id = any (coalesce(p_users, '{}')) and p.login_id is not null
    and (exists (select 1 from public.chapters c where c.id = p.chapter_id and c.head_user = p_actor and c.status = 'approved')
         or exists (select 1 from public.staff_members s where s.user_id = p_actor and s.is_active and s.role in ('super_admin', 'chapter_manager', 'membership_desk')))
$$;

-- After new first passwords are set: the student chooses their own at the next sign-in, and the hand-over is recorded.
create or replace function public.svc_school_slips_done(p_users uuid[], p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set must_change_password = true where id = any (coalesce(p_users, '{}')) and login_id is not null;
  update public.chapter_members set login_sent_at = now(), login_error = null where user_id = any (coalesce(p_users, '{}')) and status = 'active';
  insert into public.audit_log (actor, action, entity, entity_id)
  select p_actor, 'login_slip_made', 'profiles', x::text from unnest(coalesce(p_users, '{}')) x;
end $$;

-- Forgot password with a user ID: the account and the email on file, for the server only.
create or replace function public.svc_find_login(p_login text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('user_id', p.id, 'login', private.student_login_email(p.login_id), 'contact_email', p.contact_email, 'full_name', p.full_name)
  from public.profiles p where p.login_id = lower(trim(p_login))
$$;

-- 5. Staff add a school student directly -----------------------------------------------------------------------------------
create or replace function public.svc_school_check(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.chapters; chk jsonb; v_school text := left(regexp_replace(trim(coalesce(p->>'organisation', '')), '\s+', ' ', 'g'), 120); v_no text; v_login text;
begin
  c.kind := 'school';
  chk := private.roster_row(c, p, private.opts());
  if not coalesce((chk->>'ok')::boolean, false) then return chk; end if;
  if char_length(v_school) < 3 then return private.err('organisation', 'Enter the name of the school.'); end if;
  if char_length(trim(coalesce(p->>'city', ''))) < 2 then return private.err('city', 'Enter the city, town or village.'); end if;
  select m.member_no into v_no from public.profiles x join public.memberships m on m.user_id = x.id
    join public.membership_plans pl on pl.id = m.plan_id
   where pl.code = 'school-student' and m.status in ('active', 'suspended') and lower(x.full_name) = lower(chk->'row'->>'full_name')
     and x.dob = (chk->'row'->>'dob')::date and lower(coalesce(x.organisation, '')) = lower(v_school) limit 1;
  if v_no is not null then return private.err('full_name', 'This student is already a member: ' || v_no || '.'); end if;
  v_login := private.new_login_id(chk->'row'->>'full_name');
  return jsonb_build_object('ok', true, 'login_id', v_login, 'login_email', private.student_login_email(v_login),
    'row', (chk->'row') || jsonb_build_object('organisation', v_school, 'city', left(trim(p->>'city'), 80), 'state', left(nullif(trim(coalesce(p->>'state', '')), ''), 60)));
end $$;

create or replace function public.svc_school_create(p_user uuid, p_row jsonb, p_login text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pl public.membership_plans; v_m uuid; v_no text; v_dob date := (p_row->>'dob')::date; v_minor boolean := private.is_minor((p_row->>'dob')::date);
begin
  select * into pl from public.membership_plans where code = 'school-student';
  if not found then return private.err(null, 'The School Student membership is missing.'); end if;
  perform set_config('graas.quiet', '1', true);
  update public.profiles set full_name = p_row->>'full_name', phone = p_row->>'phone', dob = v_dob, gender = p_row->>'gender',
    course = p_row->>'course', study_year = p_row->>'study_year', city = p_row->>'city', state = p_row->>'state', organisation = p_row->>'organisation',
    kind = 'student', guardian_name = p_row->>'guardian_name', guardian_phone = p_row->>'guardian_phone',
    guardian_consent_at = case when v_minor then now() end,
    must_change_password = true, email_verified_at = now(), login_id = p_login, contact_email = p_row->>'contact_email',
    referral_code = coalesce(referral_code, upper(substr(md5(gen_random_uuid()::text), 1, 8)))
  where id = p_user;
  insert into public.memberships (user_id, plan_id, status, organisation, is_complimentary, approved_at, approved_by, staff_note)
  values (p_user, pl.id, 'pending_payment', p_row->>'organisation', true, now(), p_actor, 'School student added by GRAAS staff')
  returning id into v_m;
  perform private.activate_membership(v_m, 'new');
  select member_no into v_no from public.memberships where id = v_m;
  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (p_actor, 'member_added_by_staff', 'memberships', v_m::text, jsonb_build_object('plan', pl.code, 'user', p_user));
  return jsonb_build_object('ok', true, 'membership_id', v_m, 'member_no', v_no, 'plan', pl.name || ' membership');
end $$;

-- A member added as a Student by mistake becomes a School Student (free). The member number never changes.
create or replace function public.staff_make_school_student(p_membership uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.memberships; pl public.membership_plans; v_course text;
begin
  if not private.is_staff(array['membership_desk']::public.staff_role[]) then return private.err(null, 'Your role cannot change memberships.'); end if;
  select * into m from public.memberships where id = p_membership for update;
  if not found or m.status not in ('active', 'pending_payment', 'pending_approval') then return private.err(null, 'This membership cannot be changed.'); end if;
  select * into pl from public.membership_plans where id = m.plan_id;
  if pl.code <> 'student-annual' then return private.err(null, 'Only a Student membership can become a School Student membership.'); end if;
  if exists (select 1 from public.orders o where o.membership_id = m.id and o.status = 'paid') then
    return private.err(null, 'This membership was paid for. Refund the payment first, then change it.');
  end if;
  select x->>'name' into v_course from jsonb_array_elements(coalesce(private.opts()->'courses', '[]'::jsonb)) x where private.is_school_course(x->>'name') limit 1;
  perform set_config('graas.quiet', '1', true);
  update public.orders set status = 'cancelled' where membership_id = m.id and status = 'created';
  update public.memberships set plan_id = (select id from public.membership_plans where code = 'school-student'), is_complimentary = true,
    approved_at = coalesce(approved_at, now()), approved_by = coalesce(approved_by, (select auth.uid())) where id = m.id;
  update public.profiles set study_year = case when private.is_school_course(course) then study_year end, course = v_course, course_other = null,
    branch = null, branch_other = null, kind = 'student' where id = m.user_id;
  if m.status <> 'active' then perform private.activate_membership(m.id, 'new'); end if;
  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values ((select auth.uid()), 'made_school_student', 'memberships', m.id::text, jsonb_build_object('from', pl.code));
  return jsonb_build_object('ok', true);
end $$;

-- 6. The school student's own Account form: only the details a certificate needs ---------------------------------------------
create or replace function public.member_update_profile(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare pr public.profiles; v jsonb; v_chk jsonb; v_school boolean; v_may_school boolean; q jsonb; v_dob date; v_new_dob date; v_minor boolean;
begin
  select * into pr from public.profiles where id = (select auth.uid());
  if not found then return jsonb_build_object('ok', false, 'error', 'Please sign in again.'); end if;
  v_school := exists (select 1 from public.memberships m join public.membership_plans pl on pl.id = m.plan_id
                      where m.user_id = pr.id and pl.code = 'school-student'
                        and m.status in ('pending_approval', 'pending_payment', 'active', 'suspended'));
  -- A Student GRAAS added free of charge may still say they are in school: they become a School Student. Nobody else can.
  v_may_school := pr.kind = 'student' and pr.chapter_id is null and exists (
                      select 1 from public.memberships m join public.membership_plans pl on pl.id = m.plan_id
                      where m.user_id = pr.id and pl.code = 'student-annual' and m.status = 'active' and m.is_complimentary);
  q := (p - '_via') || case when v_school then jsonb_build_object('_via', 'school')
                            when v_may_school then jsonb_build_object('_via', 'member')
                            else '{}'::jsonb end;
  if v_school then
    -- The form asks a school student for fewer details; everything it leaves out stays as it was.
    q := q || jsonb_build_object(
      'phone', coalesce(nullif(trim(coalesce(q->>'phone', '')), ''), pr.phone, ''),
      'city', coalesce(nullif(trim(coalesce(q->>'city', '')), ''), pr.city),
      'state', coalesce(nullif(trim(coalesce(q->>'state', '')), ''), pr.state),
      'organisation', case when pr.chapter_id is not null then pr.organisation else coalesce(nullif(trim(coalesce(q->>'organisation', '')), ''), pr.organisation) end,
      'designation', pr.designation, 'website', pr.website);
  end if;
  if char_length(trim(coalesce(q->>'full_name', ''))) < 2 then return jsonb_build_object('ok', false, 'field', 'full_name', 'error', 'Enter your full name.'); end if;
  if not (v_school and coalesce(q->>'phone', '') = '')
     and coalesce(q->>'phone', '') !~ '^([6-9][0-9]{9}|[1-9][0-9]{10,14})$' then return jsonb_build_object('ok', false, 'field', 'phone', 'error', 'Enter a 10-digit Indian mobile number, or a number from another country with its country code.'); end if;

  -- Date of birth: the member fills it in once; after that only staff change it.
  v_dob := pr.dob;
  if pr.dob is null and pr.kind in ('student', 'professional') then
    if nullif(trim(coalesce(q->>'dob', '')), '') is null then
      return jsonb_build_object('ok', false, 'field', 'dob', 'error', 'Enter your date of birth.');
    end if;
    begin v_new_dob := (q->>'dob')::date; exception when others then v_new_dob := null; end;
    if v_new_dob is null or v_new_dob > (private.today() - case when v_school then interval '4 years' else interval '5 years' end)::date or v_new_dob < date '1920-01-01' then
      return jsonb_build_object('ok', false, 'field', 'dob', 'error', 'Check your date of birth.');
    end if;
    v_dob := v_new_dob;
  end if;
  v_minor := private.is_minor(v_dob) and pr.kind in ('student', 'professional');

  if pr.kind in ('student', 'professional') then
    v_chk := private.check_details(pr.kind, q);
    if v_chk is not null then return v_chk; end if;
  end if;
  if v_minor then
    if char_length(trim(coalesce(q->>'guardian_name', ''))) < 2 then
      return jsonb_build_object('ok', false, 'field', 'guardian_name', 'error', 'Enter the name of your parent or guardian.');
    end if;
    if coalesce(q->>'guardian_phone', '') !~ '^([6-9][0-9]{9}|[1-9][0-9]{10,14})$' then
      return jsonb_build_object('ok', false, 'field', 'guardian_phone', 'error', 'Enter your parent''s or guardian''s mobile number (10 digits in India, or with the country code).');
    end if;
    if pr.guardian_consent_at is null and not v_school and not coalesce((q->>'guardian_agree') in ('true', 'on'), false) then
      return jsonb_build_object('ok', false, 'field', 'guardian_agree', 'error', 'Your parent or guardian needs to agree to your membership. Tick the box once they have.');
    end if;
  end if;
  v := private.clean_details(pr.kind, q);
  update public.profiles set full_name = left(trim(q->>'full_name'), 80), phone = nullif(q->>'phone', ''),
    city = left(nullif(trim(coalesce(q->>'city', '')), ''), 80), state = left(nullif(trim(coalesce(q->>'state', '')), ''), 60),
    organisation = left(nullif(trim(coalesce(q->>'organisation', '')), ''), 120), designation = left(nullif(trim(coalesce(q->>'designation', '')), ''), 120),
    website = left(nullif(trim(coalesce(q->>'website', '')), ''), 160),
    dob = v_dob,
    gender = case when pr.kind in ('student', 'professional') then v->>'gender' else gender end,
    course = case when pr.kind in ('student', 'professional') then v->>'course' else course end,
    course_other = case when pr.kind in ('student', 'professional') then v->>'course_other' else course_other end,
    branch = case when pr.kind in ('student', 'professional') then v->>'branch' else branch end,
    branch_other = case when pr.kind in ('student', 'professional') then v->>'branch_other' else branch_other end,
    study_year = case when pr.kind in ('student', 'professional') then v->>'study_year' else study_year end,
    guardian_name = case when v_minor then left(trim(q->>'guardian_name'), 80) else guardian_name end,
    guardian_phone = case when v_minor then q->>'guardian_phone' else guardian_phone end,
    guardian_consent_at = case when v_minor and guardian_consent_at is null then now() else guardian_consent_at end
  where id = pr.id;
  if pr.dob is null and v_dob is not null then
    insert into public.audit_log (actor, action, entity, entity_id) values (pr.id, 'dob_added', 'profiles', pr.id::text);
  end if;
  if v_may_school and private.is_school_course(v->>'course') then
    update public.memberships m set plan_id = (select id from public.membership_plans where code = 'school-student')
      from public.membership_plans pl where pl.id = m.plan_id and pl.code = 'student-annual' and m.user_id = pr.id and m.status = 'active' and m.is_complimentary;
  end if;
  update public.memberships set organisation = left(nullif(trim(coalesce(q->>'organisation', '')), ''), 120)
  where user_id = pr.id and status in ('pending_approval', 'pending_payment', 'active', 'suspended')
    and nullif(trim(coalesce(q->>'organisation', '')), '') is not null;
  return jsonb_build_object('ok', true);
end $$;

-- 7. Messages go to the contact email when there is no login email; a broadcast reaches a shared address once ---------------
create or replace function private.enqueue(p_user uuid, p_event text, p_vars jsonb default '{}'::jsonb, p_dedupe text default null::text, p_channels text[] default null::text[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles; t public.message_templates; s jsonb := private.msg_settings(); v jsonb; n int := 0; k int; v_to text;
  v_email_on boolean := private.email_on();
begin
  if p_user is null then return 0; end if;
  select * into p from public.profiles where id = p_user;
  if not found then return 0; end if;
  v_to := coalesce(nullif(p.email, ''), nullif(p.contact_email, ''));
  v := jsonb_build_object('name', coalesce(nullif(split_part(trim(coalesce(p.full_name, '')), ' ', 1), ''), 'there'),
                          'full_name', coalesce(p.full_name, ''), 'email', coalesce(v_to, ''),
                          'topic', private.msg_topic(p_event))
       || coalesce(p_vars, '{}'::jsonb);
  for t in select * from public.message_templates
           where event = p_event and audience = 'member' and enabled and (p_channels is null or channel = any (p_channels))
  loop
    k := 0;
    if t.channel = 'email' then
      continue when v_to is null;
      continue when p_event = 'broadcast' and not p.email_news;
      continue when p_event = 'broadcast' and p.login_id is not null and exists (
        select 1 from public.messages x where x.event = 'broadcast' and x.channel = 'email' and lower(x.to_addr) = lower(v_to)
           and x.vars->>'subject' = v->>'subject' and x.vars->>'body' = v->>'body' and x.created_at > now() - interval '1 hour');
      insert into public.messages (user_id, event, channel, to_addr, vars, dedupe_key, status, error)
      values (p_user, p_event, 'email', v_to, v, p_dedupe || ':email',
              case when v_email_on then 'queued' else 'skipped' end,
              case when v_email_on then null else 'Email sending is switched off in Admin.' end)
      on conflict (dedupe_key) do nothing;
      get diagnostics k = row_count;
    else
      continue when not coalesce((s -> 'whatsapp' ->> 'enabled')::boolean, false)
                 or t.wa_name is null or coalesce(t.wa_status, '') <> 'APPROVED';
      continue when p.phone is null or p.phone_verified_at is null or not p.wa_updates;
      insert into public.messages (user_id, event, channel, to_addr, vars, dedupe_key)
      values (p_user, p_event, 'whatsapp', private.wa_to(p.phone), v, p_dedupe || ':whatsapp')
      on conflict (dedupe_key) do nothing;
      get diagnostics k = row_count;
    end if;
    n := n + k;
  end loop;
  return n;
end $$;

insert into public.message_templates (event, channel, audience, label, description, enabled, locked, subject, body, wa_name, wa_lang, wa_category, wa_params, sort) values
('school_logins', 'email', 'member', 'School students: logins for one shared email', 'Sent to the school''s or a parent''s email when it is used for more than one school student. Lists each student''s user ID and first password.', true, true,
 'GRAAS logins for {{count}} school students',
 E'Hello,\n\n{{count}} students of **{{chapter}}** are now members of GRAAS, the Global Robotics And Automation Society. Please give each student their own login:\n\n{{list}}\n\nThey sign in at graas.org.in with the user ID and first password, and then choose their own password. No email is needed to sign in.\n\n[Sign in to GRAAS]({{link}})\n\nLost a login? The chapter coordinator can print new login slips from the chapter console.',
 null, 'en', null, '{}', 60)
on conflict (event, channel) do nothing;

-- 8. One number for students everywhere; staff search and edit know the user ID ----------------------------------------------
do $patch$
declare
  -- function, text to find, replacement
  x text[];
  d text; n text;
begin
  foreach x slice 1 in array array[
    array['public.staff_dashboard()', $a$case when pl.code = 'school-student' then 'school' else pl.audience::text end a,$a$, $a$pl.audience::text a,$a$],
    array['public.staff_dashboard_insights(integer)', $a$case when pl.code = 'school-student' then 'school' else pl.audience::text end aud,$a$, $a$pl.audience::text aud,$a$],
    array['public.public_stats()', $a$where audience = 'student' and code <> 'school-student'),$a$, $a$where audience = 'student'),$a$],
    array['public.public_stats()', $a$'school_students', (select count(*) from live where code = 'school-student'),$a$, $a$$a$],
    array['public.staff_people(text)', $a$'email', p.email, 'phone'$a$, $a$'email', p.email, 'login_id', p.login_id, 'contact_email', p.contact_email, 'phone'$a$],
    array['public.staff_people(text)', $a$or p.email ilike '%' || s || '%'$a$, $a$or p.email ilike '%' || s || '%' or p.login_id ilike '%' || s || '%' or p.contact_email ilike '%' || s || '%'$a$],
    array['public.staff_member_update(uuid,jsonb)', $a$  update public.profiles set
    full_name$a$, $a$  if p ? 'contact_email' and trim(coalesce(p ->> 'contact_email', '')) <> '' and trim(p ->> 'contact_email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then
    return private.err('contact_email', 'Check the contact email, or leave it blank.');
  end if;
  update public.profiles set
    contact_email = case when p ? 'contact_email' and login_id is not null then nullif(lower(trim(p ->> 'contact_email')), '') else contact_email end,
    full_name$a$]
  ] loop
    d := pg_get_functiondef(x[1]::regprocedure);
    n := replace(d, x[2], x[3]);
    if n = d then raise exception 'Not patched: %', x[1]; end if;
    execute n;
  end loop;
end $patch$;

update public.membership_plans
   set how_to_join = 'The school registers a free GRAAS chapter and adds its students, or GRAAS adds them. No email is needed: each student gets a simple user ID and a login slip.'
 where code = 'school-student';

-- 9. School students GRAAS had added as free Student members become School Students. Their member numbers stay the same. -------
update public.memberships m set plan_id = s.id
  from public.membership_plans s, public.membership_plans o, public.profiles p
 where s.code = 'school-student' and o.code = 'student-annual' and m.plan_id = o.id and p.id = m.user_id
   and m.is_complimentary and m.status = 'active' and p.chapter_id is null and private.is_school_course(p.course);

-- 10. Who may call what ------------------------------------------------------------------------------------------------------
revoke all on function private.student_login_email(text), private.login_base(text), private.new_login_id(text) from public, anon, authenticated;
revoke execute on function public.svc_school_slips(uuid[], uuid), public.svc_school_slips_done(uuid[], uuid), public.svc_find_login(text),
  public.svc_school_check(jsonb), public.svc_school_create(uuid, jsonb, text, uuid), public.staff_make_school_student(uuid) from public, anon, authenticated;
grant execute on function public.svc_school_slips(uuid[], uuid), public.svc_school_slips_done(uuid[], uuid), public.svc_find_login(text),
  public.svc_school_check(jsonb), public.svc_school_create(uuid, jsonb, text, uuid) to service_role;
grant execute on function public.staff_make_school_student(uuid) to authenticated;
