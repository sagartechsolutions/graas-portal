-- 0044 A new sign-in email is approved by GRAAS (Sagar, 31 Dec 2026).
--
-- What went wrong on 31 Dec, 7:18 pm: the code was right and the email changed at once, but the form stayed open. The
-- second press found a used code and said "expired"; asking for a new code said "This is already your email".
--   * A used, an old and an expired code now each say what they are.
--   * Pressing twice, or an answer lost on the way, is harmless: the same request comes back.
--   * After approval (private.lock_level > 0) the code only proves that the new mailbox is the person's own. The change
--     itself waits in Admin, Change requests, and is made when GRAAS approves it. Before approval nothing is fixed yet, so
--     a person who has not paid can still correct a wrong email with the code alone.
--   * After approval the new address gets the details of the change and the earlier address gets a notice.
-- The requests have their own table, shown together with the others by private.all_changes().

-- 1. The requests -----------------------------------------------------------------------------------------------------------
create table if not exists private.email_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('GRAAS-CR-' || lpad(nextval('private.change_no_seq')::text, 5, '0')),
  user_id uuid not null references public.profiles (id) on delete cascade,
  before jsonb not null default '{}'::jsonb,
  after jsonb not null default '{}'::jsonb,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'cancelled')),
  note text,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  moving_at timestamptz -- set while an approval is putting the new email in place
);
create unique index if not exists email_requests_one_open on private.email_requests (user_id) where status = 'pending';
create index if not exists email_requests_user on private.email_requests (user_id, created_at desc);
alter table private.email_requests enable row level security;
revoke all on private.email_requests from public, anon, authenticated;

create or replace function private.all_changes() returns setof private.change_requests
language sql stable security definer set search_path = '' as $$
  select id, ref, kind, target, user_id, before, after, reason, proof_path, status, note, decided_by, decided_at, created_at from private.change_requests
  union all
  select id, ref, 'email', user_id, user_id, before, after, reason, null, status, note, decided_by, decided_at, created_at from private.email_requests
$$;

create or replace function private.change_label(p_kind text) returns text language sql immutable set search_path = '' as $$
  select case p_kind when 'details' then 'profile details' when 'photo' then 'photo' when 'letter' then 'principal''s letter'
    when 'chapter' then 'chapter details' when 'expert' then 'expert profile' when 'event' then 'event' when 'email' then 'sign-in email' end
$$;
create or replace function private.change_staff(p_kind text) returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_kind in ('details', 'photo', 'email') then private.is_staff(array['membership_desk']::public.staff_role[])
              when p_kind in ('letter', 'chapter') then private.is_staff(array['chapter_manager', 'membership_desk']::public.staff_role[])
              when p_kind in ('expert', 'event') then private.is_staff(array['event_manager']::public.staff_role[]) else false end
$$;

-- An email that a chapter has on its list for somebody else.
create or replace function private.email_on_list(p_email text, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chapter_members c where lower(c.email) = lower(p_email) and c.user_id is distinct from p_user
                  and c.status not in ('rejected', 'removed', 'failed'))
$$;
-- The same email on the chapter's papers and list.
create or replace function private.email_follow(p_user uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.chapters set head_email = lower(p_email) where head_user = p_user and head_email is distinct from lower(p_email);
  if not private.email_on_list(p_email, p_user) then
    update public.chapter_members set email = lower(p_email) where user_id = p_user and login_id is null and email is distinct from lower(p_email);
  end if;
end $$;

-- 2. Codes say what is wrong with them ------------------------------------------------------------------------------------------
create or replace function public.svc_check_code(p_purpose text, p_target text, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c private.otp_codes; l private.otp_codes; v_code text := regexp_replace(coalesce(p_code, ''), '\D', '', 'g'); v_hash text;
begin
  v_hash := case when length(v_code) = 6 then private.code_hash(p_target, v_code) end;
  select * into c from private.otp_codes where target = p_target and purpose = p_purpose and used_at is null
  order by created_at desc limit 1 for update;
  if not found or c.expires_at < now() then
    select * into l from private.otp_codes where target = p_target and purpose = p_purpose order by created_at desc limit 1;
    return jsonb_build_object('ok', false, 'error', case
      when l.used_at is not null and l.code_hash = v_hash then 'This code has already been used. Ask for a new one if you still need it.'
      when c.id is not null then 'This code has expired. A code works for 10 minutes. Ask for a new one.'
      else 'This code no longer works. Ask for a new one.' end);
  end if;
  if c.attempts >= 5 then
    return jsonb_build_object('ok', false, 'error', 'Too many wrong tries. Ask for a new code.');
  end if;
  if v_hash is null or c.code_hash <> v_hash then
    update private.otp_codes set attempts = attempts + 1 where id = c.id;
    return jsonb_build_object('ok', false, 'error', case
      when c.attempts + 1 >= 5 then 'That code is not right, and it has now stopped working. Ask for a new one.'
      when exists (select 1 from private.otp_codes o where o.target = p_target and o.purpose = p_purpose and o.id <> c.id and o.code_hash = v_hash
                    and o.created_at > now() - interval '1 day') then 'That is an older code. Use the one in the newest message from GRAAS.'
      else 'That code is not right. Check it and try again.' end);
  end if;
  update private.otp_codes set used_at = now() where id = c.id;
  return jsonb_build_object('ok', true, 'user_id', c.user_id);
end $$;

-- 3. Asking for a new email -----------------------------------------------------------------------------------------------------
-- What the server needs to know before it sends a code: does GRAAS decide, and is something waiting already?
create or replace function public.svc_email_state(p_user uuid, p_email text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('approval', private.lock_level(p_user) > 0, 'listed', private.email_on_list(p_email, p_user),
    'waiting', (select jsonb_build_object('ref', r.ref, 'email', r.after ->> 'email') from private.email_requests r where r.user_id = p_user and r.status = 'pending'))
$$;

-- Checks the code and stores the request in one step, so a code is never used up without a request.
create or replace function public.svc_email_request(p_user uuid, p_email text, p_code text, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; r private.email_requests; c jsonb; v_email text := lower(btrim(coalesce(p_email, ''))); v_reason text := left(nullif(btrim(coalesce(p_reason, '')), ''), 600);
begin
  select * into p from public.profiles where id = p_user for update;
  if not found then return private.err(null, 'Please sign in again.'); end if;
  if p.login_id is not null then return private.err(null, 'You sign in with your user ID. Ask your school or GRAAS to change the contact email.'); end if;
  select * into r from private.email_requests where user_id = p_user and status = 'pending';
  if r.id is not null then
    if r.after ->> 'email' = v_email then return jsonb_build_object('ok', true, 'requested', true, 'already', true, 'ref', r.ref, 'email', v_email); end if;
    return private.err(null, 'Your request to change to ' || (r.after ->> 'email') || ' is already with GRAAS. Cancel it first to send a different one.') || jsonb_build_object('waiting', true);
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' or char_length(v_email) > 160 then return private.err('email', 'Enter a valid email address.'); end if;
  if v_email = lower(coalesce(p.email, '')) then return private.err('email', 'This is already your email.'); end if;
  if public.svc_email_taken(v_email, p_user) then return private.err('email', 'Another GRAAS account already uses this email.'); end if;
  if private.email_on_list(v_email, p_user) then return private.err('email', 'A chapter has this email on its student list. Use a different one, or write to GRAAS from Help.'); end if;
  if (select count(*) from private.all_changes() x where x.user_id = p_user and x.created_at > now() - interval '1 day') >= 8 then
    return private.err(null, 'You have sent many requests today. Please try again tomorrow, or write to GRAAS.');
  end if;
  c := public.svc_check_code('change_email', v_email, p_code);
  if not coalesce((c ->> 'ok')::boolean, false) then return c || jsonb_build_object('field', 'code'); end if;
  if (c ->> 'user_id')::uuid is distinct from p_user then return private.err('code', 'This code was not sent for your account. Ask for a new one.'); end if;
  insert into private.email_requests (user_id, before, after, reason)
  values (p_user, jsonb_build_object('email', p.email), jsonb_build_object('email', v_email), v_reason) returning * into r;
  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (p_user, 'email_change_asked', 'profiles', p_user::text, jsonb_build_object('ref', r.ref, 'from', p.email, 'to', v_email, 'reason', v_reason));
  perform private.enqueue_staff('staff_change_new', jsonb_build_object('who', coalesce(p.full_name, 'A user'), 'what', private.change_label('email') || ' to ' || v_email,
    'ref', r.ref, 'reason', coalesce(v_reason, 'No reason given'), 'link', 'https://graas.org.in/admin?tab=corrections'));
  return jsonb_build_object('ok', true, 'requested', true, 'ref', r.ref, 'email', v_email);
end $$;

-- 4. GRAAS decides ----------------------------------------------------------------------------------------------------------------
-- Approving is done by the portal function in three steps, because the login itself is changed by Supabase Auth:
-- begin (check, lock) -> new email on the login -> done (records, messages). Pressing Approve again after a break is safe.
create or replace function public.svc_email_approve_begin(p_id uuid, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.email_requests; v_role public.staff_role; v_new text;
begin
  select role into v_role from public.staff_members where user_id = p_actor and is_active;
  if v_role is null or v_role not in ('super_admin', 'membership_desk') then return private.err(null, 'Your role cannot decide this request.'); end if;
  select * into r from private.email_requests where id = p_id for update;
  if r.id is null then return private.err(null, 'This request was not found.'); end if;
  if r.status <> 'pending' then return private.err(null, 'This request is no longer waiting for a decision.'); end if;
  if r.user_id = p_actor and v_role <> 'super_admin' then return private.err(null, 'This is your own request. Another staff member has to decide it.'); end if;
  v_new := r.after ->> 'email';
  if public.svc_email_taken(v_new, r.user_id) then return private.err(null, 'Another GRAAS account has started to use this email, so this cannot be approved. Do not approve it, and ask for a different email.'); end if;
  if private.email_on_list(v_new, r.user_id) then return private.err(null, 'A chapter has this email on its student list for somebody else, so this cannot be approved. Do not approve it, and ask for a different email.'); end if;
  update private.email_requests set moving_at = now() where id = r.id;
  return jsonb_build_object('ok', true, 'user_id', r.user_id, 'email', v_new);
end $$;
create or replace function public.svc_email_approve_stop(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update private.email_requests set moving_at = null where id = p_id and status = 'pending'
$$;
create or replace function public.svc_email_approve_done(p_id uuid, p_actor uuid, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.email_requests; v_new text; v_old text; v_note text := left(nullif(btrim(coalesce(p_note, '')), ''), 600); v_when text; v_on boolean := private.email_on();
begin
  select * into r from private.email_requests where id = p_id for update;
  if r.id is null or r.status <> 'pending' or r.moving_at is null then return private.err(null, 'This request is no longer waiting for a decision.'); end if;
  v_new := r.after ->> 'email'; v_old := lower(nullif(r.before ->> 'email', ''));
  if not exists (select 1 from auth.users where id = r.user_id and lower(email) = v_new) then return private.err(null, 'The new email is not in place yet. Press Approve again.'); end if;
  update public.profiles set email = v_new, email_verified_at = now() where id = r.user_id;
  perform private.email_follow(r.user_id, v_new);
  update private.email_requests set status = 'approved', note = v_note, decided_by = p_actor, decided_at = now(), moving_at = null where id = r.id;
  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (p_actor, 'email_changed', 'profiles', r.user_id::text, jsonb_build_object('ref', r.ref, 'from', v_old, 'to', v_new, 'note', v_note));
  v_when := to_char(now() at time zone 'Asia/Kolkata', 'FMDD Mon YYYY, FMHH12:MI am');
  -- To the new address: the details of the change. (The profile already has the new email.)
  perform private.enqueue(r.user_id, 'email_change_approved', jsonb_build_object('ref', r.ref, 'new_email', v_new,
    'old_email', coalesce(v_old, 'none'), 'when', v_when,
    'note', coalesce(v_note, 'Everything else in your account stays as it is.')), 'email-change:' || r.id);
  -- To the earlier address: a notice, in case the person did not ask for this.
  if v_old is not null and v_old <> v_new and exists (select 1 from public.message_templates where event = 'email_changed' and channel = 'email' and enabled) then
    insert into public.messages (user_id, event, channel, to_addr, vars, dedupe_key, status, error)
    values (r.user_id, 'email_changed', 'email', v_old, jsonb_build_object('name', coalesce(nullif(split_part(btrim(coalesce((select full_name from public.profiles where id = r.user_id), '')), ' ', 1), ''), 'there'),
      'new_email', v_new, 'when', v_when), 'email-change-old:' || r.id || ':email', case when v_on then 'queued' else 'skipped' end, case when v_on then null else 'Email sending is switched off in Admin.' end)
    on conflict (dedupe_key) do nothing;
  end if;
  return jsonb_build_object('ok', true, 'email', v_new, 'ref', r.ref, 'files', '[]'::jsonb);
end $$;

-- Not approving needs no change to the login, so it goes the usual way (staff_change_decide).
create or replace function private.email_decline(p_id uuid, p_approve boolean, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.email_requests; v_note text := left(nullif(btrim(coalesce(p_note, '')), ''), 600);
begin
  if not private.change_staff('email') then return private.err(null, 'Your role cannot decide this request.'); end if;
  if coalesce(p_approve, false) then return private.err(null, 'Refresh this page, then press Approve again.'); end if;
  if v_note is null then return private.err('note', 'Write the reason. The person sees it.'); end if;
  select * into r from private.email_requests where id = p_id for update;
  if r.status <> 'pending' then return private.err(null, 'This request is no longer waiting for a decision.'); end if;
  if r.moving_at > now() - interval '2 minutes' then return private.err(null, 'This request is being approved right now. Refresh this page in two minutes.'); end if;
  if r.user_id = (select auth.uid()) and not private.is_staff(array['super_admin']::public.staff_role[]) then
    return private.err(null, 'This is your own request. Another staff member has to decide it.');
  end if;
  update private.email_requests set status = 'declined', note = v_note, decided_by = (select auth.uid()), decided_at = now(), moving_at = null where id = r.id;
  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values ((select auth.uid()), 'change_declined', 'profiles', r.user_id::text, jsonb_build_object('ref', r.ref, 'kind', 'email', 'fields', 'email', 'note', v_note));
  perform private.enqueue(r.user_id, 'change_declined', jsonb_build_object('what', private.change_label('email'), 'ref', r.ref, 'note', v_note,
    'link', private.change_link('details', r.user_id)), 'change:' || r.id);
  return jsonb_build_object('ok', true, 'files', '[]'::jsonb);
end $$;

-- 5. The shared functions learn about it -------------------------------------------------------------------------------------------
create or replace function public.change_request_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r private.change_requests; e private.email_requests;
begin
  update private.change_requests set status = 'cancelled', decided_at = now() where id = p_id and user_id = (select auth.uid()) and status = 'pending' returning * into r;
  if r.id is not null then
    return jsonb_build_object('ok', true, 'kind', r.kind, 'path', coalesce(r.after ->> 'path', r.after ->> 'logo'), 'proof', r.proof_path);
  end if;
  select * into e from private.email_requests where id = p_id and user_id = (select auth.uid()) and status = 'pending' for update;
  if e.id is null then return private.err(null, 'This request is no longer waiting.'); end if;
  if e.moving_at > now() - interval '2 minutes' then return private.err(null, 'GRAAS is approving this right now. Refresh this page in a minute.'); end if;
  update private.email_requests set status = 'cancelled', decided_at = now(), moving_at = null where id = e.id;
  return jsonb_build_object('ok', true, 'kind', 'email', 'path', null, 'proof', null);
end $$;

do $patch$
declare d text; n text;
begin
  -- Screens that list requests read both tables.
  d := pg_get_functiondef('public.my_changes()'::regprocedure);
  n := replace(d, 'from private.change_requests where user_id', 'from private.all_changes() x where x.user_id');
  if n = d then raise exception 'Not patched: my_changes'; end if; execute n;
  d := pg_get_functiondef('public.staff_changes(text, uuid)'::regprocedure);
  n := replace(d, 'from private.change_requests x where', 'from private.all_changes() x where');
  if n = d then raise exception 'Not patched: staff_changes'; end if; execute n;
  d := pg_get_functiondef('public.staff_todo()'::regprocedure);
  n := replace(d, 'from private.change_requests r where', 'from private.all_changes() r where');
  if n = d then raise exception 'Not patched: staff_todo'; end if; execute n;
  d := pg_get_functiondef('public.staff_change_decide(uuid, boolean, text)'::regprocedure);
  n := replace(d, E'begin\n  select * into r from private.change_requests where id = p_id for update;',
                  E'begin\n  -- 0044: a new sign-in email has its own table and is approved through the portal function.\n  if exists (select 1 from private.email_requests where id = p_id) then return private.email_decline(p_id, p_approve, p_note); end if;\n  select * into r from private.change_requests where id = p_id for update;');
  if n = d then raise exception 'Not patched: staff_change_decide'; end if; execute n;
  -- The login's own email cannot be moved from the browser past GRAAS (Supabase has a second way, a link by email).
  d := pg_get_functiondef('private.handle_auth_user()'::regprocedure);
  n := replace(d, E'begin\n  insert into public.profiles (id, email, full_name)',
                  E'begin\n  if tg_op = ''UPDATE'' then\n    if nullif(old.email, '''') is not null and lower(new.email) is distinct from lower(old.email)\n       and lower(coalesce(old.email_change, '''')) = lower(new.email) and private.lock_level(new.id) > 0\n       and not exists (select 1 from private.email_requests r where r.user_id = new.id and r.status = ''pending'' and r.moving_at > now() - interval ''5 minutes'' and r.after ->> ''email'' = lower(new.email)) then\n      raise exception ''GRAAS approves a new sign-in email first.'';\n    end if;\n  end if;\n  insert into public.profiles (id, email, full_name)');
  if n = d then raise exception 'Not patched: handle_auth_user'; end if; execute n;
end $patch$;

-- A change made before approval (code alone) also reaches the chapter's papers.
create or replace function public.svc_set_email(p_user uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = lower(p_email), email_verified_at = now() where id = p_user;
  perform private.email_follow(p_user, p_email);
end $$;

-- 6. Wording --------------------------------------------------------------------------------------------------------------------------
insert into public.message_templates (event, channel, audience, label, description, subject, body, sort) values
 ('email_change_approved', 'email', 'member', 'New sign-in email approved', 'Sent to the new address when GRAAS approves a new sign-in email. The earlier address gets "Email changed".',
  'Your GRAAS sign-in email is changed',
  E'Hi {{name}},\n\nGRAAS has approved your request {{ref}}. This address is now the email for your GRAAS account.\n\n**New sign-in email:** {{new_email}}\n**Earlier email:** {{old_email}}\n**Changed on:** {{when}}\n\nFrom now on, sign in with the new email and the same password as before. Codes, receipts and updates come here too.\n\n{{note}}\n\n[Sign in to GRAAS](https://graas.org.in/signin)\n\nIf you did not ask for this, write to us straight away at {{support_email}}.', 23)
on conflict do nothing;

-- 7. Who may call what ------------------------------------------------------------------------------------------------------------------
revoke all on function private.all_changes(), private.email_on_list(text, uuid), private.email_follow(uuid, text), private.email_decline(uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.svc_email_state(uuid, text), public.svc_email_request(uuid, text, text, text), public.svc_email_approve_begin(uuid, uuid),
  public.svc_email_approve_stop(uuid), public.svc_email_approve_done(uuid, uuid, text), public.svc_check_code(text, text, text), public.svc_set_email(uuid, text) from public, anon, authenticated;
grant execute on function public.svc_email_state(uuid, text), public.svc_email_request(uuid, text, text, text), public.svc_email_approve_begin(uuid, uuid),
  public.svc_email_approve_stop(uuid), public.svc_email_approve_done(uuid, uuid, text), public.svc_check_code(text, text, text), public.svc_set_email(uuid, text) to service_role;
