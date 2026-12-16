-- 0034: approved details are fixed (16 Dec 2026).
--
-- Until now a member could change their name, college, photo or the principal's letter after approval, and every
-- certificate, ID card and verification page followed the new text. From here on:
--   * once a person, chapter, expert or event is approved, its important details are fixed;
--   * the owner sends a request (old -> new, reason, optional proof) and GRAAS approves or declines it;
--   * GRAAS can also ask for a correction, a new photo or a new letter; the answer comes back as a request to approve;
--   * files behind verified documents, approved letters and photos cannot be swapped in storage;
--   * smaller gaps found on the way are closed (see the numbered sections).

-- 1. Who is fixed ---------------------------------------------------------------------------------------------------------
-- 2 = approved member, chapter coordinator or expert: all important details are fixed.
-- 1 = not a current member, but holds a certificate, award or member number: the name is fixed.
-- 0 = nothing issued yet: the person edits freely.
create or replace function private.lock_level(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.memberships m where m.user_id = p_user
                  and (m.status in ('active', 'suspended') or (m.status = 'pending_payment' and m.approved_at is not null)))
      or exists (select 1 from public.chapters c where c.head_user = p_user and c.removed_at is null and c.status in ('submitted', 'approved', 'suspended'))
      or exists (select 1 from public.experts x where x.user_id = p_user and x.status in ('approved', 'paused')) then 2
    when exists (select 1 from public.memberships m where m.user_id = p_user and m.member_no is not null)
      or exists (select 1 from public.event_registrations r where r.user_id = p_user and r.status = 'attended')
      or exists (select 1 from private.awards w where w.user_id = p_user)
      or exists (select 1 from private.quiz_attempts t where t.user_id = p_user and t.certificate_no is not null)
      or exists (select 1 from private.skill_players s where s.user_id = p_user and s.certificate_no is not null)
      or exists (select 1 from private.lab_players l where l.user_id = p_user and l.certificate_no is not null) then 1
    else 0 end
$$;

-- The first photo is the member's own choice. After approval it can only be replaced through GRAAS.
create or replace function private.photo_open(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.lock_level(p_user) < 2 or exists (select 1 from public.profiles p where p.id = p_user and p.photo_updated_at is null)
$$;

-- 2. Requests and questions -----------------------------------------------------------------------------------------------
create sequence if not exists private.change_no_seq;
create table if not exists private.change_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('GRAAS-CR-' || lpad(nextval('private.change_no_seq')::text, 5, '0')),
  kind text not null check (kind in ('details', 'photo', 'letter', 'chapter', 'expert', 'event')),
  target uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  before jsonb not null default '{}'::jsonb,
  after jsonb not null default '{}'::jsonb,
  reason text,
  proof_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'cancelled')),
  note text,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists change_requests_one_open on private.change_requests (kind, target) where status = 'pending';
create index if not exists change_requests_user on private.change_requests (user_id, created_at desc);
create index if not exists change_requests_status on private.change_requests (status, created_at desc);

create table if not exists private.change_asks (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('details', 'photo', 'letter', 'chapter', 'expert')),
  target uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  note text not null,
  by_staff uuid,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_as text check (closed_as in ('answered', 'cancelled'))
);
create unique index if not exists change_asks_one_open on private.change_asks (kind, target) where closed_at is null;
alter table private.change_requests enable row level security;
alter table private.change_asks enable row level security;
revoke all on private.change_requests, private.change_asks from public, anon, authenticated;
revoke all on sequence private.change_no_seq from public, anon, authenticated;

create or replace function private.change_label(p_kind text) returns text language sql immutable set search_path = '' as $$
  select case p_kind when 'details' then 'profile details' when 'photo' then 'photo' when 'letter' then 'principal''s letter'
    when 'chapter' then 'chapter details' when 'expert' then 'expert profile' when 'event' then 'event' end
$$;
create or replace function private.field_label(p_field text) returns text language sql immutable set search_path = '' as $$
  select case p_field when 'full_name' then 'name' when 'organisation' then 'college, school or company' when 'dob' then 'date of birth'
    when 'guardian_name' then 'parent or guardian name' when 'guardian_phone' then 'parent or guardian mobile' when 'course_other' then 'course'
    when 'branch_other' then 'branch' when 'principal_name' then 'principal''s name' when 'head_designation' then 'designation'
    when 'head_department' then 'department' when 'pincode' then 'PIN code' when 'institution' then 'institution name' else replace(p_field, '_', ' ') end
$$;
create or replace function private.change_link(p_kind text, p_target uuid) returns text language sql stable security definer set search_path = '' as $$
  select 'https://graas.org.in/' || case when p_kind in ('letter', 'chapter') then 'chapter' when p_kind = 'expert' then 'studio'
    when p_kind = 'event' then (select case when e.host_type = 'chapter' then 'chapter' else 'studio' end from public.events e where e.id = p_target)
    else 'account?tab=profile' end
$$;
-- Which staff roles look after which kind of change.
create or replace function private.change_staff(p_kind text) returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_kind in ('details', 'photo') then private.is_staff(array['membership_desk']::public.staff_role[])
              when p_kind in ('letter', 'chapter') then private.is_staff(array['chapter_manager', 'membership_desk']::public.staff_role[])
              when p_kind in ('expert', 'event') then private.is_staff(array['event_manager']::public.staff_role[]) else false end
$$;
create or replace function private.change_json(r private.change_requests) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'ref', r.ref, 'kind', r.kind, 'target', r.target, 'label', private.change_label(r.kind), 'before', r.before, 'after', r.after,
    'reason', r.reason, 'proof', r.proof_path, 'status', r.status, 'note', r.note, 'created_at', r.created_at, 'decided_at', r.decided_at,
    'about', case when r.kind = 'event' then (select e.title from public.events e where e.id = r.target) end)
$$;

-- The one way a request is stored.
create or replace function private.new_change(p_kind text, p_target uuid, p_user uuid, p_before jsonb, p_after jsonb, p_reason text, p_proof text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r private.change_requests; v_what text;
begin
  if p_after = '{}'::jsonb then return private.err(null, 'Nothing is different yet. Change what is wrong, then send it.'); end if;
  if exists (select 1 from private.change_requests where kind = p_kind and target = p_target and status = 'pending') then
    return private.err(null, 'A request for this is already with GRAAS. Cancel it first to send a different one.') || jsonb_build_object('waiting', true);
  end if;
  if (select count(*) from private.change_requests where user_id = p_user and created_at > now() - interval '1 day') >= 8 then
    return private.err(null, 'You have sent many requests today. Please try again tomorrow, or write to GRAAS.');
  end if;
  insert into private.change_requests (kind, target, user_id, before, after, reason, proof_path)
  values (p_kind, p_target, p_user, p_before, p_after, left(nullif(btrim(coalesce(p_reason, '')), ''), 600), p_proof)
  returning * into r;
  update private.change_asks set closed_at = now(), closed_as = 'answered' where kind = p_kind and target = p_target and closed_at is null;
  select string_agg(private.field_label(k), ', ') into v_what from jsonb_object_keys(p_after) k where k not in ('path', 'remove') and k not like '%\_other';
  perform private.enqueue_staff('staff_change_new', jsonb_build_object('who', (select coalesce(full_name, 'A user') from public.profiles where id = p_user),
    'what', private.change_label(p_kind) || coalesce(': ' || v_what, ''), 'ref', r.ref, 'reason', coalesce(r.reason, 'No reason given'), 'link', 'https://graas.org.in/admin'));
  return jsonb_build_object('ok', true, 'requested', true, 'request', private.change_json(r));
end $$;

-- True while a file in storage is needed: it belongs to a saved document, an approved letter or an open request.
create or replace function private.file_held(p_bucket text, p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (p_bucket = 'member-docs' and exists (select 1 from public.member_documents d where d.path = p_name))
      or (p_bucket = 'chapter-docs' and exists (select 1 from public.chapters c where c.letter_path = p_name))
      or exists (select 1 from private.change_requests r where r.status = 'pending' and (r.proof_path = p_name or r.after ->> 'path' = p_name))
$$;
-- A person keeps a limited number of files in each private folder.
create or replace function private.folder_room(p_bucket text, p_folder text, p_max int) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < p_max from storage.objects o where o.bucket_id = p_bucket and o.name like p_folder || '/%'
$$;
create or replace function private.file_there(p_bucket text, p_name text, p_after timestamptz default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from storage.objects o where o.bucket_id = p_bucket and o.name = p_name
                  and (p_after is null or greatest(o.created_at, o.updated_at) > p_after))
$$;

-- 3. What the owner can send ------------------------------------------------------------------------------------------------
create or replace function public.change_request_save(p_kind text, p_after jsonb default '{}'::jsonb, p_reason text default null, p_proof text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); pr public.profiles; c public.chapters; v_level int; cur jsonb; k text; v text; b jsonb := '{}'; a jsonb := '{}';
  merged jsonb; chk jsonb; cl jsonb; v_path text := p_after ->> 'path'; v_via text; o jsonb := private.opts();
begin
  select * into pr from public.profiles where id = u;
  if not found then return private.err(null, 'Please sign in again.'); end if;
  if jsonb_typeof(p_after) is distinct from 'object' or octet_length(p_after::text) > 8000 then return private.err(null, 'This could not be read. Please try again.'); end if;
  v_level := private.lock_level(u);
  if p_proof is not null and (p_proof !~ ('^' || u || '/proof-[0-9]{10,16}\.(pdf|jpg|jpeg|png|webp)$') or not private.file_there('member-docs', p_proof)) then
    return private.err('proof', 'The proof did not finish uploading. Please try again.');
  end if;

  if p_kind = 'details' then
    if v_level = 0 then return private.err(null, 'Nothing is fixed yet, so you can change this yourself.'); end if;
    if char_length(btrim(coalesce(p_reason, ''))) < 5 then return private.err('reason', 'Tell GRAAS why, in a few words. For example: spelling differs from my marksheet.'); end if;
    cur := to_jsonb(pr);
    foreach k in array array['full_name', 'dob', 'gender', 'organisation', 'designation', 'guardian_name', 'guardian_phone'] loop
      continue when not p_after ? k;
      v := nullif(regexp_replace(btrim(coalesce(p_after ->> k, '')), '\s+', ' ', 'g'), '');
      continue when v is not distinct from nullif(cur ->> k, '');
      if v is null then return private.err(k, 'This cannot be left empty.'); end if;
      if k in ('full_name', 'guardian_name') and (char_length(v) not between 2 and 80) then return private.err(k, 'Enter the full name.'); end if;
      if k in ('organisation', 'designation') and (char_length(v) not between 2 and 120) then return private.err(k, 'Check this.'); end if;
      if k = 'guardian_phone' and v !~ '^([6-9][0-9]{9}|[1-9][0-9]{10,14})$' then return private.err(k, 'Enter a mobile number (10 digits in India, or with the country code).'); end if;
      if k = 'gender' and not coalesce((o -> 'genders') ? v, false) then return private.err(k, 'Choose from the list.'); end if;
      if k = 'dob' then
        begin
          if v::date > (private.today() - interval '4 years')::date or v::date < date '1920-01-01' then return private.err(k, 'Check the date of birth.'); end if;
        exception when others then return private.err(k, 'Check the date of birth.'); end;
      end if;
      b := b || jsonb_build_object(k, cur ->> k); a := a || jsonb_build_object(k, v);
    end loop;
    if p_after ?| array['course', 'course_other', 'branch', 'branch_other'] and pr.kind = 'student' then
      v_via := case when private.member_audience(u) = 'school' then 'school' else 'member' end;
      select cur || coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) || jsonb_build_object('_via', v_via) into merged
        from jsonb_each(p_after) e where e.key in ('course', 'course_other', 'branch', 'branch_other', 'study_year');
      if a ? 'gender' then merged := merged || jsonb_build_object('gender', a ->> 'gender'); end if;
      chk := private.check_details('student', merged);
      if chk is not null and chk ->> 'field' <> 'gender' then return chk; end if;
      cl := private.clean_details('student', merged);
      foreach k in array array['course', 'course_other', 'branch', 'branch_other', 'study_year'] loop
        continue when (cl ->> k) is not distinct from nullif(cur ->> k, '');
        b := b || jsonb_build_object(k, cur ->> k); a := a || jsonb_build_object(k, cl ->> k);
      end loop;
    end if;
    return private.new_change('details', u, u, b, a, p_reason, p_proof);
  elsif p_kind = 'photo' then
    if private.photo_open(u) then return private.err(null, 'Your photo is not fixed yet, so you can change it yourself.'); end if;
    if coalesce((p_after ->> 'remove')::boolean, false) then return private.new_change('photo', u, u, '{}', '{"remove": true}', p_reason); end if;
    if coalesce(v_path, '') !~ ('^' || u || '/new-[0-9]{10,16}\.jpg$') or not private.file_there('member-photos', v_path) then
      return private.err(null, 'The photo did not finish uploading. Please try again.');
    end if;
    return private.new_change('photo', u, u, '{}', jsonb_build_object('path', v_path), p_reason);
  elsif p_kind in ('letter', 'chapter') then
    c := private.my_chapter_row();
    if c.id is null or c.status <> 'approved' then return private.err(null, 'Only an approved chapter needs to ask for a change.'); end if;
    if p_kind = 'letter' then
      if coalesce(v_path, '') !~ ('^' || c.id || '/new-letter-[0-9]{10,16}\.(pdf|jpg|png)$') or not private.file_there('chapter-docs', v_path) then
        return private.err(null, 'The letter did not finish uploading. Please try again.');
      end if;
      return private.new_change('letter', c.id, u, jsonb_build_object('path', c.letter_path), jsonb_build_object('path', v_path), p_reason);
    end if;
    if char_length(btrim(coalesce(p_reason, ''))) < 5 then return private.err('reason', 'Tell GRAAS why, in a few words. For example: a new principal has joined.'); end if;
    cur := to_jsonb(c);
    foreach k in array array['institution', 'branch', 'branch_other', 'principal_name', 'head_designation', 'head_department', 'address', 'city', 'state', 'pincode'] loop
      continue when not p_after ? k or (c.kind <> 'college' and k in ('branch', 'branch_other'));
      v := nullif(regexp_replace(btrim(coalesce(p_after ->> k, '')), '\s+', ' ', 'g'), '');
      continue when v is not distinct from nullif(cur ->> k, '');
      if v is null and k not in ('branch_other', 'head_department', 'address', 'pincode') then return private.err(k, 'This cannot be left empty.'); end if;
      if char_length(coalesce(v, '')) > (case k when 'address' then 300 when 'institution' then 160 else 80 end) then return private.err(k, 'This is too long.'); end if;
      if k in ('institution', 'principal_name') and char_length(v) < 3 then return private.err(k, 'Enter the full name.'); end if;
      if k = 'branch' and not coalesce((o -> 'branches') ? v, false) then return private.err(k, 'Choose the branch from the list.'); end if;
      if k = 'pincode' and v is not null and v !~ '^[1-9][0-9]{5}$' then return private.err(k, 'Enter a 6-digit PIN code.'); end if;
      b := b || jsonb_build_object(k, cur ->> k); a := a || jsonb_build_object(k, v);
    end loop;
    return private.new_change('chapter', c.id, u, b, a, p_reason, p_proof);
  end if;
  return private.err(null, 'Unknown request.');
end $$;

create or replace function public.change_request_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.change_requests;
begin
  update private.change_requests set status = 'cancelled', decided_at = now() where id = p_id and user_id = (select auth.uid()) and status = 'pending' returning * into r;
  if r.id is null then return private.err(null, 'This request is no longer waiting.'); end if;
  return jsonb_build_object('ok', true, 'kind', r.kind, 'path', r.after ->> 'path', 'proof', r.proof_path);
end $$;

-- What is fixed for the signed-in person, what they have asked for, and what GRAAS has asked of them.
create or replace function public.my_changes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is null then jsonb_build_object('ok', false) else jsonb_build_object('ok', true,
    'level', private.lock_level((select auth.uid())), 'photo_open', private.photo_open((select auth.uid())),
    'requests', coalesce((select jsonb_agg(private.change_json(r) order by r.created_at desc) from (
        select * from private.change_requests where user_id = (select auth.uid()) and status <> 'cancelled' order by created_at desc limit 12) r), '[]'::jsonb),
    'asks', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'kind', k.kind, 'label', private.change_label(k.kind), 'note', k.note, 'created_at', k.created_at) order by k.created_at)
        from private.change_asks k where k.user_id = (select auth.uid()) and k.closed_at is null), '[]'::jsonb)) end
$$;

-- 4. What staff do with it --------------------------------------------------------------------------------------------------
create or replace function public.staff_changes(p_status text default 'pending', p_user uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not private.is_staff() then private.err(null, 'Not allowed.') else jsonb_build_object('ok', true,
    'requests', coalesce((select jsonb_agg(private.change_json(r) || jsonb_build_object(
        'who', (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'email', p.email, 'login_id', p.login_id, 'phone', p.phone, 'organisation', p.organisation,
                  'has_photo', p.photo_updated_at is not null, 'photo_updated_at', p.photo_updated_at,
                  'member_no', (select m.member_no from public.memberships m where m.user_id = p.id and m.member_no is not null order by m.created_at desc limit 1))
                from public.profiles p where p.id = r.user_id),
        'chapter', (select jsonb_build_object('label', private.chapter_label(c), 'code', c.code) from public.chapters c where c.id = r.target),
        'event', (select jsonb_build_object('ref', e.ref, 'title', e.title, 'starts_at', e.starts_at, 'registered', (select count(*) from public.event_registrations g where g.event_id = e.id and g.status in ('registered', 'attended')))
                  from public.events e where e.id = r.target),
        'decided_by', (select p.full_name from public.profiles p where p.id = r.decided_by)) order by r.created_at desc)
      from (select * from private.change_requests x where private.change_staff(x.kind) and x.status <> 'cancelled'
              and (p_user is null or x.user_id = p_user) and (p_status = 'all' or x.status = p_status or (p_status = 'done' and x.status <> 'pending'))
            order by x.created_at desc limit 200) r), '[]'::jsonb),
    'asks', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'kind', k.kind, 'target', k.target, 'user_id', k.user_id, 'label', private.change_label(k.kind), 'note', k.note, 'created_at', k.created_at,
        'who', (select full_name from public.profiles where id = k.user_id), 'chapter', (select private.chapter_label(c) from public.chapters c where c.id = k.target)) order by k.created_at desc)
      from private.change_asks k where k.closed_at is null and private.change_staff(k.kind) and (p_user is null or k.user_id = p_user)), '[]'::jsonb)) end
$$;

create or replace function public.staff_change_decide(p_id uuid, p_approve boolean, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.change_requests; a jsonb; v_note text := left(nullif(btrim(coalesce(p_note, '')), ''), 600); p0 public.profiles; files jsonb := '[]'::jsonb;
begin
  select * into r from private.change_requests where id = p_id for update;
  if r.id is null or not private.change_staff(r.kind) then return private.err(null, 'Your role cannot decide this request.'); end if;
  if r.status <> 'pending' then return private.err(null, 'This request is no longer waiting for a decision.'); end if;
  if r.user_id = (select auth.uid()) and not private.is_staff(array['super_admin']::public.staff_role[]) then
    return private.err(null, 'This is your own request. Another staff member has to decide it.');
  end if;
  if not coalesce(p_approve, false) and v_note is null then return private.err('note', 'Write the reason. The person sees it.'); end if;
  a := r.after;
  if p_approve then
    if r.kind = 'details' then
      select * into p0 from public.profiles where id = r.target for update;
      update public.profiles set
        full_name = case when a ? 'full_name' then a ->> 'full_name' else full_name end, dob = case when a ? 'dob' then (a ->> 'dob')::date else dob end,
        gender = case when a ? 'gender' then a ->> 'gender' else gender end, organisation = case when a ? 'organisation' then a ->> 'organisation' else organisation end,
        designation = case when a ? 'designation' then a ->> 'designation' else designation end,
        guardian_name = case when a ? 'guardian_name' then a ->> 'guardian_name' else guardian_name end, guardian_phone = case when a ? 'guardian_phone' then a ->> 'guardian_phone' else guardian_phone end,
        course = case when a ? 'course' then a ->> 'course' else course end, course_other = case when a ? 'course_other' then a ->> 'course_other' else course_other end,
        branch = case when a ? 'branch' then a ->> 'branch' else branch end, branch_other = case when a ? 'branch_other' then a ->> 'branch_other' else branch_other end,
        study_year = case when a ? 'study_year' then a ->> 'study_year' else study_year end
      where id = r.target;
      if a ? 'organisation' then
        update public.memberships set organisation = a ->> 'organisation' where user_id = r.target and status in ('pending_approval', 'pending_payment', 'active', 'suspended');
      end if;
      if a ? 'full_name' then
        update public.chapters set head_name = a ->> 'full_name' where head_user = r.target;
        update public.chapter_members set full_name = a ->> 'full_name' where user_id = r.target;
        update public.experts set full_name = a ->> 'full_name' where user_id = r.target and private.norm_name(full_name) = private.norm_name(p0.full_name);
      end if;
    elsif r.kind = 'photo' then
      if coalesce((a ->> 'remove')::boolean, false) then
        update public.profiles set photo_updated_at = null where id = r.target;
        files := files || jsonb_build_array(jsonb_build_object('bucket', 'member-photos', 'path', r.target || '/photo.jpg'));
      else
        if not private.file_there('member-photos', r.target || '/photo.jpg', r.created_at) then return private.err(null, 'The new photo has not been put in place yet. Press Approve again.'); end if;
        update public.profiles set photo_updated_at = now() where id = r.target;
      end if;
    elsif r.kind = 'letter' then
      if not private.file_there('chapter-docs', a ->> 'path') then return private.err(null, 'The new letter is missing. Decline this and ask for it again.'); end if;
      update public.chapters set letter_path = a ->> 'path', letter_uploaded_at = r.created_at where id = r.target;
    elsif r.kind = 'chapter' then
      begin
        update public.chapters set
          institution = case when a ? 'institution' then a ->> 'institution' else institution end, branch = case when a ? 'branch' then a ->> 'branch' else branch end,
          branch_other = case when a ? 'branch_other' then a ->> 'branch_other' else branch_other end, principal_name = case when a ? 'principal_name' then a ->> 'principal_name' else principal_name end,
          head_designation = case when a ? 'head_designation' then a ->> 'head_designation' else head_designation end, head_department = case when a ? 'head_department' then a ->> 'head_department' else head_department end,
          address = case when a ? 'address' then a ->> 'address' else address end, city = case when a ? 'city' then a ->> 'city' else city end,
          state = case when a ? 'state' then a ->> 'state' else state end, pincode = case when a ? 'pincode' then a ->> 'pincode' else pincode end
        where id = r.target;
      exception when unique_violation then return private.err(null, 'Another chapter already has this institution and branch, so this cannot be approved.');
      end;
    elsif r.kind = 'expert' then
      update public.experts set
        full_name = case when a ? 'full_name' then a ->> 'full_name' else full_name end, headline = case when a ? 'headline' then a ->> 'headline' else headline end,
        bio = case when a ? 'bio' then a ->> 'bio' else bio end, organisation = case when a ? 'organisation' then a ->> 'organisation' else organisation end,
        designation = case when a ? 'designation' then a ->> 'designation' else designation end, linkedin = case when a ? 'linkedin' then a ->> 'linkedin' else linkedin end,
        website = case when a ? 'website' then a ->> 'website' else website end,
        expertise = case when a ? 'expertise' then array(select jsonb_array_elements_text(a -> 'expertise')) else expertise end
      where user_id = r.target;
    elsif r.kind = 'event' then
      if a ? 'starts_at' and (a ->> 'starts_at')::timestamptz < now() then return private.err(null, 'The new date has already passed, so this cannot be approved. Decline it and ask for another date.'); end if;
      if exists (select 1 from public.events where id = r.target and (starts_at <= now() or status in ('cancelled', 'completed', 'removed'))) then
        return private.err(null, 'This event has started or is closed, so its details stay as they are. Decline this request.');
      end if;
      update public.events set
        kind = case when a ? 'kind' then a ->> 'kind' else kind end, title = case when a ? 'title' then a ->> 'title' else title end,
        summary = case when a ? 'summary' then a ->> 'summary' else summary end, description = case when a ? 'description' then a ->> 'description' else description end,
        speaker_name = case when a ? 'speaker_name' then a ->> 'speaker_name' else speaker_name end, speaker_title = case when a ? 'speaker_title' then a ->> 'speaker_title' else speaker_title end,
        speaker_bio = case when a ? 'speaker_bio' then a ->> 'speaker_bio' else speaker_bio end,
        starts_at = case when a ? 'starts_at' then (a ->> 'starts_at')::timestamptz else starts_at end, ends_at = case when a ? 'ends_at' then (a ->> 'ends_at')::timestamptz else ends_at end,
        mode = case when a ? 'mode' then a ->> 'mode' else mode end, chapter_only = case when a ? 'chapter_only' then (a ->> 'chapter_only')::boolean else chapter_only end,
        certificate = case when a ? 'certificate' then (a ->> 'certificate')::boolean else certificate end,
        audience = case when a ? 'audience' then array(select jsonb_array_elements_text(a -> 'audience')) else audience end,
        topics = case when a ? 'topics' then array(select jsonb_array_elements_text(a -> 'topics')) else topics end
      where id = r.target;
    end if;
  elsif r.kind = 'letter' then
    files := files || jsonb_build_array(jsonb_build_object('bucket', 'chapter-docs', 'path', a ->> 'path'));
  end if;
  if r.kind = 'photo' and a ? 'path' then files := files || jsonb_build_array(jsonb_build_object('bucket', 'member-photos', 'path', a ->> 'path')); end if;
  if r.proof_path is not null then files := files || jsonb_build_array(jsonb_build_object('bucket', 'member-docs', 'path', r.proof_path)); end if;
  update private.change_requests set status = case when p_approve then 'approved' else 'declined' end, note = v_note, proof_path = null,
    decided_by = (select auth.uid()), decided_at = now() where id = r.id;
  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values ((select auth.uid()), case when p_approve then 'change_approved' else 'change_declined' end,
    case when r.kind in ('letter', 'chapter') then 'chapters' when r.kind = 'event' then 'events' when r.kind = 'expert' then 'experts' else 'profiles' end, r.target::text,
    jsonb_build_object('ref', r.ref, 'kind', r.kind, 'fields', (select coalesce(string_agg(k, ', '), '') from jsonb_object_keys(a) k), 'note', v_note));
  perform private.enqueue(r.user_id, case when p_approve then 'change_approved' else 'change_declined' end, jsonb_build_object('what', private.change_label(r.kind), 'ref', r.ref,
    'note', coalesce(v_note, case when p_approve then 'The new details are now on your GRAAS records.' else '' end), 'link', private.change_link(r.kind, r.target)), 'change:' || r.id);
  return jsonb_build_object('ok', true, 'files', files);
end $$;

-- GRAAS asks for a correction, a new photo or a new letter.
create or replace function public.staff_ask_change(p_kind text, p_target uuid, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_note text := left(btrim(coalesce(p_note, '')), 600);
begin
  if p_kind not in ('details', 'photo', 'letter', 'chapter', 'expert') or not private.change_staff(p_kind) then return private.err(null, 'Your role cannot do this.'); end if;
  if char_length(v_note) < 5 then return private.err('note', 'Say what is needed. The person sees this.'); end if;
  v_user := case when p_kind in ('letter', 'chapter') then (select head_user from public.chapters where id = p_target and removed_at is null) else (select id from public.profiles where id = p_target) end;
  if v_user is null then return private.err(null, 'Not found.'); end if;
  if p_kind in ('letter', 'chapter') and not exists (select 1 from public.chapters where id = p_target and status = 'approved') then return private.err(null, 'This chapter is not approved yet, so the coordinator can still change this.'); end if;
  if exists (select 1 from private.change_requests where kind = p_kind and target = p_target and status = 'pending') then return private.err(null, 'A request for this is already waiting for your decision.'); end if;
  insert into private.change_asks (kind, target, user_id, note, by_staff) values (p_kind, p_target, v_user, v_note, (select auth.uid()))
  on conflict (kind, target) where closed_at is null do update set note = excluded.note, by_staff = excluded.by_staff, created_at = now();
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'change_asked', case when p_kind in ('letter', 'chapter') then 'chapters' else 'profiles' end, p_target::text, jsonb_build_object('kind', p_kind, 'note', v_note));
  perform private.enqueue(v_user, 'change_asked', jsonb_build_object('what', private.change_label(p_kind), 'note', v_note, 'link', private.change_link(p_kind, p_target)));
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.staff_ask_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update private.change_asks set closed_at = now(), closed_as = 'cancelled' where id = p_id and closed_at is null and private.change_staff(kind);
  if not found then return private.err(null, 'This is already closed.'); end if;
  return jsonb_build_object('ok', true);
end $$;

insert into public.message_templates (event, channel, audience, label, description, subject, body, sort) values
 ('change_approved', 'email', 'member', 'Change approved', 'Sent when GRAAS approves a change to fixed details.', 'Your {{what}} is updated', E'Hi {{name}},\n\nGRAAS has approved your request {{ref}} and updated your **{{what}}**.\n\n{{note}}\n\n[Open your account]({{link}})', 130),
 ('change_declined', 'email', 'member', 'Change not approved', 'Sent when GRAAS declines a change to fixed details.', 'About your request to change your {{what}}', E'Hi {{name}},\n\nGRAAS could not approve your request {{ref}} to change your **{{what}}**. Nothing was changed.\n\nReason: {{note}}\n\nYou can send a new request with the right details.\n\n[Open your account]({{link}})', 131),
 ('change_asked', 'email', 'member', 'GRAAS asks for a correction', 'Sent when staff ask a person for corrected details, a new photo or a new letter.', 'GRAAS needs your corrected {{what}}', E'Hi {{name}},\n\nGRAAS has asked you to send your **{{what}}** again:\n\n{{note}}\n\nSign in and send it from your account. GRAAS checks it and then updates your records.\n\n[Open your account]({{link}})', 132),
 ('staff_change_new', 'email', 'staff', 'Staff: change requested', 'Sent to the staff alert address when someone asks to change fixed details.', 'Change requested by {{who}}: {{what}}', E'Hi {{name}},\n\n**{{who}}** has asked to change their {{what}} ({{ref}}).\n\nReason: {{reason}}\n\n[Open Change requests in admin]({{link}})', 133)
on conflict do nothing;

-- 5. The member's own form keeps fixed details as they are ------------------------------------------------------------------
create or replace function private.hold_locked(pr public.profiles, p_level int, q jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare cur jsonb := to_jsonb(pr); k text; v_old text; v_new text;
begin
  if p_level = 0 then return q; end if;
  foreach k in array (case when p_level = 2 then array['full_name', 'organisation', 'designation', 'gender', 'course', 'course_other', 'branch', 'branch_other', 'guardian_name', 'guardian_phone'] else array['full_name'] end) loop
    v_old := nullif(btrim(coalesce(cur ->> k, '')), ''); v_new := nullif(btrim(coalesce(q ->> k, '')), '');
    -- A student has no designation: an empty one stays empty.
    if v_old is null and not (k = 'designation' and pr.kind = 'student') then continue; end if;
    if q ? k and v_new is distinct from v_old and not (v_new is null and k in ('course_other', 'branch_other', 'guardian_name', 'guardian_phone', 'designation')) then
      return jsonb_build_object('_err', private.err(k, 'Your ' || private.field_label(k) || ' is fixed after approval. Use "Ask GRAAS to change" to send a correction.') || jsonb_build_object('locked', true));
    end if;
    q := q || jsonb_build_object(k, v_old);
  end loop;
  return q;
end $$;

do $patch$
declare d text := pg_get_functiondef('public.member_update_profile(jsonb)'::regprocedure); n text;
begin
  n := replace(d, 'v_dob date; v_new_dob date; v_minor boolean;', 'v_dob date; v_new_dob date; v_minor boolean; v_lock int;');
  if n = d then raise exception 'Not patched: member_update_profile 1'; end if; d := n;
  n := replace(d, $a$  if char_length(trim(coalesce(q->>'full_name', ''))) < 2 then$a$, $a$  -- 0034: after approval the important details stay as they are; a different value is refused, an empty one may be filled in once.
  v_lock := private.lock_level(pr.id);
  q := private.hold_locked(pr, v_lock, q);
  if q ? '_err' then return q -> '_err'; end if;
  if char_length(trim(coalesce(q->>'full_name', ''))) < 2 then$a$);
  if n = d then raise exception 'Not patched: member_update_profile 2'; end if; d := n;
  n := replace(d, $a$    if v_chk is not null then return v_chk; end if;
  end if;
  if v_minor then$a$, $a$    -- A fixed value is not checked again against today's lists.
    if v_chk is not null and (v_lock < 2 or coalesce(to_jsonb(pr) ->> (v_chk ->> 'field'), '') = '' or v_chk ->> 'field' = 'study_year') then return v_chk; end if;
  end if;
  if v_minor then$a$);
  if n = d then raise exception 'Not patched: member_update_profile 3'; end if; d := n;
  n := replace(d, $a$  v := private.clean_details(pr.kind, q);$a$, $a$  v := private.clean_details(pr.kind, q);
  if v_lock = 2 then
    v := v || jsonb_strip_nulls(jsonb_build_object('gender', nullif(pr.gender, ''), 'course', nullif(pr.course, ''), 'course_other', nullif(pr.course_other, ''),
      'branch', nullif(pr.branch, ''), 'branch_other', nullif(pr.branch_other, '')));
  end if;$a$);
  if n = d then raise exception 'Not patched: member_update_profile 4'; end if;
  execute n;
end $patch$;

-- An application can no longer touch the profile of someone who already has a membership.
create or replace function private.membership_open(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships where user_id = p_user and status in ('pending_approval', 'pending_payment', 'active', 'suspended'))
$$;
do $patch$
declare f text; d text; n text;
begin
  foreach f in array array['public.member_apply(text, text)', 'public.member_reapply(text, text, jsonb)'] loop
    d := pg_get_functiondef(f::regprocedure);
    n := replace(d, $a$'Please sign in.'); end if;$a$, $a$'Please sign in.'); end if;
  if private.membership_open((select auth.uid())) then return jsonb_build_object('ok', false, 'error', 'You already have a membership or an application in progress.'); end if;$a$);
    if n = d then raise exception 'Not patched: %', f; end if;
    execute n;
  end loop;
end $patch$;

-- 6. Photo ----------------------------------------------------------------------------------------------------------------------
create or replace function public.member_set_photo(p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid());
begin
  if u is null then return private.err(null, 'Please sign in again.'); end if;
  if not private.photo_open(u) then
    return private.err(null, 'Your photo is fixed after approval. Use "Ask GRAAS to change" to send a new one.') || jsonb_build_object('locked', true);
  end if;
  if p_on and not private.file_there('member-photos', u || '/photo.jpg') then return private.err(null, 'The photo did not finish uploading. Please try again.'); end if;
  update public.profiles set photo_updated_at = case when p_on then now() end where id = u;
  return jsonb_build_object('ok', true);
end $$;

alter policy member_photos_insert on storage.objects with check (
  bucket_id = 'member-photos' and (
    ((storage.foldername(name))[1] = (select auth.uid())::text and (
        (name = (select auth.uid())::text || '/photo.jpg' and private.photo_open((select auth.uid())))
     or (name ~ '^[0-9a-f-]{36}/new-[0-9]{10,16}\.jpg$' and private.folder_room('member-photos', (select auth.uid())::text, 5))))
    or private.is_staff(array['membership_desk']::public.staff_role[])));
alter policy member_photos_update on storage.objects
  using (bucket_id = 'member-photos' and ((name = (select auth.uid())::text || '/photo.jpg' and private.photo_open((select auth.uid())))
     or private.is_staff(array['membership_desk']::public.staff_role[])))
  with check (bucket_id = 'member-photos' and ((name = (select auth.uid())::text || '/photo.jpg' and private.photo_open((select auth.uid())))
     or private.is_staff(array['membership_desk']::public.staff_role[])));
alter policy member_photos_delete on storage.objects using (
  bucket_id = 'member-photos' and (
    ((storage.foldername(name))[1] = (select auth.uid())::text and (
        (name = (select auth.uid())::text || '/photo.jpg' and private.photo_open((select auth.uid())))
     or (name ~ '/new-[0-9]+\.jpg$' and not private.file_held(bucket_id, name))))
    or private.is_staff(array['membership_desk']::public.staff_role[])));
-- Only the photo in use is ever shown to others; a photo waiting for approval is not.
alter policy member_photos_shared on storage.objects using (
  bucket_id = 'member-photos' and name like '%/photo.jpg' and private.photo_visible((storage.foldername(name))[1]));

-- 7. Documents: the file behind a saved document cannot be swapped --------------------------------------------------------------
alter policy member_docs_insert on storage.objects with check (
  bucket_id = 'member-docs' and (storage.foldername(name))[1] = (select auth.uid())::text
  and not private.file_held(bucket_id, name) and private.folder_room('member-docs', (select auth.uid())::text, 30));
alter policy member_docs_delete on storage.objects using (
  bucket_id = 'member-docs' and not private.file_held(bucket_id, name) and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (name ~ '/proof-[0-9]+\.[a-z]+$' and private.is_staff(array['membership_desk', 'chapter_manager']::public.staff_role[]))));
-- A coordinator's proof is read by the chapter team too.
alter policy member_docs_select on storage.objects using (
  bucket_id = 'member-docs' and ((storage.foldername(name))[1] = (select auth.uid())::text
    or private.is_staff(array['membership_desk']::public.staff_role[])
    or (name ~ '/proof-[0-9]+\.[a-z]+$' and private.is_staff(array['chapter_manager']::public.staff_role[]))));
do $patch$
declare d text := pg_get_functiondef('public.member_doc_update(uuid, jsonb)'::regprocedure); n text;
begin
  n := replace(d, $a$  update public.member_documents set title = v_title$a$, $a$  if v_changed and d.verify_status = 'verified' then
    return private.err(null, 'GRAAS has verified this document, so its details are fixed. To correct it, remove it and add it again for a new check.');
  end if;
  if v_changed and d.verify_status = 'requested' then return private.err(null, 'GRAAS is checking this document now, so its details are fixed until the check is done.'); end if;
  update public.member_documents set title = v_title$a$);
  if n = d then raise exception 'Not patched: member_doc_update'; end if;
  execute n;
end $patch$;

-- 8. Chapters --------------------------------------------------------------------------------------------------------------------
do $patch$
declare d text := pg_get_functiondef('public.chapter_save(jsonb)'::regprocedure); n text;
begin
  n := replace(d, $a$  if v_phone !~ $a$, $a$  -- 0034: after approval only the website and the coordinator's mobile are changed here; the rest goes through a request.
  if c.id is not null and c.status = 'approved' then
    if p ? 'principal_name' and v_principal is distinct from coalesce(c.principal_name, '') or p ? 'head_designation' and v_desig is distinct from coalesce(c.head_designation, '')
       or p ? 'address' and coalesce(v_address, '') <> coalesce(c.address, '') or p ? 'pincode' and v_pin <> coalesce(c.pincode, '')
       or p ? 'head_department' and coalesce(v_dept, c.head_department, '') <> coalesce(c.head_department, '')
       or p ? 'institution' and v_inst <> c.institution or p ? 'city' and v_city <> coalesce(c.city, '') or p ? 'state' and coalesce(v_state, '') <> coalesce(c.state, '')
       or p ? 'branch' and coalesce(v_branch, '') <> coalesce(c.branch, '') then
      return private.err(null, 'These details are fixed after approval. Use "Ask GRAAS to change" to send a correction.') || jsonb_build_object('locked', true);
    end if;
    if v_phone !~ '^([6-9][0-9]{9}|[1-9][0-9]{10,14})$' then return private.err('head_phone', 'Enter your mobile number (10 digits in India, or with the country code).'); end if;
    update public.chapters set website = case when p ? 'website' then v_web else website end, head_phone = v_phone, head_name = pr.full_name, head_email = pr.email where id = c.id;
    return jsonb_build_object('ok', true, 'id', c.id);
  end if;
  if v_phone !~ $a$);
  if n = d or position('0034' in replace(n, '-- 0034', '')) > 0 then raise exception 'Not patched: chapter_save'; end if;
  execute n;
end $patch$;

create or replace function public.chapter_set_letter(p_path text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.chapters;
begin
  c := private.my_chapter_row();
  if c.id is null then return private.err(null, 'Save the chapter details first.'); end if;
  if c.status = 'approved' then return private.err(null, 'The approved letter is fixed. Use "Ask GRAAS to change" to send a new one.') || jsonb_build_object('locked', true); end if;
  if c.status not in ('draft', 'rejected') then return private.err(null, 'The letter cannot be changed while GRAAS is reviewing it.'); end if;
  if coalesce(p_path, '') not like c.id::text || '/%' then return private.err(null, 'That file does not belong to this chapter.'); end if;
  if not private.file_there('chapter-docs', p_path) then return private.err(null, 'The letter did not finish uploading. Please try again.'); end if;
  update public.chapters set letter_path = p_path, letter_uploaded_at = now() where id = c.id;
  return jsonb_build_object('ok', true);
end $$;

alter policy chapter_docs_insert on storage.objects with check (
  bucket_id = 'chapter-docs' and not private.file_held(bucket_id, name) and private.folder_room('chapter-docs', (storage.foldername(name))[1], 25)
  and (storage.foldername(name))[1] in (select c.id::text from public.chapters c where c.head_user = (select auth.uid())
        and (c.status in ('draft', 'rejected') or (c.status = 'approved' and name ~ '/new-letter-[0-9]{10,16}\.(pdf|jpg|png)$'))));
alter policy chapter_docs_update on storage.objects
  using (bucket_id = 'chapter-docs' and not private.file_held(bucket_id, name)
    and (storage.foldername(name))[1] in (select c.id::text from public.chapters c where c.head_user = (select auth.uid()) and c.status in ('draft', 'rejected')))
  with check (bucket_id = 'chapter-docs' and not private.file_held(bucket_id, name)
    and (storage.foldername(name))[1] in (select c.id::text from public.chapters c where c.head_user = (select auth.uid()) and c.status in ('draft', 'rejected')));
create policy chapter_docs_new_delete on storage.objects for delete to authenticated using (
  bucket_id = 'chapter-docs' and name ~ '/new-letter-[0-9]+\.[a-z]+$' and not private.file_held(bucket_id, name)
  and (private.is_staff(array['chapter_manager', 'membership_desk']::public.staff_role[])
    or (storage.foldername(name))[1] in (select c.id::text from public.chapters c where c.head_user = (select auth.uid()))));

-- Free seats (16 Dec 2026, Sagar: "once free slots approved by admin then it'll show 0 after deleting or removing or deactivating the
-- student at any situation and will get these free slot next year only"). A free seat is used the moment GRAAS approves the student.
-- The use is kept in its own list, which nothing deletes, so it does not matter what happens to the student, the login or the row.
-- A chapter year starts on the approval date; the seats are new again in the next year, once the chapter is renewed.
create table if not exists private.free_slots (
  row_id uuid primary key,          -- the student's row on the chapter list; on purpose without a link, so it outlives that row
  chapter_id uuid not null references public.chapters (id) on delete cascade,
  used_on date not null default private.today()
);
create index if not exists free_slots_chapter on private.free_slots (chapter_id, used_on);
alter table private.free_slots enable row level security;
revoke all on private.free_slots from public, anon, authenticated;

create or replace function private.use_free_slot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.seat = 'free' and new.status in ('ready', 'provisioning', 'active') then
    insert into private.free_slots (row_id, chapter_id) select new.id, c.id from public.chapters c where c.id = new.chapter_id and c.kind = 'college'
    on conflict (row_id) do nothing;
  end if;
  return null;
end $$;
create or replace trigger chapter_members_free_slot after insert or update of status, seat on public.chapter_members for each row execute function private.use_free_slot();
-- Students approved before today.
insert into private.free_slots (row_id, chapter_id, used_on)
select r.id, r.chapter_id, (coalesce(r.decided_at, r.created_at) at time zone 'Asia/Kolkata')::date
from public.chapter_members r join public.chapters c on c.id = r.chapter_id
where c.kind = 'college' and r.seat = 'free' and (r.status in ('ready', 'provisioning', 'active', 'failed') or r.user_id is not null)
on conflict (row_id) do nothing;

-- The first day of the chapter's present year. A chapter that has ended and is not renewed stays in its last year.
create or replace function private.chapter_year_start(c public.chapters) returns date
language sql stable security definer set search_path = '' as $$
  select a + make_interval(years => greatest(extract(year from age(least(private.today(), coalesce(c.valid_until, private.today())), a))::int, 0))::interval
  from (select (c.approved_at at time zone 'Asia/Kolkata')::date a) x
$$;
create or replace function private.free_slots_json(c public.chapters) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('seats', c.free_seats, 'used', u.n, 'waiting', w.n, 'left', greatest(c.free_seats - u.n - w.n, 0),
    'next_on', (private.chapter_year_start(c) + interval '1 year')::date)
  from (select count(*)::int n from private.free_slots f where f.chapter_id = c.id and (c.approved_at is null or f.used_on >= private.chapter_year_start(c))) u,
       (select count(*)::int n from public.chapter_members r where r.chapter_id = c.id and r.seat = 'free' and r.status = 'pending') w
  where c.kind = 'college' and c.free_seats is not null
$$;

-- When a free seat is open (a student taken off the list or rejected before approval, more free seats given by GRAAS, or a new chapter
-- year), the student who was added first moves into it, so only students beyond the free seats are paid for.
create or replace function private.rebalance_seats(p_chapter uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare c public.chapters; v_room int; n int;
begin
  select * into c from public.chapters where id = p_chapter;
  if c.id is null or c.kind <> 'college' or c.free_seats is null then return 0; end if;
  v_room := (private.free_slots_json(c) ->> 'left')::int;
  if v_room <= 0 then return 0; end if;
  with pick as (
    select r.id from public.chapter_members r where r.chapter_id = c.id and r.seat = 'paid' and r.status in ('pending', 'awaiting_payment')
       and not exists (select 1 from public.orders o where o.id = r.order_id and o.status = 'created' and o.created_at > now() - interval '30 minutes')
     order by r.created_at, r.id limit v_room)
  update public.chapter_members r set seat = 'free', status = 'pending', order_id = null from pick where r.id = pick.id;
  get diagnostics n = row_count;
  if n > 0 and c.status = 'approved' then
    perform private.enqueue_staff('staff_roster_pending', jsonb_build_object('chapter', private.chapter_label(c), 'code', coalesce(c.code, ''), 'count', n::text, 'link', 'https://graas.org.in/admin'));
  end if;
  return n;
end $$;

-- Adding students and the console count free seats from that list.
do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('public.chapter_add_members(jsonb, boolean)'::regprocedure);
  n := replace(d, $a$  select count(*) into v_free_used from public.chapter_members
   where chapter_id = c.id and seat = 'free' and status not in ('rejected', 'removed', 'failed');$a$, $a$  perform private.rebalance_seats(c.id);
  v_free_used := coalesce((select (j ->> 'used')::int + (j ->> 'waiting')::int from private.free_slots_json(c) j), 0);$a$);
  if n = d then raise exception 'Not patched: chapter_add_members'; end if;
  execute n;
  d := pg_get_functiondef('public.my_chapter()'::regprocedure);
  n := replace(d, $a$    'settings', private.chapter_settings(),$a$, $a$    'free', case when c.id is null then null else private.free_slots_json(c) end,
    'settings', private.chapter_settings(),$a$);
  if n = d then raise exception 'Not patched: my_chapter'; end if;
  execute n;
end $patch$;
create or replace function public.staff_chapter_slots(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not private.is_staff(array['chapter_manager', 'membership_desk']::public.staff_role[]) then private.err(null, 'Not allowed.')
              else (select jsonb_build_object('ok', true, 'free', private.free_slots_json(c)) from public.chapters c where c.id = p_id) end
$$;

create or replace function public.chapter_remove_member(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.chapters; n int; v_moved int;
begin
  c := private.my_chapter_row();
  if c.id is null then return private.err(null, 'No chapter found.'); end if;
  if c.status = 'submitted' then return private.err(null, 'The list is with GRAAS for review. You can change it after the decision.'); end if;
  if exists (select 1 from public.chapter_members r join public.orders o on o.id = r.order_id
             where r.id = p_id and r.chapter_id = c.id and o.status = 'created' and o.created_at > now() - interval '30 minutes') then
    return private.err(null, 'A payment that includes this student was started a few minutes ago. Finish it, or try again in half an hour.');
  end if;
  update public.chapter_members set status = 'removed', order_id = null
   where id = p_id and chapter_id = c.id and status in ('pending', 'awaiting_payment', 'failed');
  get diagnostics n = row_count;
  if n = 0 then return private.err(null, 'Only a student who is not yet a member can be taken off the list. For a member, write to GRAAS.'); end if;
  v_moved := private.rebalance_seats(c.id);
  return jsonb_build_object('ok', true, 'moved_to_free', v_moved);
end $$;
do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('public.staff_roster_action(uuid[], text, text)'::regprocedure);
  n := replace(d, 'get diagnostics n = row_count;', $a$get diagnostics n = row_count;
  if p_action = 'reject' and n > 0 then perform private.rebalance_seats(x.chapter_id) from (select distinct chapter_id from public.chapter_members where id = any (p_ids)) x; end if;$a$);
  if n = d then raise exception 'Not patched: staff_roster_action'; end if;
  execute n;
  d := pg_get_functiondef('public.staff_chapter_action(uuid, text, text, integer)'::regprocedure);
  n := replace(d, $a$coalesce(': ' || v_note, '')) where id = c.id;
  elsif p_action = 'extend' then$a$, $a$coalesce(': ' || v_note, '')) where id = c.id;
    perform private.rebalance_seats(c.id);
  elsif p_action = 'extend' then$a$);
  if n = d then raise exception 'Not patched: staff_chapter_action'; end if; d := n;
  n := replace(d, $a$coalesce(': ' || v_note, '')) where id = c.id;
  elsif p_action = 'note' then$a$, $a$coalesce(': ' || v_note, '')) where id = c.id;
    perform private.rebalance_seats(c.id);
  elsif p_action = 'note' then$a$);
  if n = d then raise exception 'Not patched: staff_chapter_action extend'; end if;
  execute n;
end $patch$;

-- 9. Experts ---------------------------------------------------------------------------------------------------------------------
do $patch$
declare d text := pg_get_functiondef('public.expert_apply(jsonb)'::regprocedure); n text;
begin
  n := replace(d, 'x public.experts; pr public.profiles; v_name text;', 'x public.experts; pr public.profiles; v_name text; v_new jsonb; v_cur jsonb; k text; b jsonb := ''{}''; a jsonb := ''{}'';');
  if n = d then raise exception 'Not patched: expert_apply 1'; end if; d := n;
  n := replace(d, $a$  insert into public.experts (user_id,$a$, $a$  -- 0034: GRAAS approved this profile as it was read, so a change waits for approval too.
  if x.status = 'paused' then return private.err(null, 'GRAAS has paused your expert profile. Please write to GRAAS.'); end if;
  if x.status = 'approved' then
    v_cur := to_jsonb(x);
    v_new := jsonb_build_object('full_name', left(v_name, 120), 'headline', left(trim(p ->> 'headline'), 160), 'bio', left(trim(p ->> 'bio'), 2000),
      'expertise', to_jsonb(private.clean_tags(p -> 'expertise', 12, 40)), 'organisation', nullif(left(trim(coalesce(p ->> 'organisation', '')), 120), ''),
      'designation', nullif(left(trim(coalesce(p ->> 'designation', '')), 120), ''), 'linkedin', private.clean_url(p ->> 'linkedin'), 'website', private.clean_url(p ->> 'website'));
    for k in select jsonb_object_keys(v_new) loop
      if (p ? k or k = 'full_name') and (v_new -> k) is distinct from (v_cur -> k) then b := b || jsonb_build_object(k, v_cur -> k); a := a || jsonb_build_object(k, v_new -> k); end if;
    end loop;
    return private.new_change('expert', u, u, b, a, p ->> 'reason') || jsonb_build_object('status', 'approved');
  end if;
  insert into public.experts (user_id,$a$);
  if n = d then raise exception 'Not patched: expert_apply 2'; end if;
  execute n;
end $patch$;

-- 10. Events: what GRAAS approved is what members see -------------------------------------------------------------------------------
create or replace function private.event_change(e public.events, n jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cur jsonb := to_jsonb(e); k text; b jsonb := '{}'; a jsonb := '{}'; r jsonb; v_direct boolean;
begin
  for k in select jsonb_object_keys(n) loop
    if k not in ('venue', 'city', 'join_link', 'capacity', 'register_by') and (n -> k) is distinct from (cur -> k) then
      b := b || jsonb_build_object(k, cur -> k); a := a || jsonb_build_object(k, n -> k);
    end if;
  end loop;
  if e.starts_at <= now() then
    if a <> '{}'::jsonb or coalesce(e.ends_at, e.starts_at + interval '3 hours') < now() then
      return private.err(null, 'This event has started, so its details are fixed. Write to GRAAS if something is wrong.');
    end if;
    update public.events set join_link = n ->> 'join_link' where id = e.id;
    return jsonb_build_object('ok', true, 'id', e.id, 'ref', e.ref, 'status', e.status);
  end if;
  v_direct := (cur ->> 'venue') is distinct from (n ->> 'venue') or (cur ->> 'city') is distinct from (n ->> 'city') or (cur ->> 'join_link') is distinct from (n ->> 'join_link')
    or (cur ->> 'capacity') is distinct from (n ->> 'capacity') or e.register_by is distinct from (n ->> 'register_by')::timestamptz;
  if a <> '{}'::jsonb then
    r := private.new_change('event', e.id, (select auth.uid()), b, a, p_reason);
    if not (r ->> 'ok')::boolean then return r; end if;
  end if;
  if v_direct then
    update public.events set venue = n ->> 'venue', city = n ->> 'city', join_link = n ->> 'join_link', capacity = (n ->> 'capacity')::int, register_by = (n ->> 'register_by')::timestamptz where id = e.id;
    insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'event_edited', 'events', e.id::text, jsonb_build_object('status', e.status, 'host', e.host_type, 'fields', 'place, link, seats or last date'));
  end if;
  return jsonb_build_object('ok', true, 'id', e.id, 'ref', e.ref, 'status', e.status, 'requested', a <> '{}'::jsonb, 'request', r -> 'request');
end $$;
do $patch$
declare d text := pg_get_functiondef('public.host_event_save(jsonb)'::regprocedure); n text;
begin
  n := replace(d, $a$  if e.id is null then
    insert into public.events$a$, $a$  -- 0034: a host's change to an approved event goes to GRAAS first. Place, joining link, seats and last date stay in the host's hands.
  if e.id is not null and not staff and e.status in ('approved', 'paused', 'awaiting_fee') then
    return private.event_change(e, jsonb_build_object('kind', v_kind, 'title', left(trim(p ->> 'title'), 140), 'summary', nullif(left(trim(coalesce(p ->> 'summary', '')), 220), ''),
      'description', left(trim(p ->> 'description'), 8000), 'speaker_name', nullif(left(trim(coalesce(p ->> 'speaker_name', '')), 120), ''),
      'speaker_title', nullif(left(trim(coalesce(p ->> 'speaker_title', '')), 160), ''), 'speaker_bio', nullif(left(trim(coalesce(p ->> 'speaker_bio', '')), 1500), ''),
      'starts_at', v_start, 'ends_at', v_end, 'mode', coalesce(p ->> 'mode', 'online'), 'venue', nullif(left(trim(coalesce(p ->> 'venue', '')), 200), ''),
      'city', nullif(left(trim(coalesce(p ->> 'city', '')), 80), ''), 'join_link', private.clean_url(p ->> 'join_link'), 'capacity', nullif(p ->> 'capacity', '')::int,
      'register_by', v_reg, 'audience', (select to_jsonb(array(select x from unnest(e.audience) x where x = any (v_aud)) || array(select x from unnest(v_aud) x where not x = any (e.audience)))),
      'chapter_only', v_host = 'chapter' and coalesce((p ->> 'chapter_only')::boolean, false),
      'certificate', coalesce((p ->> 'certificate')::boolean, true), 'topics', to_jsonb(private.clean_tags(p -> 'topics', 10, 40))), p ->> 'reason');
  end if;
  if e.id is null then
    insert into public.events$a$);
  if n = d then raise exception 'Not patched: host_event_save'; end if;
  execute n;
  -- Attendance makes certificates, so a host marks it while the event is fresh.
  d := pg_get_functiondef('public.host_attendance(uuid, uuid[], boolean)'::regprocedure);
  n := replace(d, $a$  update public.event_registrations set status$a$, $a$  if not private.is_staff(array['event_manager']::public.staff_role[]) then
    if e.status not in ('approved', 'completed') then return private.err(null, 'Attendance can be marked only for an approved event.'); end if;
    if coalesce(e.ends_at, e.starts_at) < now() - interval '14 days' then return private.err(null, 'Attendance closes 14 days after the event. Write to GRAAS for a correction.'); end if;
  end if;
  update public.event_registrations set status$a$);
  if n = d then raise exception 'Not patched: host_attendance'; end if;
  execute n;
end $patch$;

-- 11. Certificates of the Robo Lab and the Skill Series need real time ------------------------------------------------------------------
do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('public.lab_finish(text, integer, integer)'::regprocedure);
  n := replace(d, $a$  insert into private.lab_progress as s$a$, $a$  if a < 3 then return private.err(null, 'Please answer the questions first.'); end if;
  if not exists (select 1 from private.lab_progress where user_id = u and series = p_series)
     and exists (select 1 from private.lab_progress where user_id = u and completed_at > now() - interval '45 seconds') then
    return private.err(null, 'That was very quick! Wait a few seconds, then save again.');
  end if;
  insert into private.lab_progress as s$a$);
  if n = d then raise exception 'Not patched: lab_finish'; end if;
  execute n;
  d := pg_get_functiondef('public.skill_finish(text, integer, integer)'::regprocedure);
  n := replace(d, $a$  insert into private.skill_progress as s$a$, $a$  if a < 6 then return private.err(null, 'Please answer all the questions first.'); end if;
  if not exists (select 1 from private.skill_progress where user_id = u and series = p_series)
     and exists (select 1 from private.skill_progress where user_id = u and completed_at > now() - interval '60 seconds') then
    return private.err(null, 'That was very quick. Wait a few seconds, then press Finish again.');
  end if;
  insert into private.skill_progress as s$a$);
  if n = d then raise exception 'Not patched: skill_finish'; end if;
  execute n;
end $patch$;

-- 12. Invites: a free membership earns fewer points than a paid one ------------------------------------------------------------------
create or replace function private.invite_kind(p_kind text, p_who uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when p_kind = 'invite_active' and exists (select 1 from public.memberships m join public.membership_plans pl on pl.id = m.plan_id
                where m.user_id = p_who and m.status = 'active' and (m.is_complimentary or pl.code = 'school-student')) then 'invite_free' else p_kind end
$$;
do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('private.invite_reward()'::regprocedure);
  n := replace(d, 'n := private.reward_points(v_kind);', 'n := private.reward_points(private.invite_kind(v_kind, v_who));');
  if n = d then raise exception 'Not patched: invite_reward'; end if;
  execute n;
  d := pg_get_functiondef('public.claim_referral(text)'::regprocedure);
  n := replace(d, $a$private.reward_points('invite_active')$a$, $a$private.reward_points(private.invite_kind('invite_active', u))$a$);
  if n = d then raise exception 'Not patched: claim_referral'; end if;
  execute n;
  d := pg_get_functiondef('public.staff_reward_rules(jsonb)'::regprocedure);
  n := replace(d, $a$array['invite_active', 'invite_chapter'$a$, $a$array['invite_active', 'invite_free', 'invite_chapter'$a$);
  if n = d then raise exception 'Not patched: staff_reward_rules'; end if; d := n;
  n := replace(d, $a$    if coalesce(p -> 'points' ->> k, '')$a$, $a$    if k = 'invite_free' and not (p -> 'points') ? k then v := v || jsonb_build_object(k, private.reward_points(k)); continue; end if;
    if coalesce(p -> 'points' ->> k, '')$a$);
  if n = d then raise exception 'Not patched: staff_reward_rules 2'; end if;
  execute n;
end $patch$;
update public.site_settings set value = jsonb_set(value, '{points,invite_free}', '10'::jsonb) where key = 'rewards' and not (value -> 'points') ? 'invite_free';

-- 13. User IDs of school students cannot be worked out from the name -----------------------------------------------------------------
create or replace function private.new_login_id(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare b text := left(split_part(private.login_base(p_name), '.', 1), 12); v text;
begin
  perform pg_advisory_xact_lock(hashtext('graas.login_id'));
  loop
    v := b || (10000 + (('x' || substr(md5(gen_random_uuid()::text), 1, 7))::bit(28)::int % 90000))::text;
    exit when not exists (select 1 from public.profiles p where p.login_id = v)
          and not exists (select 1 from public.chapter_members r where r.login_id = v)
          and not exists (select 1 from auth.users u where u.email = private.student_login_email(v));
  end loop;
  return v;
end $$;

-- 14. Participation certificates can be checked too -----------------------------------------------------------------------------------
do $patch$
declare d text := pg_get_functiondef('public.verify_certificate(text)'::regprocedure); n text;
begin
  n := replace(d, $a$  elsif v like 'GRAAS-QZ-%' then$a$, $a$  elsif v ~ '^GRAAS-PC-[0-9A-F]{8}$' then
    select jsonb_build_object('found', true, 'kind', 'event', 'no', v, 'title', e.title, 'detail', 'Certificate of Participation', 'valid', true,
      'on', (e.starts_at at time zone 'Asia/Kolkata')::date, 'name', case when coalesce(private.member_audience(p.id) = 'school' or private.is_minor(p.dob), false) then private.young_name(p.full_name) else p.full_name end) into r
    from public.event_registrations g join public.events e on e.id = g.event_id join public.profiles p on p.id = g.user_id
    where upper(left(replace(g.id::text, '-', ''), 8)) = substr(v, 10) and g.status = 'attended' and e.certificate and e.status not in ('cancelled', 'removed')
      and coalesce(e.ends_at, e.starts_at) < now() limit 1;
  elsif v like 'GRAAS-QZ-%' then$a$);
  if n = d then raise exception 'Not patched: verify_certificate'; end if;
  execute n;
end $patch$;

-- 15. Every change of an important detail is kept with its old and new value -----------------------------------------------------------
create or replace function private.log_identity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o jsonb := to_jsonb(old); n jsonb := to_jsonb(new); k text; d jsonb := '{}'; t text;
begin
  foreach k in array array['full_name', 'dob', 'gender', 'organisation', 'designation', 'course', 'course_other', 'branch', 'branch_other', 'guardian_name', 'guardian_phone'] loop
    if nullif(o ->> k, '') is not null and (o ->> k) is distinct from (n ->> k) then
      d := d || jsonb_build_object(k, jsonb_build_object('from', o ->> k, 'to', n ->> k));
      t := concat_ws('; ', t, private.field_label(k) || ': ' || (o ->> k) || ' → ' || coalesce(nullif(n ->> k, ''), 'empty'));
    end if;
  end loop;
  if old.photo_updated_at is not null and new.photo_updated_at is distinct from old.photo_updated_at then
    d := d || jsonb_build_object('photo', case when new.photo_updated_at is null then 'removed' else 'replaced' end);
    t := concat_ws('; ', t, 'photo ' || (d ->> 'photo'));
  end if;
  if d <> '{}'::jsonb then
    insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'identity_changed', 'profiles', new.id::text, jsonb_build_object('changes', d, 'text', left(t, 900)));
  end if;
  return null;
end $$;
create or replace trigger profiles_identity_log after update of full_name, dob, gender, organisation, designation, course, course_other, branch, branch_other, guardian_name, guardian_phone, photo_updated_at
  on public.profiles for each row execute function private.log_identity();

-- The change history in the user record shows those lines.
do $patch$
declare d text := pg_get_functiondef('public.staff_user_record(uuid)'::regprocedure); n text;
begin
  n := replace(d, $a$'changed', case when a.detail ? 'old'$a$, $a$'changed', case when a.action = 'identity_changed' then a.detail ->> 'text' when a.action in ('change_asked', 'change_approved', 'change_declined') then concat_ws(', ', a.detail ->> 'ref', a.detail ->> 'kind', a.detail ->> 'note') when a.detail ? 'old'$a$);
  if n = d then raise exception 'Not patched: staff_user_record'; end if;
  execute n;
end $patch$;

-- 16. Waiting counts for the admin menu -------------------------------------------------------------------------------------------------
do $patch$
declare d text := pg_get_functiondef('public.staff_todo()'::regprocedure); n text;
begin
  n := replace(d, $a$    'rewards', (select count(*)$a$, $a$    'changes', (select count(*) from private.change_requests r where r.status = 'pending' and private.change_staff(r.kind)),
    'rewards', (select count(*)$a$);
  if n = d then raise exception 'Not patched: staff_todo'; end if;
  execute n;
end $patch$;

-- 17. Who may call what -----------------------------------------------------------------------------------------------------------------
revoke all on function private.lock_level(uuid), private.photo_open(uuid), private.change_label(text), private.field_label(text), private.change_link(text, uuid), private.change_staff(text),
  private.change_json(private.change_requests), private.new_change(text, uuid, uuid, jsonb, jsonb, text, text), private.file_held(text, text), private.folder_room(text, text, int),
  private.file_there(text, text, timestamptz), private.hold_locked(public.profiles, int, jsonb), private.membership_open(uuid), private.rebalance_seats(uuid), private.use_free_slot(), private.chapter_year_start(public.chapters), private.free_slots_json(public.chapters),
  private.event_change(public.events, jsonb, text), private.invite_kind(text, uuid), private.log_identity() from public, anon, authenticated;
-- Used inside the storage rules, which run as the person uploading.
grant execute on function private.photo_open(uuid), private.file_held(text, text), private.folder_room(text, text, int) to authenticated;
revoke all on function public.change_request_save(text, jsonb, text, text), public.change_request_cancel(uuid), public.my_changes(), public.staff_changes(text, uuid),
  public.staff_change_decide(uuid, boolean, text), public.staff_ask_change(text, uuid, text), public.staff_ask_cancel(uuid), public.staff_chapter_slots(uuid) from public, anon;
grant execute on function public.change_request_save(text, jsonb, text, text), public.change_request_cancel(uuid), public.my_changes(), public.staff_changes(text, uuid),
  public.staff_change_decide(uuid, boolean, text), public.staff_ask_change(text, uuid, text), public.staff_ask_cancel(uuid), public.staff_chapter_slots(uuid) to authenticated;
