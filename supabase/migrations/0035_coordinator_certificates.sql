-- 0035: a certificate for the coordinator of a chapter (17 Dec 2026, Sagar: "also give certificate to the coordinator of chapter").
-- GRAAS issues it together with the chapter certificate, or on its own. It has its own number (GRAAS-CC-...), anyone can
-- check it at graas.org.in/verify, and it ends by itself when GRAAS appoints another coordinator.

create table if not exists private.coordinator_certificates (
  id uuid primary key default gen_random_uuid(),
  no text not null unique,
  chapter_id uuid not null references public.chapters (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  designation text,
  issued_at timestamptz not null default now(),
  issued_by uuid,
  ended_at timestamptz,
  ended_how text check (ended_how in ('replaced', 'withdrawn')),
  ended_note text,
  check ((ended_at is null) = (ended_how is null))
);
create unique index if not exists coordinator_certificates_one on private.coordinator_certificates (chapter_id) where ended_at is null;
create index if not exists coordinator_certificates_user on private.coordinator_certificates (user_id);
alter table private.coordinator_certificates enable row level security;
revoke all on private.coordinator_certificates from public, anon, authenticated;

-- What the certificate shows, or why there is none.
create or replace function private.coordinator_cert_json(p_chapter uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'cert', (select jsonb_build_object('no', k.no, 'issued_at', k.issued_at, 'name', k.name, 'designation', k.designation)
             from private.coordinator_certificates k where k.chapter_id = c.id and k.user_id = c.head_user and k.ended_at is null),
    'note', (select k.ended_note from private.coordinator_certificates k
             where k.chapter_id = c.id and k.user_id = c.head_user and k.ended_how = 'withdrawn' order by k.ended_at desc limit 1),
    'photo_at', (select p.photo_updated_at from public.profiles p where p.id = c.head_user))
  from public.chapters c where c.id = p_chapter
$$;

-- Gives the present coordinator a certificate. Does nothing when there is one already.
create or replace function private.coordinator_cert_issue(c public.chapters) returns boolean
language plpgsql security definer set search_path to '' as $$
declare v_no text;
begin
  if char_length(btrim(coalesce(c.head_name, ''))) < 3 or exists (select 1 from private.coordinator_certificates k where k.chapter_id = c.id and k.ended_at is null) then return false; end if;
  loop
    v_no := 'GRAAS-CC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from private.coordinator_certificates k where k.no = v_no);
  end loop;
  insert into private.coordinator_certificates (no, chapter_id, user_id, name, designation, issued_by)
  values (v_no, c.id, c.head_user, btrim(c.head_name), nullif(btrim(coalesce(c.head_designation, '')), ''), (select auth.uid()));
  return true;
end $$;

-- The certificate follows the approved record: a corrected name or designation shows at once, a new coordinator ends it.
create or replace function private.coordinator_cert_follow() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if new.head_user is distinct from old.head_user then
    update private.coordinator_certificates set ended_at = now(), ended_how = 'replaced' where chapter_id = new.id and ended_at is null;
  elsif new.head_name is distinct from old.head_name or new.head_designation is distinct from old.head_designation then
    update private.coordinator_certificates
       set name = coalesce(nullif(btrim(coalesce(new.head_name, '')), ''), name), designation = nullif(btrim(coalesce(new.head_designation, '')), '')
     where chapter_id = new.id and ended_at is null;
  end if;
  return null;
end $$;
create or replace trigger chapters_coordinator_cert after update of head_user, head_name, head_designation on public.chapters
  for each row execute function private.coordinator_cert_follow();

-- GRAAS: "issue" gives the chapter its certificate and the coordinator theirs; the other two work on the coordinator's alone.
create or replace function public.staff_chapter_certificate(p_id uuid, p_action text, p_note text default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare c public.chapters; v text := nullif(left(btrim(coalesce(p_note, '')), 500), ''); n int;
begin
  if not private.is_staff(array['chapter_manager', 'membership_desk']::public.staff_role[]) then return private.err(null, 'Your role cannot manage chapters.'); end if;
  select * into c from public.chapters where id = p_id for update;
  if not found then return private.err(null, 'Chapter not found.'); end if;
  if p_action in ('issue', 'coordinator_issue') and (c.status <> 'approved' or c.removed_at is not null) then
    return private.err(null, 'Approve the chapter first. The certificate comes after that.');
  end if;
  if p_action = 'issue' then
    if c.certificate_issued_at is not null then return private.err(null, 'The certificate is already issued.'); end if;
    update public.chapters set certificate_issued_at = now(), certificate_note = null where id = c.id;
    perform private.coordinator_cert_issue(c);
    perform private.enqueue(c.head_user, 'chapter_certificate', jsonb_build_object('chapter', private.chapter_label(c), 'code', c.code, 'link', 'https://graas.org.in/chapter?tab=certificate'), 'chapter-cert:' || c.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
  elsif p_action = 'withdraw' then
    if v is null then return private.err(null, 'Give the reason. The coordinator will see it.'); end if;
    update public.chapters set certificate_issued_at = null, certificate_requested_at = null, certificate_note = v where id = c.id;
  elsif p_action = 'coordinator_issue' then
    if not private.coordinator_cert_issue(c) then return private.err(null, 'The coordinator already has a certificate.'); end if;
    update public.chapters set certificate_requested_at = null where id = c.id and certificate_issued_at is not null;
    perform private.enqueue(c.head_user, 'coordinator_certificate', jsonb_build_object('chapter', private.chapter_label(c), 'code', c.code, 'link', 'https://graas.org.in/chapter?tab=certificate'), 'coord-cert:' || c.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
  elsif p_action = 'coordinator_withdraw' then
    if v is null then return private.err(null, 'Give the reason. The coordinator will see it.'); end if;
    update private.coordinator_certificates set ended_at = now(), ended_how = 'withdrawn', ended_note = v where chapter_id = c.id and ended_at is null;
    get diagnostics n = row_count;
    if n = 0 then return private.err(null, 'The coordinator has no certificate now.'); end if;
  else return private.err(null, 'Unknown action.'); end if;
  return jsonb_build_object('ok', true) || private.coordinator_cert_json(c.id);
end $$;

-- The coordinator asks once for both.
create or replace function public.chapter_request_certificate() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare c public.chapters; v_own boolean;
begin
  c := private.my_chapter_row();
  if c.id is null or c.status <> 'approved' then return private.err(null, 'The certificate can be requested once GRAAS approves the chapter.'); end if;
  v_own := private.coordinator_cert_json(c.id) -> 'cert' <> 'null'::jsonb;
  if c.certificate_issued_at is not null and v_own then return private.err(null, 'Both certificates are already issued.'); end if;
  if c.certificate_requested_at is not null and (c.certificate_issued_at is null or c.certificate_requested_at > c.certificate_issued_at) then return private.err(null, 'GRAAS has your request.'); end if;
  update public.chapters set certificate_requested_at = now(), certificate_note = null where id = c.id;
  perform private.enqueue_staff('staff_chapter_certificate', jsonb_build_object('chapter', private.chapter_label(c), 'code', c.code, 'link', 'https://graas.org.in/admin?tab=chapters'));
  return jsonb_build_object('ok', true);
end $$;

-- Admin, one chapter: its coordinator's certificate.
create or replace function public.staff_coordinator_certificate(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  if not private.is_staff(array['chapter_manager', 'membership_desk']::public.staff_role[]) then return private.err(null, 'Your role cannot manage chapters.'); end if;
  return jsonb_build_object('ok', true) || coalesce(private.coordinator_cert_json(p_id), '{}'::jsonb);
end $$;

-- Chapter console, staff record and the check page.
do $do$
declare s text; t text;
begin
  s := pg_get_functiondef('public.my_chapter()'::regprocedure);
  t := replace(s, $a$jsonb_build_object('label', private.chapter_label(c)) end,$a$, $b$jsonb_build_object('label', private.chapter_label(c), 'coordinator', private.coordinator_cert_json(c.id)) end,$b$);
  if t = s then raise exception 'my_chapter not changed'; end if;
  execute t;

  s := pg_get_functiondef('public.staff_user_record(uuid)'::regprocedure);
  t := replace(s, $a$jsonb_agg(to_jsonb(c) || jsonb_build_object('label', private.chapter_label(c),$a$, $b$jsonb_agg(to_jsonb(c) || jsonb_build_object('label', private.chapter_label(c), 'coordinator', private.coordinator_cert_json(c.id),$b$);
  if t = s then raise exception 'staff_user_record not changed'; end if;
  execute t;

  s := pg_get_functiondef('public.verify_certificate(text)'::regprocedure);
  t := replace(s, $a$  elsif v like 'GRAAS-QZ-%' then$a$, $b$  elsif v ~ '^GRAAS-CC-[0-9A-F]{8}$' then
    select jsonb_build_object('found', true, 'kind', 'coordinator', 'no', k.no, 'title', 'Coordinator, ' || private.chapter_label(c), 'detail', k.designation, 'name', k.name,
      'on', (k.issued_at at time zone 'Asia/Kolkata')::date, 'until', case when k.ended_at is not null then (k.ended_at at time zone 'Asia/Kolkata')::date else c.valid_until end,
      'valid', z.state = 'active', 'state', z.state) into r
    from private.coordinator_certificates k join public.chapters c on c.id = k.chapter_id
    cross join lateral (select case when k.ended_how = 'withdrawn' then 'withdrawn' when k.ended_at is not null then 'ended'
      when c.status <> 'approved' or c.removed_at is not null then 'paused' when c.valid_until < private.today() then 'expired' else 'active' end as state) z
    where k.no = v;
  elsif v like 'GRAAS-QZ-%' then$b$);
  if t = s then raise exception 'verify_certificate not changed'; end if;
  execute t;
end $do$;

-- Emails
insert into public.message_templates (event, channel, audience, label, description, subject, body, sort)
values ('coordinator_certificate', 'email', 'member', 'Coordinator certificate issued', 'Sent to the coordinator when GRAAS issues the coordinator certificate on its own.',
  'Your coordinator certificate is ready', E'Hi {{name}},\n\nGRAAS has issued your certificate as coordinator of **{{chapter}}**. You can print it or save it as a PDF from the chapter console.\n\n[Open the certificate]({{link}})', 92)
on conflict do nothing;
update public.message_templates
   set label = 'Chapter and coordinator certificates issued', description = 'Sent to the coordinator when GRAAS issues the certificates of the chapter and its coordinator.',
       subject = 'The certificates of {{chapter}} are ready',
       body = E'Hi {{name}},\n\nGRAAS has issued the certificate of **{{chapter}}** (chapter number {{code}}) and your own certificate as its coordinator. You can print both or save them as PDFs from the chapter console.\n\n[Open the certificates]({{link}})'
 where event = 'chapter_certificate' and channel = 'email' and subject = 'The certificate of {{chapter}} is ready';

-- Access
revoke all on function private.coordinator_cert_json(uuid), private.coordinator_cert_issue(public.chapters), private.coordinator_cert_follow() from public, anon, authenticated;
revoke all on function public.staff_coordinator_certificate(uuid), public.staff_chapter_certificate(uuid, text, text), public.chapter_request_certificate() from public, anon;
grant execute on function public.staff_coordinator_certificate(uuid), public.staff_chapter_certificate(uuid, text, text), public.chapter_request_certificate() to authenticated;
