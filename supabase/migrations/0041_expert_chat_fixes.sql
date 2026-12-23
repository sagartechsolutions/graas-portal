-- 0041 Expert chat (23 Dec 2026, Sagar: "check chat section in detail, there is some issue, resolve it").
--  * The same text sent twice in a row is saved once (three applicants' messages were saved twice).
--  * A message over 2,000 characters is refused with a clear sentence. Before, the end was cut off without a word.
--  * GRAAS sees which conversations still need a reply. Before, the "new message" mark went away on opening one, so an
--    unanswered message was easy to forget. A reply, or "No reply needed", clears it.
--  * The alert email opens that conversation, and the emails no longer say "application" to an approved expert.

alter table private.expert_reviews add column if not exists chat_done_at timestamptz;

/** The last message of every conversation, and whether GRAAS still has to answer it. */
create or replace function private.expert_last()
returns table (user_id uuid, last_at timestamptz, last_staff boolean, last_body text, needs_reply boolean, unread int)
language sql stable security definer set search_path = '' as $$
  select l.user_id, l.created_at, l.from_staff, left(l.body, 160),
         not l.from_staff and l.created_at > coalesce(v.chat_done_at, '-infinity'::timestamptz),
         (select count(*)::int from private.expert_messages z where z.user_id = l.user_id and not z.from_staff and z.read_at is null)
  from (select distinct on (m.user_id) m.user_id, m.created_at, m.from_staff, m.body
        from private.expert_messages m order by m.user_id, m.created_at desc, m.id desc) l
  left join private.expert_reviews v on v.user_id = l.user_id
$$;

create or replace function public.expert_send(p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); x public.experts; v text := btrim(coalesce(p_body, '')); l private.expert_messages;
begin
  -- One message at a time for each person, so that two taps cannot pass the check below together.
  select * into x from public.experts where user_id = u for update;
  if not found then return private.err(null, 'No application found.'); end if;
  if v = '' then return private.err('body', 'Write your message first.'); end if;
  if char_length(v) > 2000 then return private.err('body', 'This message is longer than 2,000 characters. Shorten it, or send it in two parts.'); end if;
  select * into l from private.expert_messages where user_id = u order by created_at desc, id desc limit 1;
  if found and not l.from_staff and l.body = v and l.created_at > now() - interval '10 minutes' then
    return jsonb_build_object('ok', true, 'repeat', true, 'messages', private.expert_thread(u));
  end if;
  if (select count(*) from private.expert_messages where user_id = u and not from_staff and created_at > now() - interval '1 hour') >= 20 then
    return private.err('body', 'You have sent many messages in the last hour. Please wait for GRAAS to answer.');
  end if;
  insert into private.expert_messages (user_id, from_staff, author, body) values (u, false, u, v);
  if not exists (select 1 from private.expert_messages where user_id = u and not from_staff and created_at > now() - interval '30 minutes' and created_at < now()) then
    perform private.enqueue_staff('staff_expert_reply', jsonb_build_object('expert', x.full_name, 'message', left(v, 500), 'link', 'https://graas.org.in/admin?tab=events&view=experts&open=' || u));
  end if;
  return jsonb_build_object('ok', true, 'messages', private.expert_thread(u));
end $$;

create or replace function public.staff_expert_message(p_user uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x public.experts; v text := btrim(coalesce(p_body, '')); v_id bigint; l private.expert_messages;
begin
  if not private.is_staff(array['event_manager']::public.staff_role[]) then return private.err(null, 'Your role cannot do this.'); end if;
  select * into x from public.experts where user_id = p_user for update;
  if not found then return private.err(null, 'Application not found.'); end if;
  if v = '' then return private.err('body', 'Write your message first.'); end if;
  if char_length(v) > 2000 then return private.err('body', 'This message is longer than 2,000 characters. Shorten it, or send it in two parts.'); end if;
  select * into l from private.expert_messages where user_id = p_user order by created_at desc, id desc limit 1;
  if found and l.from_staff and l.body = v and l.created_at > now() - interval '10 minutes' then
    return jsonb_build_object('ok', true, 'repeat', true, 'messages', private.expert_thread(p_user));
  end if;
  insert into private.expert_messages (user_id, from_staff, author, body) values (p_user, true, (select auth.uid()), v) returning id into v_id;
  perform private.enqueue(p_user, 'expert_question', jsonb_build_object('message', v, 'link', 'https://graas.org.in/studio'), 'expert-msg:' || v_id);
  return jsonb_build_object('ok', true, 'messages', private.expert_thread(p_user));
end $$;

/** "No reply needed": takes a conversation off the waiting list until the person writes again. */
create or replace function public.staff_expert_chat_done(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff(array['event_manager']::public.staff_role[]) then return private.err(null, 'Your role cannot do this.'); end if;
  if not exists (select 1 from public.experts where user_id = p_user) then return private.err(null, 'Application not found.'); end if;
  insert into private.expert_reviews (user_id, chat_done_at, updated_by) values (p_user, now(), (select auth.uid()))
  on conflict (user_id) do update set chat_done_at = excluded.chat_done_at, updated_by = excluded.updated_by, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.staff_todo() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not private.is_staff() then '{}'::jsonb else jsonb_build_object(
    'events', (select count(*) from public.experts where status = 'pending') + (select count(*) from public.events where status = 'pending')
              + (select count(*) from private.expert_last() l join public.experts x on x.user_id = l.user_id where l.needs_reply and x.status <> 'pending'),
    'expert_replies', (select count(distinct user_id) from private.expert_messages where not from_staff and read_at is null),
    'expert_waiting', coalesce((select jsonb_object_agg(user_id, n) from (select user_id, count(*) n from private.expert_messages where not from_staff and read_at is null group by 1) x), '{}'::jsonb),
    'expert_asked', coalesce((select jsonb_agg(l.user_id) from private.expert_last() l where l.last_staff), '[]'::jsonb),
    'expert_reply', coalesce((select jsonb_agg(l.user_id) from private.expert_last() l where l.needs_reply), '[]'::jsonb),
    'changes', (select count(*) from private.change_requests r where r.status = 'pending' and private.change_staff(r.kind)),
    'rewards', (select count(*) from private.reward_claims where status in ('requested', 'approved')),
    'chapters', (select count(*) from public.chapters where status = 'submitted' and removed_at is null) + (select count(*) from public.chapters where status = 'approved' and removed_at is null and certificate_issued_at is null)) end
$$;

create or replace function public.staff_events() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not private.is_staff(array['event_manager', 'finance']::public.staff_role[]) then '{}'::jsonb else jsonb_build_object(
    'events', coalesce((select jsonb_agg(private.event_json(e) || jsonb_build_object('join_link', e.join_link, 'staff_note', e.staff_note, 'host_user', e.host_user,
        'money', jsonb_build_object('model', e.money_model, 'fee_pct', e.platform_fee_pct, 'listing_fee_paise', e.listing_fee_paise, 'listing_paid', e.listing_paid_at is not null),
        'registered', (select count(*) from public.event_registrations r where r.event_id = e.id and r.status in ('registered', 'attended')),
        'attended', (select count(*) from public.event_registrations r where r.event_id = e.id and r.status = 'attended'),
        'gross_paise', (select coalesce(sum(o.total_paise - coalesce(o.refunded_paise, 0)), 0) from public.orders o where o.event_id = e.id and o.registration_id is not null and o.status in ('paid', 'refunded')),
        'payout', (select to_jsonb(po) from public.event_payouts po where po.event_id = e.id))
      order by (e.status = 'pending') desc, e.starts_at desc) from public.events e), '[]'::jsonb),
    'experts', coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object('email', p.email, 'phone', p.phone,
        'sessions', (select count(*) from public.events e where e.host_user = x.user_id and e.host_type = 'expert'),
        'chat', case when l.user_id is null then null else jsonb_build_object('at', l.last_at, 'staff', l.last_staff, 'needs_reply', l.needs_reply, 'unread', l.unread,
                  'text', case when private.is_staff(array['event_manager']::public.staff_role[]) then l.last_body end) end)
      order by (x.status = 'pending') desc, x.created_at desc) from public.experts x join public.profiles p on p.id = x.user_id left join private.expert_last() l on l.user_id = x.user_id), '[]'::jsonb)) end
$$;

-- The wording fits an applicant and an approved expert. Only the starting text is changed; staff wording is left alone.
update public.message_templates
   set subject = 'You have a message from GRAAS',
       body = replace(body, 'GRAAS wrote to you about your expert application:', 'GRAAS wrote to you in the Expert studio:')
 where event = 'expert_question' and channel = 'email' and subject = 'GRAAS has a question about your expert application';
update public.message_templates
   set subject = '{{expert}} wrote to GRAAS in the Expert studio'
 where event = 'staff_expert_reply' and channel = 'email' and subject = '{{expert}} replied about the expert application';

revoke all on function private.expert_last() from public, anon, authenticated;
revoke all on function public.staff_expert_chat_done(uuid) from public, anon, authenticated;
grant execute on function public.staff_expert_chat_done(uuid) to authenticated;
