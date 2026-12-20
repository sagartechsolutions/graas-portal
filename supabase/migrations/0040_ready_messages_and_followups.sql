-- 0040: Ready messages, question sets and follow-ups.
--
-- 1. Ready messages: emails and WhatsApp texts for every common situation (enquiries, sign-ups not paid, institution and
--    company checks, members who never signed in, chapters not sent, experts), with the person's own details filled in.
--    Staff edit them in Admin, People, Ready messages. Question sets are lists of questions for chats and emails.
-- 2. Follow-ups: one list of everyone who started something on the portal and did not finish it, with what is still
--    missing, the last contact, and Email, WhatsApp, Call, Snooze and Done. Every contact is recorded.
-- Staff write each message themselves (or pick a ready one); nothing here is sent automatically.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists private.ready_messages (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'message' check (kind in ('message', 'questions')),
  grp text not null check (grp in ('enquiry', 'signup', 'verify', 'member', 'chapter', 'expert', 'help', 'general')),
  stage text,                                  -- the follow-up step where it is offered first
  title text not null check (char_length(title) between 3 and 120),
  purpose text,                                -- when to use it, for staff only
  subject text,                                -- email subject
  body text,                                   -- email text, or the opening line of a question set
  wa_text text,                                -- WhatsApp text, or the closing line of a question set
  items jsonb not null default '[]'::jsonb,    -- the questions of a question set
  active boolean not null default true,
  sort int not null default 100,
  builtin text unique,                         -- starting texts keep their key, so they can be put back
  original jsonb,                              -- the starting text
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists private.followups (
  id bigint generated always as identity primary key,
  target_kind text not null check (target_kind in ('user', 'lead', 'chapter', 'expert')),
  target_id uuid not null,
  stage text,
  ready_id uuid,
  channel text not null check (channel in ('email', 'whatsapp', 'call', 'note')),
  subject text,
  note text,
  message_id uuid,
  by uuid,
  at timestamptz not null default now()
);
create index if not exists followups_target on private.followups (target_kind, target_id, at desc);

create table if not exists private.followup_marks (
  target_kind text not null,
  target_id uuid not null,
  stage text not null,
  snooze_until timestamptz,
  done_at timestamptz,
  by uuid,
  updated_at timestamptz not null default now(),
  primary key (target_kind, target_id, stage)
);
revoke all on private.ready_messages, private.followups, private.followup_marks from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Small helpers
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.followup_label(p_stage text) returns text
language sql immutable set search_path = '' as $$
  select case p_stage
    when 'lead_new' then 'New enquiry'
    when 'lead_open' then 'Enquiry, no reply yet'
    when 'lead_joined' then 'Enquiry: now has an account'
    when 'pay' then 'Signed up, not paid'
    when 'verify' then 'Waiting for the GRAAS check'
    when 'no_plan' then 'Account, no application'
    when 'first_login' then 'Login not used yet'
    when 'profile' then 'Profile still not complete'
    when 'chapter_draft' then 'Chapter started, not sent'
    when 'chapter_changes' then 'Chapter sent back for a change'
    when 'chapter_students' then 'Chapter students not signed in'
    when 'expert_new' then 'Expert application to answer'
    when 'expert_waiting' then 'Expert has not answered'
    when 'expert_idle' then 'Approved expert, no session yet'
  end
$$;

/* Who may contact whom. Super admins may do everything (private.is_staff). */
create or replace function private.followup_can(p_kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'lead' then private.is_staff(array['support', 'communications', 'membership_desk']::public.staff_role[])
    when 'user' then private.is_staff(array['membership_desk', 'support']::public.staff_role[])
    when 'chapter' then private.is_staff(array['chapter_manager', 'membership_desk']::public.staff_role[])
    when 'expert' then private.is_staff(array['event_manager']::public.staff_role[])
    else false end
$$;

/* "a", "a and b", "a, b and c". */
create or replace function private.and_list(p text[]) returns text
language sql immutable set search_path = '' as $$
  select case when coalesce(cardinality(x), 0) = 0 then ''
              when cardinality(x) = 1 then x[1]
              else array_to_string(x[1:cardinality(x) - 1], ', ') || ' and ' || x[cardinality(x)] end
  from (select array_remove(array_remove(p, null), '') as x) a
$$;

create or replace function private.ready_keys() returns text[]
language sql immutable set search_path = '' as $$
  select array['name', 'full_name', 'email', 'phone', 'login', 'organisation', 'city', 'plan', 'fee', 'terms', 'member_no',
               'valid_till', 'missing', 'missing_short', 'link', 'reason', 'last_payment', 'chapter', 'chapter_code', 'students',
               'min_students', 'free_seats', 'seats_line', 'idle', 'interest', 'headline', 'staff_name', 'signature', 'sign_off',
               'support_email', 'site']
$$;

/* Puts the person's details into a text. Unknown or empty placeholders disappear. A value never brings in a placeholder
   of its own, so a name typed with braces cannot pull in another field. */
create or replace function private.fill_text(p_text text, p_vars jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare t text := regexp_replace(coalesce(p_text, ''), '\{\{\s*([a-z_]+)\s*\}\}', '{{\1}}', 'g'); k text; v text;
begin
  for k, v in select key, value from jsonb_each_text(coalesce(p_vars, '{}'::jsonb)) loop
    t := replace(t, '{{' || k || '}}', replace(replace(coalesce(v, ''), '{{', '{ {'), '}}', '} }'));
  end loop;
  return regexp_replace(t, '\{\{[a-z_]+\}\}', '', 'g');
end $$;

create or replace function private.plan_fee_text(p public.membership_plans) returns text
language sql immutable set search_path = '' as $$
  select case when p.id is null or p.price_inr is null then 'the fee shown on graas.org.in'
              else private.inr((p.price_inr * 100)::bigint) end
$$;

create or replace function private.terms_text() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(private.and_list(array(
           select t.label || case when t.discount_percent > 0 then ' at ' || trim(to_char(t.discount_percent, 'FM990')) || '% off' else '' end
           from public.membership_terms t where t.is_published order by t.sort_order, t.years)), ''), '1 year')
$$;

create or replace function private.lead_interest(p text[]) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(private.and_list(array(
           select case i when 'membership' then 'membership' when 'lectures' then 'live lectures' when 'chapter' then 'starting a chapter'
                         when 'competitions' then 'competitions' when 'courses' then 'courses' when 'jobs' then 'jobs or internships'
                         when 'industry' then 'industry challenges' when 'graascon' then 'GRAASCON 2027' else i end
           from unnest(coalesce(p, '{}'::text[])) i)), ''), 'GRAAS membership')
$$;

/* The next profile steps as short lines: the ones needed for the certificate come first (profile_gaps orders them so),
   at most p_max, then a line that counts the rest. */
create or replace function private.gap_lines(g jsonb, p_max int default 5) returns text[]
language sql immutable set search_path = '' as $$
  select array(select x.v ->> 't' from jsonb_array_elements(coalesce(g -> 'steps', '[]'::jsonb)) with ordinality x(v, n) where x.n <= p_max order by x.n)
      || case when jsonb_array_length(coalesce(g -> 'steps', '[]'::jsonb)) > p_max
              then array['and ' || (jsonb_array_length(g -> 'steps') - p_max) || ' more ' || case when jsonb_array_length(g -> 'steps') - p_max = 1 then 'step' else 'steps' end || ' in your account']
              else '{}'::text[] end
$$;

/* What a chapter still needs before it can be sent to GRAAS, in the order of the steps in the chapter console. */
create or replace function private.chapter_missing(c public.chapters, p_pending int) returns text[]
language sql stable security definer set search_path = '' as $$
  select array_remove(array[
    case when (select email_verified_at from public.profiles where id = c.head_user) is null then 'Confirm your email address with the code GRAAS sent you' end,
    case when char_length(coalesce(c.principal_name, '')) < 3 or c.head_phone is null or char_length(coalesce(c.head_designation, '')) < 2
         then 'Complete the chapter and coordinator details (step 1)' end,
    case when c.letter_path is null then 'Upload the principal''s letter, signed and stamped (step 2)' end,
    case when coalesce(p_pending, 0) < coalesce(c.min_members, 10)
         then 'Add at least ' || coalesce(c.min_members, 10) || ' students to the list (step 3; ' || coalesce(p_pending, 0) || ' so far)' end,
    'Press Send to GRAAS (step 4)'], null)
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Who needs a follow-up. p_quick leaves out the profile check, which is the only slow part.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.followup_list(p_quick boolean default false)
returns table (kind text, id uuid, stage text, user_id uuid, name text, email text, phone text, org text, place text,
               since timestamptz, missing text[], info jsonb, link text)
language sql stable security definer set search_path = '' as $$
  with ppl as (
    select p.id, p.full_name, p.email, p.phone, p.organisation, p.city, p.state, p.created_at, u.last_sign_in_at
    from public.profiles p join auth.users u on u.id = p.id
    where p.login_id is null and coalesce(p.email, '') <> '' and lower(p.email) not like '%@student.graas.org.in'
      and not exists (select 1 from public.staff_members s where s.user_id = p.id)
  ),
  act as (
    select p.*, m.id as mid, m.member_no, coalesce(m.activated_at, m.created_at) as active_since, pl.name as plan
    from ppl p
    join lateral (select * from public.memberships x where x.user_id = p.id and x.status = 'active'
                    and (x.ends_on is null or x.ends_on >= private.today()) order by x.created_at desc limit 1) m on true
    join public.membership_plans pl on pl.id = m.plan_id
  )
  -- Enquiries from the website form
  select 'lead'::text, l.id,
         case when j.id is not null then 'lead_joined' when l.status = 'new' then 'lead_new' else 'lead_open' end,
         j.id, l.full_name, nullif(btrim(l.email), ''), nullif(btrim(l.phone), ''), nullif(btrim(l.organisation), ''), nullif(btrim(l.city), ''),
         l.created_at, '{}'::text[],
         jsonb_build_object('serial', l.serial, 'type', l.kind::text, 'interest', private.lead_interest(l.interests),
                            'message', left(coalesce(l.message, ''), 400), 'consent', coalesce(l.consent_contact, false), 'status', l.status),
         case when l.kind::text in ('college', 'school', 'faculty') then 'https://graas.org.in/chapters'
              when l.kind::text = 'industry' then 'https://graas.org.in/industries' else 'https://graas.org.in/join' end
  from public.leads l
  left join lateral (select p.id from public.profiles p
                     where (nullif(btrim(l.email), '') is not null and lower(p.email) = lower(btrim(l.email)))
                        or (nullif(btrim(l.phone), '') is not null and p.phone = btrim(l.phone)) limit 1) j on true
  where l.status in ('new', 'contacted', 'qualified')

  union all
  -- Signed up and not paid; institutions and companies waiting for the GRAAS check
  select 'user', p.id, case when m.status = 'pending_payment' then 'pay' else 'verify' end, p.id, p.full_name, p.email, p.phone,
         coalesce(nullif(btrim(m.organisation), ''), nullif(btrim(p.organisation), '')),
         nullif(concat_ws(', ', nullif(btrim(p.city), ''), nullif(btrim(p.state), '')), ''), m.created_at, '{}'::text[],
         jsonb_build_object('plan', pl.name, 'fee', private.plan_fee_text(pl), 'reason', m.decision_reason,
           'payment', (select jsonb_build_object('at', o.created_at, 'status', o.status::text, 'amount', private.inr(o.total_paise), 'why', o.failure_reason)
                       from public.orders o where o.membership_id = m.id and o.status::text in ('created', 'failed') order by o.created_at desc limit 1)),
         'https://graas.org.in/account?tab=overview'
  from ppl p
  join lateral (select * from public.memberships x where x.user_id = p.id and x.status in ('pending_payment', 'pending_approval')
                order by x.created_at desc limit 1) m on true
  join public.membership_plans pl on pl.id = m.plan_id
  where m.created_at < now() - interval '30 minutes'
    and not exists (select 1 from public.memberships y where y.user_id = p.id and y.status = 'active')

  union all
  -- An account with no application at all (not a coordinator, expert or chapter student)
  select 'user', p.id, 'no_plan', p.id, p.full_name, p.email, p.phone, nullif(btrim(p.organisation), ''),
         nullif(concat_ws(', ', nullif(btrim(p.city), ''), nullif(btrim(p.state), '')), ''), p.created_at, '{}'::text[], '{}'::jsonb,
         'https://graas.org.in/account?tab=overview'
  from ppl p
  where p.created_at < now() - interval '1 hour'
    and not exists (select 1 from public.memberships m where m.user_id = p.id)
    and not exists (select 1 from public.chapters c where c.head_user = p.id)
    and not exists (select 1 from public.experts e where e.user_id = p.id)
    and not exists (select 1 from public.chapter_members r where r.user_id = p.id)

  union all
  -- Active, but has never signed in (logins made by GRAAS staff or a chapter)
  select 'user', a.id, 'first_login', a.id, a.full_name, a.email, a.phone, nullif(btrim(a.organisation), ''),
         nullif(concat_ws(', ', nullif(btrim(a.city), ''), nullif(btrim(a.state), '')), ''), a.active_since, '{}'::text[],
         jsonb_build_object('plan', a.plan, 'member_no', a.member_no), 'https://graas.org.in/signin'
  from act a
  where a.last_sign_in_at is null and a.active_since < now() - interval '1 day'

  union all
  -- Active and signed in, profile still not complete after three reminders or three weeks
  select 'user', q.id, 'profile', q.id, q.full_name, q.email, q.phone, nullif(btrim(q.organisation), ''),
         nullif(concat_ws(', ', nullif(btrim(q.city), ''), nullif(btrim(q.state), '')), ''), q.active_since,
         private.gap_lines(g.v),
         jsonb_build_object('plan', q.plan, 'member_no', q.member_no, 'pct', g.v -> 'pct', 'reminders', q.rem),
         'https://graas.org.in/account?tab=profile'
  from (select a.*, (select count(*)::int from public.messages x where x.user_id = a.id and x.event = 'profile_reminder' and x.status = 'sent') as rem
        from act a where a.last_sign_in_at is not null) q
  cross join lateral (select private.profile_gaps(q.id) as v) g
  where not p_quick
    and (q.rem >= 3 or q.active_since < now() - interval '21 days')
    and not coalesce((g.v ->> 'done')::boolean, false)

  union all
  -- Chapters: started and not sent, sent back for a change, or approved with students who never signed in
  select 'chapter', c.id,
         case c.status when 'draft' then 'chapter_draft' when 'rejected' then 'chapter_changes' else 'chapter_students' end,
         c.head_user, coalesce(nullif(btrim(hp.full_name), ''), c.head_name), coalesce(nullif(hp.email, ''), c.head_email),
         coalesce(c.head_phone, hp.phone), private.chapter_label(c),
         nullif(concat_ws(', ', nullif(btrim(c.city), ''), nullif(btrim(c.state), '')), ''),
         case c.status when 'draft' then c.created_at when 'rejected' then coalesce(c.decided_at, c.updated_at) else coalesce(c.approved_at, c.updated_at) end,
         case when c.status = 'draft' then private.chapter_missing(c, n.pending) else '{}'::text[] end,
         jsonb_build_object('chapter_kind', c.kind, 'students', case when c.status = 'approved' then n.active else n.pending end,
                            'min', c.min_members, 'free', c.free_seats, 'idle', n.idle, 'reason', c.decision_reason, 'code', c.code),
         case when c.status = 'approved' then 'https://graas.org.in/chapter?tab=students' else 'https://graas.org.in/chapter' end
  from public.chapters c
  left join public.profiles hp on hp.id = c.head_user
  cross join lateral (
    select count(*) filter (where r.status = 'pending')::int as pending,
           count(*) filter (where r.status = 'active')::int as active,
           count(*) filter (where r.status = 'active' and r.user_id is not null and u.last_sign_in_at is null
                              and coalesce(r.login_sent_at, r.updated_at) < now() - interval '2 days')::int as idle
    from public.chapter_members r left join auth.users u on u.id = r.user_id where r.chapter_id = c.id) n
  where c.removed_at is null
    and ((c.status = 'draft' and c.created_at < now() - interval '1 hour') or c.status = 'rejected' or (c.status = 'approved' and n.idle > 0))

  union all
  -- Experts: waiting for GRAAS, waiting for the applicant, or approved without a session
  select 'expert', x.user_id,
         case when x.status = 'approved' then 'expert_idle' when lm.from_staff then 'expert_waiting' else 'expert_new' end,
         x.user_id, coalesce(nullif(btrim(x.full_name), ''), p.full_name), p.email, p.phone,
         coalesce(nullif(btrim(x.organisation), ''), nullif(btrim(p.organisation), '')),
         nullif(concat_ws(', ', nullif(btrim(p.city), ''), nullif(btrim(p.state), '')), ''),
         case when x.status = 'approved' then coalesce(x.decided_at, x.updated_at) else coalesce(lm.created_at, x.created_at) end,
         '{}'::text[],
         jsonb_build_object('headline', x.headline, 'expertise', to_jsonb(x.expertise), 'messages', coalesce(lm.n, 0)),
         'https://graas.org.in/studio'
  from public.experts x
  join public.profiles p on p.id = x.user_id
  left join lateral (select m.from_staff, m.created_at, (select count(*)::int from private.expert_messages z where z.user_id = x.user_id) as n
                     from private.expert_messages m where m.user_id = x.user_id order by m.created_at desc, m.id desc limit 1) lm on true
  where (x.status = 'pending' and (lm.created_at is null or not lm.from_staff or lm.created_at < now() - interval '3 days'))
     or (x.status = 'approved' and coalesce(x.decided_at, x.updated_at) < now() - interval '14 days'
         and not exists (select 1 from public.events e where e.host_user = x.user_id and e.host_type = 'expert'))
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. The details that go into a message, for one person, lead, chapter or expert
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.followup_vars(p_kind text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb; p public.profiles; l public.leads; c public.chapters; x public.experts; m public.memberships; pl public.membership_plans;
  g jsonb; miss text[] := '{}'; n record; cs jsonb := coalesce((select value from public.site_settings where key = 'chapters'), '{}'::jsonb);
  o_at timestamptz; o_paise bigint; aud text; v_user uuid;
  me text := (select nullif(btrim(full_name), '') from public.profiles where id = (select auth.uid()));
begin
  v := jsonb_build_object(
    'staff_name', coalesce(me, 'the GRAAS team'), 'signature', coalesce(me || E'\n', '') || 'GRAAS team', 'sign_off', coalesce(me || ', ', '') || 'GRAAS team',
    'support_email', coalesce(nullif(private.msg_settings() -> 'email' ->> 'reply_to', ''), 'connect@graas.org.in'),
    'site', 'https://graas.org.in', 'terms', private.terms_text(),
    'free_seats', coalesce(cs ->> 'free_seats', '15'), 'min_students', coalesce(cs ->> 'min_members', '10'));

  if p_kind = 'lead' then
    select * into l from public.leads where id = p_id;
    if not found then return null; end if;
    aud := case when l.kind::text in ('student', 'parent') then 'student' when l.kind::text in ('professional', 'faculty') then 'professional'
                when l.kind::text in ('college', 'school') then 'institution' when l.kind::text = 'industry' then 'industry' else 'student' end;
    select * into pl from public.membership_plans where audience::text = aud and is_published and coalesce(self_join, true) order by sort_order limit 1;
    v_user := (select p2.id from public.profiles p2 where (nullif(btrim(l.email), '') is not null and lower(p2.email) = lower(btrim(l.email))) limit 1);
    return v || jsonb_build_object(
      'name', private.hello_name(l.full_name), 'full_name', btrim(coalesce(l.full_name, '')), 'email', nullif(lower(btrim(l.email)), ''),
      'phone', nullif(btrim(l.phone), ''), 'organisation', coalesce(nullif(btrim(l.organisation), ''), case when aud = 'industry' then 'your company' else 'your institution' end),
      'city', coalesce(l.city, ''), 'interest', private.lead_interest(l.interests), 'plan', coalesce(pl.name, ''), 'fee', private.plan_fee_text(pl),
      'link', case when l.kind::text in ('college', 'school', 'faculty') then 'https://graas.org.in/chapters'
                   when l.kind::text = 'industry' then 'https://graas.org.in/industries' else 'https://graas.org.in/join' end,
      'consent', coalesce(l.consent_contact, false), 'user_id', null, 'has_account', v_user is not null, 'news', true);
  end if;

  if p_kind = 'chapter' then
    select * into c from public.chapters where id = p_id;
    if not found then return null; end if;
    select * into p from public.profiles where id = c.head_user;
    select count(*) filter (where r.status = 'pending')::int as pending, count(*) filter (where r.status = 'active')::int as active,
           count(*) filter (where r.status = 'active' and r.user_id is not null and u.last_sign_in_at is null)::int as idle
      into n from public.chapter_members r left join auth.users u on u.id = r.user_id where r.chapter_id = c.id;
    miss := case when c.status in ('draft', 'rejected') then private.chapter_missing(c, n.pending) else '{}'::text[] end;
    return v || jsonb_build_object(
      'name', private.hello_name(coalesce(nullif(btrim(p.full_name), ''), c.head_name)), 'full_name', coalesce(nullif(btrim(p.full_name), ''), c.head_name, ''),
      'email', nullif(lower(coalesce(nullif(p.email, ''), c.head_email)), ''), 'phone', coalesce(c.head_phone, p.phone),
      'login', coalesce(p.email, c.head_email, ''), 'organisation', c.institution, 'city', coalesce(c.city, ''),
      'chapter', private.chapter_label(c), 'chapter_code', coalesce(c.code, ''),
      'students', (case when c.status = 'approved' then n.active else n.pending end)::text,
      'min_students', coalesce(c.min_members, 10)::text, 'free_seats', coalesce(c.free_seats::text, cs ->> 'free_seats', '15'),
      'seats_line', case when c.kind = 'school' then 'Every school student joins free.'
                         else 'The first ' || coalesce(c.free_seats::text, cs ->> 'free_seats', '15') || ' approved students take the chapter''s free seats. More students can join at the student fee, paid by each student or together by the chapter.' end,
      'idle', n.idle::text, 'reason', coalesce(nullif(btrim(c.decision_reason), ''), 'See the note in your chapter console.'),
      'missing', array_to_string(array(select '• ' || s from unnest(miss) s), E'\n'),
      'missing_short', private.and_list(array(select lower(left(t, 1)) || substr(t, 2) from (select regexp_replace(s, '\s*\(step \d[^)]*\)', '') as t from unnest(miss) s) z)),
      'link', case when c.status = 'approved' then 'https://graas.org.in/chapter?tab=students' else 'https://graas.org.in/chapter' end,
      'user_id', c.head_user, 'news', coalesce(p.email_news, true), 'consent', true);
  end if;

  if p_kind = 'expert' then
    select * into x from public.experts where user_id = p_id;
    if not found then return null; end if;
    select * into p from public.profiles where id = p_id;
    return v || jsonb_build_object(
      'name', private.hello_name(coalesce(nullif(btrim(x.full_name), ''), p.full_name)), 'full_name', coalesce(nullif(btrim(x.full_name), ''), p.full_name, ''),
      'email', nullif(lower(p.email), ''), 'phone', p.phone, 'login', coalesce(p.email, ''),
      'organisation', coalesce(nullif(btrim(x.organisation), ''), nullif(btrim(p.organisation), ''), 'your organisation'),
      'city', coalesce(p.city, ''), 'headline', coalesce(x.headline, ''), 'reason', coalesce(x.staff_note, ''),
      'link', 'https://graas.org.in/studio', 'user_id', p_id, 'news', coalesce(p.email_news, true), 'consent', true);
  end if;

  if p_kind = 'user' then
    select * into p from public.profiles where id = p_id;
    if not found then return null; end if;
    select * into m from public.memberships where user_id = p_id
      order by (status in ('pending_payment', 'pending_approval')) desc, (status = 'active') desc, created_at desc limit 1;
    if m.id is not null then select * into pl from public.membership_plans where id = m.plan_id; end if;
    if m.status = 'active' then
      g := private.profile_gaps(p_id);
      miss := private.gap_lines(g);
    end if;
    if m.id is not null then
      select o2.created_at, o2.total_paise into o_at, o_paise from public.orders o2
       where o2.membership_id = m.id and o2.status::text in ('created', 'failed') order by o2.created_at desc limit 1;
    end if;
    return v || jsonb_build_object(
      'name', private.greet(p.id, p.full_name), 'full_name', coalesce(p.full_name, ''),
      'email', case when p.login_id is not null or lower(coalesce(p.email, '')) like '%@student.graas.org.in' then nullif(lower(p.contact_email), '') else nullif(lower(p.email), '') end,
      'phone', p.phone, 'login', coalesce(p.login_id, p.email, ''),
      'organisation', coalesce(nullif(btrim(m.organisation), ''), nullif(btrim(p.organisation), ''), 'your organisation'),
      'city', coalesce(p.city, ''), 'plan', coalesce(pl.name, 'GRAAS membership'), 'fee', private.plan_fee_text(pl),
      'member_no', coalesce(m.member_no, ''), 'valid_till', coalesce(to_char(m.ends_on, 'FMDD Mon YYYY'), ''),
      'reason', coalesce(nullif(btrim(m.decision_reason), ''), ''),
      'last_payment', case when o_at is not null then 'A payment of ' || private.inr(o_paise) || ' was started on '
                           || to_char(o_at at time zone 'Asia/Kolkata', 'FMDD Mon YYYY') || ' and did not complete.'
                           else 'We noticed that the payment for your GRAAS membership did not complete.' end,
      'missing', array_to_string(array(select '• ' || s from unnest(miss) s), E'\n'),
      'missing_short', private.and_list(array(select lower(left(y.v ->> 't', 1)) || substr(y.v ->> 't', 2)
                                              from jsonb_array_elements(coalesce(g -> 'steps', '[]'::jsonb)) with ordinality y(v, n) where y.n <= 3 order by y.n))
                       || case when jsonb_array_length(coalesce(g -> 'steps', '[]'::jsonb)) > 3 then ', and a few more' else '' end,
      'link', case when m.id is null or m.status in ('pending_payment', 'pending_approval') then 'https://graas.org.in/account?tab=overview'
                   when m.status = 'active' and cardinality(miss) > 0 then 'https://graas.org.in/account?tab=profile'
                   else 'https://graas.org.in/account' end,
      'user_id', p_id, 'news', coalesce(p.email_news, true), 'consent', true);
  end if;
  return null;
end $$;

-- What staff did with one person, newest first.
create or replace function private.followup_history(p_kind text, p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('channel', f.channel, 'at', f.at, 'stage', f.stage, 'subject', f.subject, 'note', f.note,
           'by', (select coalesce(nullif(btrim(full_name), ''), email) from public.profiles where id = f.by),
           'status', (select m.status from public.messages m where m.id = f.message_id)) order by f.at desc), '[]'::jsonb)
  from (select * from private.followups where target_kind = p_kind and target_id = p_id order by at desc limit 20) f
$$;

/* Queues one personal email from staff. The text is ready; the email layout adds the GRAAS header and footer. */
create or replace function private.followup_queue(p_user uuid, p_to text, p_vars jsonb, p_key text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_on boolean := private.email_on();
begin
  if p_to is null or p_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or lower(p_to) like '%@student.graas.org.in' then return null; end if;
  if not exists (select 1 from public.message_templates where event = 'followup' and channel = 'email' and enabled) then return null; end if;
  insert into public.messages (user_id, event, channel, to_addr, vars, dedupe_key, status, error, created_by)
  values (p_user, 'followup', 'email', lower(p_to), p_vars, p_key || ':email',
          case when v_on then 'queued' else 'skipped' end, case when v_on then null else 'Email sending is switched off in Admin.' end, (select auth.uid()))
  on conflict (dedupe_key) do nothing
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. What Admin calls
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.staff_followups(p_all boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare can jsonb; r jsonb;
begin
  can := jsonb_build_object('lead', private.followup_can('lead'), 'user', private.followup_can('user'),
                            'chapter', private.followup_can('chapter'), 'expert', private.followup_can('expert'));
  if not (can @> '{"lead": true}' or can @> '{"user": true}' or can @> '{"chapter": true}' or can @> '{"expert": true}') then
    return private.err(null, 'Your role does not follow up with people.');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'kind', f.kind, 'id', f.id, 'stage', f.stage, 'label', private.followup_label(f.stage), 'user_id', f.user_id,
           'name', f.name, 'email', f.email, 'phone', f.phone, 'wa', case when f.phone ~ '^[0-9]{10,15}$' then private.wa_to(f.phone) end,
           'org', f.org, 'place', f.place, 'since', f.since, 'missing', to_jsonb(f.missing), 'info', f.info, 'link', f.link,
           'times', coalesce(h.n, 0), 'last', h.last, 'mail', lm.mail,
           'news', case when f.user_id is null then true else coalesce((select email_news from public.profiles where id = f.user_id), true) end,
           'mark', case when mk.target_id is not null then jsonb_build_object('snooze_until', mk.snooze_until, 'done', mk.done_at is not null) end)
         order by f.since desc), '[]'::jsonb)
    into r
  from private.followup_list() f
  left join private.followup_marks mk on mk.target_kind = f.kind and mk.target_id = f.id and mk.stage = f.stage
  left join lateral (
    select count(*)::int as n,
           (select jsonb_build_object('channel', z.channel, 'at', z.at, 'note', z.note, 'subject', z.subject,
                     'by', (select coalesce(nullif(btrim(full_name), ''), email) from public.profiles where id = z.by))
            from private.followups z where z.target_kind = f.kind and z.target_id = f.id order by z.at desc limit 1) as last
    from private.followups y where y.target_kind = f.kind and y.target_id = f.id) h on true
  left join lateral (
    select jsonb_build_object('label', coalesce(t.label, x.event), 'at', coalesce(x.sent_at, x.created_at)) as mail
    from public.messages x left join public.message_templates t on t.event = x.event and t.channel = 'email'
    where f.user_id is not null and x.user_id = f.user_id and x.channel = 'email' and x.status = 'sent'
      and x.event <> 'followup' and x.event not like 'code_%' and x.created_at > now() - interval '14 days'
    order by x.created_at desc limit 1) lm on true
  where coalesce((can ->> f.kind)::boolean, false)
    and (p_all or mk.target_id is null or (mk.done_at is null and coalesce(mk.snooze_until, now()) <= now()));
  return jsonb_build_object('ok', true, 'rows', r, 'can', can, 'room', private.news_room(), 'email_on', private.email_on(),
                            'can_edit', private.is_staff(array['communications']::public.staff_role[]));
end $$;

/* The count beside Follow-ups in the menu: people nobody has contacted since they reached their step. */
create or replace function public.staff_followup_todo() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from private.followup_list(true) f
  where coalesce(private.followup_can(f.kind), false)
    and f.stage in ('lead_new', 'pay', 'verify', 'chapter_draft', 'chapter_changes', 'expert_new')
    and not exists (select 1 from private.followup_marks mk where mk.target_kind = f.kind and mk.target_id = f.id and mk.stage = f.stage
                      and (mk.done_at is not null or mk.snooze_until > now()))
    and not exists (select 1 from private.followups z where z.target_kind = f.kind and z.target_id = f.id and z.at >= f.since)
$$;

/* The ready message that fits a person best at their step: for an enquiry, the one for their type; for a chapter, the
   one for the step that holds it back; for a sign-up, the payment one when a payment failed, the last one after a reply. */
create or replace function private.followup_pick(p_kind text, p_id uuid, p_stage text) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select r.id from private.ready_messages r where r.active and r.kind = 'message' and r.builtin = (
      case
        when p_kind = 'lead' and p_stage = 'lead_new' then
          (select case when l.kind::text = 'student' then 'lead_student' when l.kind::text in ('college', 'school', 'faculty') then 'lead_chapter'
                       when l.kind::text = 'professional' then 'lead_professional' when l.kind::text = 'industry' then 'lead_industry'
                       when l.kind::text = 'parent' then 'lead_parent' else 'lead_thanks' end from public.leads l where l.id = p_id)
        when p_kind = 'lead' and p_stage = 'lead_open' then 'lead_second'
        when p_stage = 'pay' then
          case when exists (select 1 from private.followups f where f.target_kind = 'user' and f.target_id = p_id and f.channel = 'email') then 'pay_last'
               when exists (select 1 from public.orders o join public.memberships m on m.id = o.membership_id
                            where m.user_id = p_id and m.status = 'pending_payment' and o.status::text in ('created', 'failed')) then 'pay_failed'
               else 'pay_first' end
        when p_stage = 'chapter_draft' then
          (select case when c.letter_path is null and (select count(*) from public.chapter_members r where r.chapter_id = c.id and r.status = 'pending') >= coalesce(c.min_members, 10) then 'chapter_letter'
                       when c.letter_path is not null and (select count(*) from public.chapter_members r where r.chapter_id = c.id and r.status = 'pending') < coalesce(c.min_members, 10) then 'chapter_students'
                       else 'chapter_draft' end from public.chapters c where c.id = p_id)
        when p_stage = 'chapter_students' then 'chapter_idle'
        when p_stage = 'expert_new' then 'expert_received'
        when p_stage = 'expert_idle' then 'expert_first_session'
        when p_stage = 'verify' then 'verify_docs'
        when p_stage = 'profile' then 'profile_help'
        when p_stage in ('no_plan', 'first_login', 'chapter_changes', 'expert_waiting') then p_stage
      end)),
    (select r.id from private.ready_messages r where r.active and r.kind = 'message' and r.stage = p_stage order by r.sort, r.title limit 1))
$$;

create or replace function public.staff_followup_draft(p_kind text, p_id uuid, p_ready uuid default null, p_stage text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; t private.ready_messages; w text[] := '{}'; last_today record;
begin
  if not private.followup_can(p_kind) then return private.err(null, 'Your role cannot contact this person.'); end if;
  v := private.followup_vars(p_kind, p_id);
  if v is null then return private.err(null, 'This person could not be found.'); end if;
  -- With a step and no message chosen, the best message for this person is chosen.
  if p_ready is null and p_stage is not null then p_ready := private.followup_pick(p_kind, p_id, p_stage); end if;
  if p_ready is not null then
    select * into t from private.ready_messages where id = p_ready and kind = 'message';
    if not found then return private.err(null, 'That ready message no longer exists.'); end if;
  else
    t.subject := '';
    t.body := E'Hi {{name}},\n\n\n\nWarm regards,\n{{signature}}';
    t.wa_text := E'Hello {{name}}, \n\n{{sign_off}}';
  end if;
  if not coalesce((v ->> 'consent')::boolean, false) then w := w || 'This person did not agree to be contacted on the enquiry form. Do not contact them.'::text; end if;
  if v ->> 'email' is null then w := w || 'There is no email address. Call or use WhatsApp.'::text; end if;
  if not coalesce((v ->> 'news')::boolean, true) then
    w := w || 'This person switched off news emails. A personal message about their own application or account is fine; general news is not.'::text;
  end if;
  if coalesce((v ->> 'has_account')::boolean, false) then w := w || 'This person already has a GRAAS account with the same email.'::text; end if;
  select f.at, (select coalesce(nullif(btrim(full_name), ''), email) from public.profiles where id = f.by) as who into last_today
    from private.followups f where f.target_kind = p_kind and f.target_id = p_id and f.at > now() - interval '24 hours' order by f.at desc limit 1;
  if last_today.at is not null then
    w := w || ('Already contacted at ' || to_char(last_today.at at time zone 'Asia/Kolkata', 'FMHH12:MI AM') || ' in the last 24 hours, by ' || coalesce(last_today.who, 'staff') || '.');
  end if;
  return jsonb_build_object('ok', true, 'ready', p_ready, 'to', v ->> 'email', 'phone', v ->> 'phone',
    'wa', case when coalesce(v ->> 'phone', '') ~ '^[0-9]{10,15}$' then private.wa_to(v ->> 'phone') end,
    'name', v ->> 'full_name', 'subject', private.fill_text(t.subject, v), 'body', private.fill_text(t.body, v), 'wa_text', private.fill_text(t.wa_text, v),
    'can_contact', coalesce((v ->> 'consent')::boolean, false), 'can_email', coalesce((v ->> 'consent')::boolean, false) and v ->> 'email' is not null,
    'warnings', to_jsonb(w), 'history', private.followup_history(p_kind, p_id), 'email_on', private.email_on());
end $$;

create or replace function public.staff_followup_send(p_kind text, p_id uuid, p_stage text, p_ready uuid, p_subject text, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v jsonb; s text := left(btrim(regexp_replace(coalesce(p_subject, ''), '\s+', ' ', 'g')), 150); b text := left(btrim(coalesce(p_body, '')), 8000);
  v_mid uuid; n int; u uuid := (select auth.uid());
begin
  if not private.followup_can(p_kind) then return private.err(null, 'Your role cannot contact this person.'); end if;
  v := private.followup_vars(p_kind, p_id);
  if v is null then return private.err(null, 'This person could not be found.'); end if;
  if not coalesce((v ->> 'consent')::boolean, false) then return private.err(null, 'This person did not agree to be contacted.'); end if;
  if v ->> 'email' is null then return private.err(null, 'There is no email address. Call or use WhatsApp instead.'); end if;
  if char_length(s) < 3 then return private.err('subject', 'Write a subject.'); end if;
  if char_length(b) < 20 then return private.err('body', 'Write the message first.'); end if;
  if s ~ '\{\{' or b ~ '\{\{' then return private.err('body', 'The message still has a {{…}} placeholder. Choose the ready message again, or remove it.'); end if;
  if not private.email_on() then return private.err(null, 'Email sending is switched off in Admin, under Messages.'); end if;
  select count(*) into n from private.followups where target_kind = p_kind and target_id = p_id and channel = 'email' and at > now() - interval '24 hours';
  if n >= 2 then
    return private.err(null, 'This person has had two emails from GRAAS staff in the last 24 hours. Please wait until tomorrow, so that it does not feel like spam.');
  end if;
  v_mid := private.followup_queue(nullif(v ->> 'user_id', '')::uuid, v ->> 'email', jsonb_build_object('subject', s, 'body', b, 'name', v ->> 'name'),
                                  'followup:' || p_kind || ':' || p_id || ':' || md5(s || b) || ':' || private.today());
  if v_mid is null then return private.err(null, 'This exact message was already sent today.'); end if;
  insert into private.followups (target_kind, target_id, stage, ready_id, channel, subject, message_id, by)
  values (p_kind, p_id, nullif(p_stage, ''), p_ready, 'email', s, v_mid, u);
  if p_kind = 'lead' then update public.leads set status = 'contacted', owner = coalesce(owner, u), updated_at = now() where id = p_id and status = 'new'; end if;
  return jsonb_build_object('ok', true, 'to', v ->> 'email', 'history', private.followup_history(p_kind, p_id));
end $$;

/* One ready message to many people, each with their own details. People contacted in the last three days, people who
   switched off news, and anyone no longer at that step are left out. Never more than the daily email room allows. */
create or replace function public.staff_followup_bulk(p_targets jsonb, p_ready uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t private.ready_messages; x jsonb; k text; v_id uuid; st text; v jsonb; s text; b text; v_mid uuid; u uuid := (select auth.uid());
  room int; sent int := 0; skipped jsonb := '[]'::jsonb; cur text[];
begin
  if jsonb_typeof(p_targets) is distinct from 'array' or jsonb_array_length(p_targets) = 0 then return private.err(null, 'Choose people first.'); end if;
  if jsonb_array_length(p_targets) > 50 then return private.err(null, 'Send to at most 50 people at a time.'); end if;
  select * into t from private.ready_messages where id = p_ready and kind = 'message' and active;
  if not found then return private.err(null, 'Choose a ready message.'); end if;
  if not private.email_on() then return private.err(null, 'Email sending is switched off in Admin, under Messages.'); end if;
  room := private.news_room();
  cur := array(select f.kind || ':' || f.id || ':' || f.stage
               from private.followup_list(not exists (select 1 from jsonb_array_elements(p_targets) e where e ->> 'stage' = 'profile')) f);
  for x in select value from jsonb_array_elements(p_targets) loop
    k := x ->> 'kind'; st := x ->> 'stage';
    begin v_id := (x ->> 'id')::uuid; exception when others then v_id := null; end;
    if not coalesce(private.followup_can(k), false) then skipped := skipped || jsonb_build_object('name', '?', 'why', 'Your role cannot contact them'); continue; end if;
    v := case when v_id is null then null else private.followup_vars(k, v_id) end;
    if v_id is null or v is null then skipped := skipped || jsonb_build_object('name', '?', 'why', 'Not found'); continue; end if;
    if not (k || ':' || v_id || ':' || coalesce(st, '')) = any (cur) then skipped := skipped || jsonb_build_object('name', v ->> 'full_name', 'why', 'No longer at this step'); continue; end if;
    if not coalesce((v ->> 'consent')::boolean, false) then skipped := skipped || jsonb_build_object('name', v ->> 'full_name', 'why', 'Did not agree to be contacted'); continue; end if;
    if v ->> 'email' is null then skipped := skipped || jsonb_build_object('name', v ->> 'full_name', 'why', 'No email address'); continue; end if;
    if not coalesce((v ->> 'news')::boolean, true) then skipped := skipped || jsonb_build_object('name', v ->> 'full_name', 'why', 'Switched off news emails'); continue; end if;
    if exists (select 1 from private.followups z where z.target_kind = k and z.target_id = v_id and z.at > now() - interval '3 days') then
      skipped := skipped || jsonb_build_object('name', v ->> 'full_name', 'why', 'Contacted in the last 3 days'); continue;
    end if;
    if sent >= room then skipped := skipped || jsonb_build_object('name', v ->> 'full_name', 'why', 'Daily email limit reached. Try again tomorrow'); continue; end if;
    s := left(btrim(private.fill_text(t.subject, v)), 150);
    b := left(btrim(private.fill_text(t.body, v)), 8000);
    if char_length(s) < 3 or char_length(b) < 20 then skipped := skipped || jsonb_build_object('name', v ->> 'full_name', 'why', 'The ready message has no subject or text'); continue; end if;
    v_mid := private.followup_queue(nullif(v ->> 'user_id', '')::uuid, v ->> 'email', jsonb_build_object('subject', s, 'body', b, 'name', v ->> 'name'),
                                    'followup:' || k || ':' || v_id || ':' || md5(s || b) || ':' || private.today());
    if v_mid is null then skipped := skipped || jsonb_build_object('name', v ->> 'full_name', 'why', 'Already sent today'); continue; end if;
    insert into private.followups (target_kind, target_id, stage, ready_id, channel, subject, message_id, by) values (k, v_id, st, t.id, 'email', s, v_mid, u);
    if k = 'lead' then update public.leads set status = 'contacted', owner = coalesce(owner, u), updated_at = now() where id = v_id and status = 'new'; end if;
    sent := sent + 1;
  end loop;
  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (u, 'followup_bulk', 'ready_messages', t.id::text, jsonb_build_object('title', t.title, 'sent', sent, 'skipped', jsonb_array_length(skipped)));
  return jsonb_build_object('ok', true, 'sent', sent, 'skipped', skipped);
end $$;

/* WhatsApp opened, a call made, or a note: recorded so that colleagues see it. */
create or replace function public.staff_followup_log(p_kind text, p_id uuid, p_stage text, p_channel text, p_ready uuid, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), ''); u uuid := (select auth.uid());
begin
  if not private.followup_can(p_kind) then return private.err(null, 'Your role cannot contact this person.'); end if;
  if p_channel not in ('whatsapp', 'call', 'note') then return private.err(null, 'Choose what you did.'); end if;
  if p_channel = 'note' and v_note is null then return private.err('note', 'Write the note first.'); end if;
  if private.followup_vars(p_kind, p_id) is null then return private.err(null, 'This person could not be found.'); end if;
  if p_channel = 'whatsapp' and exists (select 1 from private.followups where target_kind = p_kind and target_id = p_id and channel = 'whatsapp'
                                          and by = u and at > now() - interval '2 minutes' and v_note is null) then
    return jsonb_build_object('ok', true, 'history', private.followup_history(p_kind, p_id));
  end if;
  insert into private.followups (target_kind, target_id, stage, ready_id, channel, note, by) values (p_kind, p_id, nullif(p_stage, ''), p_ready, p_channel, v_note, u);
  if p_kind = 'lead' and p_channel in ('whatsapp', 'call') then
    update public.leads set status = 'contacted', owner = coalesce(owner, u), updated_at = now() where id = p_id and status = 'new';
  end if;
  return jsonb_build_object('ok', true, 'history', private.followup_history(p_kind, p_id));
end $$;

create or replace function public.staff_followup_mark(p_kind text, p_id uuid, p_stage text, p_action text, p_days int default 7) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.followup_can(p_kind) then return private.err(null, 'Your role cannot do this.'); end if;
  if private.followup_label(p_stage) is null then return private.err(null, 'Unknown step.'); end if;
  if p_action = 'snooze' then
    insert into private.followup_marks (target_kind, target_id, stage, snooze_until, done_at, by)
    values (p_kind, p_id, p_stage, now() + make_interval(days => greatest(1, least(coalesce(p_days, 7), 60))), null, (select auth.uid()))
    on conflict (target_kind, target_id, stage) do update set snooze_until = excluded.snooze_until, done_at = null, by = excluded.by, updated_at = now();
  elsif p_action = 'done' then
    insert into private.followup_marks (target_kind, target_id, stage, done_at, by) values (p_kind, p_id, p_stage, now(), (select auth.uid()))
    on conflict (target_kind, target_id, stage) do update set done_at = now(), snooze_until = null, by = excluded.by, updated_at = now();
  elsif p_action = 'clear' then
    delete from private.followup_marks where target_kind = p_kind and target_id = p_id and stage = p_stage;
  else
    return private.err(null, 'Choose Snooze or Done.');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Ready messages: the library ------------------------------------------------------------------------------------
create or replace function private.ready_shape(r private.ready_messages) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('grp', r.grp, 'stage', r.stage, 'title', r.title, 'purpose', r.purpose, 'subject', r.subject,
                            'body', r.body, 'wa_text', r.wa_text, 'items', r.items)
$$;

create or replace function public.staff_ready() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff() then return private.err(null, 'Admin only.'); end if;
  return jsonb_build_object('ok', true, 'can_edit', private.is_staff(array['communications']::public.staff_role[]), 'keys', to_jsonb(private.ready_keys()),
    'items', coalesce((select jsonb_agg(private.ready_shape(r) || jsonb_build_object('id', r.id, 'kind', r.kind, 'active', r.active, 'sort', r.sort,
                         'builtin', r.builtin is not null, 'changed', r.builtin is not null and r.original is distinct from private.ready_shape(r),
                         'updated_at', r.updated_at, 'by', (select coalesce(nullif(btrim(full_name), ''), email) from public.profiles where id = r.updated_by))
                       order by r.kind, r.sort, r.title) from private.ready_messages r), '[]'::jsonb));
end $$;

create or replace function public.staff_ready_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid; k text := coalesce(p ->> 'kind', 'message'); g text := p ->> 'grp'; st text := nullif(p ->> 'stage', '');
  ti text := btrim(coalesce(p ->> 'title', '')); pu text := nullif(btrim(coalesce(p ->> 'purpose', '')), '');
  su text := nullif(btrim(regexp_replace(coalesce(p ->> 'subject', ''), '\s+', ' ', 'g')), ''); bo text := nullif(btrim(coalesce(p ->> 'body', '')), '');
  wa text := nullif(btrim(coalesce(p ->> 'wa_text', '')), ''); it jsonb := '[]'::jsonb; bad text; q text;
begin
  if not private.is_staff(array['communications']::public.staff_role[]) then return private.err(null, 'Your role cannot change ready messages.'); end if;
  begin v_id := nullif(p ->> 'id', '')::uuid; exception when others then return private.err(null, 'Unknown message.'); end;
  if k not in ('message', 'questions') then return private.err(null, 'Unknown kind.'); end if;
  if g is null or g not in ('enquiry', 'signup', 'verify', 'member', 'chapter', 'expert', 'help', 'general') then return private.err('grp', 'Choose a group.'); end if;
  if st is not null and private.followup_label(st) is null then return private.err('stage', 'Choose a step, or leave it empty.'); end if;
  if char_length(ti) not between 3 and 120 then return private.err('title', 'Give it a short name (3 to 120 characters).'); end if;
  if char_length(coalesce(pu, '')) > 300 then return private.err('purpose', 'Keep "when to use it" under 300 characters.'); end if;
  if k = 'message' then
    if char_length(coalesce(su, '')) > 150 then return private.err('subject', 'Keep the subject under 150 characters.'); end if;
    if char_length(coalesce(bo, '')) not between 20 and 6000 then return private.err('body', 'Write the email text (20 to 6,000 characters).'); end if;
    if char_length(coalesce(wa, '')) > 1000 then return private.err('wa_text', 'Keep the WhatsApp text under 1,000 characters.'); end if;
  else
    if jsonb_typeof(p -> 'items') is distinct from 'array' then return private.err('items', 'Write at least one question.'); end if;
    for q in select btrim(value) from jsonb_array_elements_text(p -> 'items') loop
      continue when q = '';
      if char_length(q) > 400 then return private.err('items', 'Keep each question under 400 characters.'); end if;
      it := it || to_jsonb(q);
    end loop;
    if jsonb_array_length(it) not between 1 and 30 then return private.err('items', 'Write between 1 and 30 questions.'); end if;
    if char_length(coalesce(bo, '')) > 500 or char_length(coalesce(wa, '')) > 500 then return private.err('body', 'Keep the opening and closing lines under 500 characters.'); end if;
    su := null;
  end if;
  select string_agg(distinct '{{' || x[1] || '}}', ', ') into bad
  from regexp_matches(concat_ws(' ', su, bo, wa, (select string_agg(value, ' ') from jsonb_array_elements_text(it))), '\{\{\s*([A-Za-z0-9_]+)\s*\}\}', 'g') x
  where not (x[1] = any (private.ready_keys()));
  if bad is not null then return private.err('body', 'Unknown placeholder ' || bad || '. Use only the ones in the list, in small letters.'); end if;
  if v_id is null then
    insert into private.ready_messages (kind, grp, stage, title, purpose, subject, body, wa_text, items, sort, created_by, updated_by)
    values (k, g, st, ti, pu, su, bo, wa, it, coalesce((p ->> 'sort')::int, 500), (select auth.uid()), (select auth.uid())) returning id into v_id;
  else
    update private.ready_messages set kind = k, grp = g, stage = st, title = ti, purpose = pu, subject = su, body = bo, wa_text = wa, items = it,
           updated_by = (select auth.uid()), updated_at = now()
     where id = v_id;
    if not found then return private.err(null, 'That ready message no longer exists.'); end if;
  end if;
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'ready_message_saved', 'ready_messages', v_id::text, jsonb_build_object('title', ti));
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.staff_ready_action(p_id uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.ready_messages;
begin
  if not private.is_staff(array['communications']::public.staff_role[]) then return private.err(null, 'Your role cannot change ready messages.'); end if;
  select * into r from private.ready_messages where id = p_id;
  if not found then return private.err(null, 'That ready message no longer exists.'); end if;
  if p_action = 'off' then update private.ready_messages set active = false, updated_by = (select auth.uid()), updated_at = now() where id = p_id;
  elsif p_action = 'on' then update private.ready_messages set active = true, updated_by = (select auth.uid()), updated_at = now() where id = p_id;
  elsif p_action = 'restore' then
    if r.original is null then return private.err(null, 'Only starting messages can go back to their first text.'); end if;
    update private.ready_messages set grp = r.original ->> 'grp', stage = r.original ->> 'stage', title = r.original ->> 'title', purpose = r.original ->> 'purpose',
           subject = r.original ->> 'subject', body = r.original ->> 'body', wa_text = r.original ->> 'wa_text', items = coalesce(r.original -> 'items', '[]'::jsonb),
           active = true, updated_by = (select auth.uid()), updated_at = now()
     where id = p_id;
  elsif p_action = 'remove' then
    if r.builtin is not null then return private.err(null, 'Starting messages can be switched off, but not removed.'); end if;
    delete from private.ready_messages where id = p_id;
  else
    return private.err(null, 'Unknown action.');
  end if;
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'ready_message_' || p_action, 'ready_messages', p_id::text, jsonb_build_object('title', r.title));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. The email that carries a personal message (the layout adds the GRAAS header and footer)
-- ---------------------------------------------------------------------------------------------------------------
insert into public.message_templates (event, channel, audience, label, description, enabled, locked, subject, body, wa_params, sort)
values ('followup', 'email', 'member', 'Personal message from GRAAS staff',
        'Sent by staff from Follow-ups, Enquiries, a user record or a chapter, with a ready message or their own words. The text is written in Admin each time.',
        true, true, '{{subject}}', '{{body}}', '{}', 990)
on conflict (event, channel) do nothing;

-- ---------------------------------------------------------------------------------------------------------------
-- 7. Starting texts. Staff can change every one of them in Admin; "Back to the starting text" restores these.
-- ---------------------------------------------------------------------------------------------------------------
insert into private.ready_messages (builtin, kind, grp, stage, sort, title, purpose, subject, body, wa_text, items)
select b, k, g, st, so, ti, pu, su, bo, wa, coalesce(it, '[]'::jsonb) from (values

-- Enquiries ------------------------------------------------------------------------------------------------------
('lead_thanks', 'message', 'enquiry', 'lead_new', 10, 'Thank you for your enquiry',
 'First reply to anyone who filled in the enquiry form. Works for every type of person.',
 'Thank you for your interest in GRAAS, {{name}}',
 $t$Hi {{name}},

Thank you for writing to GRAAS, the Global Robotics And Automation Society. We have your enquiry and we are glad you found us.

GRAAS brings students, teachers, professionals, institutions and industry together: to learn robotics and automation from people who work in it, build real projects, take part in competitions and meet companies.

You told us you are interested in **{{interest}}**. The quickest next step is to look at the options and choose the one that fits you:

[See how to join]({{link}})

If you have a question before you join, simply reply to this email. We read every reply and usually answer within two working days.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, thank you for your enquiry to GRAAS (Global Robotics And Automation Society). You can see how to join here: {{link}}

If you have any question, reply here and we will help.
{{sign_off}}$t$, null::jsonb),

('lead_student', 'message', 'enquiry', 'lead_new', 20, 'Student: how to join',
 'For a student, or a parent of a college student. Explains the fee, what students get and how to join.',
 'How to join GRAAS as a student',
 $t$Hi {{name}},

Thank you for your interest in GRAAS. Here is how student membership works.

**Who can join:** students of diploma, degree and engineering courses in any branch. School students up to Class 12 join free through their school's GRAAS chapter.

**Fee:** {{fee}} a year. Longer terms cost less: {{terms}}.

**What you get after joining**
• A member number, a digital member ID card and a membership certificate
• The GRAAS Skill Series and the Robo Lab, each with its own certificate
• Live sessions and workshops by people from industry
• Internships and jobs from companies, checked by GRAAS before they are published
• A career profile and resume with a GRAAS QR code that anyone can verify

Joining is quick: fill in your details, confirm your email with a code, and pay online by UPI, card or net banking.

[Join GRAAS]({{link}})

Does your college have a GRAAS chapter? When a faculty member starts one for your branch, the chapter gets {{free_seats}} free student seats. Reply to this email and we will send the details for your teacher.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, GRAAS student membership is {{fee}} a year. You get a member ID and certificate, the Skill Series and Robo Lab, live sessions with industry experts, and internships checked by GRAAS.

Join here: {{link}}
{{sign_off}}$t$, null),

('lead_chapter', 'message', 'enquiry', 'lead_new', 30, 'College or school: start a GRAAS chapter',
 'For a college or school representative, or a teacher. Explains chapters and links to the application and the letter format.',
 'Starting a GRAAS chapter at {{organisation}}',
 $t$Hi {{name}},

Thank you for your interest in starting a GRAAS chapter at {{organisation}}. A chapter is the simplest way to bring your students into GRAAS and run robotics and automation activities with our support.

**How a college chapter works**
• One chapter per branch, led by a faculty coordinator
• {{free_seats}} student seats are free; more students can join at the student fee
• At least {{min_students}} students to start
• A letter from the principal, using our ready format on your letterhead
• Your own chapter login to add students from Excel, follow their progress and run events
• A Certificate of Chapter Recognition for the chapter and a Certificate of Appointment for the coordinator

**School chapters** work the same way, and every school student joins free.

Once you have the principal's letter, you can apply online:

[Apply for a chapter](https://graas.org.in/chapters/apply)

The letter format is here: https://graas.org.in/chapters/letter

If you would like to talk it through first, reply with a good time to call and the best number to reach you.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, thank you for your interest in a GRAAS chapter at {{organisation}}. A college chapter needs a faculty coordinator, a principal's letter and at least {{min_students}} students; {{free_seats}} student seats are free. School students join free.

Apply: https://graas.org.in/chapters/apply
Letter format: https://graas.org.in/chapters/letter

Shall we call you to explain? {{sign_off}}$t$, null),

('lead_professional', 'message', 'enquiry', 'lead_new', 40, 'Working professional: membership and sessions',
 'For an engineer, faculty member or anyone working. Mentions that they can also host sessions.',
 'GRAAS membership for professionals',
 $t$Hi {{name}},

Thank you for your interest in GRAAS. Professional membership is for engineers, technicians, faculty and anyone working in robotics, automation or a related field.

**Fee:** {{fee}} a year. Longer terms cost less: {{terms}}.

**What you get**
• A member number, a digital member ID card and a membership certificate
• A career profile and resume with a GRAAS QR code, and certificates verified by GRAAS
• The Robo Lab at engineering level, with a certificate
• Live sessions, workshops and GRAAS events
• Opportunities from companies, checked by GRAAS before they are published
• The option to host your own sessions as a GRAAS expert

[Join GRAAS]({{link}})

If you would like to teach or speak at GRAAS, tell us your area of work in a reply and we will explain how experts are approved.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, GRAAS professional membership is {{fee}} a year: member ID and certificate, a verified career profile, the Robo Lab at engineering level, live sessions, and company opportunities checked by GRAAS. You can also apply to host sessions as an expert.

Join: {{link}}
{{sign_off}}$t$, null),

('lead_industry', 'message', 'enquiry', 'lead_new', 50, 'Company: industry membership',
 'For a company representative. Explains what companies can do and that GRAAS checks the company first.',
 'GRAAS for {{organisation}}',
 $t$Hi {{name}},

Thank you for your interest in GRAAS on behalf of {{organisation}}. Industry membership connects your company with students, young engineers and institutions working in robotics and automation.

**What industry members can do**
• Post internships, jobs and challenges for students; GRAAS checks each post before it goes live
• See applicants' GRAAS profiles and resumes; contact details are shared once both sides accept
• Invite matching members to apply
• Host sessions and workshops for students and professionals
• Have a company page with your logo on GRAAS

**Fee:** {{fee}} a year. Our team checks every company application first, and the fee is paid after approval.

[See industry membership]({{link}})

We would be glad to understand what your company is looking for: interns, trained engineers, a training partner or a challenge for students. Reply with a convenient time and we will call you.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, thank you for your interest in GRAAS for {{organisation}}. Industry members post internships, jobs and challenges (checked by GRAAS), see applicants' verified profiles, and host sessions. The fee is {{fee}} a year, paid after our check.

Details: {{link}}
When can we call you? {{sign_off}}$t$, null),

('lead_parent', 'message', 'enquiry', 'lead_new', 60, 'Parent of a student under 18',
 'For a parent. Explains school chapters and how college students under 18 join with consent.',
 'GRAAS for your child',
 $t$Hi {{name}},

Thank you for your interest in GRAAS for your child. Here is how young students take part.

**School students (up to Class 12)** join free through their school's GRAAS chapter. The school adds the students and GRAAS approves each one. Every student gets their own login, a member ID and the GRAAS Robo Lab, with games and questions in English, Marathi and Hindi, and a participation certificate.

If your child's school does not have a chapter yet, please share this page with the principal or a teacher: https://graas.org.in/chapters

**College students under 18** can join themselves. A parent or guardian gives their name and mobile number and agrees during sign-up.

Students under 18 cannot make their profile public, and school students' contact details are never shown to companies.

If you have any question, reply to this email. We are happy to help.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, school students up to Class 12 join GRAAS free through their school's chapter (Robo Lab in English, Marathi and Hindi, member ID and certificate). If the school has no chapter yet, please share https://graas.org.in/chapters with the principal. College students under 18 join with a parent's consent.
{{sign_off}}$t$, null),

('lead_second', 'message', 'enquiry', 'lead_open', 70, 'Second follow-up: can we help?',
 'About a week after the first reply, when the person has not joined or answered. Use once.',
 'Can we help you with GRAAS, {{name}}?',
 $t$Hi {{name}},

A few days ago you asked us about GRAAS. I wanted to check whether you found what you needed, or whether something is holding you back.

People often ask us about the fee, what happens after joining, or how to start a chapter at their college. If any of these is on your mind, reply with your question and I will answer it personally.

[Continue where you left off]({{link}})

If now is not the right time, that is fine. We will not keep writing, and you can always come back at graas.org.in.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, greetings from GRAAS. You asked us about GRAAS a few days ago. Can I help with any question about the fee, joining or starting a chapter?

Here is the link again: {{link}}
{{sign_off}}$t$, null),

('lead_missed_call', 'message', 'enquiry', 'lead_open', 80, 'We tried to call you',
 'After a call that was not answered.',
 'We tried to reach you, {{name}}',
 $t$Hi {{name}},

I tried to call you today about your enquiry to GRAAS, but could not reach you.

Please reply with a convenient time to call, or simply write your question here. If you prefer, you can go ahead on the website at any time:

[Continue on graas.org.in]({{link}})

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, greetings from GRAAS. I tried to call you about your enquiry. When is a good time to call? You can also write your question here.
{{sign_off}}$t$, null),

-- Sign-up and payment --------------------------------------------------------------------------------------------
('pay_first', 'message', 'signup', 'pay', 10, 'Application ready: pay to activate',
 'First follow-up for someone who signed up and has not paid.',
 '{{name}}, one step left to activate your GRAAS membership',
 $t$Hi {{name}},

Thank you for signing up with GRAAS. Your application for **{{plan}}** is saved, and only the payment is left.

**Fee:** {{fee}} a year. You can also choose a longer term at a lower price: {{terms}}.

As soon as the payment is confirmed, your membership is active and you get:
• Your member number and digital member ID card
• Your membership certificate, once your profile and photo are complete
• Access to GRAAS sessions, quizzes, learning series and opportunities

You can pay by UPI, debit or credit card, or net banking. The receipt is in your account straight away.

[Pay and activate my membership]({{link}})

If you have a question about the fee or the payment, reply to this email and we will help.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, your GRAAS application for {{plan}} is saved; only the payment ({{fee}} a year) is left. Pay by UPI, card or net banking here: {{link}}

Your member ID is ready right after payment. Any question? Reply here.
{{sign_off}}$t$, null),

('pay_failed', 'message', 'signup', 'pay', 20, 'Payment did not go through',
 'When the list shows a payment that was started but not completed.',
 'Your GRAAS payment did not complete',
 $t$Hi {{name}},

{{last_payment}} This happens sometimes with UPI apps and bank pages, and it is easy to try again.

**What to do**
• Open your account and press Pay again. You can choose UPI, card or net banking.
• If money left your account but your membership is not active, please do not pay a second time. Reply to this email with the date, the amount and the UPI or bank reference number, and we will check it with our payment partner.
• Money taken for a payment that did not complete is returned by your bank automatically, usually within 5 to 7 working days.

[Try the payment again]({{link}})

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, your GRAAS payment did not complete. You can try again here: {{link}}

If money was deducted but your membership is not active, please do not pay again: send us the UPI or bank reference number and we will check.
{{sign_off}}$t$, null),

('pay_choose', 'message', 'signup', 'pay', 30, 'Help choosing a membership or term',
 'For someone who may have picked the wrong type, or is unsure about the term.',
 'Choosing your GRAAS membership',
 $t$Hi {{name}},

You have started an application for **{{plan}}**. If you are not sure which option suits you, here is a short guide.

**Membership types**
• **Student:** for students of a diploma, degree or engineering course
• **Professional:** for engineers, faculty and working people
• **Institution:** for colleges, schools and training institutes
• **Industry:** for companies

School students join free through their school's GRAAS chapter.

**Terms:** {{terms}}. Your member number stays the same when you renew.

If you chose the wrong type, you can change it in your account before paying. After payment, a change is requested from your account and approved by GRAAS.

[Open my application]({{link}})

Reply to this email if you would like us to suggest the right option for you.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, need help choosing your GRAAS membership? Student, Professional, Institution or Industry, for 1 year or longer at a lower price ({{terms}}). You can still change the type before paying: {{link}}
{{sign_off}}$t$, null),

('pay_last', 'message', 'signup', 'pay', 40, 'Last reminder about the application',
 'A week or more after the first follow-up. Says clearly that it is the last one.',
 'Your GRAAS application is still waiting, {{name}}',
 $t$Hi {{name}},

Your GRAAS application for **{{plan}}** is still waiting for payment. We keep it saved, so you can complete it whenever you are ready.

This is our last reminder about it. If something stopped you, for example the fee, the payment page or a question about membership, a short reply helps us improve, and we will try to help.

[Complete my membership]({{link}})

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, your GRAAS application for {{plan}} is still saved and waiting for payment: {{link}}

This is our last reminder. If something stopped you, tell us and we will help.
{{sign_off}}$t$, null),

('no_plan', 'message', 'signup', 'no_plan', 50, 'Account created, no application yet',
 'For an account that never chose a membership.',
 'Finish joining GRAAS, {{name}}',
 $t$Hi {{name}},

You have a GRAAS account, but no membership application yet. Choosing a membership is quick, and you can pay online straight away.

[Choose my membership]({{link}})

Not sure which one fits? Reply with what you do (student, working professional, institution or company) and we will suggest the right option.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, you have a GRAAS account but have not chosen a membership yet. It is quick: {{link}}

Not sure which one fits you? Reply and we will suggest one.
{{sign_off}}$t$, null),

-- Institution and company checks ---------------------------------------------------------------------------------
('verify_docs', 'message', 'verify', 'verify', 10, 'Institution or company: details for our check',
 'For an institution or company application waiting for the GRAAS check. Asks for the usual proofs.',
 'Your GRAAS application: a few details to confirm',
 $t$Hi {{name}},

Thank you for applying for **{{plan}}** for {{organisation}}. Institution and company memberships are checked by our team before payment, so that every organisation on GRAAS is genuine.

To complete the check, please reply to this email with:
• Proof of registration of {{organisation}}: for a college, its approval or university affiliation; for a company, its certificate of incorporation, Udyam or GST registration
• The name, designation and official email of the person who will manage the account
• A letter of authorisation on letterhead, if you are applying on behalf of the head of the organisation
• Your website and official address, if they are not already in the application
• Your logo in good quality (PNG or JPG), for the member ID and certificate

As soon as the check is done, you get an email and can pay the fee of {{fee}} a year from your account.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, thank you for applying to GRAAS for {{organisation}}. To complete our check, please email {{support_email}} with: proof of registration, the name and designation of the person managing the account, a letter of authorisation if you apply on behalf of the head, and your logo. Then you can pay from your account.
{{sign_off}}$t$, null),

-- Members --------------------------------------------------------------------------------------------------------
('first_login', 'message', 'member', 'first_login', 10, 'Login not used yet',
 'For an active member who has never signed in, for example a login made by a chapter or by GRAAS.',
 'Your GRAAS login is ready, {{name}}',
 $t$Hi {{name}},

Your GRAAS membership is active, but you have not signed in yet. Your login is waiting for you.

**Your login:** {{login}}

The first password was in the login email we sent you earlier. If you cannot find it, no problem:
1. Open https://graas.org.in/forgot
2. Type your login email and ask for a code
3. Enter the code from your email and choose your own password

Once you are in, add your photo and details to get your member ID card and certificate.

[Sign in to GRAAS](https://graas.org.in/signin)

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, your GRAAS membership is active but you have not signed in yet. Login: {{login}}

Lost the first password? Open https://graas.org.in/forgot, get a code on your email and set your own password.
{{sign_off}}$t$, null),

('profile_help', 'message', 'member', 'profile', 20, 'Personal help to complete the profile',
 'After the automatic reminders, when the profile is still not complete. Lists exactly what is missing.',
 '{{name}}, let us help you finish your GRAAS profile',
 $t$Hi {{name}},

Your GRAAS membership is active, but your profile is not complete yet. These are your next steps:

{{missing}}

Your photo and details are needed for your membership certificate; the career profile helps companies find you. All of it can be done on a phone.

[Complete my profile]({{link}})

If something does not work, for example the photo upload, reply to this email and tell us what happens. You can also send your photo as a reply and we will help.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, your GRAAS profile still needs: {{missing_short}}. It takes a few minutes: {{link}}

Problem with the photo upload? Send the photo here and we will help.
{{sign_off}}$t$, null)

) as s(b, k, g, st, so, ti, pu, su, bo, wa, it)
on conflict (builtin) do nothing;

insert into private.ready_messages (builtin, kind, grp, stage, sort, title, purpose, subject, body, wa_text, items)
select b, k, g, st, so, ti, pu, su, bo, wa, coalesce(it, '[]'::jsonb) from (values

-- Chapters -------------------------------------------------------------------------------------------------------
('chapter_draft', 'message', 'chapter', 'chapter_draft', 10, 'Chapter application not sent yet',
 'For a chapter that was started and not sent. Lists exactly what is still needed.',
 'Your GRAAS chapter application for {{chapter}}',
 $t$Hi {{name}},

Thank you for starting a GRAAS chapter application for **{{chapter}}**. It is saved, but it has not been sent to GRAAS yet. This is what is still needed:

{{missing}}

GRAAS then checks the letter and every student, usually within a few working days, and writes to you with the decision.

[Open my chapter console]({{link}})

Need the principal's letter format? It is here: https://graas.org.in/chapters/letter

If anything is unclear, reply to this email or tell us a good time to call.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, your GRAAS chapter application for {{chapter}} is saved but not sent yet. Still needed: {{missing_short}}.

Chapter console: {{link}}
Letter format: https://graas.org.in/chapters/letter
{{sign_off}}$t$, null),

('chapter_letter', 'message', 'chapter', 'chapter_draft', 20, 'How to get the principal''s letter',
 'When the letter is the step that is holding the chapter back.',
 'The principal''s letter for your GRAAS chapter',
 $t$Hi {{name}},

The principal's letter is the one document a GRAAS chapter needs. This is the quickest way to get it:

1. Open the ready format: https://graas.org.in/chapters/letter. You can fill it in online, print it, or download it for Word.
2. Print it on the institution's letterhead.
3. Have it signed and stamped by the principal.
4. Scan or photograph it clearly and upload it as a PDF, JPG or PNG in your chapter console, in step 2.

[Open my chapter console]({{link}})

If your institution needs a different wording, reply with it and we will check whether it can be accepted.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, for your GRAAS chapter you need the principal's letter: open https://graas.org.in/chapters/letter, print it on letterhead, get it signed and stamped, then upload it in your chapter console (step 2): {{link}}
{{sign_off}}$t$, null),

('chapter_students', 'message', 'chapter', 'chapter_draft', 30, 'Adding students to the chapter list',
 'When the chapter does not have enough students on its list yet.',
 'Adding students to {{chapter}}',
 $t$Hi {{name}},

A chapter starts with at least **{{min_students}} students**. Your list has {{students}} so far. This is the quickest way to add them:

1. Open your chapter console and go to step 3, Students.
2. Download the Excel format, fill in one row per student, and upload it as Excel or CSV. You can also add students one by one.
3. Check the list, then press Send to GRAAS.

{{seats_line}}

Every approved student then gets their own GRAAS login, a member number and a member ID card.

[Add students now]({{link}})

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, your GRAAS chapter needs at least {{min_students}} students; the list has {{students}}. In your chapter console, step 3, download the Excel format, fill it in and upload it: {{link}}

Each approved student gets their own login.
{{sign_off}}$t$, null),

('chapter_changes', 'message', 'chapter', 'chapter_changes', 40, 'Chapter sent back: change still needed',
 'For a chapter that GRAAS sent back and that has not been sent again.',
 'Your chapter application for {{chapter}} is waiting for a change',
 $t$Hi {{name}},

When we checked the application for **{{chapter}}**, we asked for a change before we can approve it:

{{reason}}

Once it is done, open the chapter console and press **Send to GRAAS** again. If the change is not possible, reply to this email and we will find a way together.

[Open my chapter console]({{link}})

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, the GRAAS chapter application for {{chapter}} is waiting for this change: {{reason}}

After the change, press Send to GRAAS again: {{link}}
{{sign_off}}$t$, null),

('chapter_idle', 'message', 'chapter', 'chapter_students', 50, 'Help your students sign in',
 'For an approved chapter where students have not signed in yet.',
 '{{idle}} students of {{chapter}} have not signed in yet',
 $t$Hi {{name}},

Thank you for bringing your students to GRAAS. **{{idle}} of the {{students}} students** of {{chapter}} have not signed in yet, so they cannot see their member ID card, certificates and activities.

You can help them in a few minutes:
• In the chapter console, open Students to see who has not signed in.
• Students with an email: their login is in the email from GRAAS. If they cannot find it, they can set a password at https://graas.org.in/forgot
• School students: print their login slips from the chapter console and hand them out in class.
• Ask them to add a photo and complete their details, so that their certificate can be issued.

[Open my students]({{link}})

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, {{idle}} of the {{students}} students of {{chapter}} have not signed in to GRAAS yet. See who in the chapter console: {{link}}

Students can set a password at https://graas.org.in/forgot; school students use their printed login slips.
{{sign_off}}$t$, null),

-- Experts --------------------------------------------------------------------------------------------------------
('expert_received', 'message', 'expert', 'expert_new', 10, 'We are reviewing your expert application',
 'First message to a new expert applicant: what happens next. Questions go in the conversation.',
 'Your application to host sessions on GRAAS',
 $t$Hi {{name}},

Thank you for applying to host sessions on GRAAS. Experts are at the heart of what we do, and we review every application personally.

**What happens next**
1. We read your profile and check your experience, for example on LinkedIn or your website.
2. We may ask you a few questions in your Expert studio. You get an email whenever we write.
3. Once you are approved, you create your sessions in the Expert studio, and GRAAS checks each session before it is published.

To speed things up, you can already send us a link to a past talk, a recording or sample slides from your Expert studio.

[Open my Expert studio]({{link}})

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, thank you for applying to host sessions on GRAAS. We are reviewing your profile and may ask a few questions in your Expert studio: {{link}}

A link to a past talk or sample slides helps us decide faster.
{{sign_off}}$t$, null),

('expert_waiting', 'message', 'expert', 'expert_waiting', 20, 'Reminder: we are waiting for your answer',
 'When GRAAS asked questions in the conversation and the applicant has not answered for a few days.',
 'GRAAS is waiting for your answer, {{name}}',
 $t$Hi {{name}},

A few days ago we asked you some questions about your application to host sessions on GRAAS. We have not received your answer yet, and we would like to complete your review.

You can read our questions and answer them in your Expert studio:

[Answer in my Expert studio]({{link}})

If you are busy at the moment, a short reply with a date when you can answer is enough.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, GRAAS is waiting for your answer to our questions about your expert application. You can reply in your Expert studio: {{link}}
{{sign_off}}$t$, null),

('expert_first_session', 'message', 'expert', 'expert_idle', 30, 'Approved expert: create the first session',
 'For an approved expert who has not created a session after two weeks.',
 'Ready for your first GRAAS session, {{name}}?',
 $t$Hi {{name}},

You are an approved GRAAS expert, and our members would like to learn from you. You have not created a session yet, so here is a short guide.

**Creating a session in the Expert studio**
• Choose the type: webinar, live session, industry lecture or workshop; online, at a venue, or both
• Give a clear title, say who it is for (school students, college students or professionals) and what people will be able to do after it
• Pick the date and time, the number of seats, and whether it is free or paid
• GRAAS checks the session, publishes it and can invite members to it

A tip: a session of 60 to 90 minutes, with a live demonstration and time for questions, keeps students engaged.

[Create my first session]({{link}})

If you would like to plan the topic together, reply with two or three ideas and a few dates that suit you.

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, you are an approved GRAAS expert but have not created a session yet. In the Expert studio choose the type, audience, date, seats and fee; GRAAS publishes it after a check: {{link}}

Want to plan the topic together? Reply with a few ideas.
{{sign_off}}$t$, null),

-- Help replies (shown in the member's account and emailed; plain text) ------------------------------------------
('help_paid', 'message', 'help', null, 10, 'Paid, but the membership is not active',
 'Reply to a help request about a payment that does not show.',
 'About your GRAAS payment',
 $t$Hi {{name}},

Thank you for writing to us, and sorry for the trouble. A payment is usually confirmed within a few minutes, and opening your account checks it again. When a bank or UPI app is slow, it can take longer.

Please do not pay a second time. To check it quickly, send us:
1. The date and amount of the payment
2. The UPI reference number (12 digits) or the bank transaction ID
3. A screenshot of the payment, if you have one

We will check it with our payment partner and activate your membership, or make sure the money is returned to you.

{{signature}}$t$, null, null),

('help_signin', 'message', 'help', null, 20, 'Cannot sign in',
 'Reply to someone who cannot sign in or forgot the password.',
 'Signing in to GRAAS',
 $t$Hi {{name}},

This is how to get back into your GRAAS account:

1. Open https://graas.org.in/forgot
2. Type the email you used to join. School students: ask your teacher for your login slip.
3. Enter the 6-digit code we email you and choose a new password.

The code can take a minute to arrive; please check the Spam or Promotions folder too. If you no longer use that email, reply with your full name and mobile number and we will help you change it.

{{signature}}$t$, null, null),

('help_certificate', 'message', 'help', 'profile', 30, 'Certificate not showing yet',
 'Reply to someone who cannot see their certificate. Lists what is missing in their profile.',
 'Your GRAAS certificate',
 $t$Hi {{name}},

Your membership certificate opens once your photo and details are complete. These are the next steps in your profile:

{{missing}}

Please add them in your account: {{link}}

After that, the certificate is ready at once under ID and certificates, and you can print it or download it as an A4 PDF.

{{signature}}$t$, null, null),

('help_change', 'message', 'help', null, 40, 'Changing name, photo or other fixed details',
 'Reply to someone who wants to change a detail that is fixed after approval.',
 'Changing a detail on your GRAAS record',
 $t$Hi {{name}},

Once a membership is approved, your name, photo, date of birth and a few other details are fixed, because they appear on your certificates. This protects every member's certificate from misuse.

To change one of them:
1. Open your account: {{link}}
2. Press "Ask GRAAS to change" next to the detail.
3. Write what should change and why, and add a proof if you have one, for example an ID card or a marksheet for a name correction.

We check the request and you get an email when it is done.

{{signature}}$t$, null, null),

('help_refund', 'message', 'help', null, 50, 'Refund request',
 'Reply to a refund request. Explains the policy and asks for the receipt number.',
 'Your refund request',
 $t$Hi {{name}},

Thank you for your message about a refund. Under the GRAAS refund policy, a membership fee is not refundable once the membership is active. A refund is made when:
• the same payment was charged twice,
• GRAAS declined the application, or
• the membership could not be activated.

If one of these applies to you, reply with the receipt number and the date of payment, and our finance team will check it. The full policy is here: https://graas.org.in/policies/refund-policy

{{signature}}$t$, null, null),

('help_looking', 'message', 'help', null, 60, 'We are looking into it',
 'A first reply when the answer needs some checking.',
 'We are looking into your message',
 $t$Hi {{name}},

Thank you for writing to us. I am looking into this and will reply here as soon as I have an answer. You do not need to write again.

{{signature}}$t$, null, null),

-- General --------------------------------------------------------------------------------------------------------
('general_blank', 'message', 'general', null, 10, 'Personal message',
 'A greeting and a signature only. Write the rest yourself.',
 '',
 $t$Hi {{name}},

[Write your message here]

Warm regards,
{{signature}}$t$,
 $t$Hello {{name}}, 

{{sign_off}}$t$, null),

-- Question sets ----------------------------------------------------------------------------------------------------
('q_expert_expertise', 'questions', 'expert', 'expert_new', 10, 'Expertise and experience',
 'The first questions for a new expert applicant.', null,
 'Thank you for applying to host sessions on GRAAS. To understand your work better, could you tell us:',
 'You can answer all of them in one message here.',
 $j$["In which areas of robotics or automation do you work, and for how many years?",
     "What is your current role and organisation, and what are you responsible for there?",
     "Which robots, controllers, software or tools do you use regularly (for example robot brands, PLCs, ROS, vision systems, CAD or simulation software)?",
     "Tell us about one or two projects you are proud of: the problem, your part in it and the result.",
     "What is your highest qualification, and which certifications do you hold that relate to the topics you want to teach?",
     "Have you taught, trained or mentored before? If yes, whom, and for how long?"]$j$::jsonb),

('q_expert_session', 'questions', 'expert', 'expert_new', 20, 'The session you want to teach',
 'To understand the first session: audience, outcomes, format and language.', null,
 'Please tell us about the first session you would like to host:',
 'A rough outline of the session in five to eight points would also help.',
 $j$["What is the title of the session, in one line?",
     "Who is it for: school students, college students, working professionals or faculty?",
     "What will people know or be able to do after the session? Please list two or three outcomes.",
     "What do participants need beforehand: prior knowledge, software installed or equipment?",
     "How long will it be, and how will you run it: a talk, a live demonstration, hands-on practice, or a mix?",
     "Online, at a venue, or both? If at a venue, in which city, and what do you need there (projector, lab, kits)?",
     "In which language will you teach: English, Marathi, Hindi or a mix?",
     "Would you like to make it a series? If yes, how many parts?"]$j$::jsonb),

('q_expert_proof', 'questions', 'expert', 'expert_new', 30, 'Proof of work and references',
 'Before approval: links that confirm the experience.', null,
 'To complete the review, please share:',
 'Links are enough; you do not need to send large files here.',
 $j$["Your LinkedIn profile, or your company or personal website.",
     "A link to a past talk, recording, workshop photos or sample slides.",
     "Any articles, papers, patents, open-source work or project videos you have published.",
     "One reference we may contact: a college, company or organiser where you have taught or spoken before (name, role and email).",
     "Certificates that relate to your topic, as a link (for example a Google Drive or LinkedIn link)."]$j$::jsonb),

('q_expert_availability', 'questions', 'expert', null, 40, 'Availability and format',
 'To plan dates, frequency and the online platform.', null,
 'To plan your session with you:',
 null,
 $j$["Which dates or days of the week suit you in the next two months?",
     "What time of day works best: morning, afternoon or evening (India time)?",
     "How often would you like to host: once, every month, or a regular series?",
     "For sessions at a venue: which cities can you travel to, and do you need travel or a stay to be arranged?",
     "For online sessions: which platform do you prefer (for example Google Meet, Zoom or Microsoft Teams)?",
     "How many participants can you handle well in one session?"]$j$::jsonb),

('q_expert_fees', 'questions', 'expert', null, 50, 'Fees and payment',
 'To agree the fee model before the first paid session.', null,
 'About the fees for your sessions:',
 'We will confirm the terms with you before the session is published.',
 $j$["Should your session be free for members, or paid?",
     "If paid: what ticket price do you have in mind for members and for non-members? GRAAS keeps an agreed share of the ticket sales and pays the rest to you.",
     "Or would you prefer to pay a fixed listing fee per session, so that attendees join free?",
     "In whose name should payouts be made (you or your company), and is there a bank account in that name?",
     "Do you need to raise an invoice for your payout? Are you registered for GST?"]$j$::jsonb),

('q_expert_safety', 'questions', 'expert', null, 60, 'Students, safety and conduct',
 'For anyone who will teach students, especially school students.', null,
 'Many GRAAS members are students, and some are under 18. Please confirm:',
 'Thank you. These answers help us keep GRAAS safe and useful for everyone.',
 $j$["Have you worked with school or college students before? In what setting?",
     "Will your session involve tools, machines, electricity, batteries or chemicals that need safety rules? How will you handle them?",
     "Do you agree that the session will not be used to sell products or courses, unless GRAAS has agreed to it with you in advance?",
     "May GRAAS record the session and share the recording with members? If not, please say so.",
     "Do you agree not to collect participants' personal contact details outside GRAAS?",
     "Is there anything in your session we should check for younger participants, for example videos, language or links?"]$j$::jsonb),

('q_expert_company', 'questions', 'expert', null, 70, 'Speakers from a company',
 'When the applicant works for a company.', null,
 'As you work for a company, please tell us:',
 null,
 $j$["Are you speaking for your company, or in your own capacity?",
     "Has your company agreed that you may host this session, and may we mention the company's name and logo?",
     "Will the session show your company's products? If yes, how will it stay educational rather than a sales talk?",
     "Would your company like to offer internships, projects or a challenge to GRAAS members?",
     "Who at the company should we speak to about working together, if anyone (name, role and email)?"]$j$::jsonb),

('q_chapter', 'questions', 'chapter', 'chapter_draft', 10, 'Chapter application questions',
 'Before approving a chapter, or to help a coordinator plan it.', null,
 'Thank you for applying for a GRAAS chapter. Before we approve it, could you confirm:',
 'You can reply to this email with your answers.',
 $j$["Which branch and which years of study will the chapter cover?",
     "Is the coordinator a faculty member of this branch? If not, what is their role?",
     "Has the head of department been informed, and will the department support chapter activities?",
     "How many students do you expect in the first year?",
     "Which activities would you like to run in the first three months (for example workshops, a competition, an industry visit or expert sessions)?",
     "Which facilities can the chapter use: a lab, robotics kits, computers or a seminar hall?",
     "Which dates in the coming term suit your first GRAAS event?",
     "Who is a second contact at the institution, in case the coordinator is not available (name, role and mobile)?"]$j$::jsonb),

('q_institution', 'questions', 'verify', 'verify', 20, 'Institution check questions',
 'For an institution membership application.', null,
 'To complete the check of your institution membership, please tell us:',
 'You can attach a registration certificate or approval letter, and your logo, to your reply.',
 $j$["The full registered name of the institution and its type (college, school, polytechnic, training institute or university department).",
     "The affiliating university or board, and the approval or registration number, if applicable.",
     "The name, designation, official email and mobile of the person who will manage the GRAAS account.",
     "The departments or branches that will take part in GRAAS activities.",
     "About how many students and faculty could take part in the first year?",
     "What would you like from GRAAS first: chapters for students, expert sessions, competitions or faculty training?"]$j$::jsonb),

('q_industry', 'questions', 'verify', 'verify', 30, 'Company check questions',
 'For an industry membership application.', null,
 'To complete the check of your company membership, please tell us:',
 'You can attach a proof of registration and your logo to your reply.',
 $j$["The registered name of the company, and its CIN, Udyam or GST number (whichever applies).",
     "What the company does, and its main products or services.",
     "The name, designation, official email and mobile of the person who will manage the GRAAS account.",
     "The company website, and the address of the main office or plant.",
     "What are you looking for on GRAAS: interns, trained engineers, a training partner, sessions or a challenge for students?",
     "How many interns or new engineers might you take in the next six months?"]$j$::jsonb),

('q_enquiry_call', 'questions', 'enquiry', 'lead_new', 10, 'Questions for a first call',
 'A guide for a first phone call with someone who sent an enquiry. Can also be sent by email.', null,
 'So that we can suggest the right option for you, could you tell us:',
 null,
 $j$["What do you study or do at the moment, and where?",
     "What made you interested in GRAAS?",
     "What would you most like from GRAAS in the next three months: skills, certificates, internships, events or a chapter?",
     "Is anyone else from your college or company interested? Could a faculty member start a chapter?",
     "Do you have any question about the fee, the payment or what happens after joining?",
     "What is the best time and way to reach you: a call, WhatsApp or email?"]$j$::jsonb),

('q_help_details', 'questions', 'help', null, 70, 'Details to solve a problem',
 'When a help request does not say enough to find the problem.', null,
 'So that we can solve this quickly, please tell us:',
 null,
 $j$["What were you trying to do, and on which page?",
     "What happened instead? Please copy any message you saw.",
     "Are you using a phone or a computer, and which browser (for example Chrome or Safari)?",
     "When did it happen (date and approximate time)?",
     "A screenshot, if you can take one."]$j$::jsonb)

) as s(b, k, g, st, so, ti, pu, su, bo, wa, it)
on conflict (builtin) do nothing;

update private.ready_messages r set original = private.ready_shape(r) where r.builtin is not null and r.original is null;

-- ---------------------------------------------------------------------------------------------------------------
-- 8. Rights: Admin calls the public functions; the private helpers are for the database only
-- ---------------------------------------------------------------------------------------------------------------
revoke all on function public.staff_followups(boolean), public.staff_followup_todo(), public.staff_followup_draft(text, uuid, uuid, text),
  public.staff_followup_send(text, uuid, text, uuid, text, text), public.staff_followup_bulk(jsonb, uuid),
  public.staff_followup_log(text, uuid, text, text, uuid, text), public.staff_followup_mark(text, uuid, text, text, int),
  public.staff_ready(), public.staff_ready_save(jsonb), public.staff_ready_action(uuid, text) from public, anon;
grant execute on function public.staff_followups(boolean), public.staff_followup_todo(), public.staff_followup_draft(text, uuid, uuid, text),
  public.staff_followup_send(text, uuid, text, uuid, text, text), public.staff_followup_bulk(jsonb, uuid),
  public.staff_followup_log(text, uuid, text, text, uuid, text), public.staff_followup_mark(text, uuid, text, text, int),
  public.staff_ready(), public.staff_ready_save(jsonb), public.staff_ready_action(uuid, text) to authenticated, service_role;
revoke all on function private.followup_label(text), private.followup_can(text), private.and_list(text[]), private.ready_keys(),
  private.fill_text(text, jsonb), private.plan_fee_text(public.membership_plans), private.terms_text(), private.lead_interest(text[]),
  private.chapter_missing(public.chapters, int), private.gap_lines(jsonb, int), private.followup_list(boolean), private.followup_vars(text, uuid),
  private.followup_history(text, uuid), private.followup_queue(uuid, text, jsonb, text), private.ready_shape(private.ready_messages),
  private.followup_pick(text, uuid, text)
  from public, anon, authenticated;
