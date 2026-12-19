-- 0039: ready for the campaign (19 Dec 2026, Sagar: "check all possible glitches if we get 1000+ clicks at a time, and
-- all security"). Applied to the live database after a rolled-back trial.
--
-- 1. Limits per network. A college hall or a hostel shares one internet address, so the old limits stopped a class
--    after 20 sign-up codes or 60 sign-ups an hour. Now 120 codes and 300 sign-ups an hour per network. The limit per
--    email address (5 codes an hour) stays, and a new limit for the whole site (2,000 codes an hour) protects the email
--    allowance if someone floods the form from many addresses.
-- 2. Verify and QR pages: 400 checks an hour and 2,000 a day per network (was 150 and 600), so a hall full of people
--    scanning certificates is not refused. Names of school students and under-18s stay shortened.
-- 3. Event seats: two people taking the last seat at the same moment could both get it. The event is now locked while a
--    seat is given.
-- 4. Internal helper functions (settle an order, activate a membership, queue emails, run the daily jobs) could be run
--    by any signed-in user if the internal area were ever opened to the website. It is not open, but the right to run
--    them is now removed as a second wall. Only the eight helpers used inside file and row rules keep it.
--
-- Written as patches of the live functions, so nothing else in them changes. Each patch stops the migration if the text
-- it replaces is not found.

do $m$
declare
  fixes text[][] := array[
    ['public.svc_issue_code(text,text,text,uuid,text)', 'v_ip >= 20', 'v_ip >= 120'],
    ['public.svc_issue_code(text,text,text,uuid,text)', 'update private.otp_codes set used_at = now()',
     'if (select count(*) from private.otp_codes where created_at > now() - interval ''1 hour'') >= 2000 then
    return jsonb_build_object(''ok'', false, ''error'', ''Many people are asking for codes right now. Please try again in a few minutes.'', ''wait'', 120);
  end if;
  update private.otp_codes set used_at = now()'],
    ['public.svc_signup_check(jsonb,text)', 'interval ''1 hour'') >= 60 then', 'interval ''1 hour'') >= 300 then'],
    ['public.svc_head_check(jsonb,text)', 'interval ''1 hour'') >= 60 then', 'interval ''1 hour'') >= 300 then'],
    ['public.verify_member(text)', 'rate_ok(''lookup'', 150, 60)', 'rate_ok(''lookup'', 400, 60)'],
    ['public.verify_member(text)', 'rate_ok(''lookup_day'', 600, 1440)', 'rate_ok(''lookup_day'', 2000, 1440)'],
    ['public.verify_certificate(text)', 'rate_ok(''lookup'', 150, 60)', 'rate_ok(''lookup'', 400, 60)'],
    ['public.verify_certificate(text)', 'rate_ok(''lookup_day'', 600, 1440)', 'rate_ok(''lookup_day'', 2000, 1440)'],
    ['public.member_event_register(uuid)', 'select * into e from public.events where id = p_event;', 'select * into e from public.events where id = p_event for update;'],
    ['public.svc_new_event_order(uuid,uuid,boolean)', 'select * into e from public.events where id = p_event;', 'select * into e from public.events where id = p_event for update;']
  ];
  d text; i int; f regprocedure;
begin
  for i in 1 .. array_length(fixes, 1) loop
    d := pg_get_functiondef(fixes[i][1]::regprocedure);
    if position(fixes[i][2] in d) = 0 then raise exception '0039: "%" not found in %', fixes[i][2], fixes[i][1]; end if;
    execute replace(d, fixes[i][2], fixes[i][3]);
  end loop;

  -- 4. Second wall: internal helpers that run with full rights are for the database itself, not for website users.
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.prosecdef and p.prokind = 'f'
      and p.proname not in ('is_staff', 'doc_visible', 'photo_visible', 'photo_open', 'file_held', 'folder_room', 'record_folder', 'record_file_used')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $m$;
