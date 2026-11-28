-- 0026 Receipt links (28 Nov 2026, Sagar's report).
--
-- Before: the "Download receipt" button in the payment email used the same link as the rest of the message, so a
-- session listing fee receipt opened the Expert studio, and a ticket receipt opened Events. The staff copy of the
-- email pointed at the member's pages too.
-- Now: the member's "Payment received" email opens Payments in their account (chapter seat receipts stay in the
-- chapter console, where chapter logins keep them). Staff copies open Admin, Payments and refunds.
-- Failed-payment emails keep their link: that is where the person pays again.

create or replace function private.msg_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v jsonb; p public.profiles; v_plan text; v_receipt text; v_admin text := 'https://graas.org.in/admin?tab=payments';
begin
  v_plan := case when new.chapter_id is not null
                 then 'GRAAS chapter membership for ' || coalesce(new.seats, 0) || case when coalesce(new.seats, 0) = 1 then ' student' else ' students' end
                 when new.event_id is not null then coalesce(new.plan_name, 'GRAAS event')
                 else coalesce(new.plan_name || ' membership', 'GRAAS membership') || coalesce(', ' || nullif(new.term_label, '1 year'), '') end;
  v := jsonb_build_object(
    'amount', private.inr(new.total_paise),
    'plan', v_plan,
    'receipt_no', coalesce(new.receipt_no, ''),
    'paid_on', private.fmt_date((coalesce(new.paid_at, now()) at time zone 'Asia/Kolkata')::date),
    'reason', coalesce(nullif(trim(new.failure_reason), ''), 'The bank or payment app declined it.'),
    -- Where to go next (used by the failed-payment email: the place to pay again).
    'link', case when new.chapter_id is not null then 'https://graas.org.in/chapter'
                 when new.event_id is not null and new.registration_id is null then 'https://graas.org.in/studio'
                 when new.event_id is not null then 'https://graas.org.in/account?tab=events'
                 else 'https://graas.org.in/account' end);
  -- Where the receipt is kept.
  v_receipt := case when new.chapter_id is not null then 'https://graas.org.in/chapter' else 'https://graas.org.in/account?tab=payments' end;
  select * into p from public.profiles where id = new.user_id;
  if new.status = 'paid' and old.status is distinct from 'paid' and new.total_paise > 0 then
    perform private.enqueue(new.user_id, 'payment_received', v || jsonb_build_object('link', v_receipt), 'paid:' || new.id);
    perform private.enqueue_staff('staff_payment_received', v || jsonb_build_object(
      'link', v_admin,
      'applicant', coalesce(p.full_name, new.payer_name, ''), 'applicant_email', coalesce(p.email, new.payer_email, ''),
      'kind', case when new.chapter_id is not null then 'chapter seats' when new.event_id is not null and new.registration_id is null then 'session listing fee'
                   when new.event_id is not null then 'event ticket' when new.purpose = 'change' then 'membership type change'
                   when new.kind = 'renewal' then 'renewal' else 'new membership' end));
  elsif new.status = 'failed' and old.status = 'created' then
    perform private.enqueue(new.user_id, 'payment_failed', v);
  end if;
  if new.needs_review and not coalesce(old.needs_review, false) then
    perform private.enqueue_staff('staff_payment_review', v || jsonb_build_object(
      'link', v_admin,
      'applicant', coalesce(p.full_name, new.payer_name, ''), 'note', coalesce(new.review_note, '')));
  end if;
  return null;
end $$;
