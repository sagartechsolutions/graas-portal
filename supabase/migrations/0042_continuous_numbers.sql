-- 0042 One continuous run of numbers in four categories (Sagar, 24 Dec 2026).
--   GRAAS-STU-00001   students       (college and school together)
--   GRAAS-PRO-00001   professionals
--   GRAAS-ORG-00001   organisations  (institutions and industries together)
--   GRAAS-CHAP-0001   chapters       (college and school together)
-- No year in the number. Numbers already given are converted: the running number stays, the year goes; a number from a
-- series that ends (SCH, INS, IND, SCHL) takes the next place in its new category. The number a member had before is
-- kept in earlier_no / earlier_code, and still opens the same record from old certificates, ID cards and QR codes.
-- Counters count real members only and are never set by hand.

-- 1. The next number. Old series names are led to the four categories, whoever asks.
create or replace function private.next_series_no(p_series text, p_width integer default 5)
returns text language plpgsql security definer set search_path to '' as $function$
declare n int; v text := case p_series when 'SCH' then 'STU' when 'INS' then 'ORG' when 'IND' then 'ORG' when 'SCHL' then 'CHAP' else p_series end;
begin
  insert into private.member_series as s (series, last_no) values (v, 1)
  on conflict (series) do update set last_no = s.last_no + 1
  returning last_no into n;
  return 'GRAAS-' || v || '-' || lpad(n::text, greatest(p_width, char_length(n::text)), '0');
end $function$;

-- 2. Convert what exists. Fails early rather than keep a payment waiting.
do $convert$
declare r record; v_before int; v_chap int;
begin
  perform set_config('lock_timeout', '900ms', true);
  alter table public.memberships add column if not exists earlier_no text;
  alter table public.chapters add column if not exists earlier_code text;
  create unique index if not exists memberships_earlier_no_key on public.memberships (earlier_no);
  create unique index if not exists chapters_earlier_code_key on public.chapters (earlier_code);
  select count(*) into v_before from public.memberships where member_no is not null;
  select count(*) into v_chap from public.chapters where code is not null;

  update public.membership_plans set series = case series when 'SCH' then 'STU' else 'ORG' end where series in ('SCH', 'INS', 'IND');

  update public.memberships set earlier_no = member_no,
    member_no = case when member_no like 'GRAAS-26P-%' then 'GRAAS-PRO-' || right(member_no, 5)
                     else regexp_replace(member_no, '^(GRAAS-[A-Z]{3})-[0-9]{2}-', '\1-') end
  where earlier_no is null and member_no ~ '^GRAAS-(26P|(STU|PRO)-[0-9]{2})-[0-9]{5}$';
  for r in select id, member_no, substr(member_no, 7, 3) as s from public.memberships
           where earlier_no is null and member_no ~ '^GRAAS-(SCH|INS|IND)-[0-9]{2}-[0-9]{5}$' order by activated_at, member_no loop
    update public.memberships set earlier_no = r.member_no, member_no = private.next_series_no(r.s) where id = r.id;
  end loop;

  update public.chapters set earlier_code = code, code = regexp_replace(code, '^(GRAAS-CHAP)-[0-9]{2}-', '\1-')
  where earlier_code is null and code ~ '^GRAAS-CHAP-[0-9]{2}-[0-9]{4}$';
  for r in select id, code from public.chapters where earlier_code is null and code ~ '^GRAAS-SCHL-[0-9]{2}-[0-9]{4}$' order by approved_at, code loop
    update public.chapters set earlier_code = r.code, code = private.next_series_no('SCHL', 4) where id = r.id;
  end loop;

  -- Nothing may be left over, lost or ahead of its counter.
  if exists (select 1 from public.memberships where member_no is not null and member_no !~ '^GRAAS-(STU|PRO|ORG)-[0-9]{5,}$')
     or exists (select 1 from public.chapters where code is not null and code !~ '^GRAAS-CHAP-[0-9]{4,}$')
     or v_before <> (select count(distinct member_no) from public.memberships where member_no is not null)
     or v_chap <> (select count(distinct code) from public.chapters where code is not null) then
    raise exception 'A number was not converted. Nothing was changed.';
  end if;
  if exists (select 1 from (select split_part(member_no, '-', 2) s, max(split_part(member_no, '-', 3)::int) n from public.memberships where member_no is not null group by 1
                            union all select 'CHAP', max(split_part(code, '-', 3)::int) from public.chapters where code is not null) x
             where x.n is not null and x.n > coalesce((select last_no from private.member_series y where y.series = x.s), 0)) then
    raise exception 'A counter is behind its numbers. Nothing was changed.';
  end if;
end $convert$;

-- 3. Real, current counts for the four categories, split the way the office needs them.
create or replace function private.number_categories()
returns jsonb language sql stable security definer set search_path to '' as $function$
  with a as (
    select pl.code, pl.audience::text aud from public.memberships m join public.membership_plans pl on pl.id = m.plan_id
    where m.status = 'active' and (m.ends_on is null or m.ends_on >= private.today())),
  c as (select kind from public.chapters where status = 'approved' and removed_at is null and (valid_until is null or valid_until >= private.today())),
  n as (select coalesce(jsonb_object_agg(series, last_no), '{}'::jsonb) j from private.member_series where series in ('STU', 'PRO', 'ORG', 'CHAP'))
  select jsonb_build_object(
    'students', (select jsonb_build_object('active', count(*), 'college', count(*) filter (where code <> 'school-student'), 'school', count(*) filter (where code = 'school-student')) from a where aud = 'student'),
    'professionals', (select jsonb_build_object('active', count(*)) from a where aud = 'professional'),
    'organisations', (select jsonb_build_object('active', count(*), 'institutions', count(*) filter (where aud = 'institution'), 'industries', count(*) filter (where aud = 'industry')) from a where aud in ('institution', 'industry')),
    'chapters', (select jsonb_build_object('active', count(*), 'college', count(*) filter (where kind = 'college'), 'school', count(*) filter (where kind = 'school')) from c),
    'last', (select j from n))
$function$;
revoke all on function private.number_categories() from public, anon, authenticated;

-- 4. Small changes inside existing functions. Each piece of text must be found exactly as often as said, or everything stops.
do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('private.activate_membership(uuid,text,integer)', 1,
      $a$when 'student' then 'STU' when 'professional' then 'PRO' when 'institution' then 'INS' else 'IND' end$a$,
      $a$when 'student' then 'STU' when 'professional' then 'PRO' else 'ORG' end$a$),
    ('public.staff_chapter_action(uuid,text,text,integer)', 1,
      $a$private.next_series_no(case c.kind when 'college' then 'CHAP' else 'SCHL' end, 4)$a$,
      $a$private.next_series_no('CHAP', 4)$a$),
    -- The check page and QR page: an earlier number opens the same record and is named beside the new one.
    ('private.verify_core(text)', 1,
      $a$'found', true, 'kind', 'member', 'member_no', m.member_no,$a$,
      $a$'found', true, 'kind', 'member', 'member_no', m.member_no, 'earlier_no', case when m.earlier_no = upper(trim(p_no)) then m.earlier_no end,$a$),
    ('private.verify_core(text)', 1,
      $a$where m.member_no = upper(trim(p_no))$a$,
      $a$where m.member_no = upper(trim(p_no)) or m.earlier_no = upper(trim(p_no))$a$),
    ('private.verify_core(text)', 1,
      $a$'found', true, 'kind', 'chapter', 'member_no', c.code,$a$,
      $a$'found', true, 'kind', 'chapter', 'member_no', c.code, 'earlier_no', case when c.earlier_code = upper(trim(p_no)) then c.earlier_code end,$a$),
    ('private.verify_core(text)', 1,
      $a$from public.chapters c where c.code = upper(trim(p_no)) limit 1$a$,
      $a$from public.chapters c where c.code = upper(trim(p_no)) or c.earlier_code = upper(trim(p_no)) limit 1$a$),
    ('public.member_public(text)', 1,
      $a$from public.chapters where code = upper(trim(p_no)) limit 1$a$,
      $a$from public.chapters where code = v ->> 'member_no' limit 1$a$),
    ('public.member_public(text)', 1,
      $a$from public.memberships where member_no = upper(trim(p_no)) limit 1$a$,
      $a$from public.memberships where member_no = v ->> 'member_no' limit 1$a$),
    ('public.member_public_seen(text)', 1,
      $a$where m.member_no = upper(trim(p_no)) and$a$,
      $a$where (m.member_no = upper(trim(p_no)) or m.earlier_no = upper(trim(p_no))) and$a$),
    -- Staff can still find people and chapters by the earlier number.
    ('public.staff_people(text)', 1,
      $a$'member_no', m.member_no, 'starts_on'$a$,
      $a$'member_no', m.member_no, 'earlier_no', m.earlier_no, 'starts_on'$a$),
    ('public.staff_people(text)', 1,
      $a$and m.member_no ilike '%' || s || '%'$a$,
      $a$and (m.member_no ilike '%' || s || '%' or m.earlier_no ilike '%' || s || '%')$a$),
    ('public.staff_find_people(text)', 1,
      $a$p.organisation, m.member_no) ilike$a$,
      $a$p.organisation, m.member_no, m.earlier_no) ilike$a$),
    ('public.staff_find_people(text)', 1,
      $a$c.institution, c.branch, c.city, c.code) ilike$a$,
      $a$c.institution, c.branch, c.city, c.code, c.earlier_code) ilike$a$),
    ('public.public_stats()', 1,
      $a$'chapters', (select count(*)$a$,
      $a$'organisations', (select count(*) from live where audience in ('institution', 'industry')),
      'chapters', (select count(*)$a$),
    ('public.staff_dashboard_insights(integer)', 1,
      $a$'by_status', (select$a$,
      $a$'categories', private.number_categories(),
    'by_status', (select$a$)
  ) as t(fn, times, was, now_is) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    n := (char_length(d) - char_length(replace(d, p.was, ''))) / char_length(p.was);
    if n <> p.times then raise exception 'Text found % times in %: %', n, p.fn, p.was; end if;
    execute replace(d, p.was, p.now_is);
  end loop;
end $patch$;

-- 5. The account email about the new number (sent by hand after Sagar's approval, never by itself).
insert into public.message_templates (event, channel, audience, label, description, enabled, locked, subject, body, sort)
values ('number_update', 'email', 'member', 'New member number',
  'Account notice about the new number format of December 2026. Sent once by hand, never by itself.', true, false,
  'Your GRAAS {{what}} number has a new format',
  E'Hi {{name}},\n\nGRAAS {{what}} numbers now run in one continuous series, without the year in them. Your number has been updated to match.\n\n**Your new number:** {{member_no}}\n**Your earlier number:** {{earlier_no}}\n\nEvery {{papers}} that carries your earlier number stays valid until the validity date printed on it, so you do not need to replace it. The earlier number and its QR code still open your record on graas.org.in.\n\nAnything you download from your account from now on carries the new number.\n\n[See my number]({{link}})', 34)
on conflict do nothing;
