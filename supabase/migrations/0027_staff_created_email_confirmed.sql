-- 0027 Logins made by GRAAS staff count as email-confirmed (14 Dec 2026, Sagar's request).
--
-- Before: a member added from Admin (or a chapter coordinator opened by staff) got the login ID and a first password
-- by email, signed in with it, and was then still asked to "Confirm your email" with a 6-digit code.
-- Now: the first password is only ever sent to that email address (staff never see it), so signing in with it and
-- setting a new password proves the person reads that inbox. The email counts as confirmed at that moment, and the
-- confirmation card no longer appears. Self sign-ups are unchanged: they still confirm with a code before the
-- account is created.

-- 1. Setting the first password also confirms the address the login email went to -------------------------------
create or replace function public.svc_first_password_done(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.profiles p
     set must_change_password = false,
         accepted_terms_at = coalesce(p.accepted_terms_at, now()),
         email_verified_at = case
           when p.email_verified_at is null and exists (
             select 1 from public.messages x
              where x.user_id = p.id and x.channel = 'email' and x.status = 'sent'
                and x.event in ('account_login', 'chapter_member_login')
                and lower(x.to_addr) = lower(p.email))
           then now() else p.email_verified_at end
   where p.id = p_user and p.must_change_password;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke execute on function public.svc_first_password_done(uuid) from public, anon, authenticated;
grant execute on function public.svc_first_password_done(uuid) to service_role;

-- 2. Members already added by staff who have signed in with their emailed password ------------------------------
-- (On 14 Dec 2026 this was two active members.) Their memberships are active, so no payment email follows.
update public.profiles p
   set email_verified_at = now()
 where p.email_verified_at is null
   and not p.must_change_password
   and exists (
     select 1 from public.messages x
      where x.user_id = p.id and x.channel = 'email' and x.status = 'sent'
        and x.event in ('account_login', 'chapter_member_login')
        and lower(x.to_addr) = lower(p.email));
