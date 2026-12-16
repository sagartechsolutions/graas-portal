# Database migrations

Applied to the `graas-portal` Supabase project, in order:

| Name | In this folder | What it adds |
| --- | --- | --- |
| `foundation` | `0001_foundation.sql` | profiles, staff, plans, settings, leads, audit log |
| `updates_gallery` | `0002_updates_gallery.sql` | posts, gallery items, `media` bucket |
| `membership_tables` | recorded in Supabase | memberships, orders, payment events, refunds, coupons, policies, tickets, access rules |
| `membership_functions` | recorded in Supabase | quotes, sign-up, activation, payments, refunds, gateway keys, staff actions, dashboard |
| `messaging` | `0005_messaging.sql` | message queue, one-time codes, verification flags, event triggers, daily reminders (pg_cron), instant sending (pg_net), message settings and broadcast |
| `message_templates` and `messaging_channels` | `0006_message_templates.sql` | the wording of every email and WhatsApp message; which code channels work |
| `messaging_fee_not_announced` | `0007_…` (note) | "fee coming soon" messages, "payment open" when a fee is first set, plan names in messages |
| `security_pin` | `0008_security_pin.sql` (note) | 6-digit PIN for changing payment and messaging keys |
| `membership_terms`, `order_term_label` | `0009_membership_terms.sql` (note) | 1, 3, 5 year and lifetime (10 year) memberships with their own discounts |
| `member_details_and_photos` | `0010_member_details_and_photos.sql` | gender, course, branch, year; parent or guardian for under-18s (no age bar); dropdown lists in `site_settings.profile_options`; private `member-photos` bucket |
| `membership_type_change` | `0011_membership_type_change.sql` | change requests after payment, staff approval with a fee difference, `change` orders, messages |
| `fix_profile_save_status_list` | (note) | 25 Nov: profile save no longer names a status (`expired`) that does not exist, which had made every save fail |
| `school_students_and_series` | `0012_school_students_and_series.sql` | typed text for "Other" course or branch; free School Student plan (only through a school chapter); member number series per plan (`GRAAS-STU-26-00001`, `SCH`, `PRO`, `INS`, `IND`) |
| `chapters` | `0013_chapters.sql` | college chapters (branch-wise, 15 free seats, at least 10 students, principal's letter) and school chapters; private `chapter-docs` bucket; coordinator and staff functions; public chapter list |
| `chapter_payments_logins_messages` | `0014_chapter_payments_logins_messages.sql` | chapter seat orders, automatic student logins (claimed and set up by `notify` and `portal`), quiet set-up, chapter emails, chapters in my_account, verify and the dashboard |
| `pledge_profiles_roles`, `opportunities`, `events_sessions`, `expert_sessions_choose_model`, `expert_signup`, `admin_controls` | `0016` to `0019` | pledge and career profiles, opportunities, events and experts, admin controls (25 Nov) |
| `whatsapp_inbox_and_reminders_1`, `_2`, `_3` | recorded in Supabase | 25 Nov afternoon: WhatsApp inbox (`wa_threads`, `wa_messages`), delivery and read status, Meta app secret and verify token, automatic reply, event reminders by email and WhatsApp, WhatsApp rows for event and opportunity messages. The session that wrote them lost its copy of the code; the admin screens were rebuilt from the live site on 26 Nov. The `whatsapp-webhook` and `whatsapp-admin` functions (version 1) are deployed but their source is not in this folder yet: copy it with the Supabase connector's get_edge_function. |
| `public_profiles_documents` | `0021_public_profiles_documents.sql` | 26 Nov: public profile switch, resume settings, cover, view count; QR page data (`member_public`); member documents (resume, certificates) in the private `member-docs` bucket with GRAAS verification; school students cannot apply to host |
| `resume_brand_skills_public_stats` | `0022_resume_brand_skills_public_stats.sql` | 26 Nov: GRAAS mark on resumes (on by default), resume skills limited to 12, live member numbers for About (off by default) |
| `international_members` | `0023_international_members.sql` | 26 Nov: country on profiles; mobile numbers from any country (10 digits for India, otherwise country code + number); WhatsApp adds 91 only to Indian mobiles |
| `security_hardening` | `0024_security_hardening.sql` | 26 Nov: lookup limits per connection (150 an hour, 600 a day); initials only for young members in public verification; visitors can call only the public lookups and read only public tables; direct writes only where admin screens edit rows; .doc uploads removed |
| `school_student_logins` | `0031_school_student_logins.sql` | 16 Dec: school students sign in with a simple user ID (`aarav.patil`, stored as `<id>@student.graas.org.in`, an address that never receives mail); optional contact email that many students may share (`contact_email`); login slips for coordinators and staff; staff add school students directly; school students counted as students; free Student members in school moved to School Student with their numbers unchanged |
| `robo_lab` | `0032_robo_lab.sql` | 16 Dec: first name shown on the check page for young members (other names stay initials); GRAAS Robo Lab for school students (`private.lab_players`, `private.lab_progress`, `lab_state`, `lab_robot`, `lab_finish`, `lab_day`), certificate number `GRAAS-RL-…`, shown on the check page and in the staff record |
| `engagement_1_points_rewards`, `engagement_2_quizzes_skill_awards_chat`, `engagement_3_staff_experts_chapters_quizzes`, `engagement_4_staff_rewards_awards_access` | `0033_engagement.sql` (applied in four parts) | 16 Dec: quizzes made by staff (`staff_quiz*`, `my_quizzes`, `quiz_start`, `quiz_submit`), Skill Series for college students (`skill_state`, `skill_finish`), invite codes with points and rewards (`my_rewards`, `claim_referral`, `reward_claim`, `staff_reward*`, point rules in `site_settings.rewards`), awards (`staff_award*`, `my_awards`), expert review and chat (`staff_expert*`, `expert_chat`, `expert_send`), chapter certificate approval (`staff_chapter_certificate`, `chapter_request_certificate`), `verify_certificate` for `GRAAS-AWD-`, `GRAAS-QZ-` and `GRAAS-SK-` numbers, waiting counts (`staff_todo`), new names for the kinds of update |
| `locks_1_requests`, `locks_2_staff`, `locks_3_members_files_chapters_free_seats`, `locks_4_experts_events_certificates_history` | `0034_locks_and_change_requests.sql` (applied in four parts) | 17 Dec: important details are fixed after approval (`private.lock_level`, `private.hold_locked`); owners send change requests and GRAAS decides (`private.change_requests`, `change_request_save`, `my_changes`, `staff_changes`, `staff_change_decide`), staff can ask for a correction, photo or letter (`private.change_asks`, `staff_ask_change`); storage rules stop photos, verified documents and approved letters being swapped; approved experts and published events change only through a request; a free seat is used once GRAAS approves the student and stays used for the chapter year whatever happens to the student (`private.free_slots`, `private.free_slots_json`, `staff_chapter_slots`); a seat that was never approved goes to the next student (`private.rebalance_seats`); random user IDs for school students; `GRAAS-PC-` numbers on the check page; fewer points for free members (`invite_free`); old and new values in the change history |
| `coordinator_certificates` | `0035_coordinator_certificates.sql` | 17 Dec: a certificate for the coordinator of a chapter (`private.coordinator_certificates`, number `GRAAS-CC-…`), issued together with the chapter certificate or on its own (`staff_chapter_certificate` with `coordinator_issue` and `coordinator_withdraw`, `staff_coordinator_certificate`), shown in the chapter console, the staff record and the check page; it follows approved corrections and ends by itself when GRAAS appoints another coordinator |
| `certificate_pictures` | `0036_certificate_pictures.sql` | 17 Dec: logo of the college or school on the chapter certificate (`chapters.logo_path`, `chapter_set_logo`) and photo of the coordinator on theirs; the coordinator generates each certificate once GRAAS has issued it (`certificate_generate`, `chapters.certificate_opened_at`, `coordinator_certificates.opened_at`), with the picture or on purpose without it; from then on a new logo is a change request of kind `chapter` with the field `logo`, and a new photo one of kind `photo`; withdrawing a certificate opens the picture again |

Rows marked "recorded in Supabase" or "(note)" were applied through the Supabase connector (24 and 25 Nov 2026). Their full SQL is stored in the project's
migration history (`supabase_migrations.schema_migrations`). To copy them into this folder, run
`supabase migration fetch` with the Supabase CLI linked to the project.

Edge functions live in `supabase/functions`: `portal` (accounts, codes, password reset, Razorpay orders and refunds,
staff account tools, message tests, Meta template sync), `razorpay-webhook`, and `notify` (sends queued messages; called
by the database through pg_net and every two minutes by pg_cron, with a key kept in `private.app_secrets`; it also sets up
logins for approved chapter students). `portal` and `notify` import `_shared/messaging.ts` (Brevo email and Meta WhatsApp)
and `_shared/provision.ts` (chapter student logins). All are deployed with JWT checking off because
each does its own checks. `whatsapp-webhook` (Meta delivery reports and incoming messages, checked against the Meta app
secret) and `whatsapp-admin` (template sync, number registration, business profile, inbox replies; staff only) use
`_shared/messaging.ts` too. `portal` and `whatsapp-admin` answer browsers only from https://graas.org.in.

**Rule since 0024:** new tables and functions in `public` start closed to visitors who are not signed in. A new public
lookup needs `grant execute on function ... to anon`, a new public table needs `grant select ... to anon`, and a table the
admin screens write directly needs an explicit `grant insert/update/delete ... to authenticated`. Row level security stays
on every table either way.
