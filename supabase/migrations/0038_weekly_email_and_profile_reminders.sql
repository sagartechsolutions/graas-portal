-- 0038 Weekly email for members and chapter coordinators, reminders to complete the profile, and event invitations
--      that staff send by hand.
--
-- * Every morning at 10:00 (India) `private.run_engage()` runs. On the chosen weekday it queues one weekly email for each
--   active member and each coordinator of an approved chapter. Every day it queues the profile reminders that are due:
--   the day after joining, then 7 and 14 days later, three at most, and only while something is missing. Together that is
--   at most two automatic emails a week for one person.
-- * Nobody is asked to do what they have already done, and a feature is shown to a person only once.
-- * Events and webinars are never promoted automatically. Staff press "Tell members" on an approved event: an invitation
--   now, a place in the next weekly email, or both. People who are registered, or cannot attend, are left out.
-- * A robotics question opens each weekly email; the answer is on the website (/question), no sign-in needed.
-- * These emails share Brevo's daily limit with sign-in codes and receipts. `private.news_room()` holds them back so that
--   codes and receipts always have room; what does not fit goes out the next day.
-- * Every one of these emails carries a personal link that stops them (`news_stop`). Codes, receipts and account notices
--   are not affected.
-- * Nothing automatic is sent until the two switches are turned on in Admin (Messages, Weekly email and reminders).

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Settings, stop links and the features shown one at a time
-- ---------------------------------------------------------------------------------------------------------------
insert into public.site_settings (key, value, is_public)
values ('engage', jsonb_build_object('weekly', false, 'day', 1, 'note', '', 'reminders', false, 'daily_limit', 300), false)
on conflict (key) do nothing;

create or replace function private.engage() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('weekly', false, 'day', 1, 'note', '', 'reminders', false, 'daily_limit', 300)
         || coalesce((select value from public.site_settings where key = 'engage'), '{}'::jsonb)
$$;

create table if not exists private.engage_state (k text primary key, at timestamptz not null default now());
alter table private.engage_state enable row level security;

create table if not exists private.news_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
alter table private.news_links enable row level security;

create or replace function private.news_link(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  insert into private.news_links (user_id) values (p_user) on conflict (user_id) do nothing;
  select token into v from private.news_links where user_id = p_user;
  return 'https://graas.org.in/unsubscribe?t=' || v;
end $$;

create table if not exists private.spotlights (
  k text primary key,
  who text[] not null,
  sort int not null default 100,
  title text not null,
  body text not null,
  label text not null,
  link text not null check (link like 'https://graas.org.in/%'),
  is_on boolean not null default true
);
alter table private.spotlights enable row level security;

insert into private.spotlights (k, who, sort, title, body, label, link) values
('prolab', '{college,professional}', 10, 'Work on a robot arm in the Robo Lab',
 'Five working benches on your screen: robot arm, motor control, PLC logic, machine vision and a complete robot cell. Finish all five and your certificate is ready.',
 'Open the Robo Lab', 'https://graas.org.in/account?tab=prolab'),
('resume', '{college,professional}', 20, 'Turn your profile into a resume',
 'Fill your career profile once, then choose one of six designs. You get a clean PDF with a QR code that a company can check on the GRAAS website.',
 'Make my resume', 'https://graas.org.in/account?tab=resume'),
('skills', '{college}', 30, 'Take the GRAAS Skill Series',
 'Five short parts: robots, sensing, PLC, drives and robot software. Read the notes, answer six questions in each part, and earn a certificate at the end.',
 'Start the Skill Series', 'https://graas.org.in/account?tab=skills'),
('match', '{college,professional}', 40, 'Tell us what you are looking for',
 'Choose internships, jobs, projects or mentoring in your career profile, and add your skills. When a company posts on GRAAS, it is shown the members who match best.',
 'Update my career profile', 'https://graas.org.in/account?tab=career'),
('documents', '{college,professional}', 50, 'Get your certificates verified',
 'Upload your course and workshop certificates and ask GRAAS to check them. Verified certificates carry a green badge on your profile.',
 'Upload a certificate', 'https://graas.org.in/account?tab=documents'),
('invite', '{college,professional,org}', 60, 'Invite someone and earn points',
 'Share your personal link. When the person you invite becomes an active member, points are added to your account.',
 'Get my invite link', 'https://graas.org.in/account?tab=invite'),
('public', '{college,professional}', 70, 'Let your QR code speak for you',
 'Switch on your public profile. The QR code on your ID card and resume then opens your skills, projects and verified certificates.',
 'Open my profile', 'https://graas.org.in/account?tab=home'),
('host', '{college,professional,org}', 80, 'Teach what you know',
 'Host a webinar, lecture or workshop for GRAAS members. Send your topic from your account and the GRAAS team reviews it with you.',
 'Suggest a session', 'https://graas.org.in/account?tab=host'),
('chapter', '{college}', 90, 'Start a GRAAS chapter in your branch',
 'A chapter needs at least 10 students and a coordinator from your college, preferably a faculty member. The first 15 student memberships are free.',
 'See how it works', 'https://graas.org.in/chapters'),
('card', '{college,professional,school}', 100, 'Carry your GRAAS ID card',
 'Your ID card and membership certificate are in your account. Each has a QR code that anyone can scan to check your membership.',
 'Open my ID and certificates', 'https://graas.org.in/account?tab=certificates'),
('lab', '{school}', 10, 'Build your own robot in the Robo Lab',
 'Five series: build a robot, sensors, circuits, coding and the robot arm. You can play in English, Marathi or Hindi. Finish all five for your certificate of participation.',
 'Open the Robo Lab', 'https://graas.org.in/account?tab=lab'),
('lab_day', '{school}', 20, 'Answer the question of the day',
 'There is a new robotics question in the Robo Lab every day. It takes a minute, and the answer comes with the reason.',
 'See today''s question', 'https://graas.org.in/account?tab=lab'),
('org_post', '{org}', 10, 'Post an internship, project or job',
 'Write the post once. After GRAAS approves it, members can apply, and you see the five members whose skills match best.',
 'Write a post', 'https://graas.org.in/account?tab=opportunities'),
('org_page', '{org}', 20, 'Show members who you are',
 'Add your logo, sector, focus areas and a few lines about your work. Members read this page before they apply to you.',
 'Open our page', 'https://graas.org.in/account?tab=career'),
('c_profiles', '{chapter}', 10, 'Finish profiles together',
 'Keep 15 minutes after a lecture. Students open their account on the phone and add a photo, a headline and five skills. Their ID cards are ready as soon as the photo and details are in.',
 'Open my students', 'https://graas.org.in/chapter?tab=students'),
('c_lab', '{chapter}', 20, 'Run a Robo Lab hour',
 'Let each student take one bench in the Robo Lab (robot arm, motor control, PLC, vision or robot cell) and explain it to the group.',
 'Open my chapter', 'https://graas.org.in/chapter'),
('c_event', '{chapter}', 30, 'Announce a chapter event',
 'A quiz, a line-follower race or a talk by a senior student is enough to start. Send it from your console; after GRAAS approves it, members can register. Mark attendance and the participation certificates are ready.',
 'Plan an event', 'https://graas.org.in/chapter?tab=events'),
('c_expert', '{chapter}', 40, 'Ask a faculty member to host a session',
 'A lecture from your college can reach members everywhere. Faculty apply once as a GRAAS expert and then send their session.',
 'How hosting works', 'https://graas.org.in/experts'),
('c_branch', '{chapter}', 50, 'Help another branch start its chapter',
 'Chapters are formed branch by branch. Share your invite link with a colleague in another department.',
 'Get my invite link', 'https://graas.org.in/chapter?tab=invite')
on conflict (k) do nothing;

-- The question of the week. Everyone in a group gets the same one, so chapters can talk about it.
create table if not exists private.week_questions (
  id int primary key,
  who text not null check (who in ('member', 'school')),
  question text not null,
  options text[] not null,
  answer int not null,
  reason text not null,
  check (answer between 1 and cardinality(options))
);
alter table private.week_questions enable row level security;
insert into private.week_questions (id, who, question, options, answer, reason) values
(1, 'member', 'Why is an emergency stop contact wired normally closed?', array['It is easier to press', 'It makes the PLC faster', 'A broken wire then stops the machine', 'It uses less copper'], 3, 'Loss of signal means stop. That is the fail-safe choice.'),
(2, 'member', 'Which sensor should detect a steel bracket 4 mm away in an oily machine?', array['Microphone', 'Colour camera', 'Inductive proximity sensor', 'Ultrasonic sensor'], 3, 'Inductive sensors react to metal and are not bothered by oil or dust.'),
(3, 'member', 'What is the usual order of a PLC scan?', array['Run program, read inputs, stop', 'Write outputs, read inputs, run program', 'Read outputs, write inputs, run program', 'Read inputs, run program, write outputs'], 4, 'The program works on a snapshot of the inputs taken at the start of the scan.'),
(4, 'member', 'A motor gives 2 Nm at 3,000 rpm through an ideal 10 to 1 gearbox. What comes out?', array['2 Nm at 300 rpm', '0.2 Nm at 30,000 rpm', '20 Nm at 3,000 rpm', '20 Nm at 300 rpm'], 4, 'Torque rises and speed falls by the same ratio. The power stays the same.'),
(5, 'member', 'In ROS 2, which one suits a camera that sends images all the time?', array['A launch file', 'A service', 'A parameter', 'A topic'], 4, 'Topics carry continuous streams from publishers to subscribers.'),
(6, 'member', 'You know all joint angles and want the tool position. What do you compute?', array['Path planning', 'Forward kinematics', 'Jacobian inverse', 'Inverse kinematics'], 2, 'Forward kinematics goes from joint values to tool pose and gives exactly one answer.'),
(7, 'member', 'You must sense water level through the wall of a plastic tank. Which sensor fits?', array['Inductive sensor', 'Thermocouple', 'Capacitive sensor', 'Limit switch'], 3, 'A capacitive sensor reacts to the change caused by the water behind a thin plastic wall.'),
(8, 'member', 'How many degrees of freedom does an arm need to reach any position and any orientation in its workspace?', array['Six', 'Three', 'Two', 'Four'], 1, 'Three set the position and three set the orientation of the tool.'),
(9, 'member', 'A stepper motor has a 1.8 degree step. How many full steps make one turn?', array['200', '100', '360', '180'], 1, '360 divided by 1.8 is 200.'),
(10, 'member', 'Which ROS 2 feature suits "drive to the kitchen" with progress and the option to cancel?', array['A parameter', 'A package', 'An action', 'A topic'], 3, 'Actions are for long tasks. They give feedback and can be cancelled.'),
(11, 'member', 'A robot with a payload rating of 10 kg carries a 3 kg gripper. What is the heaviest part it should lift?', array['7 kg', '13 kg', '3 kg', '10 kg'], 1, 'The payload rating includes everything mounted on the flange, so the gripper counts.'),
(12, 'member', 'After a power cut a machine must know its position without homing. Which encoder do you choose?', array['Reed switch', 'Absolute encoder', 'Tachogenerator', 'Incremental encoder'], 2, 'An absolute encoder has a unique code for every position.'),
(13, 'member', 'A sensor pulse lasts 2 ms and the PLC scan is 10 ms. What can happen?', array['The sensor will burn', 'The PLC may miss the pulse', 'The output turns on by itself', 'The PLC will always see it twice'], 2, 'Use a fast counter, an interrupt input or a pulse stretcher.'),
(14, 'member', 'A four-pole induction motor runs on 50 Hz. What is its synchronous speed?', array['3,000 rpm', '1,000 rpm', '750 rpm', '1,500 rpm'], 4, 'Synchronous speed is 120 times the frequency divided by the number of poles.'),
(15, 'member', 'What does SLAM do?', array['Builds a map and finds the robot''s position on it together', 'Charges the battery', 'Stores videos in the cloud', 'Makes motors run silently'], 1, 'It stands for simultaneous localisation and mapping.'),
(16, 'member', 'Which robot type is best known for very fast pick and place of light items?', array['Gantry robot', 'Cylindrical robot', 'Delta (parallel) robot', 'Six-axis welding robot'], 3, 'Its motors sit on the fixed base, so the moving arms are light and quick.'),
(17, 'member', 'An incremental encoder gives 1,000 pulses per turn and is read in x4 (quadrature) mode. How many counts per turn?', array['250', '1,000', '2,000', '4,000'], 4, 'Counting both edges of both channels gives four counts for each pulse.'),
(18, 'member', 'Which standard defines PLC programming languages such as ladder and structured text?', array['ISO 9001', 'ISO 14001', 'IEC 61131-3', 'IEEE 802.11'], 3, 'Part 3 of IEC 61131 is about programming languages.'),
(19, 'member', 'How does a VFD change the speed of an induction motor?', array['By heating the rotor', 'By changing the supply frequency, with the voltage', 'By adding a gearbox', 'By changing the number of poles'], 2, 'Keeping voltage and frequency in proportion keeps the magnetic flux steady.'),
(20, 'member', 'Why does wheel odometry drift?', array['Small errors, such as wheel slip, add up over distance', 'The battery is full', 'Wheels get heavier', 'The map is too large'], 1, 'Nothing in odometry alone corrects the error, so it only grows.'),
(21, 'member', 'What happens near a singularity?', array['The gripper opens', 'The payload doubles', 'A small tool movement may need very high joint speed', 'The robot loses power'], 3, 'Two axes line up, one direction of motion is lost, and joint speeds can shoot up.'),
(22, 'member', 'About how large is one step of a 12-bit input over 0 to 10 V?', array['24 mV', '0.24 V', '10 mV', '2.4 mV'], 4, '10 V divided by 4,096 steps is about 2.44 mV.'),
(23, 'member', 'What is the main job of SCADA?', array['Design mechanical parts', 'Collect data, show it and supervise many machines across a site', 'Replace every sensor', 'Drive a single motor'], 2, 'Real-time control stays in the PLC. SCADA supervises.'),
(24, 'member', 'About how much force does a 50 mm cylinder give at 6 bar (0.6 MPa) while pushing?', array['118 N', '1,180 N', '11,800 N', '300 N'], 2, 'Area is about 1,963 square mm. Multiplied by 0.6 N per square mm, it is about 1,180 N.'),
(25, 'member', 'Which sensors are often joined in a Kalman filter for a mobile robot?', array['Wheel encoders and an IMU', 'A lamp and a buzzer', 'Two batteries', 'A printer and a keyboard'], 1, 'Each covers the weakness of the other, which gives a better estimate than either alone.'),
(26, 'member', 'SCARA robots are stiff in the vertical direction and compliant in the horizontal plane. Which job suits them best?', array['Inserting parts straight down on a flat assembly line', 'Welding a car body from all sides', 'Painting a curved hull', 'Walking on stairs'], 1, 'That mix lets the part find its hole sideways while the robot pushes firmly down.'),
(27, 'member', 'Which lighting gives the cleanest outline to measure the diameter of a ring?', array['Backlight', 'Room light', 'Low-angle light', 'Coloured spotlight from the top'], 1, 'A light behind the part makes a dark, sharp silhouette.'),
(28, 'member', 'An HMI is:', array['A high-power motor inverter', 'The operator''s screen for a machine', 'A type of gearbox', 'A network cable'], 2, 'HMI stands for human machine interface.'),
(29, 'member', 'What protects a transistor that switches a relay coil?', array['A second relay', 'A bigger heatsink only', 'A flyback diode across the coil', 'A resistor in the earth wire'], 3, 'When the coil is switched off it makes a voltage spike. The diode gives the current a path.'),
(30, 'member', 'A model is 99% right on training images but 70% on new ones. What is this called?', array['Overfitting', 'Underfitting', 'Calibration', 'Quantisation'], 1, 'It remembered the examples instead of learning the pattern.'),
(101, 'school', 'What are the three steps almost every robot repeats?', array['Start, stop, charge', 'Lift, lower, return', 'Sense, think, act'], 3, 'It reads its sensors, its controller decides, and its motors act. Then the loop begins again, many times a second.'),
(102, 'school', 'An ultrasonic sensor measures distance by timing what?', array['The echo of a sound pulse', 'The colour of the object', 'The weight of the object'], 1, 'Distance = speed of sound × time ÷ 2. We divide by 2 because the sound goes there and comes back.'),
(103, 'school', 'What is the unit of electric current?', array['Ampere', 'Volt', 'Ohm'], 1, 'Current is measured in amperes, voltage in volts and resistance in ohms.'),
(104, 'school', 'What is an algorithm?', array['A clear set of steps that solves a problem', 'A type of robot', 'A computer virus'], 1, 'A recipe is an algorithm for cooking. A program is an algorithm written so that a computer can follow it.'),
(105, 'school', 'How many degrees of freedom does a typical industrial robot arm have?', array['6', '1', '20'], 1, 'Three to reach any point in its working space and three more to turn the tool to any angle.'),
(106, 'school', 'What is an actuator?', array['A part that turns energy into movement', 'A part that stores the program', 'A part that measures light'], 1, 'Motors, hydraulic cylinders and solenoids are all actuators. They are the muscles of a robot.'),
(107, 'school', 'How does an infrared line sensor find a black line on a white floor?', array['Black reflects less infrared light than white', 'Black is colder than white', 'Black makes an echo'], 1, 'The sensor shines infrared light down and measures how much returns. Over black, very little returns.'),
(108, 'school', 'A 9 V battery is joined to a 450 Ω resistor. What is the current?', array['4050 A', '50 A', '0.02 A (20 mA)'], 3, 'Ohm''s law: I = V ÷ R = 9 ÷ 450 = 0.02 A, which is 20 milliamperes.'),
(109, 'school', 'Which of these repeats a block of steps?', array['Comment', 'Loop', 'Variable'], 2, 'Loops such as for and while repeat steps. A variable stores a value, and a comment is a note for people.'),
(110, 'school', 'What is a cobot?', array['A robot made only of copper', 'A broken robot', 'A robot designed to work safely beside people'], 3, 'Cobot is short for collaborative robot. It senses contact and stops or slows down.'),
(111, 'school', 'Which small computer board is often used to control student robots?', array['Bluetooth', 'Arduino', 'Breadboard'], 2, 'An Arduino is a microcontroller board. Bluetooth is a way to send data, and a breadboard only holds the wiring.'),
(112, 'school', 'Which sensor tells a drone how much it is tilting?', array['Gyroscope and accelerometer', 'Microphone', 'Moisture sensor'], 1, 'Together they are called an IMU. Your phone uses the same sensors to turn its screen.'),
(113, 'school', 'Why is a resistor put in series with an LED?', array['To make the battery last for ever', 'To change the LED''s colour', 'To limit the current'], 3, 'An LED has very little resistance of its own. Too much current would burn it out.'),
(114, 'school', 'distance = 8. The program says: IF distance < 10 THEN stop ELSE go. What does the robot do?', array['It goes', 'It stops', 'Nothing at all'], 2, '8 is less than 10, so the condition is true and the robot stops.'),
(115, 'school', 'What is a PLC used for?', array['Printing letters', 'Controlling machines in a factory', 'Playing music'], 2, 'A Programmable Logic Controller reads sensors and switches and controls motors and valves, all day, every day.'),
(116, 'school', 'Which base is best for a robot on loose sand and rubble?', array['Small hard wheels', 'A single caster wheel', 'Tracks'], 3, 'Tracks spread the weight over a large area, so the robot does not sink and keeps its grip.'),
(117, 'school', 'In farming, which sensor helps to save water?', array['Line sensor', 'Soil moisture sensor', 'Sound sensor'], 2, 'The system waters the field only when the soil is dry, so no water is wasted.'),
(118, 'school', 'Two bulbs are connected in parallel and one fails. What happens to the other?', array['It explodes', 'It also goes off', 'It keeps glowing'], 3, 'Each bulb has its own path in a parallel circuit. House wiring is parallel for this reason.'),
(119, 'school', 'What does a variable do in a program?', array['Stores a value that can change', 'Makes the program run faster', 'Deletes errors'], 1, 'For example, speed = 5 stores the number 5. The program can read it and change it later.'),
(120, 'school', 'What is it called when a computer works out the joint angles needed to reach a point?', array['Inverse kinematics', 'Photosynthesis', 'Evaporation'], 1, 'Inverse kinematics goes from the point to the joint angles. A robot arm does this every time it reaches for something.')
on conflict (id) do nothing;

create or replace function private.week_question_row(p_school boolean) returns private.week_questions
language sql stable security definer set search_path = '' as $$
  select q from private.week_questions q where q.who = case when p_school then 'school' else 'member' end
  order by q.id
  offset (greatest(0, (date_trunc('week', private.today())::date - date '2026-12-21') / 7)
          % (select count(*) from private.week_questions x where x.who = case when p_school then 'school' else 'member' end))
  limit 1
$$;
create or replace function private.question_section(p_school boolean, p_title text default 'Question of the week') returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when q.id is null then null else jsonb_build_object('type', 'question', 'kicker', p_title, 'title', q.question,
    'items', (select jsonb_agg(jsonb_build_object('t', o.t, 'link', 'https://graas.org.in/question?n=' || q.id || '&a=' || o.n) order by o.n) from unnest(q.options) with ordinality o(t, n))) end
  from private.week_question_row(coalesce(p_school, false)) q
$$;

/* Used by the page /question. The right answer and the reason come only after an answer is chosen. Nothing is stored. */
create or replace function public.week_question(p_id int default null, p_pick int default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare q private.week_questions;
begin
  if p_id is null then q := private.week_question_row(false); else select * into q from private.week_questions where id = p_id; end if;
  if q.id is null then return private.err(null, 'This question was not found.'); end if;
  return jsonb_build_object('ok', true, 'id', q.id, 'school', q.who = 'school', 'question', q.question, 'options', q.options)
    || case when p_pick between 1 and cardinality(q.options) then jsonb_build_object('pick', p_pick, 'right', p_pick = q.answer, 'answer', q.answer, 'reason', q.reason) else '{}'::jsonb end;
end $$;

-- What staff chose to promote, and when. An event is never promoted without a row here.
create table if not exists private.event_promos (
  event_id uuid primary key references public.events (id) on delete cascade,
  in_weekly boolean not null default false,
  sent_at timestamptz,
  by_staff uuid,
  updated_at timestamptz not null default now()
);
alter table private.event_promos enable row level security;

/* GRAAS pages on other sites, as saved in Admin, Settings. */
create or replace function private.social_section() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when count(*) = 0 then null else jsonb_build_object('type', 'social', 'title', 'Follow GRAAS', 'items', jsonb_agg(jsonb_build_object('t', x.t, 'link', o.value ->> x.k) order by x.n)) end
  from public.site_settings o, (values (1, 'linkedin', 'LinkedIn'), (2, 'instagram', 'Instagram'), (3, 'youtube', 'YouTube'), (4, 'facebook', 'Facebook')) x(n, k, t)
  where o.key = 'org' and coalesce(o.value ->> x.k, '') like 'https://%'
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. The queue: which emails are news, who may stop them, and room for codes and receipts
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.is_news(p_event text) returns boolean
language sql immutable set search_path = '' as $$
  select p_event in ('broadcast', 'weekly_member', 'weekly_chapter', 'profile_reminder', 'event_invite')
$$;
create or replace function private.is_bulk(p_event text) returns boolean
language sql immutable set search_path = '' as $$
  select p_event in ('broadcast', 'weekly_member', 'weekly_chapter', 'profile_reminder', 'event_invite', 'quiz_announced')
$$;

/* How many news emails may still go out now. News uses at most two thirds of the daily limit, and stops altogether when
   nine tenths of the limit is used, so codes, receipts and login emails always get through. */
create or replace function private.news_room() returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0, least(l.n * 2 / 3 - u.bulk, l.n * 9 / 10 - u.total))::int
  from (select greatest(50, least(coalesce((private.engage() ->> 'daily_limit')::int, 300), 1000000)) as n) l,
       (select count(*) filter (where private.is_bulk(event)) as bulk, count(*) as total from public.messages
        where channel = 'email' and status in ('sent', 'sending') and created_at > now() - interval '15 days'
          and coalesce(sent_at, claimed_at) > now() - interval '24 hours') u
$$;

create or replace function private.enqueue(p_user uuid, p_event text, p_vars jsonb default '{}'::jsonb, p_dedupe text default null::text, p_channels text[] default null::text[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  p public.profiles; t public.message_templates; s jsonb := private.msg_settings(); v jsonb; n int := 0; k int; v_to text;
  v_email_on boolean := private.email_on();
begin
  if p_user is null then return 0; end if;
  select * into p from public.profiles where id = p_user;
  if not found then return 0; end if;
  v_to := coalesce(nullif(p.email, ''), nullif(p.contact_email, ''));
  v := jsonb_build_object('name', coalesce(nullif(split_part(trim(coalesce(p.full_name, '')), ' ', 1), ''), 'there'),
                          'full_name', coalesce(p.full_name, ''), 'email', coalesce(v_to, ''),
                          'topic', private.msg_topic(p_event))
       || coalesce(p_vars, '{}'::jsonb);
  for t in select * from public.message_templates
           where event = p_event and audience = 'member' and enabled and (p_channels is null or channel = any (p_channels))
  loop
    k := 0;
    if t.channel = 'email' then
      continue when v_to is null;
      continue when private.is_news(p_event) and not p.email_news;
      continue when p_event = 'broadcast' and p.login_id is not null and exists (
        select 1 from public.messages x where x.event = 'broadcast' and x.channel = 'email' and lower(x.to_addr) = lower(v_to)
           and x.vars->>'subject' = v->>'subject' and x.vars->>'body' = v->>'body' and x.created_at > now() - interval '1 hour');
      insert into public.messages (user_id, event, channel, to_addr, vars, dedupe_key, status, error)
      values (p_user, p_event, 'email', v_to,
              v || case when private.is_news(p_event) then jsonb_build_object('stop', private.news_link(p_user)) else '{}'::jsonb end,
              p_dedupe || ':email',
              case when v_email_on then 'queued' else 'skipped' end,
              case when v_email_on then null else 'Email sending is switched off in Admin.' end)
      on conflict (dedupe_key) do nothing;
      get diagnostics k = row_count;
    else
      continue when not coalesce((s -> 'whatsapp' ->> 'enabled')::boolean, false)
                 or t.wa_name is null or coalesce(t.wa_status, '') <> 'APPROVED';
      continue when p.phone is null or p.phone_verified_at is null or not p.wa_updates;
      insert into public.messages (user_id, event, channel, to_addr, vars, dedupe_key)
      values (p_user, p_event, 'whatsapp', private.wa_to(p.phone), v, p_dedupe || ':whatsapp')
      on conflict (dedupe_key) do nothing;
      get diagnostics k = row_count;
    end if;
    n := n + k;
  end loop;
  return n;
end $$;

create or replace function private.kick_dispatch() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('graas.kicked', true), '') = '1' then return; end if;
  if not exists (select 1 from public.messages where status = 'queued' and send_after <= now() and (channel <> 'email' or not private.is_bulk(event)))
     and not (exists (select 1 from public.messages where status = 'queued' and send_after <= now()) and private.news_room() > 0)
     and not exists (select 1 from public.chapter_members r join public.chapters c on c.id = r.chapter_id
                     where c.status = 'approved' and (r.status = 'ready' or (r.status = 'provisioning' and r.updated_at < now() - interval '10 minutes'))) then
    return;
  end if;
  perform set_config('graas.kicked', '1', true);
  perform net.http_post(
    url := 'https://txiohgergoxxtfjsyqva.supabase.co/functions/v1/notify',
    body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-notify-key', (select value from private.app_secrets where key = 'notify_key')),
    timeout_milliseconds := 8000);
end $$;

/* Account messages always go first. News follows only when none is waiting, and only as far as the daily limit allows. */
create or replace function public.svc_claim_messages(p_limit int default 40) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_n int := greatest(1, least(coalesce(p_limit, 40), 100));
begin
  update public.messages set status = 'queued' where status = 'sending' and claimed_at < now() - interval '10 minutes';
  with c as (
    select id from public.messages where status = 'queued' and send_after <= now() and (channel <> 'email' or not private.is_bulk(event))
    order by created_at limit v_n for update skip locked
  ), u as (
    update public.messages m set status = 'sending', attempts = m.attempts + 1, claimed_at = now()
    from c where m.id = c.id returning m.*
  )
  select coalesce(jsonb_agg(to_jsonb(u)), '[]'::jsonb) into r from u;
  if jsonb_array_length(r) > 0 then return r; end if;
  v_n := least(v_n, private.news_room());
  if v_n <= 0 then return r; end if;
  with c as (
    select id from public.messages where status = 'queued' and send_after <= now() and channel = 'email' and private.is_bulk(event)
    order by created_at limit v_n for update skip locked
  ), u as (
    update public.messages m set status = 'sending', attempts = m.attempts + 1, claimed_at = now()
    from c where m.id = c.id returning m.*
  )
  select coalesce(jsonb_agg(to_jsonb(u)), '[]'::jsonb) into r from u;
  return r;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. Stopping and starting the news emails
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.news_stop(p_token text, p_on boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid; p public.profiles;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{32}$' then return private.err(null, 'This link is not complete. Open it again from the email.'); end if;
  select user_id into u from private.news_links where token = p_token;
  if u is null then return private.err(null, 'This link is no longer in use. Sign in to change your email settings.'); end if;
  if p_on is not null then update public.profiles set email_news = p_on where id = u and email_news is distinct from p_on; end if;
  select * into p from public.profiles where id = u;
  if not found then return private.err(null, 'This link is no longer in use.'); end if;
  if not p.email_news then
    update public.messages set status = 'skipped', error = 'The member stopped these emails.'
    where user_id = u and status = 'queued' and channel = 'email' and private.is_news(event);
  end if;
  return jsonb_build_object('ok', true, 'on', p.email_news,
    'email', regexp_replace(coalesce(nullif(p.email, ''), p.contact_email, ''), '^(.).*(@.*)$', '\1•••\2'));
end $$;

/* Brevo puts its own unsubscribe button on some inboxes. A person who uses it is blocked at Brevo for every email, codes
   and receipts included. Once a day the sender asks Brevo for that list: news stops for the person here, and the addresses
   returned by this function are released at Brevo so that codes and receipts keep arriving. */
create or replace function public.svc_news_sync_due() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.engage_state where k = 'brevo_blocked' and at > now() - interval '20 hours') then return false; end if;
  insert into private.engage_state (k, at) values ('brevo_blocked', now()) on conflict (k) do update set at = now();
  return true;
end $$;
create or replace function public.svc_news_blocked(p_rows jsonb) returns text[]
language plpgsql security definer set search_path = '' as $$
declare x record; out text[] := '{}';
begin
  for x in select distinct on (lower(r ->> 'email')) lower(r ->> 'email') as email, r ->> 'code' as code
           from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r where coalesce(r ->> 'email', '') <> '' limit 2000
  loop
    continue when not exists (select 1 from public.profiles p where lower(p.email) = x.email or lower(p.contact_email) = x.email);
    update public.profiles set email_news = false where (lower(email) = x.email or lower(contact_email) = x.email) and email_news;
    if x.code in ('unsubscribedViaEmail', 'unsubscribedViaMA', 'unsubscribedViaApi') then out := out || x.email; end if;
  end loop;
  return out;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. What is missing from a profile
-- ---------------------------------------------------------------------------------------------------------------
/* First name for a greeting. "Dr." and "Prof." stay, other titles are left out, and names typed in capitals or small
   letters are written normally. */
create or replace function private.hello_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(btrim(concat(case when n ~* '^dr(\.|\s)' then 'Dr. ' when n ~* '^prof(\.|\s)' then 'Prof. ' end,
                                      case when w = upper(w) or w = lower(w) then initcap(w) else w end)), ''), 'there')
  from (select n, split_part(btrim(regexp_replace(n, '^((dr|prof|mr|mrs|ms|er|adv|shri|smt|ca)(\.\s*|\s+))+', '', 'i')), ' ', 1) as w
        from (select btrim(coalesce(p_name, '')) as n) a) x
$$;

/* Students uploaded by a chapter are often listed surname first, so they are greeted by their full name. */
create or replace function private.greet(p_user uuid, p_name text) returns text
language sql stable security definer set search_path = '' as $$
  select case when n <> '' and exists (select 1 from public.chapter_members r where r.user_id = p_user)
              then case when n = upper(n) or n = lower(n) then initcap(n) else n end
              else private.hello_name(p_name) end
  from (select btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')) as n) x
$$;

create or replace function private.person_type(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when pl.code = 'school-student' or (pl.audience = 'student' and private.is_school_course(p.course)) then 'school'
              when pl.audience = 'student' then 'college' when pl.audience = 'professional' then 'professional' else 'org' end
  from public.memberships m join public.membership_plans pl on pl.id = m.plan_id join public.profiles p on p.id = m.user_id
  where m.user_id = p_user and m.status = 'active' and (m.ends_on is null or m.ends_on >= private.today())
  order by m.created_at desc limit 1
$$;

/* The same rules as the account page: `pct` is the profile strength shown there, `card` is true when the ID card and
   certificate can be issued. Without a user it returns a sample for the preview in Admin. */
create or replace function private.profile_gaps(p_user uuid, p_who text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles; mp public.member_profiles; v_who text := coalesce(p_who, private.person_type(p_user), 'college');
  det text[] := '{}'; s jsonb := '[]'::jsonb; ok int := 0; tot int := 0; v_first boolean := false; v_photo boolean := true; v_pledge boolean := true;
  v_pct int; a constant text := 'https://graas.org.in/account?tab=';
  has_exp boolean;
begin
  if p_user is not null then
    select * into p from public.profiles where id = p_user;
    select * into mp from public.member_profiles where user_id = p_user;
    v_first := coalesce(p.must_change_password, false);
    v_photo := p.photo_updated_at is not null;
    v_pledge := p.pledged_at is not null;
    if btrim(coalesce(p.full_name, '')) = '' then det := det || 'full name'::text; end if;
    if btrim(coalesce(p.phone, '')) = '' and v_who <> 'school' then det := det || 'mobile number'::text; end if;
    if btrim(coalesce(p.city, '')) = '' then det := det || 'city'::text; end if;
    if btrim(coalesce(p.organisation, '')) = '' then det := det || (case v_who when 'school' then 'school' when 'college' then 'college' else 'organisation' end)::text; end if;
    if v_who <> 'org' then
      if btrim(coalesce(p.gender, '')) = '' then det := det || 'gender'::text; end if;
      if p.dob is null then det := det || 'date of birth'::text; end if;
      if private.is_minor(p.dob) and (btrim(coalesce(p.guardian_name, '')) = '' or btrim(coalesce(p.guardian_phone, '')) = '') then det := det || 'parent or guardian details'::text; end if;
    end if;
    if v_who in ('college', 'school') then
      if btrim(coalesce(p.course, '')) = '' and v_who = 'college' then det := det || 'course'::text;
      elsif p.course = 'Other' and btrim(coalesce(p.course_other, '')) = '' then det := det || 'name of your course'::text; end if;
      if btrim(coalesce(p.study_year, '')) = '' then det := det || (case v_who when 'school' then 'class' else 'year of study' end)::text; end if;
      if p.branch = 'Other' and btrim(coalesce(p.branch_other, '')) = '' then det := det || 'name of your branch'::text; end if;
    end if;
    if v_who = 'professional' and btrim(coalesce(p.designation, '')) = '' then det := det || 'designation'::text; end if;
  end if;

  if v_first then
    s := s || jsonb_build_object('k', 'first', 't', 'Sign in for the first time',
      'd', 'Your first password is in the login email we sent you. Cannot find it? Press "Forgot your password?" on the sign-in page.', 'link', 'https://graas.org.in/signin');
  end if;
  if not v_photo then
    s := s || jsonb_build_object('k', 'photo', 't', case v_who when 'org' then 'Add your logo' else 'Add your photo' end,
      'd', 'Your ID card and certificate cannot be issued without it.', 'link', a || 'profile');
  end if;
  if cardinality(det) > 0 then
    s := s || jsonb_build_object('k', 'details', 't', 'Add your ' || case when cardinality(det) = 1 then det[1]
        else array_to_string(det[1:cardinality(det) - 1], ', ') || ' and ' || det[cardinality(det)] end,
      'd', 'These are needed for your ID card and certificate.', 'link', a || 'profile');
  end if;
  if not v_pledge then
    s := s || jsonb_build_object('k', 'pledge', 't', 'Take the GRAAS pledge', 'd', 'Seven promises every member makes. You get a pledge certificate.', 'link', a || 'home');
  end if;

  if v_who in ('college', 'professional') then
    tot := 8; ok := v_photo::int;
    if btrim(coalesce(mp.headline, '')) <> '' then ok := ok + 1; else
      s := s || jsonb_build_object('k', 'headline', 't', 'Write a headline', 'd',
        case v_who when 'college' then 'One line, for example your branch and the field you want to work in.' else 'One line on what you do and the field you work in.' end, 'link', a || 'career'); end if;
    if coalesce(cardinality(mp.skills), 0) >= 5 then ok := ok + 1; else
      s := s || jsonb_build_object('k', 'skills', 't', 'Choose at least 5 skills', 'd', 'Companies are matched with members by skills. Tap the suggestions to add them.', 'link', a || 'career'); end if;
    if btrim(coalesce(mp.about, '')) <> '' then ok := ok + 1; else
      s := s || jsonb_build_object('k', 'about', 't', 'Tell companies about yourself', 'd', 'Three or four sentences on your interests and goals.', 'link', a || 'career'); end if;
    if coalesce(jsonb_array_length(mp.education), 0) > 0 then ok := ok + 1; else
      s := s || jsonb_build_object('k', 'education', 't', 'Add your education', 'd', 'Course, institute and years.', 'link', a || 'career'); end if;
    if coalesce(jsonb_array_length(mp.projects), 0) > 0 then ok := ok + 1; else
      s := s || jsonb_build_object('k', 'project', 't', 'Add one project', 'd',
        case v_who when 'college' then 'A college, hobby or competition project counts.' else 'A machine, line, system or improvement you worked on.' end, 'link', a || 'career'); end if;
    has_exp := coalesce(jsonb_array_length(mp.experience), 0) > 0 or coalesce(jsonb_array_length(mp.achievements), 0) > 0;
    if has_exp then ok := ok + 1; else
      s := s || jsonb_build_object('k', 'experience', 't', case v_who when 'college' then 'Add an achievement or experience' else 'Add your work experience' end,
        'd', case v_who when 'college' then 'An internship, prize, paper or position.' else 'Your role, company and years.' end, 'link', a || 'career'); end if;
    if coalesce(mp.links, '{}'::jsonb) <> '{}'::jsonb then ok := ok + 1; else
      s := s || jsonb_build_object('k', 'link', 't', 'Add your LinkedIn or GitHub link', 'd', 'So companies can see more of your work.', 'link', a || 'career'); end if;
  elsif v_who = 'org' then
    tot := 5; ok := v_photo::int;
    if btrim(coalesce(mp.org_about, '')) <> '' then ok := ok + 1; else
      s := s || jsonb_build_object('k', 'org_about', 't', 'Write about your organisation', 'd', 'Members read this before they apply to you.', 'link', a || 'career'); end if;
    if btrim(coalesce(mp.org_sector, '')) <> '' then ok := ok + 1; else
      s := s || jsonb_build_object('k', 'org_sector', 't', 'Choose your sector', 'd', 'It helps members find you.', 'link', a || 'career'); end if;
    if btrim(coalesce(mp.org_website, '')) <> '' then ok := ok + 1; else
      s := s || jsonb_build_object('k', 'org_website', 't', 'Add your website', 'd', 'It is shown on your company page.', 'link', a || 'career'); end if;
    if coalesce(cardinality(mp.skills), 0) > 0 then ok := ok + 1; else
      s := s || jsonb_build_object('k', 'org_focus', 't', 'Add your focus areas', 'd', 'For example machine vision, PLC or automation projects.', 'link', a || 'career'); end if;
  end if;
  v_pct := case when tot > 0 then round(100.0 * ok / tot)::int end;
  return jsonb_build_object('who', v_who, 'first', v_first, 'card', v_photo and cardinality(det) = 0, 'pct', v_pct, 'steps', s,
    'done', not v_first and v_photo and cardinality(det) = 0 and v_pledge and (v_pct is null or v_pct >= 80));
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. Building the emails. `digest` is a list of sections that the sender lays out (see _shared/messaging.ts).
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.gap_section(g jsonb, p_max int default 3) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('type', 'progress',
    'title', case when g ->> 'pct' is null then 'Finish these for your ID card and certificate'
                  when (g ->> 'pct')::int >= 80 then 'Almost there' when (g ->> 'pct')::int = 0 then 'Let us start your profile' else 'Your profile is ' || (g ->> 'pct') || '% complete' end,
    'pct', g -> 'pct',
    'items', (select coalesce(jsonb_agg(x.v - 'k' order by x.n), '[]'::jsonb) from jsonb_array_elements(g -> 'steps') with ordinality x(v, n) where x.n <= p_max),
    'more', greatest(jsonb_array_length(g -> 'steps') - p_max, 0))
$$;

/* Open quizzes, closing dates, and the events staff chose to show in the weekly email. Anything the person has already
   registered for, answered or applied to is left out. 'chapter' stands for a coordinator. */
create or replace function private.coming_up(p_user uuid, p_who text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(y) - 'at' order by y.at nulls last), '[]'::jsonb) from (
    select * from (
      select e.starts_at as at, to_char(e.starts_at at time zone 'Asia/Kolkata', 'FMDD') as day, to_char(e.starts_at at time zone 'Asia/Kolkata', 'Mon') as mon, e.title as t,
             concat_ws(', ', private.event_kind_label(e.kind), to_char(e.starts_at at time zone 'Asia/Kolkata', 'FMHH12:MI AM') || ' India time',
               case e.mode when 'online' then 'online' when 'hybrid' then 'online and at ' || coalesce(e.city, e.venue, 'the venue') else coalesce(e.city, e.venue) end)
             || case when coalesce(e.price_member_paise, 0) = 0 then '. Free for members.' else '.' end as d,
             'https://graas.org.in/events/' || lower(e.ref) as link
      from public.events e join private.event_promos pr on pr.event_id = e.id and pr.in_weekly
      where e.status = 'approved' and e.starts_at > now() and (e.register_by is null or e.register_by > now())
        and not exists (select 1 from public.event_registrations r where r.event_id = e.id and r.user_id = p_user and r.status in ('registered', 'attended'))
        and (not e.chapter_only or e.chapter_id = (select chapter_id from public.profiles where id = p_user))
        and (p_who = 'chapter' or (case p_who when 'org' then 'professional' else p_who end) = any (e.audience) or 'public' = any (e.audience))
      union all
      select q.closes_at, coalesce(to_char(q.closes_at at time zone 'Asia/Kolkata', 'FMDD'), 'Open'), coalesce(to_char(q.closes_at at time zone 'Asia/Kolkata', 'Mon'), 'now'),
             'Quiz: ' || q.title, case when q.closes_at is null then 'Open now in your account.' else 'Open now. Last date ' || to_char(q.closes_at at time zone 'Asia/Kolkata', 'FMDD Mon') || '.' end,
             'https://graas.org.in/account?tab=quizzes'
      from private.quizzes q
      where p_who <> 'chapter' and private.quiz_state(q) = 'open' and (case p_who when 'org' then 'professional' else p_who end) = any (q.audience)
        and not exists (select 1 from private.quiz_attempts t where t.quiz_id = q.id and t.user_id = p_user and t.submitted_at is not null)
      union all
      select (o.apply_by + 1)::timestamp at time zone 'Asia/Kolkata', to_char(o.apply_by, 'FMDD'), to_char(o.apply_by, 'Mon'), o.title,
             private.opp_kind_label(o.kind) || ' at ' || o.org_name || '. Last day to apply.', 'https://graas.org.in/opportunities/' || lower(o.ref)
      from public.opportunities o
      where p_who in ('school', 'college', 'professional') and private.opp_open(o) and p_who = any (o.audience) and o.apply_by <= private.today() + 14
        and not exists (select 1 from public.applications x where x.opportunity_id = o.id and x.user_id = p_user)
    ) z order by z.at nulls last limit 4) y
$$;

/* Posts on the website, and opportunities, published since the given moment. */
create or replace function private.whats_new(p_user uuid, p_who text, p_since timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(y) - 'at' order by y.at desc), '[]'::jsonb) from (
    select * from (
      select b.published_at as at, b.title as t, left(coalesce(b.summary, ''), 220) as d, 'https://graas.org.in/updates/' || b.slug as link
      from public.posts b where b.is_published and b.published_at <= now() and b.published_at > p_since
      union all
      select o.decided_at, o.title || ', ' || o.org_name, concat_ws(' · ', private.opp_kind_label(o.kind), o.location, 'Apply by ' || to_char(o.apply_by, 'FMDD Mon')),
             'https://graas.org.in/opportunities/' || lower(o.ref)
      from public.opportunities o
      where p_who in ('school', 'college', 'professional') and private.opp_open(o) and p_who = any (o.audience) and o.decided_at > p_since
        and (o.apply_by is null or o.apply_by > private.today() + 14)
    ) z order by z.at desc limit 4) y
$$;

/* Features this person has not been shown yet. Anything already done is left out, and nothing is shown twice. */
create or replace function private.spots(p_user uuid, p_who text, p_event text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(y) - 'sort' order by y.sort), '[]'::jsonb) from (
    select s.k, s.title as t, s.body as d, s.label, s.link, s.sort
    from private.spotlights s
    where s.is_on and p_who = any (s.who)
      and not exists (select 1 from public.messages m where m.user_id = p_user and m.event = p_event and m.status <> 'skipped' and m.vars ->> 'spot' = s.k)
      and not (p_user is not null and case s.k
        when 'prolab' then exists (select 1 from private.pro_lab_players l where l.user_id = p_user and l.certificate_no is not null)
        when 'skills' then exists (select 1 from private.skill_players l where l.user_id = p_user and l.certificate_no is not null)
        when 'lab' then exists (select 1 from private.lab_players l where l.user_id = p_user and l.certificate_no is not null)
        when 'documents' then exists (select 1 from public.member_documents d where d.user_id = p_user and d.kind <> 'resume')
        when 'match' then exists (select 1 from public.member_profiles mp where mp.user_id = p_user and cardinality(mp.open_to) > 0 and cardinality(mp.skills) >= 5)
        when 'public' then exists (select 1 from public.member_profiles mp where mp.user_id = p_user and mp.public_profile)
                        or exists (select 1 from public.profiles p where p.id = p_user and (p.dob is null or private.is_minor(p.dob)))
        when 'host' then exists (select 1 from public.experts x where x.user_id = p_user)
        when 'chapter' then exists (select 1 from public.profiles p where p.id = p_user and p.chapter_id is not null)
        when 'card' then not coalesce((private.profile_gaps(p_user, p_who) ->> 'card')::boolean, false)
        when 'org_post' then exists (select 1 from public.opportunities o where o.poster = p_user)
        else false end)
    order by s.sort limit 3) y
$$;

create or replace function private.week_intro(p_new boolean, p_soon boolean, p_try boolean) returns text
language sql immutable set search_path = '' as $$
  select 'This week: ' || case when cardinality(a) = 1 then a[1] when cardinality(a) = 2 then a[1] || ' and ' || a[2]
                               else array_to_string(a[1:cardinality(a) - 1], ', ') || ' and ' || a[cardinality(a)] end || '.'
  from (select array_remove(array['a robotics question', case when p_soon then 'what is coming up' end, case when p_new then 'what is new at GRAAS' end,
                                  case when p_try then 'one thing to try in your account' end], null) as a) x
$$;

create or replace function private.weekly_member(p_user uuid, p_who text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_who text := coalesce(p_who, private.person_type(p_user)); g jsonb := private.profile_gaps(p_user, p_who);
  v_note text := nullif(btrim(private.engage() ->> 'note'), ''); v_since timestamptz; q jsonb; soon jsonb; fresh jsonb; sp jsonb; s jsonb := '[]'::jsonb;
begin
  if v_who is null or (g ->> 'first')::boolean then return null; end if;   -- not signed in yet: only the reminder helps them
  select max(created_at) into v_since from public.messages where user_id = p_user and event = 'weekly_member' and status <> 'skipped';
  v_since := greatest(coalesce(v_since, now() - interval '8 days'), now() - interval '21 days');
  q := private.question_section(v_who = 'school');
  soon := private.coming_up(p_user, v_who);
  fresh := private.whats_new(p_user, v_who, v_since);
  sp := private.spots(p_user, v_who, 'weekly_member');
  if v_note is not null then s := s || jsonb_build_object('type', 'note', 'text', v_note); end if;
  if q is not null then s := s || q; end if;
  if jsonb_array_length(soon) > 0 then s := s || jsonb_build_object('type', 'dates', 'title', 'Coming up', 'items', soon); end if;
  if jsonb_array_length(sp) > 0 then
    s := s || jsonb_build_object('type', 'feature', 'kicker', 'Try this week', 'title', sp -> 0 ->> 't', 'text', sp -> 0 ->> 'd', 'label', sp -> 0 ->> 'label', 'link', sp -> 0 ->> 'link');
  end if;
  if jsonb_array_length(fresh) > 0 then s := s || jsonb_build_object('type', 'list', 'title', 'New at GRAAS', 'items', fresh); end if;
  -- A complete profile shows nothing here. Otherwise only the next step, not the whole list.
  if not (g ->> 'done')::boolean then s := s || private.gap_section(g, 1); end if;
  if private.social_section() is not null then s := s || private.social_section(); end if;
  return jsonb_build_object('spot', coalesce(sp -> 0 ->> 'k', ''), 'digest', s,
    -- The subject: an event staff chose to promote, otherwise the question itself.
    'headline', coalesce((select x ->> 't' from jsonb_array_elements(soon) x where x ->> 'link' like 'https://graas.org.in/events/%' limit 1), case when char_length(q ->> 'title') <= 90 then q ->> 'title' end, sp -> 0 ->> 't', 'your robotics question'),
    'kicker', 'This week at GRAAS', 'week', to_char(private.today(), 'FMDD FMMonth YYYY'),
    'intro', private.week_intro(jsonb_array_length(fresh) > 0, jsonb_array_length(soon) > 0, jsonb_array_length(sp) > 0),
    'preheader', case when q is not null then 'Tap your answer and see if you are right' else 'What is open to you as a GRAAS member this week' end,
    'link', 'https://graas.org.in/account');
end $$;

create or replace function private.weekly_chapter(p_chapter uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.chapters; n_all int := 15; n_in int := 11; n_card int := 8; n_full int := 3; n_wait int := 0; v_left int := 2;
  v_note text := nullif(btrim(private.engage() ->> 'note'), ''); v_since timestamptz; soon jsonb; fresh jsonb; sp jsonb; s jsonb := '[]'::jsonb; t jsonb := '[]'::jsonb;
  b constant text := 'https://graas.org.in/chapter'; v_label text := 'Sample College, Mechanical Engineering chapter';
begin
  if p_chapter is not null then
    select * into c from public.chapters where id = p_chapter;
    v_label := private.chapter_label(c);
    select count(*), count(*) filter (where not x.first), count(*) filter (where x.card), count(*) filter (where x.done) into n_all, n_in, n_card, n_full
    from (select coalesce((g.v ->> 'first')::boolean, true) as first, coalesce((g.v ->> 'card')::boolean, false) as card, coalesce((g.v ->> 'done')::boolean, false) as done
          from public.chapter_members r cross join lateral (select private.profile_gaps(r.user_id) as v) g
          where r.chapter_id = c.id and r.status = 'active' and r.user_id is not null) x;
    select count(*) into n_wait from public.chapter_members where chapter_id = c.id and status = 'pending';
    v_left := coalesce((private.free_slots_json(c) ->> 'left')::int, 0);
    select max(created_at) into v_since from public.messages where user_id = c.head_user and event = 'weekly_chapter' and status <> 'skipped';
  end if;
  v_since := greatest(coalesce(v_since, now() - interval '8 days'), now() - interval '21 days');
  soon := private.coming_up(c.head_user, 'chapter');
  fresh := private.whats_new(c.head_user, 'chapter', v_since);
  sp := private.spots(c.head_user, 'chapter', 'weekly_chapter');

  if v_note is not null then s := s || jsonb_build_object('type', 'note', 'text', v_note); end if;
  if n_all > 0 then
    s := s || jsonb_build_object('type', 'stats', 'title', v_label, 'items', jsonb_build_array(
      jsonb_build_object('n', n_all, 'label', 'Students'), jsonb_build_object('n', n_in, 'label', 'Signed in'),
      jsonb_build_object('n', n_card, 'label', 'ID cards ready'), jsonb_build_object('n', n_full, 'label', 'Full profiles')));
  end if;
  if c.certificate_issued_at is not null and c.certificate_opened_at is null then
    t := t || jsonb_build_object('t', 'Generate your chapter certificate', 'd', 'GRAAS has issued it. Add the college logo first, then open it.', 'link', b || '?tab=certificate'); end if;
  if n_all - n_in > 0 then
    t := t || jsonb_build_object('t', (n_all - n_in) || case when n_all - n_in = 1 then ' student has' else ' students have' end || ' not signed in yet',
      'd', 'Their first password is in the login email. You can send it again from your student list.', 'link', b || '?tab=students'); end if;
  if n_in - n_card > 0 then
    t := t || jsonb_build_object('t', (n_in - n_card) || case when n_in - n_card = 1 then ' student still needs' else ' students still need' end || ' a photo or a detail',
      'd', 'The ID card and certificate open as soon as these are added.', 'link', b || '?tab=students'); end if;
  if n_wait > 0 then
    t := t || jsonb_build_object('t', n_wait || case when n_wait = 1 then ' student is' else ' students are' end || ' waiting for approval', 'd', 'GRAAS checks them, usually within a few working days.', 'link', b || '?tab=students'); end if;
  if v_left > 0 then
    t := t || jsonb_build_object('t', v_left || case when v_left = 1 then ' free place is' else ' free places are' end || ' open', 'd', 'Add students one by one or from an Excel file.', 'link', b || '?tab=add'); end if;
  if jsonb_array_length(t) > 0 then s := s || jsonb_build_object('type', 'progress', 'title', 'For you to do', 'pct', null, 'items', t, 'more', 0); end if;
  if jsonb_array_length(soon) > 0 then s := s || jsonb_build_object('type', 'dates', 'title', 'Coming up', 'items', soon); end if;
  if private.question_section(c.kind = 'school') is not null then s := s || private.question_section(c.kind = 'school', 'A question to ask your students'); end if;
  if jsonb_array_length(sp) > 0 then
    s := s || jsonb_build_object('type', 'feature', 'kicker', 'Idea for this week', 'title', sp -> 0 ->> 't', 'text', sp -> 0 ->> 'd', 'label', sp -> 0 ->> 'label', 'link', sp -> 0 ->> 'link');
  end if;
  if jsonb_array_length(fresh) > 0 then s := s || jsonb_build_object('type', 'list', 'title', 'New at GRAAS', 'items', fresh); end if;
  return jsonb_build_object(
    'headline', case when n_all > 0 and n_card < n_all then n_card || ' of ' || n_all || ' ID cards are ready' else coalesce(sp -> 0 ->> 't', 'what is new at GRAAS') end,
    'spot', coalesce(sp -> 0 ->> 'k', ''), 'digest', s, 'kicker', 'Your chapter this week', 'week', to_char(private.today(), 'FMDD FMMonth YYYY'),
    'intro', 'Thank you for leading your GRAAS chapter. This is where it stands today, with one idea for the week.',
    'preheader', 'Where your chapter stands, and one idea for the week', 'link', b);
end $$;

/* Reminder number 1 to 3 for one person. Each shows the next three steps only. */
create or replace function private.reminder_vars(p_user uuid, p_n int, p_who text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g jsonb := private.profile_gaps(p_user, p_who); v_who text := g ->> 'who'; n int := jsonb_array_length(g -> 'steps'); v_pct int := (g ->> 'pct')::int; v_why text;
begin
  if (g ->> 'done')::boolean then return null; end if;
  v_why := case v_who
    when 'org' then 'Students and professionals read your page before they apply, so a complete page brings better replies.'
    when 'school' then 'Your ID card and certificates are waiting for these details.'
    else 'When a company posts an internship, project or job on GRAAS, it is shown the members whose skills, branch and interests match best. A nearly empty profile cannot be matched.' end;
  return jsonb_build_object(
    'n', p_n,
    'headline', case
      when (g ->> 'first')::boolean then (array['Your GRAAS login is ready. Sign in to start', 'You have not opened your GRAAS account yet', 'Your GRAAS membership is waiting for you'])[greatest(1, least(p_n, 3))]
      when n = 1 then 'One step left on your GRAAS profile'
      when p_n >= 3 then n || ' steps left on your GRAAS profile'
      when p_n = 2 and v_who in ('college', 'professional') then 'Can companies find you on GRAAS?'
      when p_n = 2 and v_who = 'org' then 'Members look at your page before they apply'
      when not (g ->> 'card')::boolean then 'Your GRAAS ID card is waiting for you'
      when v_pct >= 25 then 'Your GRAAS profile is ' || v_pct || '% complete'
      when n >= 3 then 'Three small steps to start your GRAAS profile'
      else 'Complete your GRAAS profile' end,
    'intro', case
      when (g ->> 'first')::boolean then 'Your GRAAS membership is active, but you have not signed in yet. Once you are in, these steps open your ID card, certificate and everything else in your membership.'
      when p_n = 1 then 'Your GRAAS membership is active. To get the most from it, please complete your profile. ' || v_why
      when p_n >= 3 then 'This is the last time we write about your profile. ' || v_why
      else v_why end,
    'preheader', coalesce(g -> 'steps' -> 0 ->> 't', ''),
    'kicker', 'Complete your profile', 'week', '',
    'digest', jsonb_build_array(private.gap_section(g, 3)),
    'link', case when (g ->> 'first')::boolean then 'https://graas.org.in/signin' else g -> 'steps' -> 0 ->> 'link' end);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. The daily run
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.engage_people() returns table (user_id uuid, full_name text, member_no text, active_on date, news boolean)
language sql stable security definer set search_path = '' as $$
  select distinct on (p.id) p.id, p.full_name, m.member_no, (coalesce(m.activated_at, m.created_at) at time zone 'Asia/Kolkata')::date, p.email_news
  from public.memberships m join public.profiles p on p.id = m.user_id
  where m.status = 'active' and (m.ends_on is null or m.ends_on >= private.today())
    and p.login_id is null and coalesce(p.email, '') <> ''   -- school students with a user ID share the school's inbox
    and not exists (select 1 from public.staff_members s where s.user_id = p.id and s.is_active)
  order by p.id, m.created_at desc
$$;

create or replace function private.run_engage() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s jsonb := private.engage(); t date := private.today(); r record; v jsonb; n int; l date; w int := 0; c int := 0; m int := 0; bad int := 0;
begin
  if not private.email_on() then return jsonb_build_object('ok', false, 'why', 'Email is off.'); end if;

  if coalesce((s ->> 'weekly')::boolean, false) and extract(isodow from t)::int = coalesce((s ->> 'day')::int, 1) then
    update public.messages set status = 'skipped', error = 'The next weekly email took its place.'
    where status = 'queued' and event in ('weekly_member', 'weekly_chapter') and created_at < now() - interval '3 days';
    for r in select ch.id, ch.head_user from public.chapters ch
             where ch.status = 'approved' and ch.removed_at is null and ch.head_user is not null
               and not exists (select 1 from public.staff_members x where x.user_id = ch.head_user and x.is_active)
    loop
      begin
        c := c + private.enqueue(r.head_user, 'weekly_chapter', private.weekly_chapter(r.id) || jsonb_build_object('name', (select private.hello_name(full_name) from public.profiles where id = r.head_user)),
                                 'weekly:' || t || ':chapter:' || r.id);
      exception when others then bad := bad + 1; raise warning 'weekly_chapter %: %', r.id, sqlerrm;
      end;
    end loop;
    for r in select * from private.engage_people() e where e.news
               and not exists (select 1 from public.chapters ch where ch.head_user = e.user_id and ch.status = 'approved' and ch.removed_at is null)
    loop
      begin
        v := private.weekly_member(r.user_id);
        if v is not null then w := w + private.enqueue(r.user_id, 'weekly_member', v || jsonb_build_object('name', private.greet(r.user_id, r.full_name)), 'weekly:' || t || ':' || r.user_id); end if;
      exception when others then bad := bad + 1; raise warning 'weekly_member %: %', r.user_id, sqlerrm;
      end;
    end loop;
    insert into private.engage_state (k, at) values ('weekly', now()) on conflict (k) do update set at = now();
    -- The opening note is for one week only.
    update public.site_settings set value = value || jsonb_build_object('note', ''), updated_at = now() where key = 'engage' and coalesce(value ->> 'note', '') <> '';
  end if;

  if coalesce((s ->> 'reminders')::boolean, false) then
    for r in select * from private.engage_people() e where e.news and e.active_on < t
               and not exists (select 1 from public.messages x where x.user_id = e.user_id and x.event = 'weekly_member' and x.status <> 'skipped'
                                 and (x.created_at at time zone 'Asia/Kolkata')::date >= t - 1)
    loop
      begin
        select count(*), max((x.created_at at time zone 'Asia/Kolkata')::date) into n, l from public.messages x
        where x.user_id = r.user_id and x.event = 'profile_reminder' and x.status <> 'skipped' and x.dedupe_key is not null;
        continue when n >= 3 or (n > 0 and t - l < (array[7, 14])[n]);
        v := private.reminder_vars(r.user_id, n + 1);
        if v is not null then m := m + private.enqueue(r.user_id, 'profile_reminder', v || jsonb_build_object('name', private.greet(r.user_id, r.full_name)), 'profile:' || r.user_id || ':' || (n + 1)); end if;
      exception when others then bad := bad + 1; raise warning 'profile_reminder %: %', r.user_id, sqlerrm;
      end;
    end loop;
  end if;
  return jsonb_build_object('ok', true, 'weekly', w, 'chapters', c, 'reminders', m, 'errors', bad);
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 7. Wording (can be edited in Admin, Messages and wording)
-- ---------------------------------------------------------------------------------------------------------------
insert into public.message_templates (event, channel, audience, label, description, enabled, locked, subject, body, wa_params, sort) values
('weekly_member', 'email', 'member', 'Weekly email to members', 'Once a week to every active member who has signed in: the question of the week, one feature they have not used yet, what is new, and the next step for their profile if it is not complete. Members can stop it.', true, false,
 'This week at GRAAS: {{headline}}', $t$Hi {{name}},

{{intro}}

{{digest}}

[Open my GRAAS account]({{link}})$t$, '{}', 61),
('weekly_chapter', 'email', 'member', 'Weekly email to chapter coordinators', 'Once a week to the coordinator of every approved chapter: how many students have signed in and completed their profile, what to do next and one idea.', true, false,
 'Your chapter this week: {{headline}}', $t$Hi {{name}},

{{intro}}

{{digest}}

[Open my chapter]({{link}})$t$, '{}', 62),
('profile_reminder', 'email', 'member', 'Complete your profile', 'Sent the day after a membership becomes active, then 7 and 14 days later, only while something is missing. Nobody with a complete profile gets it.', true, false,
 '{{headline}}', $t$Hi {{name}},

{{intro}}

{{digest}}

[Complete my profile]({{link}})

Need help with any of this? Reply to this email and the GRAAS team will answer.$t$, '{}', 63),
('event_invite', 'email', 'member', 'Event: invitation to members', 'Sent only when staff press Tell members on an approved event. People who are registered, cannot attend or were invited before are left out.', true, false,
 'You are invited: {{headline}}, {{date}}', $t$Hi {{name}},

{{intro}}

{{digest}}

[Reserve my place]({{link}})$t$, '{}', 89)
on conflict (event, channel) do nothing;

-- ---------------------------------------------------------------------------------------------------------------
-- 8. Admin
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.next_weekly() returns date
language sql stable security definer set search_path = '' as $$
  select case when d = private.today() and (now() at time zone 'Asia/Kolkata')::time >= time '10:00' then d + 7 else d end
  from (select private.today() + ((coalesce((private.engage() ->> 'day')::int, 1) - extract(isodow from private.today())::int + 7) % 7) as d) x
$$;

create or replace function public.staff_engage() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s jsonb := private.engage(); v_last timestamptz; people jsonb;
begin
  if not private.is_staff(array['communications', 'membership_desk']::public.staff_role[]) then return private.err(null, 'Your role cannot open this.'); end if;
  select at into v_last from private.engage_state where k = 'weekly';
  select coalesce(jsonb_agg(jsonb_build_object('id', e.user_id, 'name', e.full_name, 'member_no', e.member_no, 'news', e.news, 'since', e.active_on, 'pct', g.v -> 'pct', 'first', g.v -> 'first',
           'card', g.v -> 'card', 'done', g.v -> 'done', 'missing', (select coalesce(jsonb_agg(x ->> 't'), '[]'::jsonb) from jsonb_array_elements(g.v -> 'steps') x),
           'sent', r.n, 'last', r.l) order by (g.v ->> 'done')::boolean, (g.v ->> 'first')::boolean desc, (g.v ->> 'pct')::int nulls last, e.active_on), '[]'::jsonb) into people
  from private.engage_people() e cross join lateral (select private.profile_gaps(e.user_id) as v) g
  cross join lateral (select count(*)::int as n, max(x.created_at) as l from public.messages x where x.user_id = e.user_id and x.event = 'profile_reminder' and x.status <> 'skipped' and x.dedupe_key is not null) r;
  return jsonb_build_object('ok', true, 'settings', s, 'email_on', private.email_on(), 'can_edit', private.is_staff(array['communications']::public.staff_role[]),
    'next_weekly', private.next_weekly(), 'people', people,
    'chapters', (select count(*) from public.chapters ch join public.profiles p on p.id = ch.head_user where ch.status = 'approved' and ch.removed_at is null and p.email_news),
    'room', private.news_room(), 'waiting', (select count(*) from public.messages where status = 'queued' and channel = 'email' and private.is_bulk(event)),
    'last', case when v_last is null then null else (select jsonb_build_object('at', v_last, 'sent', count(*) filter (where status = 'sent'), 'waiting', count(*) filter (where status in ('queued', 'sending')),
               'failed', count(*) filter (where status = 'failed')) from public.messages where event in ('weekly_member', 'weekly_chapter') and dedupe_key like 'weekly:' || (v_last at time zone 'Asia/Kolkata')::date || ':%') end);
end $$;

create or replace function public.staff_engage_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s jsonb := private.engage(); n jsonb;
begin
  if not private.is_staff(array['communications']::public.staff_role[]) then return private.err(null, 'Your role cannot change this.'); end if;
  if p ? 'day' and coalesce((p ->> 'day')::int, 0) not between 1 and 7 then return private.err('day', 'Choose a day.'); end if;
  if p ? 'daily_limit' and coalesce((p ->> 'daily_limit')::int, 0) not between 50 and 1000000 then return private.err('daily_limit', 'Type the number of emails a day your Brevo plan allows (300 on the free plan).'); end if;
  n := s || jsonb_strip_nulls(jsonb_build_object('weekly', (p ->> 'weekly')::boolean, 'reminders', (p ->> 'reminders')::boolean, 'day', (p ->> 'day')::int, 'daily_limit', (p ->> 'daily_limit')::int,
              'note', case when p ? 'note' then left(btrim(coalesce(p ->> 'note', '')), 600) end));
  insert into public.site_settings (key, value, is_public, updated_by, updated_at) values ('engage', n, false, (select auth.uid()), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'weekly_email_settings', 'site_settings', 'engage', jsonb_build_object('before', s, 'after', n));
  return jsonb_build_object('ok', true, 'settings', n);
end $$;

create or replace function private.engage_sample(p_kind text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when p_kind = 'chapter' then jsonb_build_object('event', 'weekly_chapter', 'vars', private.weekly_chapter(null))
    when p_kind in ('college', 'professional', 'school', 'org') then jsonb_build_object('event', 'weekly_member', 'vars', private.weekly_member(null, p_kind))
    when p_kind in ('reminder1', 'reminder2', 'reminder3') then jsonb_build_object('event', 'profile_reminder', 'vars', private.reminder_vars(null, right(p_kind, 1)::int, 'college')) end
$$;

/* Sample emails for the preview. No member's details are used. */
create or replace function public.staff_engage_preview(p_kind text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare x jsonb;
begin
  if not private.is_staff(array['communications', 'membership_desk']::public.staff_role[]) then return private.err(null, 'Your role cannot open this.'); end if;
  x := private.engage_sample(p_kind);
  if x is null then return private.err(null, 'Choose an email to see.'); end if;
  return jsonb_build_object('ok', true, 'event', x ->> 'event', 'vars', (x -> 'vars') || jsonb_build_object('name', 'Asha', 'stop', 'https://graas.org.in/unsubscribe'),
    'template', (select to_jsonb(t) from public.message_templates t where t.event = x ->> 'event' and t.channel = 'email'));
end $$;

create or replace function public.staff_engage_sample(p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x jsonb; u uuid := (select auth.uid()); n int;
begin
  if not private.is_staff(array['communications', 'membership_desk']::public.staff_role[]) then return private.err(null, 'Your role cannot do this.'); end if;
  if not private.email_on() then return private.err(null, 'Email sending is switched off.'); end if;
  x := private.engage_sample(p_kind);
  if x is null then return private.err(null, 'Choose an email first.'); end if;
  n := private.enqueue(u, x ->> 'event', (x -> 'vars') || jsonb_build_object('headline', (x -> 'vars' ->> 'headline') || ' (sample)', 'spot', ''));
  if n = 0 then return private.err(null, 'The sample could not be sent. Check that this email is switched on under Messages and wording, and that news is on for your own account.'); end if;
  return jsonb_build_object('ok', true, 'to', (select email from public.profiles where id = u));
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 9. Events: staff decide when members hear about one
-- ---------------------------------------------------------------------------------------------------------------
create or replace function private.event_invite_vars(e public.events, p_note text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('headline', e.title, 'date', to_char(e.starts_at at time zone 'Asia/Kolkata', 'FMDD Mon'), 'kicker', 'You are invited', 'week', '',
    'intro', 'GRAAS has ' || case when lower(left(private.event_kind_label(e.kind), 1)) in ('a', 'e', 'i', 'o', 'u') then 'an ' else 'a ' end || lower(private.event_kind_label(e.kind)) || ' for you. Places are booked from your account.',
    'preheader', to_char(e.starts_at at time zone 'Asia/Kolkata', 'FMDay, FMDD FMMonth, FMHH12:MI AM') || ' India time' || case when coalesce(e.price_member_paise, 0) = 0 then '. Free for members' else '' end,
    'link', 'https://graas.org.in/events/' || lower(e.ref),
    'digest', case when nullif(btrim(coalesce(p_note, '')), '') is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('type', 'note', 'text', left(btrim(p_note), 600))) end
      || jsonb_build_object('type', 'event', 'title', e.title, 'kicker', private.event_kind_label(e.kind), 'link', 'https://graas.org.in/events/' || lower(e.ref),
           'text', left(coalesce(nullif(btrim(e.summary), ''), regexp_replace(left(btrim(coalesce(e.description, '')), 320), '\s+\S*$', '') || case when char_length(btrim(coalesce(e.description, ''))) > 320 then '…' else '' end), 400),
           'items', (select jsonb_agg(jsonb_build_object('label', x.l, 't', x.t) order by x.n) from (values
              (1, 'When', to_char(e.starts_at at time zone 'Asia/Kolkata', 'FMDay, FMDD FMMonth YYYY, FMHH12:MI AM') || ' India time'),
              (2, 'Where', case e.mode when 'online' then 'Online. The joining link is in your account' when 'hybrid' then 'Online, or at ' || concat_ws(', ', e.venue, e.city) else nullif(concat_ws(', ', e.venue, e.city), '') end),
              (3, 'Speaker', nullif(concat_ws(', ', e.speaker_name, e.speaker_title), '')),
              (4, 'Fee', case when coalesce(e.price_member_paise, 0) = 0 then 'Free for members' else private.inr(e.price_member_paise) || ' for members' end),
              (5, 'Certificate', case when e.certificate then 'Yes, after attendance is marked' end)) x(n, l, t) where x.t is not null)))
$$;

/* Who may still be invited: active members and chapter coordinators who can attend, have not registered, were not invited
   to this event before and have not stopped news. */
create or replace function private.event_invitees(e public.events) returns table (user_id uuid, full_name text, who text)
language sql stable security definer set search_path = '' as $$
  select x.user_id, x.full_name, x.who from (
    select p.user_id, p.full_name, private.person_type(p.user_id) as who from private.engage_people() p where p.news
    union
    select pr.id, pr.full_name, 'chapter' from public.chapters c join public.profiles pr on pr.id = c.head_user
    where c.status = 'approved' and c.removed_at is null and pr.email_news and private.person_type(pr.id) is null
      and not exists (select 1 from public.staff_members s where s.user_id = pr.id and s.is_active)) x
  where private.event_register_check(e, x.user_id) is null
    and not exists (select 1 from public.messages m where m.dedupe_key = 'evinv:' || e.id || ':' || x.user_id || ':email' and m.status <> 'skipped')
$$;

create or replace function private.event_promo_block(e public.events) returns text
language sql stable security definer set search_path = '' as $$
  select case when e.id is null then 'Event not found.' when e.status <> 'approved' then 'Approve and publish the event first.'
              when e.starts_at <= now() then 'This event has already started.' when e.register_by is not null and e.register_by < now() then 'Registration has closed.'
              when e.capacity is not null and private.event_seats(e.id) >= e.capacity then 'This event is full.' end
$$;

create or replace function public.staff_event_promo(p_id uuid, p_note text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare e public.events; pr private.event_promos;
begin
  if not private.is_staff(array['event_manager', 'communications']::public.staff_role[]) then return private.err(null, 'Your role cannot do this.'); end if;
  select * into e from public.events where id = p_id;
  if private.event_promo_block(e) is not null then return private.err(null, private.event_promo_block(e)); end if;
  select * into pr from private.event_promos where event_id = e.id;
  return jsonb_build_object('ok', true, 'email_on', private.email_on(), 'in_weekly', coalesce(pr.in_weekly, false), 'sent_at', pr.sent_at,
    'sent', (select count(*) from public.messages m where m.event = 'event_invite' and m.dedupe_key like 'evinv:' || e.id || ':%' and m.status <> 'skipped'),
    'counts', (select coalesce(jsonb_object_agg(x.who, x.n), '{}'::jsonb) from (select i.who, count(*) n from private.event_invitees(e) i group by 1) x),
    'next_weekly', case when (private.engage() ->> 'weekly')::boolean then private.next_weekly() end,
    'room', private.news_room(), 'vars', private.event_invite_vars(e) || jsonb_build_object('name', 'Asha', 'stop', 'https://graas.org.in/unsubscribe'),
    'template', (select to_jsonb(t) from public.message_templates t where t.event = 'event_invite' and t.channel = 'email'));
end $$;

create or replace function public.staff_event_promote(p_id uuid, p_who text default 'all', p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e public.events; r record; v jsonb; n int := 0;
begin
  if not private.is_staff(array['event_manager', 'communications']::public.staff_role[]) then return private.err(null, 'Your role cannot do this.'); end if;
  if coalesce(p_who, '') not in ('all', 'college', 'professional', 'school', 'org', 'chapter') then return private.err(null, 'Choose who should be invited.'); end if;
  if not private.email_on() then return private.err(null, 'Email sending is switched off.'); end if;
  select * into e from public.events where id = p_id for update;
  if private.event_promo_block(e) is not null then return private.err(null, private.event_promo_block(e)); end if;
  v := private.event_invite_vars(e, p_note);
  for r in select * from private.event_invitees(e) i where p_who = 'all' or i.who = p_who loop
    n := n + private.enqueue(r.user_id, 'event_invite', v || jsonb_build_object('name', private.greet(r.user_id, r.full_name)), 'evinv:' || e.id || ':' || r.user_id);
  end loop;
  if n = 0 then return private.err(null, 'There is nobody new to invite. Everyone who can attend is registered or was invited before.'); end if;
  insert into private.event_promos (event_id, sent_at, by_staff) values (e.id, now(), (select auth.uid()))
  on conflict (event_id) do update set sent_at = now(), by_staff = excluded.by_staff, updated_at = now();
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'event_invite', 'events', e.ref, jsonb_build_object('who', p_who, 'emails', n, 'note', p_note));
  return jsonb_build_object('ok', true, 'messages', n);
end $$;

create or replace function public.staff_event_weekly(p_id uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  if not private.is_staff(array['event_manager', 'communications']::public.staff_role[]) then return private.err(null, 'Your role cannot do this.'); end if;
  select * into e from public.events where id = p_id;
  if p_on and private.event_promo_block(e) is not null then return private.err(null, private.event_promo_block(e)); end if;
  if e.id is null then return private.err(null, 'Event not found.'); end if;
  insert into private.event_promos (event_id, in_weekly, by_staff) values (e.id, coalesce(p_on, false), (select auth.uid()))
  on conflict (event_id) do update set in_weekly = excluded.in_weekly, by_staff = excluded.by_staff, updated_at = now();
  insert into public.audit_log (actor, action, entity, entity_id, detail) values ((select auth.uid()), 'event_in_weekly', 'events', e.ref, jsonb_build_object('on', p_on));
  return jsonb_build_object('ok', true, 'in_weekly', coalesce(p_on, false));
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 10. Access and schedule
-- ---------------------------------------------------------------------------------------------------------------
revoke all on private.engage_state, private.news_links, private.spotlights, private.week_questions, private.event_promos from public, anon, authenticated;
revoke all on function public.svc_news_sync_due(), public.svc_news_blocked(jsonb), public.svc_claim_messages(int) from public, anon, authenticated;
grant execute on function public.svc_news_sync_due(), public.svc_news_blocked(jsonb), public.svc_claim_messages(int) to service_role;
revoke all on function public.staff_engage(), public.staff_engage_save(jsonb), public.staff_engage_preview(text), public.staff_engage_sample(text) from public, anon;
grant execute on function public.staff_engage(), public.staff_engage_save(jsonb), public.staff_engage_preview(text), public.staff_engage_sample(text) to authenticated, service_role;
revoke all on function public.staff_event_promo(uuid, text), public.staff_event_promote(uuid, text, text), public.staff_event_weekly(uuid, boolean) from public, anon;
grant execute on function public.staff_event_promo(uuid, text), public.staff_event_promote(uuid, text, text), public.staff_event_weekly(uuid, boolean) to authenticated, service_role;
revoke all on function public.week_question(int, int) from public;
grant execute on function public.week_question(int, int) to anon, authenticated, service_role;
revoke all on function public.news_stop(text, boolean) from public;
grant execute on function public.news_stop(text, boolean) to anon, authenticated, service_role;

select cron.schedule('graas-engage', '30 4 * * *', 'select private.run_engage()');
