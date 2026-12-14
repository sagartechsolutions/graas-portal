-- 0029 Date of birth and school classes in the member's Account form (14 Dec 2026, Sagar's report: a staff-added
-- student at a school could not finish the profile; the certificate asked for date of birth and a school class, but the
-- Account form offered neither).
--
-- 1. Date of birth: member_update_profile now saves it, but only while it is empty (members added by staff, or older
--    accounts). Once saved, only staff change it (Admin, the person's record, Edit details), so nobody can make
--    themselves 18 to skip guardian consent or the under-18 limits on public profiles. Same range as sign-up:
--    1 Jan 1920 to five years ago. Under 18: the parent or guardian's name and mobile are required, and their
--    agreement is recorded once (guardian_consent_at), as at sign-up.
-- 2. School classes: Student members can choose "School (Class 1 to 12)" in their Account. Sign-up is unchanged:
--    school students are still pointed to their school's free GRAAS chapter (rule of 25 Nov 2026).
-- 3. School classes never ask for a branch. Before this, a school student could not save their details at all, because
--    the form had no branch for school while the check required one.

create or replace function private.check_details(p_audience text, p jsonb)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o jsonb := private.opts(); c jsonb;
  v_gender text := nullif(trim(coalesce(p->>'gender', '')), '');
  v_course text := nullif(trim(coalesce(p->>'course', '')), '');
  v_year text := nullif(trim(coalesce(p->>'study_year', '')), '');
  v_branch text := nullif(trim(coalesce(p->>'branch', '')), '');
  v_school boolean := coalesce(p->>'_via', '') = 'school';
  -- An existing Student member editing their own details may choose a school class.
  v_member boolean := coalesce(p->>'_via', '') = 'member';
begin
  if p_audience not in ('student', 'professional') then return null; end if;
  if v_gender is null or not coalesce((o->'genders') ? v_gender, false) then
    return jsonb_build_object('ok', false, 'field', 'gender', 'error', 'Choose your gender from the list.');
  end if;
  if p_audience = 'student' then
    select x into c from jsonb_array_elements(coalesce(o->'courses', '[]'::jsonb)) x where x->>'name' = v_course limit 1;
    if c is null then return jsonb_build_object('ok', false, 'field', 'course', 'error', 'Choose your course.'); end if;
    if private.is_school_course(v_course) and not v_school and not v_member then
      return jsonb_build_object('ok', false, 'field', 'course', 'error',
        'School students join free through their school''s GRAAS chapter. Ask a teacher to register your school at graas.org.in/chapters.');
    end if;
    if v_school and not private.is_school_course(v_course) then
      return jsonb_build_object('ok', false, 'field', 'course', 'error', 'Choose the school class.');
    end if;
    if v_course = 'Other' and char_length(trim(coalesce(p->>'course_other', ''))) < 2 then
      return jsonb_build_object('ok', false, 'field', 'course_other', 'error', 'Type the name of your course.');
    end if;
    if v_year is null or not coalesce((c->'years') ? v_year, false) then
      return jsonb_build_object('ok', false, 'field', 'study_year', 'error',
        case when private.is_school_course(v_course) then 'Choose the class.' else 'Choose your year of study.' end);
    end if;
    if coalesce((c->>'branches')::boolean, false) and not private.is_school_course(v_course) then
      if v_branch is null or not coalesce((o->'branches') ? v_branch, false) then
        return jsonb_build_object('ok', false, 'field', 'branch', 'error', 'Choose your branch.');
      end if;
      if v_branch = 'Other' and char_length(trim(coalesce(p->>'branch_other', ''))) < 2 then
        return jsonb_build_object('ok', false, 'field', 'branch_other', 'error', 'Type the name of your branch.');
      end if;
    end if;
  end if;
  return null;
end $$;

create or replace function private.clean_details(p_audience text, p jsonb)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o jsonb := private.opts(); c jsonb;
  v_course text := nullif(trim(coalesce(p->>'course', '')), '');
  v_branch text := nullif(trim(coalesce(p->>'branch', '')), '');
  v_has_branch boolean;
begin
  if p_audience = 'student' then
    select x into c from jsonb_array_elements(coalesce(o->'courses', '[]'::jsonb)) x where x->>'name' = v_course limit 1;
  end if;
  v_has_branch := p_audience = 'student' and coalesce((c->>'branches')::boolean, false) and not private.is_school_course(v_course);
  return jsonb_build_object(
    'gender', case when p_audience in ('student', 'professional') then nullif(trim(coalesce(p->>'gender', '')), '') end,
    'course', case when p_audience = 'student' then v_course end,
    'course_other', case when p_audience = 'student' and v_course = 'Other' then left(nullif(trim(coalesce(p->>'course_other', '')), ''), 80) end,
    'study_year', case when p_audience = 'student' then nullif(trim(coalesce(p->>'study_year', '')), '') end,
    'branch', case when v_has_branch then v_branch end,
    'branch_other', case when v_has_branch and v_branch = 'Other' then left(nullif(trim(coalesce(p->>'branch_other', '')), ''), 80) end);
end $$;

create or replace function public.member_update_profile(p jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pr public.profiles; v jsonb; v_chk jsonb; v_school boolean; q jsonb; v_dob date; v_new_dob date; v_minor boolean;
begin
  select * into pr from public.profiles where id = (select auth.uid());
  if not found then return jsonb_build_object('ok', false, 'error', 'Please sign in again.'); end if;
  v_school := exists (select 1 from public.memberships m join public.membership_plans pl on pl.id = m.plan_id
                      where m.user_id = pr.id and pl.code = 'school-student'
                        and m.status in ('pending_approval', 'pending_payment', 'active', 'suspended'));
  q := (p - '_via') || case when v_school then jsonb_build_object('_via', 'school')
                            when pr.kind = 'student' then jsonb_build_object('_via', 'member')
                            else '{}'::jsonb end;
  if char_length(trim(coalesce(q->>'full_name', ''))) < 2 then return jsonb_build_object('ok', false, 'field', 'full_name', 'error', 'Enter your full name.'); end if;
  if coalesce(q->>'phone', '') !~ '^([6-9][0-9]{9}|[1-9][0-9]{10,14})$' then return jsonb_build_object('ok', false, 'field', 'phone', 'error', 'Enter a 10-digit Indian mobile number, or a number from another country with its country code.'); end if;

  -- Date of birth: the member fills it in once; after that only staff change it.
  v_dob := pr.dob;
  if pr.dob is null and pr.kind in ('student', 'professional') then
    if nullif(trim(coalesce(q->>'dob', '')), '') is null then
      return jsonb_build_object('ok', false, 'field', 'dob', 'error', 'Enter your date of birth.');
    end if;
    begin v_new_dob := (q->>'dob')::date; exception when others then v_new_dob := null; end;
    if v_new_dob is null or v_new_dob > (private.today() - interval '5 years')::date or v_new_dob < date '1920-01-01' then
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
  update public.profiles set full_name = left(trim(q->>'full_name'), 80), phone = q->>'phone',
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
  update public.memberships set organisation = left(nullif(trim(coalesce(q->>'organisation', '')), ''), 120)
  where user_id = pr.id and status in ('pending_approval', 'pending_payment', 'active', 'suspended')
    and nullif(trim(coalesce(q->>'organisation', '')), '') is not null;
  return jsonb_build_object('ok', true);
end $$;
