-- 0036: logo of the college or school, and photo of the coordinator, on the chapter's two certificates (17 Dec 2026, Sagar:
-- "ask for this before generating/see certificate, if not uploaded warn can only updated after admin approval if once generated so add now").
--   * until the coordinator generates a certificate, its picture can be added, changed or taken away freely;
--   * generating it, with or without a picture, fixes the picture; from then on a new one goes to GRAAS as a change request;
--   * when GRAAS withdraws a certificate, the picture is open again until the next one is generated.

alter table public.chapters add column if not exists logo_path text, add column if not exists logo_at timestamptz, add column if not exists certificate_opened_at timestamptz;
alter table private.coordinator_certificates add column if not exists opened_at timestamptz;

-- The first photo is the person's own choice. After approval it can only be replaced through GRAAS. A coordinator without a
-- membership of their own has nothing with the photo on it until the coordinator certificate is generated.
create or replace function private.photo_open(p_user uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select case
    when private.lock_level(p_user) < 2 then true
    when exists (select 1 from private.coordinator_certificates k where k.user_id = p_user and k.ended_at is null and k.opened_at is not null) then false
    when exists (select 1 from public.profiles p where p.id = p_user and p.photo_updated_at is null) then true
    else not exists (select 1 from public.memberships m where m.user_id = p_user
                      and (m.status in ('active', 'suspended') or (m.status = 'pending_payment' and m.approved_at is not null)))
     and not exists (select 1 from public.experts x where x.user_id = p_user and x.status in ('approved', 'paused')) end
$$;

create or replace function private.coordinator_cert_json(p_chapter uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'cert', (select jsonb_build_object('no', k.no, 'issued_at', k.issued_at, 'opened_at', k.opened_at, 'name', k.name, 'designation', k.designation)
             from private.coordinator_certificates k where k.chapter_id = c.id and k.user_id = c.head_user and k.ended_at is null),
    'note', (select k.ended_note from private.coordinator_certificates k
             where k.chapter_id = c.id and k.user_id = c.head_user and k.ended_how = 'withdrawn' order by k.ended_at desc limit 1),
    'photo_at', (select p.photo_updated_at from public.profiles p where p.id = c.head_user))
  from public.chapters c where c.id = p_chapter
$$;

-- The coordinator adds, changes or removes the logo. A null path removes it.
create or replace function public.chapter_set_logo(p_path text default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare c public.chapters;
begin
  c := private.my_chapter_row();
  if c.id is null or c.status <> 'approved' then return private.err(null, 'The logo can be added once GRAAS approves the chapter.'); end if;
  if c.certificate_opened_at is not null then
    return private.err(null, 'The logo is fixed since the certificate was generated. Send the new one to GRAAS for approval.') || jsonb_build_object('locked', true);
  end if;
  if p_path is not null and (p_path !~ ('^' || c.id || '/logo-[0-9]{10,16}\.(png|jpg)$') or not private.file_there('chapter-docs', p_path)) then
    return private.err(null, 'The logo did not finish uploading. Please try again.');
  end if;
  update public.chapters set logo_path = p_path, logo_at = case when p_path is not null then now() end where id = c.id;
  return jsonb_build_object('ok', true, 'old', case when c.logo_path is distinct from p_path then c.logo_path end);
end $$;

-- "Generate": the certificate opens and its picture is fixed. Without a picture the coordinator has to say so.
create or replace function public.certificate_generate(p_which text, p_without boolean default false) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare c public.chapters; n int;
begin
  c := private.my_chapter_row();
  if c.id is null or c.status <> 'approved' then return private.err(null, 'The certificates open once GRAAS approves the chapter.'); end if;
  if p_which = 'chapter' then
    if c.certificate_issued_at is null then return private.err(null, 'GRAAS has not issued this certificate yet.'); end if;
    if c.logo_path is null and not coalesce(p_without, false) then return private.err(null, 'Add the logo, or choose to generate the certificate without it.') || jsonb_build_object('missing', true); end if;
    update public.chapters set certificate_opened_at = now() where id = c.id and certificate_opened_at is null;
  elsif p_which = 'coordinator' then
    if not exists (select 1 from public.profiles where id = c.head_user and photo_updated_at is not null) and not coalesce(p_without, false) then
      return private.err(null, 'Add your photo, or choose to generate the certificate without it.') || jsonb_build_object('missing', true);
    end if;
    update private.coordinator_certificates set opened_at = coalesce(opened_at, now()) where chapter_id = c.id and user_id = c.head_user and ended_at is null;
    get diagnostics n = row_count;
    if n = 0 then return private.err(null, 'GRAAS has not issued this certificate yet.'); end if;
  else return private.err(null, 'Unknown certificate.'); end if;
  return jsonb_build_object('ok', true);
end $$;

do $do$
declare s text; t text;
begin
  -- a file is kept while it is the logo, or waits for a decision
  s := pg_get_functiondef('private.file_held(text, text)'::regprocedure);
  t := replace(s, $a$where c.letter_path = p_name))$a$, $b$where p_name in (c.letter_path, c.logo_path)))$b$);
  if t = s then raise exception 'file_held 1'; end if; s := t;
  t := replace(s, $a$r.after ->> 'path' = p_name)$a$, $b$r.after ->> 'path' = p_name or r.after ->> 'logo' = p_name)$b$);
  if t = s then raise exception 'file_held 2'; end if;
  execute t;

  -- a withdrawn chapter certificate opens the logo again
  s := pg_get_functiondef('public.staff_chapter_certificate(uuid, text, text)'::regprocedure);
  t := replace(s, 'set certificate_issued_at = null, certificate_requested_at = null,', 'set certificate_issued_at = null, certificate_opened_at = null, certificate_requested_at = null,');
  if t = s then raise exception 'staff_chapter_certificate'; end if;
  execute t;

  -- after that, a new logo is a request like any other chapter detail
  s := pg_get_functiondef('public.change_request_save(text, jsonb, text, text)'::regprocedure);
  t := replace(s, $a$    if char_length(btrim(coalesce(p_reason, ''))) < 5 then return private.err('reason', 'Tell GRAAS why, in a few words. For example: a new principal has joined.'); end if;$a$,
$b$    if p_after ? 'logo' then
      if c.certificate_opened_at is null then return private.err(null, 'The chapter certificate is not generated yet, so you can change the logo yourself under Certificates.'); end if;
      v := p_after ->> 'logo';
      if v is not distinct from c.logo_path then return private.err(null, 'Nothing is different yet. Choose the new logo first.'); end if;
      if v is not null and (v !~ ('^' || c.id || '/new-logo-[0-9]{10,16}\.(png|jpg)$') or not private.file_there('chapter-docs', v)) then return private.err(null, 'The logo did not finish uploading. Please try again.'); end if;
      return private.new_change('chapter', c.id, u, jsonb_build_object('logo', c.logo_path), jsonb_build_object('logo', v), p_reason);
    end if;
    if char_length(btrim(coalesce(p_reason, ''))) < 5 then return private.err('reason', 'Tell GRAAS why, in a few words. For example: a new principal has joined.'); end if;$b$);
  if t = s then raise exception 'change_request_save'; end if;
  execute t;

  s := pg_get_functiondef('public.change_request_cancel(uuid)'::regprocedure);
  t := replace(s, $a$'path', r.after ->> 'path',$a$, $b$'path', coalesce(r.after ->> 'path', r.after ->> 'logo'),$b$);
  if t = s then raise exception 'change_request_cancel'; end if;
  execute t;

  -- a chapter login has no member area, so its photo and details are corrected in the chapter console
  s := pg_get_functiondef('private.change_link(text, uuid)'::regprocedure);
  t := replace(s, $a$when p_kind in ('letter', 'chapter') then 'chapter'$a$, $b$when p_kind in ('letter', 'chapter') then 'chapter'
    when p_kind in ('details', 'photo') and not exists (select 1 from public.memberships m where m.user_id = p_target)
      and exists (select 1 from public.chapters c where c.head_user = p_target and c.removed_at is null) then 'chapter?tab=details'$b$);
  if t = s then raise exception 'change_link'; end if;
  execute t;

  s := pg_get_functiondef('public.staff_change_decide(uuid, boolean, text)'::regprocedure);
  t := replace(s, $a$    elsif r.kind = 'chapter' then
      begin$a$, $b$    elsif r.kind = 'chapter' then
      if a ? 'logo' then
        if a ->> 'logo' is not null and not private.file_there('chapter-docs', a ->> 'logo') then return private.err(null, 'The new logo is missing. Decline this and ask for it again.'); end if;
        update public.chapters set logo_path = a ->> 'logo', logo_at = case when a ->> 'logo' is not null then now() end where id = r.target;
        if r.before ->> 'logo' is not null then files := files || jsonb_build_array(jsonb_build_object('bucket', 'chapter-docs', 'path', r.before ->> 'logo')); end if;
      end if;
      begin$b$);
  if t = s then raise exception 'staff_change_decide 1'; end if; s := t;
  t := replace(s, $a$  elsif r.kind = 'letter' then
    files :=$a$, $b$  elsif r.kind = 'chapter' and a ->> 'logo' is not null then
    files := files || jsonb_build_array(jsonb_build_object('bucket', 'chapter-docs', 'path', a ->> 'logo'));
  elsif r.kind = 'letter' then
    files :=$b$);
  if t = s then raise exception 'staff_change_decide 2'; end if;
  execute t;
end $do$;

-- Files: a logo may be uploaded while it is open, a new one for approval after that.
alter policy chapter_docs_insert on storage.objects with check (
  bucket_id = 'chapter-docs' and not private.file_held(bucket_id, name) and private.folder_room('chapter-docs', (storage.foldername(name))[1], 25)
  and (storage.foldername(name))[1] in (select c.id::text from public.chapters c where c.head_user = (select auth.uid())
        and (c.status in ('draft', 'rejected')
          or (c.status = 'approved' and (name ~ '/new-letter-[0-9]{10,16}\.(pdf|jpg|png)$' or name ~ '/new-logo-[0-9]{10,16}\.(jpg|png)$'
              or (c.certificate_opened_at is null and name ~ '/logo-[0-9]{10,16}\.(jpg|png)$'))))));
alter policy chapter_docs_new_delete on storage.objects using (
  bucket_id = 'chapter-docs' and name ~ '/(new-letter|new-logo|logo)-[0-9]+\.[a-z]+$' and not private.file_held(bucket_id, name)
  and (private.is_staff(array['chapter_manager', 'membership_desk']::public.staff_role[])
    or (storage.foldername(name))[1] in (select c.id::text from public.chapters c where c.head_user = (select auth.uid()))));

-- Emails: say what comes next.
update public.message_templates set body = replace(body, 'You can print both or save them as PDFs from the chapter console.',
    E'Open them from the chapter console, then print them or save them as PDFs.\n\nThe first time, you are asked for the logo of the institution and for your photo. Please keep both ready: once a certificate is generated, they change only with GRAAS approval.')
 where event = 'chapter_certificate' and channel = 'email';
update public.message_templates set body = replace(body, 'You can print it or save it as a PDF from the chapter console.',
    E'Open it from the chapter console, then print it or save it as a PDF.\n\nThe first time, you are asked for your photo. Please keep it ready: once the certificate is generated, it changes only with GRAAS approval.')
 where event = 'coordinator_certificate' and channel = 'email';

revoke all on function public.chapter_set_logo(text), public.certificate_generate(text, boolean) from public, anon;
grant execute on function public.chapter_set_logo(text), public.certificate_generate(text, boolean) to authenticated;
