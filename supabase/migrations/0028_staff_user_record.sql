-- 0028 Full user record in Admin (14 Dec 2026, Sagar's request: "all details of all users should be accessible,
-- from their documentation to certificates, ID, everything").
--
-- Two staff lookups, both for super admins and the membership desk only:
--   staff_people(search)      every account on the portal (members, applicants, chapter logins, experts, staff),
--                             not only those with a membership, with tags for what each account is.
--   staff_user_record(user)   everything GRAAS holds about one account in one answer: details, login, every
--                             membership, payments and refunds, type changes, documents, career profile and resume
--                             choices, events, hosting, opportunities, chapter, help requests, messages sent,
--                             enquiries, referrals and (super admin) the change history.
--
-- Opening a record is written to the activity log as "record_viewed" (at most once per staff login per account every
-- 10 minutes), so there is always a trail of who looked at whose personal data. Files themselves stay in private
-- storage and open through short-lived links, under the storage rules that already exist.

create or replace function public.staff_people(p_search text default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s text := nullif(trim(coalesce(p_search, '')), '');
begin
  if not private.is_staff(array['membership_desk']::public.staff_role[]) then return private.err(null, 'Not allowed.'); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(x.j order by x.created_at desc) from (
      select p.created_at, jsonb_build_object(
        'id', p.id, 'full_name', p.full_name, 'email', p.email, 'phone', p.phone, 'organisation', p.organisation,
        'city', p.city, 'state', p.state, 'country', p.country, 'kind', p.kind, 'created_at', p.created_at,
        'photo_updated_at', p.photo_updated_at, 'must_change_password', p.must_change_password,
        'email_verified_at', p.email_verified_at, 'last_sign_in_at', u.last_sign_in_at,
        'membership', (select jsonb_build_object('id', m.id, 'status', m.status, 'member_no', m.member_no, 'starts_on', m.starts_on,
                               'ends_on', m.ends_on, 'plan', pl.name, 'code', pl.code, 'audience', pl.audience)
                       from public.memberships m join public.membership_plans pl on pl.id = m.plan_id
                       where m.user_id = p.id
                       order by (m.status in ('pending_approval', 'pending_payment', 'active', 'suspended')) desc, m.created_at desc limit 1),
        'memberships', (select count(*) from public.memberships m where m.user_id = p.id),
        'staff_role', (select st.role from public.staff_members st where st.user_id = p.id and st.is_active),
        'coordinator', (select jsonb_build_object('label', private.chapter_label(c), 'status', c.status, 'code', c.code)
                        from public.chapters c where c.head_user = p.id order by c.created_at desc limit 1),
        'chapter_student', p.chapter_id is not null,
        'expert', (select e.status from public.experts e where e.user_id = p.id),
        'docs', (select count(*) from public.member_documents d where d.user_id = p.id),
        'docs_waiting', (select count(*) from public.member_documents d where d.user_id = p.id and d.verify_status = 'requested')) j
      from public.profiles p left join auth.users u on u.id = p.id
      where s is null
         or p.full_name ilike '%' || s || '%' or p.email ilike '%' || s || '%' or p.phone ilike '%' || s || '%'
         or p.organisation ilike '%' || s || '%' or p.city ilike '%' || s || '%'
         or exists (select 1 from public.memberships m where m.user_id = p.id and m.member_no ilike '%' || s || '%')
      order by p.created_at desc
      limit 5000) x), '[]'::jsonb));
end $$;

revoke execute on function public.staff_people(text) from public, anon;
grant execute on function public.staff_people(text) to authenticated;

create or replace function public.staff_user_record(p_user uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_super boolean;
  p public.profiles;
  v_ids text[];
begin
  if not private.is_staff(array['membership_desk']::public.staff_role[]) then return private.err(null, 'Not allowed.'); end if;
  select * into p from public.profiles where id = p_user;
  if p.id is null then return private.err(null, 'This account no longer exists.'); end if;
  v_super := private.is_staff(array['super_admin']::public.staff_role[]);

  -- Who opened whose record, kept in the activity log.
  if not exists (select 1 from public.audit_log a where a.actor = v_me and a.action = 'record_viewed' and a.entity = 'profiles'
                 and a.entity_id = p_user::text and a.created_at > now() - interval '10 minutes') then
    insert into public.audit_log (actor, action, entity, entity_id) values (v_me, 'record_viewed', 'profiles', p_user::text);
  end if;

  -- Every row id that belongs to this person, for the change history.
  v_ids := array[p_user::text]
    || coalesce((select array_agg(m.id::text) from public.memberships m where m.user_id = p_user), '{}')
    || coalesce((select array_agg(d.id::text) from public.member_documents d where d.user_id = p_user), '{}')
    || coalesce((select array_agg(c.id::text) from public.plan_change_requests c where c.user_id = p_user), '{}')
    || coalesce((select array_agg(c.id::text) from public.chapters c where c.head_user = p_user), '{}')
    || coalesce((select array_agg(o.id::text) from public.orders o where o.user_id = p_user), '{}');

  return jsonb_build_object(
    'ok', true,
    'today', private.today(),
    'can', jsonb_build_object('super', v_super, 'me', v_me),
    'profile', to_jsonb(p),
    'login', (select jsonb_build_object('email', u.email, 'email_confirmed_at', u.email_confirmed_at, 'last_sign_in_at', u.last_sign_in_at,
                       'created_at', u.created_at, 'banned_until', u.banned_until)
              from auth.users u where u.id = p_user),
    'staff', (select jsonb_build_object('role', s.role, 'is_active', s.is_active, 'since', s.created_at)
              from public.staff_members s where s.user_id = p_user),
    'memberships', coalesce((
      select jsonb_agg(to_jsonb(m) || jsonb_build_object(
               'plan', jsonb_build_object('id', pl.id, 'code', pl.code, 'name', pl.name, 'audience', pl.audience, 'series', pl.series,
                                          'duration_months', pl.duration_months, 'price_inr', pl.price_inr, 'requires_approval', pl.requires_approval),
               'approved_by_email', (select a.email from public.profiles a where a.id = m.approved_by))
             order by (m.status in ('pending_approval', 'pending_payment', 'active', 'suspended')) desc, m.created_at desc)
      from public.memberships m join public.membership_plans pl on pl.id = m.plan_id where m.user_id = p_user), '[]'::jsonb),
    'career', coalesce((select to_jsonb(r) from public.member_profiles r where r.user_id = p_user),
                       jsonb_build_object('user_id', p_user, 'skills', '[]'::jsonb, 'languages', '[]'::jsonb, 'experience', '[]'::jsonb,
                         'education', '[]'::jsonb, 'projects', '[]'::jsonb, 'achievements', '[]'::jsonb, 'certifications', '[]'::jsonb,
                         'links', '{}'::jsonb, 'open_to', '[]'::jsonb, 'locations', '[]'::jsonb, 'discoverable', true)),
    'public', jsonb_build_object(
      'switched_on', coalesce((select r.public_profile from public.member_profiles r where r.user_id = p_user), false),
      'is_public_now', private.profile_public(p_user::text),
      'views', coalesce((select r.public_views from public.member_profiles r where r.user_id = p_user), 0),
      'resume_prefs', private.clean_resume_prefs(coalesce((select r.resume_prefs from public.member_profiles r where r.user_id = p_user), '{}'::jsonb))),
    'documents', coalesce((
      select jsonb_agg(private.doc_json(d) || jsonb_build_object('verified_by_email', (select a.email from public.profiles a where a.id = d.verified_by))
             order by d.kind = 'resume' desc, d.created_at desc)
      from public.member_documents d where d.user_id = p_user), '[]'::jsonb),
    'orders', coalesce((
      select jsonb_agg(to_jsonb(o) || jsonb_build_object(
               'refunds', coalesce((select jsonb_agg(to_jsonb(f) order by f.created_at) from public.refunds f where f.order_id = o.id), '[]'::jsonb),
               'event_title', (select e.title from public.events e where e.id = o.event_id))
             order by o.created_at desc)
      from public.orders o where o.user_id = p_user), '[]'::jsonb),
    'changes', coalesce((
      select jsonb_agg(to_jsonb(c) || jsonb_build_object('from_name', fp.name, 'to_name', tp.name) order by c.created_at desc)
      from public.plan_change_requests c
      join public.membership_plans fp on fp.id = c.from_plan_id
      join public.membership_plans tp on tp.id = c.to_plan_id
      where c.user_id = p_user), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('registration', to_jsonb(g),
               'event', jsonb_build_object('id', e.id, 'ref', e.ref, 'kind', e.kind, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at,
                                           'mode', e.mode, 'venue', e.venue, 'city', e.city, 'status', e.status, 'certificate', e.certificate,
                                           'speaker_name', e.speaker_name, 'speaker_title', e.speaker_title, 'host_type', e.host_type,
                                           'topics', e.topics, 'chapter_id', e.chapter_id))
             order by e.starts_at desc)
      from public.event_registrations g join public.events e on e.id = g.event_id where g.user_id = p_user), '[]'::jsonb),
    'hosted', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'ref', e.ref, 'kind', e.kind, 'title', e.title, 'starts_at', e.starts_at, 'status', e.status,
               'money_model', e.money_model, 'registrations', (select count(*) from public.event_registrations g where g.event_id = e.id and g.status <> 'cancelled'))
             order by e.starts_at desc)
      from public.events e where e.host_user = p_user), '[]'::jsonb),
    'expert', (select to_jsonb(x) from public.experts x where x.user_id = p_user),
    'payouts', coalesce((
      select jsonb_agg(to_jsonb(y) || jsonb_build_object('event_title', (select e.title from public.events e where e.id = y.event_id)) order by y.created_at desc)
      from public.event_payouts y where y.expert_user = p_user), '[]'::jsonb),
    'applications', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'status', a.status, 'source', a.source, 'created_at', a.created_at,
               'member_ok_at', a.member_ok_at, 'company_ok_at', a.company_ok_at,
               'ref', o.ref, 'title', o.title, 'org_name', o.org_name, 'kind', o.kind) order by a.created_at desc)
      from public.applications a join public.opportunities o on o.id = a.opportunity_id where a.user_id = p_user), '[]'::jsonb),
    'posted', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'ref', o.ref, 'title', o.title, 'kind', o.kind, 'status', o.status, 'created_at', o.created_at,
               'apply_by', o.apply_by, 'applicants', (select count(*) from public.applications a where a.opportunity_id = o.id)) order by o.created_at desc)
      from public.opportunities o where o.poster = p_user), '[]'::jsonb),
    'saved_opportunities', (select count(*) from public.opportunity_saves v where v.user_id = p_user),
    'chapters_led', coalesce((
      select jsonb_agg(to_jsonb(c) || jsonb_build_object('label', private.chapter_label(c),
               'students', (select count(*) from public.chapter_members cm where cm.chapter_id = c.id and cm.status <> 'removed'))
             order by c.created_at desc)
      from public.chapters c where c.head_user = p_user), '[]'::jsonb),
    'chapter', (select jsonb_build_object('id', c.id, 'label', private.chapter_label(c), 'code', c.code, 'kind', c.kind, 'status', c.status,
                         'head_name', c.head_name, 'head_email', c.head_email)
                from public.chapters c where c.id = p.chapter_id),
    'chapter_entry', (select to_jsonb(cm) from public.chapter_members cm where cm.user_id = p_user order by cm.created_at desc limit 1),
    'tickets', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from public.tickets t where t.user_id = p_user), '[]'::jsonb),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'created_at', g.created_at, 'event', g.event, 'channel', g.channel, 'to_addr', g.to_addr,
               'status', g.status, 'subject', g.subject, 'sent_at', g.sent_at, 'error', g.error, 'delivery', g.delivery, 'delivery_at', g.delivery_at)
             order by g.created_at desc)
      from (select * from public.messages g where g.user_id = p_user order by g.created_at desc limit 150) g), '[]'::jsonb),
    'whatsapp', (select jsonb_build_object('wa_id', t.wa_id, 'name', t.name, 'last_at', t.last_at, 'last_in_at', t.last_in_at, 'unread', t.unread,
                         'opted_out_at', t.opted_out_at)
                 from public.wa_threads t where t.user_id = p_user order by t.last_at desc nulls last limit 1),
    'referrals', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'full_name', r.full_name, 'created_at', r.created_at) order by r.created_at desc)
      from public.profiles r where p.referral_code is not null and r.referred_by = p.referral_code), '[]'::jsonb),
    'referred_by_name', (select r.full_name from public.profiles r where p.referred_by is not null and r.referral_code = p.referred_by limit 1),
    'enquiries', coalesce((
      select jsonb_agg(jsonb_build_object('serial', l.serial, 'kind', l.kind, 'message', l.message, 'status', l.status, 'created_at', l.created_at,
               'organisation', l.organisation, 'interests', l.interests) order by l.created_at desc)
      from (select * from public.leads l
            where (p.email is not null and lower(l.email) = lower(p.email)) or (p.phone is not null and l.phone = p.phone)
            order by l.created_at desc limit 20) l), '[]'::jsonb),
    'history', case when v_super then coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'action', a.action, 'entity', a.entity, 'created_at', a.created_at,
               'by', case when a.actor is null then null when a.actor = p_user then 'self' else coalesce((select x.email from public.profiles x where x.id = a.actor), 'staff') end,
               'changed', case when a.detail ? 'old' and a.detail ? 'new' and jsonb_typeof(a.detail -> 'old') = 'object' and jsonb_typeof(a.detail -> 'new') = 'object' then
                   (select string_agg(k, ', ' order by k) from jsonb_object_keys(a.detail -> 'new') k
                     where k not in ('updated_at', 'created_at') and (a.detail -> 'new' -> k) is distinct from (a.detail -> 'old' -> k)) end,
               'status', case when a.entity = 'memberships' and (a.detail -> 'new' ->> 'status') is distinct from (a.detail -> 'old' ->> 'status')
                   then concat_ws(' to ', a.detail -> 'old' ->> 'status', a.detail -> 'new' ->> 'status') end)
             order by a.id desc)
      from (select * from public.audit_log a
            where a.entity_id = any(v_ids) or (a.actor = p_user and a.entity in ('profiles', 'memberships', 'member_documents', 'plan_change_requests', 'chapters'))
            order by a.id desc limit 250) a), '[]'::jsonb) end);
end $$;

revoke execute on function public.staff_user_record(uuid) from public, anon;
grant execute on function public.staff_user_record(uuid) to authenticated;
