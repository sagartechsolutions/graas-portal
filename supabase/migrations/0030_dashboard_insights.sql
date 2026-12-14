-- 0030 Interactive admin dashboard (14 Dec 2026, Sagar: "only numbers are showing; make it interactive and creative with
-- graphs and animation so data can be analysed easily, and cards should be clickable").
--
-- public.staff_dashboard_insights(days) gives the dashboard its trends and breakdowns in one answer:
--   series     sign-ups, applications, new members, money collected and payments per day (7, 30, 90 days) or per month
--              (12 months, all time), plus members active at the end of each bucket;
--   totals / previous   the same sums for the chosen period and the period before it (for "up or down" arrows);
--   breakdowns active members by type, every membership by status, students by course, branch and year, members by
--              gender, state, city and country, money by plan and by membership length;
--   funnel     accounts, applied, active, pledge taken, photo added, public profile on;
--   lists      upcoming events with seats taken, memberships ending in the next 30 days, the latest sign-ups and
--              (finance, membership desk and support only) the latest payments;
--   health     emails and WhatsApp sent or failed in the last 7 days, documents by check status.
-- Any active staff login can call it (as with staff_dashboard). Visitors cannot.

create or replace function public.staff_dashboard_insights(p_days integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := private.today();
  v_days integer := case when p_days in (7, 30, 90, 365, 0) then p_days else 30 end;
  v_month boolean := p_days in (365, 0);
  v_from date;
  v_pfrom date;
  v_pto date;
  v_money boolean := private.is_staff(array['finance', 'membership_desk', 'support']::public.staff_role[]);
  r jsonb;
begin
  if not private.is_staff() then return private.err(null, 'Not allowed.'); end if;
  if v_days = 0 then
    v_from := date_trunc('month', coalesce((select min((p.created_at at time zone 'Asia/Kolkata')::date) from public.profiles p), v_today))::date;
  elsif v_days = 365 then
    v_from := (date_trunc('month', v_today) - interval '11 months')::date;
  else
    v_from := v_today - (v_days - 1);
  end if;
  if v_days = 365 then
    v_pfrom := (v_from - interval '12 months')::date; v_pto := v_from - 1;
  elsif v_days <> 0 then
    v_pfrom := v_from - v_days; v_pto := v_from - 1;
  end if;

  with ev as (
    select (p.created_at at time zone 'Asia/Kolkata')::date d, 1 s, 0 a, 0 n, 0::bigint m, 0 c from public.profiles p
    union all select (m.applied_at at time zone 'Asia/Kolkata')::date, 0, 1, 0, 0, 0 from public.memberships m where m.applied_at is not null
    union all select (m.activated_at at time zone 'Asia/Kolkata')::date, 0, 0, 1, 0, 0 from public.memberships m where m.activated_at is not null
    union all select (o.paid_at at time zone 'Asia/Kolkata')::date, 0, 0, 0, (o.total_paise - coalesce(o.refunded_paise, 0))::bigint, 1
      from public.orders o where o.status in ('paid', 'refunded') and o.paid_at is not null
  ),
  act as (
    select m.user_id, case when pl.code = 'school-student' then 'school' else pl.audience::text end aud, p.*
    from public.memberships m
    join public.membership_plans pl on pl.id = m.plan_id
    join public.profiles p on p.id = m.user_id
    where m.status = 'active' and (m.ends_on is null or m.ends_on >= v_today)
  ),
  buckets as (
    select gs::date d,
           case when v_month then least((gs + interval '1 month' - interval '1 day')::date, v_today) else gs::date end e
    from generate_series(v_from, v_today, case when v_month then interval '1 month' else interval '1 day' end) gs
  )
  select jsonb_build_object(
    'ok', true,
    'today', v_today,
    'as_of', now(),
    'period', jsonb_build_object('days', v_days, 'from', v_from, 'to', v_today, 'bucket', case when v_month then 'month' else 'day' end,
                                 'previous_from', v_pfrom, 'previous_to', v_pto),
    'money_details', v_money,
    'series', (
      select coalesce(jsonb_agg(jsonb_build_object('d', b.d, 'signups', coalesce(x.s, 0), 'applications', coalesce(x.a, 0),
               'members', coalesce(x.n, 0), 'collected_paise', coalesce(x.m, 0), 'payments', coalesce(x.c, 0),
               'active', (select count(*) from public.memberships m
                          where m.activated_at is not null and (m.activated_at at time zone 'Asia/Kolkata')::date <= b.e
                            and m.status = 'active' and (m.ends_on is null or m.ends_on >= b.e)))
             order by b.d), '[]'::jsonb)
      from buckets b
      left join (select case when v_month then date_trunc('month', ev.d)::date else ev.d end k,
                        sum(ev.s) s, sum(ev.a) a, sum(ev.n) n, sum(ev.m) m, sum(ev.c) c
                 from ev group by 1) x on x.k = b.d),
    'totals', (select jsonb_build_object('signups', coalesce(sum(ev.s), 0), 'applications', coalesce(sum(ev.a), 0), 'members', coalesce(sum(ev.n), 0),
                        'collected_paise', coalesce(sum(ev.m), 0), 'payments', coalesce(sum(ev.c), 0))
               from ev where ev.d between v_from and v_today),
    'previous', case when v_pfrom is null then null else
               (select jsonb_build_object('signups', coalesce(sum(ev.s), 0), 'applications', coalesce(sum(ev.a), 0), 'members', coalesce(sum(ev.n), 0),
                        'collected_paise', coalesce(sum(ev.m), 0), 'payments', coalesce(sum(ev.c), 0))
               from ev where ev.d between v_pfrom and v_pto) end,
    'by_type', (select coalesce(jsonb_object_agg(t.aud, t.n), '{}'::jsonb) from (select act.aud, count(*) n from act group by 1) t),
    'by_status', (select coalesce(jsonb_object_agg(t.st, t.n), '{}'::jsonb) from (
        select case when m.status = 'active' and m.ends_on < v_today then 'expired' else m.status::text end st, count(*) n
        from public.memberships m group by 1) t),
    'course', (select coalesce(jsonb_agg(jsonb_build_array(t.k, t.n) order by t.n desc, t.k), '[]'::jsonb) from (
        select act.course k, count(*) n from act where act.aud in ('student', 'school') and act.course is not null group by 1 order by 2 desc limit 10) t),
    'branch', (select coalesce(jsonb_agg(jsonb_build_array(t.k, t.n) order by t.n desc, t.k), '[]'::jsonb) from (
        select act.branch k, count(*) n from act where act.aud in ('student', 'school') and act.branch is not null group by 1 order by 2 desc limit 10) t),
    'year', (select coalesce(jsonb_agg(jsonb_build_array(t.k, t.n) order by t.k), '[]'::jsonb) from (
        select act.study_year k, count(*) n from act where act.aud in ('student', 'school') and act.study_year is not null group by 1) t),
    'gender', (select coalesce(jsonb_agg(jsonb_build_array(t.k, t.n) order by t.n desc, t.k), '[]'::jsonb) from (
        select act.gender k, count(*) n from act where act.aud in ('student', 'school', 'professional') and act.gender is not null group by 1) t),
    'state', (select coalesce(jsonb_agg(jsonb_build_array(t.k, t.n) order by t.n desc, t.k), '[]'::jsonb) from (
        select act.state k, count(*) n from act where nullif(trim(act.state), '') is not null group by 1 order by 2 desc limit 8) t),
    'city', (select coalesce(jsonb_agg(jsonb_build_array(t.k, t.n) order by t.n desc, t.k), '[]'::jsonb) from (
        select initcap(trim(act.city)) k, count(*) n from act where nullif(trim(act.city), '') is not null group by 1 order by 2 desc limit 8) t),
    'country', (select coalesce(jsonb_agg(jsonb_build_array(t.k, t.n) order by t.n desc, t.k), '[]'::jsonb) from (
        select coalesce(act.country, 'India') k, count(*) n from act group by 1 order by 2 desc limit 8) t),
    'plans', (select coalesce(jsonb_agg(jsonb_build_array(t.k, t.paise, t.n) order by t.paise desc, t.k), '[]'::jsonb) from (
        select coalesce(o.plan_name, 'Other') k, sum(o.total_paise - coalesce(o.refunded_paise, 0)) paise, count(*) n
        from public.orders o where o.status in ('paid', 'refunded') and (o.paid_at at time zone 'Asia/Kolkata')::date between v_from and v_today
        group by 1 order by 2 desc limit 8) t),
    'terms', (select coalesce(jsonb_agg(jsonb_build_array(t.k, t.paise, t.n) order by t.paise desc, t.k), '[]'::jsonb) from (
        select coalesce(o.term_label, '1 year') k, sum(o.total_paise - coalesce(o.refunded_paise, 0)) paise, count(*) n
        from public.orders o where o.status in ('paid', 'refunded') and o.event_id is null and o.chapter_id is null
          and (o.paid_at at time zone 'Asia/Kolkata')::date between v_from and v_today
        group by 1) t),
    'funnel', jsonb_build_object(
        'accounts', (select count(*) from public.profiles),
        'applied', (select count(distinct m.user_id) from public.memberships m),
        'active', (select count(distinct act.user_id) from act),
        'pledged', (select count(distinct act.user_id) from act where act.pledged_at is not null),
        'photo', (select count(distinct act.user_id) from act where act.photo_updated_at is not null),
        'public', (select count(distinct act.user_id) from act join public.member_profiles mp on mp.user_id = act.user_id where mp.public_profile)),
    'upcoming', (select coalesce(jsonb_agg(t.j order by t.starts_at), '[]'::jsonb) from (
        select e.starts_at, jsonb_build_object('id', e.id, 'ref', e.ref, 'title', e.title, 'kind', e.kind, 'starts_at', e.starts_at, 'mode', e.mode,
                 'city', e.city, 'capacity', e.capacity, 'status', e.status,
                 'registered', (select count(*) from public.event_registrations g where g.event_id = e.id and g.status in ('registered', 'attended'))) j
        from public.events e where e.starts_at >= now() and e.status in ('approved', 'pending', 'awaiting_fee')
        order by e.starts_at limit 5) t),
    'expiring', (select coalesce(jsonb_agg(t.j order by t.ends_on), '[]'::jsonb) from (
        select m.ends_on, jsonb_build_object('user_id', m.user_id, 'name', p.full_name, 'member_no', m.member_no, 'ends_on', m.ends_on, 'plan', pl.name) j
        from public.memberships m join public.profiles p on p.id = m.user_id join public.membership_plans pl on pl.id = m.plan_id
        where m.status = 'active' and m.ends_on between v_today and v_today + 30
        order by m.ends_on limit 6) t),
    'recent_signups', (select coalesce(jsonb_agg(t.j order by t.created_at desc), '[]'::jsonb) from (
        select p.created_at, jsonb_build_object('id', p.id, 'name', p.full_name, 'created_at', p.created_at, 'city', p.city,
                 'plan', (select pl.name from public.memberships m join public.membership_plans pl on pl.id = m.plan_id
                          where m.user_id = p.id order by m.created_at desc limit 1),
                 'status', (select case when m.status = 'active' and m.ends_on < v_today then 'expired' else m.status::text end
                            from public.memberships m where m.user_id = p.id order by m.created_at desc limit 1)) j
        from public.profiles p order by p.created_at desc limit 6) t),
    'recent_payments', case when not v_money then null else (select coalesce(jsonb_agg(t.j order by t.paid_at desc), '[]'::jsonb) from (
        select o.paid_at, jsonb_build_object('id', o.id, 'user_id', o.user_id, 'name', coalesce(o.payer_name, (select p.full_name from public.profiles p where p.id = o.user_id)),
                 'paise', o.total_paise - coalesce(o.refunded_paise, 0), 'plan', o.plan_name, 'term', o.term_label, 'paid_at', o.paid_at,
                 'receipt_no', o.receipt_no, 'event', o.event_id is not null, 'chapter', o.chapter_id is not null) j
        from public.orders o where o.status in ('paid', 'refunded') and o.paid_at is not null order by o.paid_at desc limit 6) t) end,
    'messages_7d', (select jsonb_build_object(
        'email_sent', count(*) filter (where g.channel = 'email' and g.status = 'sent'),
        'email_failed', count(*) filter (where g.channel = 'email' and g.status = 'failed'),
        'wa_sent', count(*) filter (where g.channel = 'whatsapp' and g.status = 'sent'),
        'wa_failed', count(*) filter (where g.channel = 'whatsapp' and g.status = 'failed'),
        'waiting', count(*) filter (where g.status in ('queued', 'sending')))
      from public.messages g where g.created_at > now() - interval '7 days'),
    'docs', (select coalesce(jsonb_object_agg(t.st, t.n), '{}'::jsonb) from (select d.verify_status st, count(*) n from public.member_documents d group by 1) t)
  ) into r;
  return r;
end $$;

revoke execute on function public.staff_dashboard_insights(integer) from public, anon;
grant execute on function public.staff_dashboard_insights(integer) to authenticated;
