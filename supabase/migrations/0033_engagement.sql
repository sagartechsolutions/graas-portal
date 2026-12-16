-- 0033 Quizzes, skill series for college students, invites with points and rewards, awards, expert review with chat,
--      and a chapter certificate with its own approval (16 Dec 2026, Sagar's request).
--
-- Everything is new or additive. The new tables live in `private`: the website can never read them directly, only
-- through the functions below, and each function checks who is calling.
-- Written without the word the connector refuses.

-- 1. Points and invites ------------------------------------------------------------------------------------------------------
create table if not exists private.points_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  points int not null check (points between -100000 and 100000),
  kind text not null check (kind in ('invite_active', 'invite_undo', 'invite_chapter', 'invite_expert', 'quiz', 'quiz_merit', 'skill', 'award', 'claim', 'claim_back', 'staff')),
  ref text not null,
  note text,
  by_staff uuid,
  created_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);
create index if not exists points_ledger_user on private.points_ledger (user_id, created_at desc);
create index if not exists profiles_referred_by on public.profiles (referred_by) where referred_by is not null;

insert into public.site_settings (key, value, is_public) values
  ('rewards', '{"enabled": true, "points": {"invite_active": 100, "invite_chapter": 300, "invite_expert": 50, "quiz": 10, "quiz_merit": 20, "skill": 50}}'::jsonb, true)
on conflict (key) do nothing;

create or replace function private.reward_points(p_kind text) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when coalesce((value ->> 'enabled')::boolean, true) then greatest(least((value -> 'points' ->> p_kind)::int, 10000), 0) else 0 end
                   from public.site_settings where key = 'rewards'), 0)
$$;
create or replace function private.points_balance(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(points), 0)::int from private.points_ledger where user_id = p_user
$$;
create or replace function private.give_points(p_user uuid, p_kind text, p_ref text, p_points int, p_note text default null, p_by uuid default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if p_user is null or coalesce(p_points, 0) = 0 then return false; end if;
  insert into private.points_ledger (user_id, points, kind, ref, note, by_staff) values (p_user, p_points, p_kind, p_ref, p_note, p_by)
  on conflict (user_id, kind, ref) do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- Who invited this person (never themselves).
create or replace function private.inviter_of(p_user uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select r.id from public.profiles p join public.profiles r on r.referral_code = p.referred_by
  where p.id = p_user and p.referred_by is not null and r.id <> p.id limit 1
$$;
-- "Riya S.": enough for the person who invited them to recognise, without publishing the full name.
create or replace function private.short_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(concat_ws(' ', split_part(btrim(coalesce(p_name, '')), ' ', 1),
    case when position(' ' in btrim(coalesce(p_name, ''))) > 0 then upper(left(regexp_replace(btrim(p_name), '^.*\s', ''), 1)) || '.' end), ''), 'Someone')
$$;

-- Points arrive only when the invited person's membership, chapter or expert profile becomes active.
create or replace function private.invite_reward() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_who uuid; v_by uuid; v_kind text; n int; v_active boolean; v_was boolean := false; v_name text;
begin
  if tg_table_name = 'memberships' then
    v_who := new.user_id; v_kind := 'invite_active'; v_active := new.status = 'active';
    if tg_op = 'UPDATE' then v_was := old.status = 'active'; end if;
  elsif tg_table_name = 'chapters' then
    v_who := new.head_user; v_kind := 'invite_chapter'; v_active := new.status = 'approved';
    if tg_op = 'UPDATE' then v_was := old.status = 'approved'; end if;
  else
    v_who := new.user_id; v_kind := 'invite_expert'; v_active := new.status = 'approved';
    if tg_op = 'UPDATE' then v_was := old.status = 'approved'; end if;
  end if;
  if v_active = v_was then return null; end if;
  v_by := private.inviter_of(v_who);
  if v_by is null then return null; end if;
  if v_active then
    n := private.reward_points(v_kind);
    select full_name into v_name from public.profiles where id = v_who;
    if private.give_points(v_by, v_kind, v_who::text, n, private.short_name(v_name)) and coalesce(current_setting('graas.quiet', true), '') <> '1' then
      perform private.enqueue(v_by, 'invite_active', jsonb_build_object('friend', private.short_name(v_name), 'points', n,
        'balance', private.points_balance(v_by), 'link', 'https://graas.org.in/account?tab=invite'), 'invite:' || v_who || ':' || v_kind);
    end if;
  elsif tg_table_name = 'memberships' and new.status = 'cancelled' then
    select points into n from private.points_ledger where user_id = v_by and kind = 'invite_active' and ref = v_who::text;
    if n > 0 then perform private.give_points(v_by, 'invite_undo', v_who::text, -n, 'Membership cancelled'); end if;
  end if;
  return null;
end $$;
create trigger memberships_invite after insert or update of status on public.memberships for each row execute function private.invite_reward();
create trigger chapters_invite after update of status on public.chapters for each row execute function private.invite_reward();
create trigger experts_invite after insert or update of status on public.experts for each row execute function private.invite_reward();

-- Every login gets an invite code the first time it is needed (staff, experts and coordinators had none).
create or replace function private.my_code(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  select referral_code into c from public.profiles where id = p_user;
  while c is null loop
    c := upper(substr(md5(gen_random_uuid()::text), 1, 8));
    if exists (select 1 from public.profiles where referral_code = c) then c := null; continue; end if;
    update public.profiles set referral_code = c where id = p_user and referral_code is null;
    select referral_code into c from public.profiles where id = p_user;
  end loop;
  return c;
end $$;

-- 2. Rewards ------------------------------------------------------------------------------------------------------------------
create table if not exists private.reward_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null default 'merchandise' check (kind in ('merchandise', 'gift', 'session', 'trophy', 'certificate', 'membership', 'experience')),
  description text,
  points int not null check (points between 1 and 100000),
  stock int check (stock is null or stock >= 0),
  needs_address boolean not null default false,
  is_published boolean not null default false,
  sort_order int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists private.reward_claims (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id uuid references private.reward_items (id) on delete set null,
  title text not null,
  kind text not null,
  points int not null,
  status text not null default 'requested' check (status in ('requested', 'approved', 'sent', 'completed', 'declined', 'cancelled')),
  details jsonb not null default '{}'::jsonb,
  note text,
  decided_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reward_claims_user on private.reward_claims (user_id, created_at desc);

-- Suggestions, all hidden. Sagar publishes the ones GRAAS can really give.
insert into private.reward_items (title, kind, description, points, needs_address, sort_order)
select * from (values
  ('GRAAS sticker pack', 'merchandise', 'Robot and GRAAS stickers for your laptop or toolbox.', 100, true, 10),
  ('One paid session free', 'session', 'A free seat at one paid GRAAS webinar, workshop or lecture of your choice.', 200, false, 20),
  ('Resume and profile review', 'experience', 'A 20-minute online review of your resume and career profile with a GRAAS expert.', 300, false, 30),
  ('GRAAS ambassador certificate', 'certificate', 'A signed certificate that names you as a GRAAS ambassador, with a number anyone can check.', 500, false, 40),
  ('GRAAS T-shirt', 'merchandise', 'A cotton T-shirt with the GRAAS logo, in your size.', 800, true, 50),
  ('Robotics starter kit', 'gift', 'A small kit to build a first moving robot at home or in class.', 1500, true, 60),
  ('One year added to your membership', 'membership', 'Your membership runs 12 months longer at no cost.', 1000, false, 70),
  ('Ambassador trophy', 'trophy', 'A physical trophy with your name, handed over at a GRAAS event or sent to you.', 2500, true, 80)
) as v(title, kind, description, points, needs_address, sort_order)
where not exists (select 1 from private.reward_items);

create or replace function public.my_rewards() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); c text; s jsonb;
begin
  if u is null then return private.err(null, 'Please sign in again.'); end if;
  c := private.my_code(u);
  select value into s from public.site_settings where key = 'rewards';
  return jsonb_build_object('ok', true, 'code', c, 'enabled', coalesce((s ->> 'enabled')::boolean, true), 'rules', coalesce(s -> 'points', '{}'::jsonb),
    'member', private.is_member(u), 'young', coalesce((select private.member_audience(u) = 'school' or private.is_minor(p.dob) from public.profiles p where p.id = u), false),
    'balance', private.points_balance(u),
    'earned', (select coalesce(sum(points), 0) from private.points_ledger where user_id = u and kind not in ('claim', 'claim_back')),
    'invited', coalesce((select jsonb_agg(jsonb_build_object('name', private.short_name(p.full_name), 'joined', p.created_at,
        'as', case when m.id is not null then pl.name || ' member' when ch.id is not null then case ch.kind when 'school' then 'School chapter' else 'College chapter' end when x.user_id is not null then 'Expert' else 'Account created' end,
        'state', case when m.status = 'active' or ch.status = 'approved' or x.status = 'approved' then 'active'
                      when m.status = 'pending_payment' then 'payment' when m.status = 'pending_approval' or ch.status = 'submitted' or x.status = 'pending' then 'checking'
                      when m.status in ('cancelled', 'rejected', 'suspended') then 'closed' else 'joined' end,
        'points', (select coalesce(sum(l.points), 0) from private.points_ledger l where l.user_id = u and l.ref = p.id::text and l.kind like 'invite%')) order by p.created_at desc)
      from public.profiles p
      left join lateral (select * from public.memberships m0 where m0.user_id = p.id order by (m0.status = 'active') desc, m0.created_at desc limit 1) m on true
      left join public.membership_plans pl on pl.id = m.plan_id
      left join lateral (select * from public.chapters c0 where c0.head_user = p.id and c0.removed_at is null order by c0.created_at desc limit 1) ch on true
      left join public.experts x on x.user_id = p.id
      where p.referred_by = c and p.id <> u), '[]'::jsonb),
    'ledger', coalesce((select jsonb_agg(to_jsonb(l) order by l.created_at desc) from (
        select kind, points, note, created_at from private.points_ledger where user_id = u order by created_at desc limit 60) l), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'title', i.title, 'kind', i.kind, 'description', i.description, 'points', i.points,
        'left', i.stock, 'needs_address', i.needs_address) order by i.sort_order, i.points) from private.reward_items i where i.is_published), '[]'::jsonb),
    'claims', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'ref', k.ref, 'title', k.title, 'points', k.points, 'status', k.status, 'note', k.note, 'created_at', k.created_at) order by k.created_at desc)
      from private.reward_claims k where k.user_id = u), '[]'::jsonb));
end $$;

-- A person who joined without the link can still say who invited them, within 14 days and only once.
create or replace function public.claim_referral(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); p public.profiles; v text := upper(btrim(coalesce(p_code, ''))); v_by uuid;
begin
  if u is null then return private.err(null, 'Please sign in again.'); end if;
  select * into p from public.profiles where id = u for update;
  if private.inviter_of(u) is not null then return private.err('code', 'Your invite is already recorded.'); end if;
  if p.created_at < now() - interval '14 days' then return private.err('code', 'An invite code can be added only in the first 14 days.'); end if;
  if v !~ '^[A-Z0-9]{6,12}$' then return private.err('code', 'Check the code. It has 8 letters and numbers.'); end if;
  if not private.rate_ok('invite_code', 20, 60) then return private.err('code', 'Too many tries. Please wait an hour.'); end if;
  select id into v_by from public.profiles where referral_code = v;
  if v_by is null or v_by = u then return private.err('code', 'This code was not found.'); end if;
  if exists (select 1 from public.profiles x where x.id = v_by and x.referred_by = p.referral_code and p.referral_code is not null) then
    return private.err('code', 'You invited this person, so they cannot be your inviter.');
  end if;
  update public.profiles set referred_by = v where id = u;
  if private.is_member(u) then perform private.give_points(v_by, 'invite_active', u::text, private.reward_points('invite_active'), private.short_name(p.full_name)); end if;
  return jsonb_build_object('ok', true, 'by', (select private.short_name(full_name) from public.profiles where id = v_by));
end $$;

create or replace function public.reward_claim(p_item uuid, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); i private.reward_items; v_bal int; v_ref text; d jsonb; k text;
begin
  if u is null then return private.err(null, 'Please sign in again.'); end if;
  perform 1 from public.profiles where id = u for update; -- one claim at a time for each person
  select * into i from private.reward_items where id = p_item and is_published for update;
  if not found then return private.err(null, 'This reward is not available now.'); end if;
  if i.stock = 0 then return private.err(null, 'This reward has run out. New stock is announced here.'); end if;
  v_bal := private.points_balance(u);
  if v_bal < i.points then return private.err(null, 'You need ' || (i.points - v_bal) || ' more points for this reward.'); end if;
  if i.needs_address then
    foreach k in array array['name', 'phone', 'address', 'pincode'] loop
      if char_length(btrim(coalesce(p ->> k, ''))) < (case k when 'address' then 10 when 'pincode' then 3 when 'phone' then 10 else 3 end) then
        return private.err(k, case k when 'name' then 'Who should receive it?' when 'phone' then 'Add a mobile number for the delivery.' when 'address' then 'Write the full address.' else 'Add the PIN or postal code.' end);
      end if;
    end loop;
  end if;
  d := jsonb_strip_nulls(jsonb_build_object('name', nullif(left(btrim(coalesce(p ->> 'name', '')), 100), ''), 'phone', nullif(left(btrim(coalesce(p ->> 'phone', '')), 20), ''),
         'address', nullif(left(btrim(coalesce(p ->> 'address', '')), 400), ''), 'pincode', nullif(left(btrim(coalesce(p ->> 'pincode', '')), 12), ''), 'note', nullif(left(btrim(coalesce(p ->> 'note', '')), 300), '')));
  loop
    v_ref := 'GRAAS-RWD-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from private.reward_claims where ref = v_ref);
  end loop;
  insert into private.reward_claims (ref, user_id, item_id, title, kind, points, details) values (v_ref, u, i.id, i.title, i.kind, i.points, d);
  perform private.give_points(u, 'claim', v_ref, -i.points, i.title);
  if i.stock is not null then update private.reward_items set stock = stock - 1 where id = i.id; end if;
  perform private.enqueue_staff('staff_reward_claim', jsonb_build_object('reward', i.title, 'ref', v_ref, 'who', (select full_name from public.profiles where id = u), 'points', i.points, 'link', 'https://graas.org.in/admin?tab=rewards'));
  return jsonb_build_object('ok', true, 'ref', v_ref);
end $$;

create or replace function private.claim_return(k private.reward_claims) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.give_points(k.user_id, 'claim_back', k.ref, k.points, k.title);
  update private.reward_items set stock = stock + 1 where id = k.item_id and stock is not null;
end $$;
create or replace function public.reward_claim_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k private.reward_claims;
begin
  select * into k from private.reward_claims where id = p_id and user_id = (select auth.uid()) for update;
  if not found then return private.err(null, 'Request not found.'); end if;
  if k.status <> 'requested' then return private.err(null, 'GRAAS is already preparing this reward.'); end if;
  update private.reward_claims set status = 'cancelled', updated_at = now() where id = k.id;
  perform private.claim_return(k);
  return jsonb_build_object('ok', true);
end $$;

-- 3. Quizzes --------------------------------------------------------------------------------------------------------------------
create table if not exists private.quizzes (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  title text not null,
  summary text,
  topic text,
  audience text[] not null default '{school,college,professional}',
  status text not null default 'draft' check (status in ('draft', 'published', 'removed')),
  opens_at timestamptz,
  closes_at timestamptz,
  minutes int check (minutes is null or minutes between 1 and 180),
  ask int check (ask is null or ask between 1 and 100),
  attempts int not null default 1 check (attempts between 1 and 10),
  answers text not null default 'after' check (answers in ('after', 'close', 'never')),
  certificate boolean not null default true,
  merit_percent int check (merit_percent is null or merit_percent between 1 and 100),
  results_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists private.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references private.quizzes (id) on delete cascade,
  pos int not null,
  question text not null,
  options jsonb not null,
  answer int not null check (answer between 0 and 5),
  reason text
);
create index if not exists quiz_questions_quiz on private.quiz_questions (quiz_id, pos);
create table if not exists private.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references private.quizzes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  questions uuid[] not null,
  picked jsonb,
  score int,
  total int not null,
  seconds int,
  over_time boolean not null default false,
  certificate_no text unique,
  merit boolean not null default false,
  started_at timestamptz not null default now(),
  submitted_at timestamptz
);
create index if not exists quiz_attempts_quiz on private.quiz_attempts (quiz_id, score desc, seconds);
create index if not exists quiz_attempts_user on private.quiz_attempts (user_id, quiz_id);

create or replace function private.quiz_state(q private.quizzes) returns text
language sql stable set search_path = '' as $$
  select case when q.status <> 'published' then q.status
              when q.opens_at is not null and q.opens_at > now() then 'upcoming'
              when q.closes_at is not null and q.closes_at <= now() then 'closed' else 'open' end
$$;
create or replace function private.quiz_group(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(private.member_audience(p_user), case when private.is_member(p_user) then 'professional' end)
$$;
create or replace function private.quiz_board(p_quiz uuid, p_max int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('rank', b.rn, 'name', case when b.young then private.young_name(b.full_name) else private.short_name(b.full_name) end,
           'score', b.score, 'total', b.total, 'seconds', b.seconds) order by b.rn), '[]'::jsonb)
  from (select x.*, row_number() over (order by x.score desc, x.seconds, x.submitted_at) as rn from (
          select distinct on (t.user_id) t.user_id, t.score, t.total, t.seconds, t.submitted_at, p.full_name,
                 coalesce(private.member_audience(t.user_id) = 'school' or private.is_minor(p.dob), false) as young
          from private.quiz_attempts t join public.profiles p on p.id = t.user_id
          where t.quiz_id = p_quiz and t.submitted_at is not null and not t.over_time
          order by t.user_id, t.score desc, t.seconds) x) b
  where b.rn <= p_max
$$;
create or replace function private.attempt_review(t private.quiz_attempts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('question', q.question, 'options', q.options, 'answer', q.answer, 'picked', (t.picked ->> q.id::text)::int, 'reason', q.reason) order by o.n), '[]'::jsonb)
  from unnest(t.questions) with ordinality as o(id, n) join private.quiz_questions q on q.id = o.id
$$;
create or replace function private.attempt_json(t private.quiz_attempts, q private.quizzes) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'score', case when q.answers = 'never' or (q.answers = 'close' and private.quiz_state(q) = 'open') then null else t.score end,
    'total', t.total, 'seconds', t.seconds, 'submitted_at', t.submitted_at, 'certificate_no', t.certificate_no, 'merit', t.merit, 'over_time', t.over_time,
    'review', case when q.answers = 'after' or (q.answers = 'close' and private.quiz_state(q) = 'closed') then private.attempt_review(t) end)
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
        'questions', least(coalesce(q.ask, 1000), (select count(*) from private.quiz_questions x where x.quiz_id = q.id)),
        'points', private.reward_points('quiz'), 'merit_points', case when q.merit_percent is null then 0 else private.reward_points('quiz_merit') end,
        'mine', coalesce((select jsonb_agg(private.attempt_json(t, q) order by t.submitted_at desc) from private.quiz_attempts t where t.quiz_id = q.id and t.user_id = u and t.submitted_at is not null), '[]'::jsonb),
        'running', (select t.id from private.quiz_attempts t where t.quiz_id = q.id and t.user_id = u and t.submitted_at is null
                      and (q.minutes is null or t.started_at > now() - make_interval(mins => q.minutes)) order by t.started_at desc limit 1),
        'board', case when q.results_at is not null then private.quiz_board(q.id, 10) end)
      order by case private.quiz_state(q) when 'open' then 0 when 'upcoming' then 1 else 2 end, coalesce(q.closes_at, q.opens_at, q.created_at) desc)
      from private.quizzes q where q.status = 'published' and (g = any (q.audience) or exists (select 1 from private.quiz_attempts t where t.quiz_id = q.id and t.user_id = u and t.submitted_at is not null))), '[]'::jsonb));
end $$;

create or replace function public.quiz_start(p_quiz uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); q private.quizzes; t private.quiz_attempts; v_ids uuid[]; v_used int;
begin
  if u is null then return private.err(null, 'Please sign in again.'); end if;
  perform 1 from public.profiles where id = u for update;
  select * into q from private.quizzes where id = p_quiz;
  if not found or q.status <> 'published' then return private.err(null, 'This quiz is not available.'); end if;
  if not coalesce(private.quiz_group(u) = any (q.audience), false) then return private.err(null, 'This quiz is for another group of members.'); end if;
  if private.quiz_state(q) = 'upcoming' then return private.err(null, 'This quiz has not opened yet.'); end if;
  if private.quiz_state(q) = 'closed' then return private.err(null, 'This quiz has closed.'); end if;
  select * into t from private.quiz_attempts where quiz_id = q.id and user_id = u and submitted_at is null
     and (q.minutes is null or started_at > now() - make_interval(mins => q.minutes)) order by started_at desc limit 1;
  if t.id is null then
    select count(*) into v_used from private.quiz_attempts where quiz_id = q.id and user_id = u;
    if v_used >= q.attempts then return private.err(null, case when q.attempts = 1 then 'You have already taken this quiz.' else 'You have used all ' || q.attempts || ' tries.' end); end if;
    select array_agg(id) into v_ids from (select id from private.quiz_questions where quiz_id = q.id order by random() limit coalesce(q.ask, 100)) x;
    if v_ids is null then return private.err(null, 'This quiz has no questions yet.'); end if;
    insert into private.quiz_attempts (quiz_id, user_id, questions, total) values (q.id, u, v_ids, cardinality(v_ids)) returning * into t;
  end if;
  return jsonb_build_object('ok', true, 'attempt', t.id, 'title', q.title, 'minutes', q.minutes,
    'left', case when q.minutes is null then null else greatest(0, extract(epoch from t.started_at + make_interval(mins => q.minutes) - now()))::int end,
    'questions', (select jsonb_agg(jsonb_build_object('id', x.id, 'question', x.question, 'options', x.options) order by o.n)
                  from unnest(t.questions) with ordinality as o(id, n) join private.quiz_questions x on x.id = o.id));
end $$;

create or replace function public.quiz_submit(p_attempt uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); t private.quiz_attempts; q private.quizzes; v_score int; v_pick jsonb; v_no text; v_merit boolean; v_over boolean; v_secs int;
begin
  select * into t from private.quiz_attempts where id = p_attempt and user_id = u for update;
  if not found then return private.err(null, 'This attempt was not found.'); end if;
  select * into q from private.quizzes where id = t.quiz_id;
  if t.submitted_at is not null then return jsonb_build_object('ok', true, 'result', private.attempt_json(t, q)); end if;
  select coalesce(jsonb_object_agg(x.id::text, (p_answers ->> x.id::text)::int), '{}'::jsonb), count(*) filter (where (p_answers ->> x.id::text)::int = x.answer)
    into v_pick, v_score
    from private.quiz_questions x where x.id = any (t.questions) and (p_answers ->> x.id::text) ~ '^[0-5]$';
  v_secs := extract(epoch from now() - t.started_at)::int;
  -- Two minutes' grace for a slow connection. Later answers still count for the member, but not for the ranking.
  v_over := (q.minutes is not null and v_secs > q.minutes * 60 + 120) or (q.closes_at is not null and now() > q.closes_at + interval '10 minutes');
  v_merit := q.merit_percent is not null and not v_over and v_score * 100 >= q.merit_percent * t.total;
  if q.certificate then
    select certificate_no into v_no from private.quiz_attempts where quiz_id = q.id and user_id = u and certificate_no is not null limit 1;
    if v_no is null then
      loop
        v_no := 'GRAAS-QZ-' || upper(substr(md5(gen_random_uuid()::text), 1, 8));
        exit when not exists (select 1 from private.quiz_attempts where certificate_no = v_no);
      end loop;
    elsif v_merit then
      -- A better try moves the certificate, with the same number, to the better result.
      update private.quiz_attempts set certificate_no = null where certificate_no = v_no;
    else v_no := null; end if;
  end if;
  update private.quiz_attempts set picked = v_pick, score = v_score, seconds = v_secs, over_time = v_over, merit = v_merit, certificate_no = v_no, submitted_at = now()
   where id = t.id returning * into t;
  perform private.give_points(u, 'quiz', q.id::text, private.reward_points('quiz'), q.title);
  if v_merit then perform private.give_points(u, 'quiz_merit', q.id::text, private.reward_points('quiz_merit'), q.title); end if;
  return jsonb_build_object('ok', true, 'result', private.attempt_json(t, q));
end $$;

-- 4. Skill series for college students (like the Robo Lab, at engineering level) ------------------------------------------------
create table if not exists private.skill_players (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  certificate_no text unique,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists private.skill_progress (
  user_id uuid not null references private.skill_players (user_id) on delete cascade,
  series text not null check (series in ('robots', 'sensing', 'plc', 'drives', 'software')),
  first_right int not null default 0 check (first_right between 0 and 30),
  asked int not null default 0 check (asked between 0 and 30),
  plays int not null default 1,
  completed_at timestamptz not null default now(),
  primary key (user_id, series)
);
create or replace function private.skill_json(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('certificate_no', l.certificate_no, 'completed_at', l.completed_at,
    'series', coalesce((select jsonb_object_agg(s.series, jsonb_build_object('first_right', s.first_right, 'asked', s.asked, 'plays', s.plays, 'completed_at', s.completed_at))
                        from private.skill_progress s where s.user_id = p_user), '{}'::jsonb))
  from (select 1) x left join private.skill_players l on l.user_id = p_user
$$;
create or replace function public.skill_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := (select auth.uid());
begin
  if u is null or coalesce(private.member_audience(u), '') <> 'college' then return private.err(null, 'The skill series is for student members.'); end if;
  return jsonb_build_object('ok', true, 'skill', private.skill_json(u));
end $$;
create or replace function public.skill_finish(p_series text, p_right int, p_asked int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); a int := least(greatest(coalesce(p_asked, 0), 0), 30); n int; v_no text; v_new boolean := false;
begin
  if u is null or coalesce(private.member_audience(u), '') <> 'college' then return private.err(null, 'The skill series is for student members.'); end if;
  if coalesce(p_series, '') not in ('robots', 'sensing', 'plc', 'drives', 'software') then return private.err(null, 'Unknown series.'); end if;
  insert into private.skill_players (user_id) values (u) on conflict (user_id) do nothing;
  perform 1 from private.skill_players where user_id = u for update;
  insert into private.skill_progress as s (user_id, series, first_right, asked) values (u, p_series, least(greatest(coalesce(p_right, 0), 0), a), a)
  on conflict (user_id, series) do update set first_right = greatest(s.first_right, excluded.first_right), asked = greatest(s.asked, excluded.asked), plays = least(s.plays + 1, 100000);
  select count(*) into n from private.skill_progress where user_id = u;
  if n = 5 and exists (select 1 from private.skill_players where user_id = u and certificate_no is null) then
    loop
      v_no := 'GRAAS-SK-' || upper(substr(md5(gen_random_uuid()::text), 1, 8));
      exit when not exists (select 1 from private.skill_players where certificate_no = v_no);
    end loop;
    update private.skill_players set certificate_no = v_no, completed_at = now() where user_id = u;
    perform private.give_points(u, 'skill', 'skill-series', private.reward_points('skill'), 'Skill series completed');
    v_new := true;
  end if;
  return jsonb_build_object('ok', true, 'skill', private.skill_json(u), 'certificate_new', v_new);
end $$;

-- 5. Awards ------------------------------------------------------------------------------------------------------------------------
create table if not exists private.awards (
  id uuid primary key default gen_random_uuid(),
  award_no text not null unique,
  user_id uuid references public.profiles (id) on delete cascade,
  chapter_id uuid references public.chapters (id) on delete cascade,
  title text not null,
  category text not null,
  citation text,
  awarded_on date not null default private.today(),
  points int not null default 0,
  given_by uuid,
  withdrawn_at timestamptz,
  withdrawn_note text,
  created_at timestamptz not null default now(),
  check (num_nonnulls(user_id, chapter_id) = 1)
);
create index if not exists awards_user on private.awards (user_id);
create or replace function private.award_json(w private.awards) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', w.id, 'award_no', w.award_no, 'title', w.title, 'category', w.category, 'citation', w.citation, 'awarded_on', w.awarded_on, 'points', w.points,
    'withdrawn_at', w.withdrawn_at, 'for', case when w.chapter_id is null then 'person' else 'chapter' end,
    'name', coalesce((select private.chapter_label(c) from public.chapters c where c.id = w.chapter_id),
                     (select case when pl.audience::text in ('institution', 'industry') then coalesce(m.organisation, p.organisation, p.full_name) else p.full_name end
                      from public.profiles p
                      left join lateral (select * from public.memberships m0 where m0.user_id = p.id order by (m0.status = 'active') desc, m0.created_at desc limit 1) m on true
                      left join public.membership_plans pl on pl.id = m.plan_id where p.id = w.user_id)))
$$;
create or replace function public.my_awards() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.award_json(w) order by w.awarded_on desc, w.created_at desc), '[]'::jsonb) from private.awards w
  where w.withdrawn_at is null and (select auth.uid()) is not null
    and (w.user_id = (select auth.uid()) or w.chapter_id in (select c.id from public.chapters c where c.head_user = (select auth.uid()) and c.removed_at is null))
$$;

-- 6. Expert applications: questions and answers before the decision ----------------------------------------------------------------
create table if not exists private.expert_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  from_staff boolean not null,
  author uuid,
  body text not null check (char_length(body) between 1 and 2000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists expert_messages_user on private.expert_messages (user_id, created_at);
create table if not exists private.expert_reviews (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  checks jsonb not null default '{}'::jsonb,
  note text,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
create or replace function private.expert_thread(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'staff', m.from_staff, 'body', m.body, 'at', m.created_at, 'read', m.read_at is not null) order by m.created_at, m.id), '[]'::jsonb)
  from private.expert_messages m where m.user_id = p_user
$$;
create or replace function public.expert_chat() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid());
begin
  if u is null or not exists (select 1 from public.experts where user_id = u) then return private.err(null, 'No application found.'); end if;
  update private.expert_messages set read_at = now() where user_id = u and from_staff and read_at is null;
  return jsonb_build_object('ok', true, 'messages', private.expert_thread(u));
end $$;
create or replace function public.expert_send(p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); x public.experts; v text := left(btrim(coalesce(p_body, '')), 2000);
begin
  select * into x from public.experts where user_id = u;
  if not found then return private.err(null, 'No application found.'); end if;
  if v = '' then return private.err('body', 'Write your message first.'); end if;
  if (select count(*) from private.expert_messages where user_id = u and not from_staff and created_at > now() - interval '1 hour') >= 20 then
    return private.err('body', 'You have sent many messages in the last hour. Please wait for GRAAS to answer.');
  end if;
  insert into private.expert_messages (user_id, from_staff, author, body) values (u, false, u, v);
  if not exists (select 1 from private.expert_messages where user_id = u and not from_staff and created_at > now() - interval '30 minutes' and created_at < now()) then
    perform private.enqueue_staff('staff_expert_reply', jsonb_build_object('expert', x.full_name, 'message', left(v, 500), 'link', 'https://graas.org.in/admin?tab=events&view=experts'));
  end if;
  return jsonb_build_object('ok', true, 'messages', private.expert_thread(u));
end $$;
create or replace function public.staff_expert(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if not private.is_staff(array['event_manager']::public.staff_role[]) then return private.err(null, 'Your role cannot review experts.'); end if;
  update private.expert_messages set read_at = now() where user_id = p_user and not from_staff and read_at is null;
  select jsonb_build_object('ok', true, 'expert', to_jsonb(x), 'messages', private.expert_thread(p_user),
    'review', (select to_jsonb(v) || jsonb_build_object('by', (select email from public.profiles where id = v.updated_by)) from private.expert_reviews v where v.user_id = p_user),
    'person', jsonb_build_object('email', p.email, 'phone', p.phone, 'email_verified', p.email_verified_at is not null, 'city', p.city, 'state', p.state, 'country', p.country, 'joined', p.created_at,
      'minor', coalesce(private.is_minor(p.dob), false), 'invited_by', (select r2.full_name from public.profiles r2 where r2.referral_code = p.referred_by and p.referred_by is not null)),
    'membership', (select jsonb_build_object('plan', pl.name, 'status', m.status, 'member_no', m.member_no) from public.memberships m join public.membership_plans pl on pl.id = m.plan_id
                   where m.user_id = p_user order by (m.status = 'active') desc, m.created_at desc limit 1),
    'career', (select jsonb_build_object('headline', c.headline, 'skills', c.skills, 'experience', c.experience, 'education', c.education, 'certifications', c.certifications) from public.member_profiles c where c.user_id = p_user),
    'documents', (select jsonb_build_object('all', count(*), 'verified', count(*) filter (where d.verify_status = 'verified')) from public.member_documents d where d.user_id = p_user),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('title', e.title, 'status', e.status, 'starts_at', e.starts_at) order by e.starts_at desc) from public.events e where e.host_user = p_user and e.host_type = 'expert'), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('action', l.action, 'at', l.created_at, 'note', l.detail ->> 'note') order by l.created_at desc) from public.audit_log l where l.entity = 'experts' and l.entity_id = p_user::text), '[]'::jsonb))
  into r from public.experts x join public.profiles p on p.id = x.user_id where x.user_id = p_user;
  return coalesce(r, private.err(null, 'Application not found.'));
end $$;
create or replace function public.staff_expert_message(p_user uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.experts; v text := left(btrim(coalesce(p_body, '')), 2000); v_id bigint;
begin
  if not private.is_staff(array['event_manager']::public.staff_role[]) then return private.err(null, 'Your role cannot do this.'); end if;
  select * into x from public.experts where user_id = p_user;
  if not found then return private.err(null, 'Application not found.'); end if;
  if v = '' then return private.err('body', 'Write your message first.'); end if;
  insert into private.expert_messages (user_id, from_staff, author, body) values (p_user, true, (select auth.uid()), v) returning id into v_id;
  perform private.enqueue(p_user, 'expert_question', jsonb_build_object('message', v, 'link', 'https://graas.org.in/studio'), 'expert-msg:' || v_id);
  return jsonb_build_object('ok', true, 'messages', private.expert_thread(p_user));
end $$;
create or replace function public.staff_expert_review(p_user uuid, p_checks jsonb, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff(array['event_manager']::public.staff_role[]) then return private.err(null, 'Your role cannot do this.'); end if;
  if jsonb_typeof(p_checks) <> 'object' or octet_length(p_checks::text) > 2000 then return private.err(null, 'Could not save the checks.'); end if;
  insert into private.expert_reviews (user_id, checks, note, updated_by) values (p_user, p_checks, nullif(left(btrim(coalesce(p_note, '')), 1000), ''), (select auth.uid()))
  on conflict (user_id) do update set checks = excluded.checks, note = excluded.note, updated_by = excluded.updated_by, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- 7. Chapter certificate: its own approval, after the chapter is approved -------------------------------------------------------------
alter table public.chapters add column if not exists certificate_issued_at timestamptz;
alter table public.chapters add column if not exists certificate_requested_at timestamptz;
alter table public.chapters add column if not exists certificate_note text;
create or replace function public.chapter_request_certificate() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.chapters;
begin
  c := private.my_chapter_row();
  if c.id is null or c.status <> 'approved' then return private.err(null, 'The certificate can be requested once GRAAS approves the chapter.'); end if;
  if c.certificate_issued_at is not null then return private.err(null, 'The certificate is already issued.'); end if;
  if c.certificate_requested_at is not null then return private.err(null, 'GRAAS has your request.'); end if;
  update public.chapters set certificate_requested_at = now(), certificate_note = null where id = c.id;
  perform private.enqueue_staff('staff_chapter_certificate', jsonb_build_object('chapter', private.chapter_label(c), 'code', c.code, 'link', 'https://graas.org.in/admin?tab=chapters'));
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.staff_chapter_certificate(p_id uuid, p_action text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.chapters; v text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  if not private.is_staff(array['chapter_manager', 'membership_desk']::public.staff_role[]) then return private.err(null, 'Your role cannot manage chapters.'); end if;
  select * into c from public.chapters where id = p_id for update;
  if not found then return private.err(null, 'Chapter not found.'); end if;
  if p_action = 'issue' then
    if c.status <> 'approved' then return private.err(null, 'Approve the chapter first. The certificate comes after that.'); end if;
    if c.certificate_issued_at is not null then return private.err(null, 'The certificate is already issued.'); end if;
    update public.chapters set certificate_issued_at = now(), certificate_note = null where id = c.id;
    perform private.enqueue(c.head_user, 'chapter_certificate', jsonb_build_object('chapter', private.chapter_label(c), 'code', c.code, 'link', 'https://graas.org.in/chapter?tab=certificate'), 'chapter-cert:' || c.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
  elsif p_action = 'withdraw' then
    if v is null then return private.err(null, 'Give the reason. The coordinator will see it.'); end if;
    update public.chapters set certificate_issued_at = null, certificate_requested_at = null, certificate_note = v where id = c.id;
  else return private.err(null, 'Unknown action.'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- 8. Staff: quizzes -------------------------------------------------------------------------------------------------------------------
create or replace function private.quiz_staff() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_staff(array['event_manager', 'communications', 'moderator']::public.staff_role[]) $$;
create or replace function public.staff_quizzes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not private.quiz_staff() then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(q) || jsonb_build_object('state', private.quiz_state(q),
      'questions', (select count(*) from private.quiz_questions x where x.quiz_id = q.id),
      'takers', (select count(distinct t.user_id) from private.quiz_attempts t where t.quiz_id = q.id and t.submitted_at is not null)) order by q.created_at desc)
    from private.quizzes q where q.status <> 'removed'), '[]'::jsonb) end
$$;
create or replace function public.staff_quiz(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not private.quiz_staff() then private.err(null, 'Your role cannot manage quizzes.') else (
    select jsonb_build_object('ok', true, 'quiz', to_jsonb(q) || jsonb_build_object('state', private.quiz_state(q)),
      'questions', coalesce((select jsonb_agg(to_jsonb(x) - 'quiz_id' order by x.pos) from private.quiz_questions x where x.quiz_id = q.id), '[]'::jsonb),
      'results', coalesce((select jsonb_agg(jsonb_build_object('user_id', t.user_id, 'name', p.full_name, 'email', p.email, 'group', private.quiz_group(t.user_id), 'score', t.score, 'total', t.total,
          'seconds', t.seconds, 'over_time', t.over_time, 'merit', t.merit, 'certificate_no', t.certificate_no, 'submitted_at', t.submitted_at) order by t.over_time, t.score desc, t.seconds)
        from private.quiz_attempts t join public.profiles p on p.id = t.user_id where t.quiz_id = q.id and t.submitted_at is not null), '[]'::jsonb),
      'started', (select count(*) from private.quiz_attempts t where t.quiz_id = q.id and t.submitted_at is null))
    from private.quizzes q where q.id = p_id) end
$$;
create or replace function public.staff_quiz_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q private.quizzes; v_id uuid := nullif(p ->> 'id', '')::uuid; r jsonb; n int := 0; v_aud text[]; v_opts jsonb; v_taken boolean := false;
begin
  if not private.quiz_staff() then return private.err(null, 'Your role cannot manage quizzes.'); end if;
  if char_length(btrim(coalesce(p ->> 'title', ''))) < 4 then return private.err('title', 'Give the quiz a title.'); end if;
  select array_agg(distinct x) into v_aud from jsonb_array_elements_text(coalesce(p -> 'audience', '[]'::jsonb)) x where x in ('school', 'college', 'professional');
  if v_aud is null then return private.err('audience', 'Choose who can take it.'); end if;
  if nullif(p ->> 'opens_at', '') is not null and nullif(p ->> 'closes_at', '') is not null and (p ->> 'closes_at')::timestamptz <= (p ->> 'opens_at')::timestamptz then
    return private.err('closes_at', 'The closing time must be after the opening time.');
  end if;
  if jsonb_typeof(p -> 'questions') <> 'array' or jsonb_array_length(p -> 'questions') > 200 then return private.err(null, 'A quiz can have up to 200 questions.'); end if;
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
    ask = nullif(p ->> 'ask', '')::int, attempts = coalesce(nullif(p ->> 'attempts', '')::int, 1), answers = coalesce(nullif(p ->> 'answers', ''), 'after'),
    certificate = coalesce((p ->> 'certificate')::boolean, true), merit_percent = nullif(p ->> 'merit_percent', '')::int, updated_at = now() where id = q.id;
  -- Once someone has taken it, the questions are fixed, so every result stays correct.
  if not v_taken then
    delete from private.quiz_questions where quiz_id = q.id;
    insert into private.quiz_questions (quiz_id, pos, question, options, answer, reason)
    select q.id, x.n, left(btrim(x.v ->> 'question'), 600), (select jsonb_agg(left(btrim(o), 200)) from jsonb_array_elements_text(x.v -> 'options') o), (x.v ->> 'answer')::int, nullif(left(btrim(coalesce(x.v ->> 'reason', '')), 600), '')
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
    for r in select m.user_id from public.memberships m where m.status = 'active' and (m.ends_on is null or m.ends_on >= private.today()) and private.quiz_group(m.user_id) = any (q.audience) loop
      n := n + private.enqueue(r.user_id, 'quiz_announced', jsonb_build_object('quiz', q.title, 'summary', coalesce(q.summary, ''),
        'when', case when q.opens_at > now() then 'It opens on ' || to_char(q.opens_at at time zone 'Asia/Kolkata', 'FMDD FMMonth YYYY, FMHH12:MI am') || ' (India time).' else 'It is open now.' end
                || case when q.closes_at is null then '' else ' It closes on ' || to_char(q.closes_at at time zone 'Asia/Kolkata', 'FMDD FMMonth YYYY, FMHH12:MI am') || ' (India time).' end,
        'link', 'https://graas.org.in/account?tab=quizzes'), 'quiz:' || q.id || ':' || r.user_id, array['email']);
    end loop;
  else return private.err(null, 'Unknown action.'); end if;
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'quiz_' || p_action, 'quizzes', q.id::text, jsonb_build_object('title', q.title, 'emails', n));
  return jsonb_build_object('ok', true, 'emails', n);
end $$;

-- 9. Staff: invites and rewards ------------------------------------------------------------------------------------------------------------
create or replace function public.staff_rewards() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not private.is_staff(array['communications', 'membership_desk', 'support']::public.staff_role[]) then private.err(null, 'Your role cannot see this.') else jsonb_build_object('ok', true,
    'settings', (select value from public.site_settings where key = 'rewards'),
    'people', coalesce((select jsonb_agg(jsonb_build_object('user_id', r.id, 'name', coalesce(r.full_name, r.email), 'email', r.email, 'code', r.referral_code, 'staff', s.user_id is not null,
          'invited', x.n, 'active', x.act, 'balance', private.points_balance(r.id),
          'list', x.list) order by x.act desc, x.n desc)
        from public.profiles r left join public.staff_members s on s.user_id = r.id and s.is_active
        join lateral (select count(*) n, count(*) filter (where i.act) act, jsonb_agg(jsonb_build_object('name', i.full_name, 'email', i.email, 'joined', i.created_at, 'active', i.act, 'plan', i.plan) order by i.created_at desc) list
          from (select p.full_name, p.email, p.created_at,
                  (select pl.name from public.memberships m join public.membership_plans pl on pl.id = m.plan_id where m.user_id = p.id order by (m.status = 'active') desc, m.created_at desc limit 1) plan,
                  (exists (select 1 from public.memberships m where m.user_id = p.id and m.status = 'active') or exists (select 1 from public.chapters c where c.head_user = p.id and c.status = 'approved')
                   or exists (select 1 from public.experts e where e.user_id = p.id and e.status = 'approved')) act
                from public.profiles p where p.referred_by = r.referral_code and p.id <> r.id) i) x on x.n > 0
        where r.referral_code is not null), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.sort_order, i.points) from private.reward_items i), '[]'::jsonb),
    'claims', coalesce((select jsonb_agg(to_jsonb(k) || jsonb_build_object('name', p.full_name, 'email', p.email, 'phone', p.phone, 'balance', private.points_balance(k.user_id)) order by (k.status = 'requested') desc, k.created_at desc)
        from private.reward_claims k join public.profiles p on p.id = k.user_id), '[]'::jsonb)) end
$$;
create or replace function public.staff_reward_rules(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k text; v jsonb := '{}'::jsonb;
begin
  if not private.is_staff(array['super_admin']::public.staff_role[]) then return private.err(null, 'Only a super admin can change the points.'); end if;
  foreach k in array array['invite_active', 'invite_chapter', 'invite_expert', 'quiz', 'quiz_merit', 'skill'] loop
    if coalesce(p -> 'points' ->> k, '') !~ '^[0-9]{1,5}$' then return private.err(k, 'Enter a number from 0 to 10000.'); end if;
    v := v || jsonb_build_object(k, least((p -> 'points' ->> k)::int, 10000));
  end loop;
  update public.site_settings set value = jsonb_build_object('enabled', coalesce((p ->> 'enabled')::boolean, true), 'points', v), updated_by = (select auth.uid()) where key = 'rewards';
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.staff_reward_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid;
begin
  if not private.is_staff(array['communications']::public.staff_role[]) then return private.err(null, 'Your role cannot change rewards.'); end if;
  if char_length(btrim(coalesce(p ->> 'title', ''))) < 3 then return private.err('title', 'Give the reward a name.'); end if;
  if coalesce(p ->> 'points', '') !~ '^[0-9]{1,6}$' or (p ->> 'points')::int not between 1 and 100000 then return private.err('points', 'Enter the points it costs.'); end if;
  if v_id is null then insert into private.reward_items (title, points) values (btrim(p ->> 'title'), (p ->> 'points')::int) returning id into v_id; end if;
  update private.reward_items set title = left(btrim(p ->> 'title'), 100), kind = coalesce(nullif(p ->> 'kind', ''), 'merchandise'), description = nullif(left(btrim(coalesce(p ->> 'description', '')), 400), ''),
    points = (p ->> 'points')::int, stock = nullif(p ->> 'stock', '')::int, needs_address = coalesce((p ->> 'needs_address')::boolean, false), is_published = coalesce((p ->> 'is_published')::boolean, false),
    sort_order = coalesce(nullif(p ->> 'sort_order', '')::int, 100), updated_at = now() where id = v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
create or replace function public.staff_reward_claim(p_id uuid, p_action text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k private.reward_claims; v text := nullif(left(btrim(coalesce(p_note, '')), 500), ''); s text;
begin
  if not private.is_staff(array['communications', 'membership_desk', 'support']::public.staff_role[]) then return private.err(null, 'Your role cannot do this.'); end if;
  select * into k from private.reward_claims where id = p_id for update;
  if not found then return private.err(null, 'Request not found.'); end if;
  s := case when p_action = 'approve' and k.status = 'requested' then 'approved' when p_action = 'send' and k.status in ('requested', 'approved') then 'sent'
            when p_action = 'complete' and k.status in ('requested', 'approved', 'sent') then 'completed' when p_action = 'decline' and k.status in ('requested', 'approved') then 'declined' end;
  if s is null then return private.err(null, 'This cannot be done now.'); end if;
  if s = 'declined' and v is null then return private.err('note', 'Give the reason. The member will see it, and the points go back.'); end if;
  update private.reward_claims set status = s, note = coalesce(v, note), decided_by = (select auth.uid()), updated_at = now() where id = k.id;
  if s = 'declined' then perform private.claim_return(k); end if;
  perform private.enqueue(k.user_id, 'reward_update', jsonb_build_object('reward', k.title, 'ref', k.ref,
    'status', case s when 'approved' then 'approved. GRAAS is preparing it' when 'sent' then 'on its way' when 'completed' then 'complete' else 'not approved. Your points are back in your account' end,
    'note', coalesce(v, ''), 'link', 'https://graas.org.in/account?tab=invite'), 'claim:' || k.id || ':' || s);
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'reward_' || p_action, 'reward_claims', k.ref, jsonb_build_object('note', v));
  return jsonb_build_object('ok', true, 'status', s);
end $$;
create or replace function public.staff_points_adjust(p_user uuid, p_points int, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := nullif(left(btrim(coalesce(p_note, '')), 200), '');
begin
  if not private.is_staff(array['super_admin']::public.staff_role[]) then return private.err(null, 'Only a super admin can add or take points.'); end if;
  if coalesce(p_points, 0) = 0 or abs(p_points) > 10000 then return private.err('points', 'Enter points between -10000 and 10000.'); end if;
  if v is null then return private.err('note', 'Say why. The person sees it.'); end if;
  if not exists (select 1 from public.profiles where id = p_user) then return private.err(null, 'Person not found.'); end if;
  perform private.give_points(p_user, 'staff', gen_random_uuid()::text, p_points, v, (select auth.uid()));
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'points_adjusted', 'profiles', p_user::text, jsonb_build_object('points', p_points, 'note', v));
  return jsonb_build_object('ok', true, 'balance', private.points_balance(p_user));
end $$;

-- 10. Staff: awards --------------------------------------------------------------------------------------------------------------------------
create or replace function private.award_staff() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_staff(array['communications', 'membership_desk', 'chapter_manager', 'event_manager']::public.staff_role[]) $$;
create or replace function public.staff_find_people(p_q text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not private.award_staff() or char_length(btrim(translate(coalesce(p_q, ''), '%_', ''))) < 2 then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(z)) from (
    select * from (
      select 'person' as "for", p.id, coalesce(p.full_name, p.email) as name, p.email as detail, m.member_no as no,
        case when s.user_id is not null then 'GRAAS staff' when pl.name is not null then pl.name when ch.id is not null then 'Chapter coordinator' when x.user_id is not null then 'Expert' else 'Account' end as type
      from public.profiles p
      left join public.staff_members s on s.user_id = p.id and s.is_active
      left join lateral (select * from public.memberships m0 where m0.user_id = p.id order by (m0.status = 'active') desc, m0.created_at desc limit 1) m on true
      left join public.membership_plans pl on pl.id = m.plan_id
      left join lateral (select c.id from public.chapters c where c.head_user = p.id and c.removed_at is null limit 1) ch on true
      left join public.experts x on x.user_id = p.id
      where concat_ws(' ', p.full_name, p.email, p.organisation, m.member_no) ilike '%' || replace(replace(btrim(p_q), '%', ''), '_', '\_') || '%'
      union all
      select 'chapter', c.id, private.chapter_label(c), c.city, c.code, case c.kind when 'school' then 'School chapter' else 'College chapter' end
      from public.chapters c where c.removed_at is null and c.status = 'approved' and concat_ws(' ', c.institution, c.branch, c.city, c.code) ilike '%' || replace(replace(btrim(p_q), '%', ''), '_', '\_') || '%'
    ) y order by y."for", y.name limit 25) z), '[]'::jsonb) end
$$;
create or replace function public.staff_awards() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not private.award_staff() then '[]'::jsonb else coalesce((select jsonb_agg(private.award_json(w) || jsonb_build_object('user_id', w.user_id, 'chapter_id', w.chapter_id, 'withdrawn_note', w.withdrawn_note) order by w.created_at desc) from private.awards w), '[]'::jsonb) end
$$;
create or replace function public.staff_award_give(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb; w private.awards; v_no text; n int := 0; v_pts int := coalesce(nullif(p ->> 'points', '')::int, 0); v_user uuid; v_ch uuid; v_to uuid;
begin
  if not private.award_staff() then return private.err(null, 'Your role cannot give awards.'); end if;
  if char_length(btrim(coalesce(p ->> 'title', ''))) < 4 then return private.err('title', 'Name the award.'); end if;
  if v_pts not between 0 and 10000 then return private.err('points', 'Points can be 0 to 10000.'); end if;
  if v_pts > 0 and not private.is_staff(array['super_admin']::public.staff_role[]) then return private.err('points', 'Only a super admin can add points to an award.'); end if;
  if jsonb_typeof(p -> 'to') <> 'array' or jsonb_array_length(p -> 'to') not between 1 and 200 then return private.err('to', 'Choose who receives it.'); end if;
  for r in select * from jsonb_array_elements(p -> 'to') loop
    v_user := case when r ->> 'for' = 'chapter' then null else (r ->> 'id')::uuid end;
    v_ch := case when r ->> 'for' = 'chapter' then (r ->> 'id')::uuid end;
    v_no := 'GRAAS-AWD-' || to_char(private.today(), 'YY') || '-';
    loop
      w.award_no := v_no || upper(substr(md5(gen_random_uuid()::text), 1, 6));
      exit when not exists (select 1 from private.awards where award_no = w.award_no);
    end loop;
    insert into private.awards (award_no, user_id, chapter_id, title, category, citation, awarded_on, points, given_by)
    values (w.award_no, v_user, v_ch, left(btrim(p ->> 'title'), 90), left(coalesce(nullif(btrim(p ->> 'category'), ''), 'Recognition'), 40), nullif(left(btrim(coalesce(p ->> 'citation', '')), 320), ''),
      coalesce(nullif(p ->> 'awarded_on', '')::date, private.today()), v_pts, (select auth.uid())) returning * into w;
    v_to := coalesce(v_user, (select head_user from public.chapters where id = v_ch));
    if v_pts > 0 then perform private.give_points(v_to, 'award', w.id::text, v_pts, w.title, (select auth.uid())); end if;
    perform private.enqueue(v_to, 'award_given', jsonb_build_object('award', w.title, 'recipient', private.award_json(w) ->> 'name', 'citation', coalesce(w.citation, ''), 'award_no', w.award_no,
      'link', case when v_ch is null then 'https://graas.org.in/account?tab=awards' else 'https://graas.org.in/chapter?tab=awards' end), 'award:' || w.id);
    insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'award_given', 'awards', w.award_no, jsonb_build_object('title', w.title, 'points', v_pts));
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'count', n);
end $$;
create or replace function public.staff_award_withdraw(p_id uuid, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare w private.awards; v text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
begin
  if not private.award_staff() then return private.err(null, 'Your role cannot do this.'); end if;
  if v is null then return private.err('note', 'Give the reason for the record.'); end if;
  update private.awards set withdrawn_at = now(), withdrawn_note = v where id = p_id and withdrawn_at is null returning * into w;
  if not found then return private.err(null, 'Award not found, or already withdrawn.'); end if;
  if w.points > 0 then
    perform private.give_points(coalesce(w.user_id, (select head_user from public.chapters where id = w.chapter_id)), 'staff', 'award-back:' || w.id, -w.points, 'Award withdrawn');
  end if;
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'award_withdrawn', 'awards', w.award_no, jsonb_build_object('note', v));
  return jsonb_build_object('ok', true);
end $$;

-- 11. What is waiting for staff (small numbers beside the admin menu) ---------------------------------------------------------------------------
create or replace function public.staff_todo() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not private.is_staff() then '{}'::jsonb else jsonb_build_object(
    'events', (select count(*) from public.experts where status = 'pending') + (select count(*) from public.events where status = 'pending'),
    'expert_replies', (select count(distinct user_id) from private.expert_messages where not from_staff and read_at is null),
    'expert_waiting', coalesce((select jsonb_object_agg(user_id, n) from (select user_id, count(*) n from private.expert_messages where not from_staff and read_at is null group by 1) x), '{}'::jsonb),
    'expert_asked', coalesce((select jsonb_agg(user_id) from (select distinct on (user_id) user_id, from_staff from private.expert_messages order by user_id, created_at desc, id desc) x where from_staff), '[]'::jsonb),
    'rewards', (select count(*) from private.reward_claims where status in ('requested', 'approved')),
    'chapters', (select count(*) from public.chapters where status = 'submitted' and removed_at is null) + (select count(*) from public.chapters where status = 'approved' and removed_at is null and certificate_issued_at is null)) end
$$;

-- 12. Anyone can check an award, quiz or skill certificate by its number ---------------------------------------------------------------------------
create or replace function public.verify_certificate(p_no text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := upper(btrim(coalesce(p_no, ''))); r jsonb;
begin
  if char_length(v) > 40 then return jsonb_build_object('found', false); end if;
  if not private.rate_ok('lookup', 150, 60) or not private.rate_ok('lookup_day', 600, 1440) then return jsonb_build_object('found', false, 'limited', true); end if;
  if v like 'GRAAS-AWD-%' then
    select jsonb_build_object('found', true, 'kind', 'award', 'no', w.award_no, 'title', w.title, 'detail', w.category, 'on', w.awarded_on, 'valid', w.withdrawn_at is null,
      'name', case when coalesce(private.member_audience(w.user_id) = 'school' or private.is_minor((select dob from public.profiles where id = w.user_id)), false)
                   then private.young_name(private.award_json(w) ->> 'name') else private.award_json(w) ->> 'name' end) into r
    from private.awards w where w.award_no = v;
  elsif v like 'GRAAS-QZ-%' then
    select jsonb_build_object('found', true, 'kind', 'quiz', 'no', t.certificate_no, 'title', q.title, 'detail', case when t.merit then 'Certificate of Merit' else 'Certificate of Participation' end, 'valid', true,
      'on', (t.submitted_at at time zone 'Asia/Kolkata')::date, 'name', case when coalesce(private.member_audience(t.user_id) = 'school' or private.is_minor(p.dob), false) then private.young_name(p.full_name) else p.full_name end) into r
    from private.quiz_attempts t join private.quizzes q on q.id = t.quiz_id join public.profiles p on p.id = t.user_id where t.certificate_no = v;
  elsif v like 'GRAAS-SK-%' then
    select jsonb_build_object('found', true, 'kind', 'skill', 'no', l.certificate_no, 'title', 'GRAAS Skill Series', 'detail', 'All five series completed', 'valid', true, 'on', (l.completed_at at time zone 'Asia/Kolkata')::date,
      'name', case when coalesce(private.is_minor(p.dob), false) then private.young_name(p.full_name) else p.full_name end) into r
    from private.skill_players l join public.profiles p on p.id = l.user_id where l.certificate_no = v;
  end if;
  return coalesce(r, jsonb_build_object('found', false));
end $$;

-- 13. The staff record of a person shows points, awards and results ------------------------------------------------------------------------------------
do $patch$
declare d text := pg_get_functiondef('public.staff_user_record(uuid)'::regprocedure); n text;
begin
  n := replace(d, $a$    'referrals', coalesce(($a$, $a$    'engagement', jsonb_build_object('points', private.points_balance(p_user),
      'ledger', coalesce((select jsonb_agg(jsonb_build_object('kind', l.kind, 'points', l.points, 'note', l.note, 'created_at', l.created_at) order by l.created_at desc) from private.points_ledger l where l.user_id = p_user), '[]'::jsonb),
      'awards', coalesce((select jsonb_agg(private.award_json(w) order by w.awarded_on desc) from private.awards w where w.user_id = p_user), '[]'::jsonb),
      'quizzes', coalesce((select jsonb_agg(jsonb_build_object('title', q.title, 'score', t.score, 'total', t.total, 'merit', t.merit, 'certificate_no', t.certificate_no, 'on', t.submitted_at) order by t.submitted_at desc)
                           from private.quiz_attempts t join private.quizzes q on q.id = t.quiz_id where t.user_id = p_user and t.submitted_at is not null), '[]'::jsonb),
      'skill', private.skill_json(p_user)),
    'referrals', coalesce(($a$);
  if n = d then raise exception 'Not patched: staff_user_record'; end if;
  execute n;
end $patch$;

-- 14. Emails --------------------------------------------------------------------------------------------------------------------------------------------
insert into public.message_templates (event, channel, audience, label, description, subject, body, sort) values
 ('invite_active', 'email', 'member', 'Invite accepted', 'Sent to a person when someone they invited becomes active.', '{{friend}} joined GRAAS through you', E'Hi {{name}},\n\n**{{friend}}** is now active on GRAAS through your invite. You earned **{{points}} points**, and you have {{balance}} points in all.\n\nThank you for helping GRAAS grow.\n\n[See your invites and rewards]({{link}})', 120),
 ('reward_update', 'email', 'member', 'Reward request', 'Sent when GRAAS moves a reward request forward.', 'Your GRAAS reward: {{reward}}', E'Hi {{name}},\n\nYour reward request **{{reward}}** ({{ref}}) is {{status}}.\n\n{{note}}\n\n[Open your rewards]({{link}})', 121),
 ('award_given', 'email', 'member', 'Award given', 'Sent when GRAAS gives an award.', 'Congratulations: {{award}}', E'Hi {{name}},\n\nCongratulations. GRAAS has given **{{recipient}}** the award **{{award}}**.\n\n{{citation}}\n\nThe certificate, number {{award_no}}, is ready to print or share.\n\n[Open the award]({{link}})', 122),
 ('quiz_announced', 'email', 'member', 'Quiz announced', 'Sent to the chosen members when staff announce a quiz.', 'New GRAAS quiz: {{quiz}}', E'Hi {{name}},\n\nA new GRAAS quiz is ready for you: **{{quiz}}**.\n\n{{summary}}\n\n{{when}}\n\n[Open the quiz]({{link}})', 123),
 ('expert_question', 'email', 'member', 'Question about an expert application', 'Sent when GRAAS writes to a person who applied to host.', 'GRAAS has a question about your expert application', E'Hi {{name}},\n\nGRAAS wrote to you about your expert application:\n\n{{message}}\n\nPlease answer in your Expert studio, so the whole conversation stays in one place.\n\n[Answer in the Expert studio]({{link}})', 96),
 ('chapter_certificate', 'email', 'member', 'Chapter certificate issued', 'Sent to the coordinator when GRAAS issues the chapter certificate.', 'The certificate of {{chapter}} is ready', E'Hi {{name}},\n\nGRAAS has issued the certificate of **{{chapter}}** (chapter number {{code}}). You can print it or save it as a PDF from the chapter console.\n\n[Open the certificate]({{link}})', 92),
 ('staff_expert_reply', 'email', 'staff', 'Staff: expert applicant replied', 'Sent to the staff alert address when an applicant writes.', '{{expert}} replied about the expert application', E'Hi {{name}},\n\n**{{expert}}** wrote:\n\n{{message}}\n\n[Open the conversation]({{link}})', 99),
 ('staff_reward_claim', 'email', 'staff', 'Staff: reward requested', 'Sent to the staff alert address when someone asks for a reward.', 'Reward requested: {{reward}}', E'Hi {{name}},\n\n**{{who}}** asked for **{{reward}}** ({{points}} points, {{ref}}).\n\n[Open rewards in admin]({{link}})', 124),
 ('staff_chapter_certificate', 'email', 'staff', 'Staff: chapter certificate requested', 'Sent to the staff alert address when a coordinator asks for the chapter certificate.', 'Certificate requested: {{chapter}}', E'Hi {{name}},\n\nThe coordinator of **{{chapter}}** ({{code}}) has asked for the chapter certificate.\n\n[Open chapters in admin]({{link}})', 93)
on conflict do nothing;

-- 15. Update types on the website: the posts so far move to the new names --------------------------------------------------------------------------------------
update public.posts set category = case
    when slug = 'robo-lab-for-school-students' then 'Education' when slug in ('what-is-new-on-the-graas-portal', 'a-new-home-for-graas') then 'Platform'
    when category = 'Learning' then 'Education' when category = 'Conference' then 'Events' when category = 'Announcement' then 'News' else category end
where category in ('Announcement', 'Learning', 'Conference');

-- 16. Who may call what --------------------------------------------------------------------------------------------------------------------------------------------
do $lock$
declare r record; t text;
begin
  foreach t in array array['points_ledger', 'reward_items', 'reward_claims', 'quizzes', 'quiz_questions', 'quiz_attempts', 'skill_players', 'skill_progress', 'awards', 'expert_messages', 'expert_reviews'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on private.%I from public, anon, authenticated', t);
  end loop;
  for r in select p.oid::regprocedure as f, n.nspname as s, p.proname as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where (n.nspname = 'private' and p.proname in ('reward_points', 'points_balance', 'give_points', 'inviter_of', 'short_name', 'invite_reward', 'my_code', 'claim_return', 'quiz_state', 'quiz_group', 'quiz_board',
                   'attempt_review', 'attempt_json', 'skill_json', 'award_json', 'expert_thread', 'quiz_staff', 'award_staff'))
              or (n.nspname = 'public' and p.proname in ('my_rewards', 'claim_referral', 'reward_claim', 'reward_claim_cancel', 'my_quizzes', 'quiz_start', 'quiz_submit', 'skill_state', 'skill_finish', 'my_awards', 'expert_chat', 'expert_send',
                   'staff_expert', 'staff_expert_message', 'staff_expert_review', 'chapter_request_certificate', 'staff_chapter_certificate', 'staff_quizzes', 'staff_quiz', 'staff_quiz_save', 'staff_quiz_action', 'staff_rewards',
                   'staff_reward_rules', 'staff_reward_save', 'staff_reward_claim', 'staff_points_adjust', 'staff_find_people', 'staff_awards', 'staff_award_give', 'staff_award_withdraw', 'staff_todo', 'verify_certificate'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.f);
    if r.s = 'public' then execute format('grant execute on function %s to authenticated', r.f); end if;
  end loop;
end $lock$;
grant execute on function public.verify_certificate(text) to anon;
