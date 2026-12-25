"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The staff demo: the real screens of each login, fed with sample people from this file. Nothing here reads or writes
 * the database, so no member number, chapter number or receipt number is ever used up. Sample numbers end in 00000.
 */
export const DEMO_ROLES = [
  { id: "student", label: "College student", path: "account", note: "Paid, active student member" },
  { id: "unpaid", label: "Student, not paid yet", path: "account", note: "Signed up, payment still to come" },
  { id: "school", label: "School student", path: "account", note: "Added by a school chapter" },
  { id: "professional", label: "Professional", path: "account", note: "Working engineer or faculty" },
  { id: "institution", label: "Institute", path: "account", note: "College or university membership" },
  { id: "industry", label: "Company", path: "account", note: "Industry membership" },
  { id: "expert", label: "Expert", path: "studio", note: "Approved to host sessions" },
  { id: "applicant", label: "Expert, waiting", path: "studio", note: "Application being checked, with chat" },
  { id: "coordinator", label: "College chapter coordinator", path: "chapter", note: "Approved college chapter" },
  { id: "teacher", label: "School chapter coordinator", path: "chapter", note: "Approved school chapter" },
] as const;
export type DemoRole = (typeof DEMO_ROLES)[number]["id"];
export const DEMO_SAVE = "This is the demo, so nothing is saved.";

const ME = "00000000-0000-4000-8000-000000000001";
const day = (n: number, h = 11) => new Date(Math.floor(Date.now() / 86400000) * 86400000 + n * 86400000 + h * 3600000 + 1800000).toISOString();
const d10 = (n: number) => day(n).slice(0, 10);
const price: Record<string, [string, string, number, string]> = { student: ["student-annual", "Student", 500, "STU"], professional: ["professional-annual", "Professional", 1500, "PRO"], institution: ["institution-annual", "Institution", 5000, "ORG"], industry: ["industry-annual", "Industry", 7500, "ORG"] };

function quote(p: number, name: string, years: number, off: number) {
  const base = p * 100 * years, disc = Math.round((base * off) / 100);
  return { ok: true, plan_name: name, annual_paise: p * 100, term_years: years, term_label: years === 1 ? "1 year" : years === 10 ? "Lifetime" : `${years} years`, base_paise: base, term_discount_paise: disc, term_discount_percent: off, discount_paise: 0, gst_paise: 0, gst_percent: 0, total_paise: base - disc };
}
function account(role: DemoRole, options: any) {
  const aud = role === "school" || role === "unpaid" ? "student" : ["expert", "applicant", "coordinator", "teacher"].includes(role) ? "professional" : role;
  const org = aud === "institution" || aud === "industry";
  const [code, name, fee, series] = role === "school" ? ["school-student", "School Student", 0, "STU"] as const : price[aud];
  const who: Record<string, any> = {
    student: { full_name: "Riya Deshmukh", organisation: "Sample Engineering College", course: "B.E. / B.Tech", branch: "Robotics and Automation", study_year: "Third year", gender: "Female", dob: "2005-06-14" },
    school: { full_name: "Aarav Sunil Patil", organisation: "Sample Public School", course: "School (Class 1 to 12)", study_year: "Class 8", gender: "Male", dob: "2013-03-09", guardian_name: "Sunil Patil", guardian_phone: "9000000001", login_id: "sample.student", email: null },
    professional: { full_name: "Meera Kulkarni", organisation: "Sample Automation Works", designation: "Automation engineer", gender: "Female", dob: "1994-02-20" },
    institution: { full_name: "Dr. Anil Joshi", organisation: "Sample Institute of Technology", designation: "Head of department" },
    industry: { full_name: "Neha Shah", organisation: "Sample Robotics Pvt Ltd", designation: "HR manager" },
  };
  const w = who[role] ?? who[aud];
  const active = role !== "unpaid";
  return {
    profile: { id: ME, email: "sample@example.com", phone: "9000000000", kind: aud, city: "Nashik", state: "Maharashtra", country: "India", referral_code: "SAMPLE01", email_verified_at: day(-20), phone_verified_at: day(-20), wa_updates: true, email_news: true, pledged_at: active ? day(-19) : null, pledge_version: 1, must_change_password: false, photo_updated_at: active ? day(-19) : null, website: org ? "https://example.com" : null, created_at: day(-20), ...w },
    membership: {
      id: "m1", status: active ? "active" : "pending_payment", member_no: active ? `GRAAS-${series}-00000` : null, organisation: w.organisation, starts_on: active ? d10(-19) : null, ends_on: active ? d10(345) : null, activated_at: active ? day(-19) : null,
      plan: { code, name, audience: aud, price_inr: fee, duration_months: 12, requires_approval: org, gst_percent: 0, self_join: role !== "school", benefits: [], tagline: "" },
      quote: quote(fee, name, 1, 0), terms: role === "school" ? [] : [[1, 0, "1 year"], [3, 15, "3 years"], [5, 25, "5 years"], [10, 40, "Lifetime"]].map(([y, o, l]) => ({ years: y, label: l, discount_percent: o, quote: quote(fee, name, y as number, o as number) })), change: null, change_options: [],
    },
    orders: active && fee ? [{ id: "o1", status: "paid", total_paise: fee * 100, base_paise: fee * 100, receipt_no: "GRAAS/SAMPLE/00000", plan_name: name, term_label: "1 year", kind: "new", purpose: "membership", paid_at: day(-19), created_at: day(-19), payer_name: w.full_name, payer_email: "sample@example.com", method: "upi", rzp_payment_id: "pay_SAMPLE", refunded_paise: 0, gst_paise: 0, discount_paise: 0, term_discount_paise: 0 }] : [],
    tickets: [], referrals: 3, pay_online: true, is_staff: false, options, chapter_member: role === "student" ? { label: "Sample Engineering College, Robotics and Automation chapter", code: "GRAAS-CHAP-0000", kind: "college", head: "Prof. Sample" } : role === "school" ? { label: "Sample Public School school chapter", code: "GRAAS-CHAP-0000", kind: "school", head: "Teacher Sample" } : null, my_chapter: null,
    channels: { email: true, whatsapp: false, email_required: true, phone_required: false }, today: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }),
  };
}
const ev = (x: any) => ({ id: x.ref, kind: "webinar", kind_label: "Webinar", mode: "online", host_type: "graas", host: { name: "GRAAS" }, audience: ["school", "college", "professional", "public"], price_member_paise: 0, price_public_paise: 0, certificate: true, topics: ["Automation"], status: "approved", seats_taken: 42, capacity: 200, open: true, past: false, description: "A sample session to show how events look.", summary: "A sample session to show how events look.", speaker_name: "Sample Speaker", speaker_title: "Automation lead", ...x });
const events = () => [
  ev({ ref: "GRAAS-EVT-00000", title: "Sample webinar: Introduction to PLC programming", starts_at: day(9), ends_at: day(9, 12) }),
  ev({ ref: "GRAAS-EVT-00000B", kind: "competition", kind_label: "Competition", title: "Sample competition: Line follower race", mode: "offline", venue: "College lab", city: "Nashik", starts_at: day(16, 5), ends_at: day(16, 11) }),
  ev({ ref: "GRAAS-EVT-00000C", kind: "lecture", kind_label: "Industry lecture", title: "Sample lecture: A day in a robot welding shop", starts_at: day(23), ends_at: day(23, 12), price_public_paise: 19900 }),
];
const past = () => ev({ ref: "GRAAS-EVT-00000D", title: "Sample session: Sensors on the shop floor", starts_at: day(-6), ends_at: day(-6, 12), open: false, past: true, registered: 38, attended: 31 });
const opp = (x: any) => ({ id: x.ref, kind: "internship", kind_label: "Internship", status: "approved", open: true, org_name: "Sample Robotics Pvt Ltd", org: { id: "x", city: "Pune", about: "Builds pick and place cells.", sector: "Robotics" }, work_mode: "onsite", location: "Pune", skills: ["PLC", "Pneumatics", "CAD"], audience: ["college", "professional"], openings: 2, pay: "₹12,000 a month", duration: "3 months", description: "A sample post to show how opportunities look.", created_at: day(-2), apply_by: d10(20), deadline: d10(20), ...x });
const opps = () => [opp({ ref: "GRAAS-OPP-00000", title: "Sample: Robotics intern, pick and place cell", score: 82 }), opp({ ref: "GRAAS-OPP-00000B", kind: "problem", kind_label: "Problem statement", title: "Sample: Stop labels from skewing on a bottling line", pay: "Prize ₹25,000", openings: null, score: 64 }), opp({ ref: "GRAAS-OPP-00000C", kind: "job", kind_label: "Job", title: "Sample: Junior automation engineer", pay: "₹3.6 lakh a year", score: 58 })];
const career = (org: boolean) => ({
  user_id: ME, headline: org ? "" : "Robotics enthusiast who builds working prototypes", about: org ? "" : "I like taking a machine from sketch to working prototype, and I am looking for work on a real shop floor.",
  skills: org ? [] : ["PLC programming", "ROS 2", "Python", "SolidWorks", "Arduino", "Machine vision"], languages: org ? [] : ["English", "Hindi", "Marathi"], locations: ["Pune", "Nashik"], open_to: org ? [] : ["internship", "job"], links: {}, discoverable: true, public_profile: true, public_views: 27,
  experience: org ? [] : [{ title: "Automation intern", org: "Sample Automation Works", kind: "Internship", place: "Nashik", from: "Jun 2026", to: "Jul 2026", summary: "Wired and tested a two-station pick and place unit." }],
  education: org ? [] : [{ course: "B.E. Robotics and Automation", institute: "Sample Engineering College", from: "2024", to: "2028" }], projects: org ? [] : [{ title: "Line-following stock robot", role: "Team lead", year: "2026", summary: "Carries 5 kg between two marked stations.", tools: "Arduino, IR sensors" }],
  achievements: org ? [] : [{ title: "Winner, college robot race", year: "2026" }], certifications: org ? [] : [{ name: "PLC basics", issuer: "Sample Institute", year: "2026" }],
  org_about: org ? "A sample organisation page." : null, org_sector: org ? "Robotics" : null, org_size: org ? "51 to 200" : null, org_website: org ? "https://example.com" : null, cover_style: "circuit", resume_prefs: {},
});
const card = (n: string, i: number) => ({ id: `c${i}`, full_name: n, city: "Pune", state: "Maharashtra", organisation: "Sample Engineering College", course: "B.E. / B.Tech", branch: "Mechatronics", study_year: "Final year", photo_updated_at: null, plan: { name: "Student", code: "student-annual", audience: "student" }, member_no: "GRAAS-STU-00000", mp: career(false) });
const QUIZ = [
  { question: "Which sensor detects metal parts without touching them?", options: ["Inductive proximity sensor", "Thermometer", "Microphone", "Barometer"], answer: 0, reason: "An inductive sensor reacts to metal near its face.", difficulty: 1, topic: "Sensors", hint: "It makes a magnetic field.", alt: "Picture: magnet, box", art: { k: "scene", i: ["magnet", "box"] } },
  { question: "What does a PLC do first in each scan?", options: ["Writes the outputs", "Reads the inputs", "Restarts", "Prints a report"], answer: 1, reason: "It reads the inputs, runs the program, then writes the outputs.", difficulty: 2, topic: "PLC", hint: "It must know what is happening before it can decide.", alt: "Steps: unknown, then Run program, then Write outputs", art: { k: "chain", b: ["?", "Run program", "Write outputs"] } },
  { question: "How many degrees of freedom does a typical welding robot arm have?", options: ["Two", "Three", "Six", "Twelve"], answer: 2, reason: "Three for position and three for orientation.", difficulty: 3, topic: "Robots", hint: "Three to move, three to turn.", alt: "Picture: robot arm", art: { k: "scene", i: ["arm"] } },
];
const student = (n: string, i: number, school: boolean, status = "active") => ({ id: `r${i}`, user_id: `u${i}`, full_name: n, email: school ? null : `sample${i}@example.com`, login_id: school ? `sample.student${i}` : null, contact_email: null, phone: school ? null : "9000000000", gender: i % 2 ? "Female" : "Male", dob: school ? "2013-05-01" : "2005-05-01", course: school ? "School (Class 1 to 12)" : "B.E. / B.Tech", study_year: school ? "Class 8" : "Second year", branch: school ? null : "Mechanical", roll_no: String(10 + i), guardian_name: school ? "Parent Sample" : null, guardian_phone: school ? "9000000001" : null, seat: "free", status, member_no: status === "active" ? `GRAAS-${school ? "SCH" : "STU"}-26-00000` : null, membership_status: status === "active" ? "active" : null, ends_on: d10(340), has_photo: i % 3 > 0, signed_in: i % 4 > 0, login_sent_at: day(-9), created_at: day(-12) });

/** A stand-in for the database connection that answers from the samples above. Every change is refused politely. */
export function demoClient(role: DemoRole, options: any): SupabaseClient {
  const acct = account(role, options), org = role === "institution" || role === "industry", school = role === "teacher";
  const refuse = { ok: false, error: DEMO_SAVE };
  const quizTaken: any[] = [];
  const lab: any = { robot: { head: "dome", base: "wheels", arms: "hand", color: "green", name: "Chintu" }, days: 4, streak: 3, today_done: false, certificate_no: null, completed_at: null, series: { build: { first_right: 5, asked: 5, plays: 1, completed_at: day(-3) }, sense: { first_right: 4, asked: 5, plays: 1, completed_at: day(-2) } } };
  const skill: any = { certificate_no: null, completed_at: null, series: { robots: { first_right: 5, asked: 6, plays: 1, completed_at: day(-2) }, sensing: { first_right: 4, asked: 6, plays: 1, completed_at: day(-1) } } };
  const pro: any = { level: role === "student" || role === "unpaid" ? "college" : "professional", certificate_no: null, completed_at: null, parts: { arm: { first_right: 4, asked: 5, plays: 1, completed_at: day(-2) }, control: { first_right: 5, asked: 5, plays: 1, completed_at: day(-1) } } };
  const chat = [{ id: 1, staff: true, body: "Please share a link to a past session, recording or sample slides.", at: day(-1, 5), read: true }, { id: 2, staff: false, body: "Here is a recording of my last webinar: https://example.com/recording", at: day(-1, 7), read: true }];
  const expert = { user_id: ME, full_name: "Vikram Sample", headline: "Head of automation, Sample Motors", organisation: "Sample Motors", designation: "Head of automation", bio: "Fifteen years on robot welding lines. I teach PLC logic, robot safety and line planning with real cases.", expertise: ["PLC", "Robot safety", "Line planning"], linkedin: "https://linkedin.com/in/sample", status: role === "applicant" ? "pending" : "approved", created_at: day(-4) };
  const chapter: any = { id: "ch1", kind: school ? "school" : "college", code: school ? "GRAAS-CHAP-0000" : "GRAAS-CHAP-0000", institution: school ? "Sample Public School" : "Sample Engineering College", branch: school ? null : "Mechanical", label: school ? "Sample Public School school chapter" : "Sample Engineering College, Mechanical chapter", address: "1 Sample Road", city: "Nashik", state: "Maharashtra", pincode: "422001", principal_name: "Dr. Sample Principal", head_user: ME, head_name: school ? "Teacher Sample" : "Prof. Sample Coordinator", head_email: "sample@example.com", head_phone: "9000000000", head_designation: school ? "Science teacher" : "Assistant professor", head_department: school ? "Science" : "Mechanical", logo_path: school ? null : "sample-logo", logo_at: school ? null : day(-9), certificate_opened_at: school ? null : day(-9), letter_path: "sample", letter_uploaded_at: day(-14), status: "approved", free_seats: 15, min_members: 10, submitted_at: day(-13), approved_at: day(-10), valid_until: d10(354), created_at: day(-15), certificate_issued_at: day(-9), coordinator: { cert: { no: "GRAAS-CC-SAMPLE00", issued_at: day(-9), name: school ? "Teacher Sample" : "Prof. Sample Coordinator", designation: school ? "Science teacher" : "Assistant professor", opened_at: school ? day(-8) : null }, note: null, photo_at: school ? day(-8) : null } };
  const names = ["Asha Sample", "Rohan Sample", "Sara Sample", "Kabir Sample", "Diya Sample", "Arjun Sample", "Isha Sample", "Om Sample", "Tara Sample", "Yash Sample", "Nisha Sample", "Dev Sample"];
  const rpcs: Record<string, (a: any) => any> = {
    my_account: () => acct,
    my_role: () => ({ signed_in: true, staff: null, member: true, coordinator: role === "coordinator" || role === "teacher", expert: null, name: acct.profile.full_name }),
    my_profile: () => career(org),
    my_public: () => ({ member_no: acct.membership.member_no, public_profile: true, is_public_now: true, resume_prefs: {}, cover_style: "circuit", views: 27, can_be_public: role !== "school" }),
    my_documents: () => (org || role === "school" ? [] : [{ id: "d1", kind: "certificate", title: "PLC programming, level 1", issuer: "Sample Institute", issued_on: d10(-90), path: "x", file_name: "plc.pdf", mime: "application/pdf", size_bytes: 240000, show_public: true, share_with_companies: false, verify_status: "verified", verified_at: day(-12), created_at: day(-15) }]),
    member_public: () => ({ found: true, state: "active", kind: "member", name: acct.profile.full_name, member_no: acct.membership.member_no, plan: acct.membership.plan.name, audience: acct.membership.plan.audience, public: true, views: 27, documents: [], verified_docs: 1, events_attended: 2, pledged: true, profile: { ...career(org), ...acct.profile } }),
    member_events: () => ({ member: role !== "unpaid", audience: role === "school" ? "school" : "college", upcoming: events().map((e) => ({ ...e, my_price_paise: 0, my_status: null })), mine: role === "unpaid" ? [] : [{ ...past(), registration: { id: "00000000-0000-4000-8000-00000000000a", status: "attended", amount_paise: 0, attended_at: day(-6, 12), created_at: day(-8) }, join_link: null, certificate_ready: true }] }),
    member_opportunities: () => ({ audience: "college", items: opps().map((o) => ({ ...o, saved: false, applied: null })) }),
    my_applications: () => [{ id: "a1", status: "shortlisted", source: "applied", note: "", created_at: day(-5), updated_at: day(-1), connected: false, opportunity: opps()[0], contact: null }],
    org_opportunities: () => ({ can_post: true, org: { name: acct.profile.organisation }, items: opps().slice(0, 2).map((o, i) => ({ ...o, org_name: acct.profile.organisation, applicants: 6 - i, new: 2, connected: 1, invited: 1 })) }),
    org_applicants: () => names.slice(0, 3).map((n, i) => ({ id: `ap${i}`, status: ["applied", "shortlisted", "interview"][i], source: "applied", note: "I would like to work on this.", created_at: day(-3), updated_at: day(-1), member_ok: false, company_ok: false, connected: false, card: card(n, i), contact: null, score: 80 - i * 7 })),
    org_matches: () => names.slice(3, 8).map((n, i) => ({ card: card(n, i + 3), score: 88 - i * 6 })),
    my_expert: () => ({ profile: { full_name: expert.full_name, email: "sample@example.com", phone: "9000000000", organisation: expert.organisation, designation: expert.designation }, expert: role === "expert" || role === "applicant" ? expert : null, events: role === "expert" ? [{ ...events()[0], host_type: "expert", host: { name: expert.full_name }, registered: 42, gross_paise: 0, money: { model: "none", fee_pct: 20, listing_fee_paise: 0, listing_paid: false }, payout: null }, { ...past(), host_type: "expert", host: { name: expert.full_name }, price_public_paise: 19900, gross_paise: 597000, money: { model: "ticket_share", fee_pct: 20, listing_fee_paise: 0, listing_paid: false }, payout: null }] : [] }),
    expert_chat: () => (role === "applicant" ? { ok: true, messages: chat } : { ok: true, messages: [] }),
    expert_send: (a) => { chat.push({ id: chat.length + 1, staff: false, body: a.p_body, at: new Date().toISOString(), read: false }); return { ok: true, messages: [...chat] }; },
    certificate_generate: (a) => {
      const now = new Date().toISOString();
      if (a.p_which === "chapter") chapter.certificate_opened_at = now;
      else chapter.coordinator = { ...chapter.coordinator, cert: { ...chapter.coordinator.cert, opened_at: now } };
      return { ok: true };
    },
    my_chapter: () => ({ free: school ? null : { seats: 15, used: 15, waiting: 0, left: 0, next_on: d10(340) }, chapter, members: school ? names.map((n, i) => student(n, i, school, i === 11 ? "pending" : "active")) : [...names, "Meera Sample", "Vivek Sample", "Lata Sample", "Harsh Sample", "Gauri Sample", "Nikhil Sample", "Pooja Sample", "Samar Sample"].map((n, i) => ({ ...student(n, i, school, i > 14 ? "awaiting_payment" : "active"), seat: i > 14 ? "paid" : "free" })), orders: [], settings: { open: true, free_seats: 15, min_members: 10, valid_months: 12 }, seat_quote: quote(500, "Student", 1, 0), options, profile: { id: ME, full_name: chapter.head_name, email: "sample@example.com", phone: "9000000000", designation: chapter.head_designation, organisation: chapter.institution, city: "Nashik", state: "Maharashtra", email_verified: true }, email_on: true, pay_online: true, org: null, today: acct.today }),
    chapter_events: () => [{ ...events()[1], host_type: "chapter", host: { name: chapter.label, code: chapter.code }, registered: 18 }],
    host_registrations: () => names.slice(0, 6).map((n, i) => ({ id: `g${i}`, user_id: `u${i}`, status: "registered", amount_paise: 0, created_at: day(-2), name: n, organisation: "Sample Engineering College", city: "Nashik", member_no: "GRAAS-STU-00000" })),
    my_changes: () => ({ ok: true, level: role === "unpaid" || role === "applicant" ? 0 : 2, photo_open: role === "unpaid" || role === "applicant" || (role === "coordinator" && !chapter.coordinator.cert.opened_at), requests: [], asks: [] }),
    lab_state: () => ({ ok: true, lab }),
    lab_robot: (a) => { lab.robot = a.p; return { ok: true, lab: { ...lab } }; },
    lab_day: () => { lab.today_done = true; return { ok: true, lab: { ...lab } }; },
    lab_finish: (a) => { lab.series = { ...lab.series, [a.p_series]: { first_right: a.p_right, asked: a.p_asked, plays: 1, completed_at: new Date().toISOString() } }; const all = Object.keys(lab.series).length === 5; if (all && !lab.certificate_no) Object.assign(lab, { certificate_no: "GRAAS-RL-SAMPLE00", completed_at: new Date().toISOString() }); return { ok: true, lab: { ...lab }, certificate_new: all }; },
    skill_state: () => ({ ok: true, skill }),
    skill_finish: (a) => { skill.series = { ...skill.series, [a.p_series]: { first_right: a.p_right, asked: a.p_asked, plays: 1, completed_at: new Date().toISOString() } }; const all = Object.keys(skill.series).length === 5, fresh = all && !skill.certificate_no; if (fresh) Object.assign(skill, { certificate_no: "GRAAS-SK-SAMPLE00", completed_at: new Date().toISOString() }); return { ok: true, skill: { ...skill }, certificate_new: fresh }; },
    pro_lab_state: () => ({ ok: true, lab: pro }),
    pro_lab_finish: (a) => { pro.parts = { ...pro.parts, [a.p_part]: { first_right: a.p_right, asked: a.p_asked, plays: 1, completed_at: new Date().toISOString() } }; const fresh = Object.keys(pro.parts).length === 5 && !pro.certificate_no; if (fresh) Object.assign(pro, { certificate_no: "GRAAS-RP-SAMPLE00", completed_at: new Date().toISOString() }); return { ok: true, lab: { ...pro }, certificate_new: fresh }; },
    my_quizzes: () => ({ ok: true, group: role === "school" ? "school" : role === "student" ? "college" : "professional", quizzes: [
      { id: "q1", ref: "GRAAS-QUIZ-0000", title: "Sample quiz: Automation basics", summary: "Three sample questions. Try it: your result is real, but nothing is saved.", topic: "Automation", state: "open", opens_at: day(-1), closes_at: day(5), minutes: 5, attempts: 10, certificate: true, merit_percent: 60, answers: "after", questions: 3, points: 10, merit_points: 20, mine: [...quizTaken], running: null, board: null },
      { id: "q2", ref: "GRAAS-QUIZ-0000", title: "Sample quiz: Robot safety week", summary: "This is how an announced quiz looks before it opens.", topic: "Safety", state: "upcoming", opens_at: day(6), closes_at: day(12), minutes: 15, attempts: 1, certificate: true, merit_percent: 60, answers: "close", questions: 20, points: 10, merit_points: 20, mine: [], running: null, board: null },
    ] }),
    quiz_start: (a) => (a.p_quiz === "q1" ? { ok: true, attempt: "t1", title: "Sample quiz: Automation basics", minutes: 5, left: 300, questions: QUIZ.map(({ question, options, difficulty, topic, hint, art, alt }, i) => ({ id: String(i), question, options, difficulty, topic, hint, art, alt })) } : refuse),
    quiz_submit: (a) => {
      const score = QUIZ.filter((q, i) => a.p_answers[i] === q.answer).length;
      const r = { id: `t${quizTaken.length}`, score, total: 3, seconds: 48, submitted_at: new Date().toISOString(), certificate_no: quizTaken.length ? null : "GRAAS-QZ-SAMPLE00", merit: score >= 2, over_time: false, review: QUIZ.map((q, i) => ({ ...q, picked: a.p_answers[i] ?? null })) };
      quizTaken.unshift(r);
      return { ok: true, result: r };
    },
    my_awards: () => [{ id: "w1", award_no: "GRAAS-AWD-SAMPLE", title: role === "coordinator" || role === "teacher" ? "Best Chapter" : "Star of the Month", category: "Recognition", citation: "for outstanding activity and support to fellow members this month.", awarded_on: d10(-4), points: 100, name: role === "coordinator" || role === "teacher" ? chapter.label : org ? acct.profile.organisation : acct.profile.full_name, for: role === "coordinator" || role === "teacher" ? "chapter" : "person" }],
    my_rewards: () => ({ ok: true, code: "SAMPLE01", enabled: true, member: true, young: role === "school", rules: { invite_active: 100, invite_free: 10, invite_chapter: 300, invite_expert: 50, quiz: 10, quiz_merit: 20, skill: 50 }, balance: 330, earned: 430,
      invited: [{ name: "Asha S.", joined: day(-8), as: "Student member", state: "active", points: 100 }, { name: "Rohan S.", joined: day(-5), as: "Professional member", state: "active", points: 100 }, { name: "Sara S.", joined: day(-1), as: "Student member", state: "payment", points: 0 }],
      ledger: [{ kind: "award", points: 100, note: "Star of the Month", created_at: day(-4) }, { kind: "quiz_merit", points: 20, note: "Automation basics", created_at: day(-5) }, { kind: "quiz", points: 10, note: "Automation basics", created_at: day(-5) }, { kind: "invite_active", points: 100, note: "Rohan S.", created_at: day(-5) }, { kind: "invite_active", points: 100, note: "Asha S.", created_at: day(-7) }],
      items: [{ id: "i1", title: "Sample: One paid session free", kind: "session", description: "A free seat at one paid GRAAS session.", points: 200, left: null, needs_address: false }, { id: "i2", title: "Sample: GRAAS T-shirt", kind: "merchandise", description: "With the GRAAS logo, in your size.", points: 800, left: 12, needs_address: true }, { id: "i3", title: "Sample: Ambassador trophy", kind: "trophy", description: "A physical trophy with your name.", points: 2500, left: null, needs_address: true }], claims: [] }),
    quote_plan: () => acct.membership.quote,
  };
  const tables: Record<string, any> = { pledge_texts: { version: 1, title: "The GRAAS member pledge", intro: "As a member of GRAAS, I promise to", points: ["Keep learning, and build with care.", "Share what I know with others.", "Use robotics and automation for the good of people.", "Work honestly and give credit to others.", "Put safety first in every project.", "Respect every member.", "Represent GRAAS with pride."] }, profiles: { must_change_password: false }, site_settings: { value: {} } };
  const session: any = { user: { id: ME, email: "sample@example.com" }, access_token: "demo" };
  const answer = (v: any) => Promise.resolve({ data: v, error: null, count: Array.isArray(v) ? v.length : 0 });
  const table = (name: string) => {
    const b: any = new Proxy({}, {
      get: (_t, k: string) => {
        if (k === "then") return (ok: any, no: any) => answer(tables[name] ? [tables[name]] : []).then(ok, no);
        if (k === "maybeSingle" || k === "single") return () => answer(tables[name] ?? null);
        if (["insert", "update", "upsert", "delete"].includes(k)) return () => { const r: any = Promise.resolve({ data: null, error: { message: DEMO_SAVE } }); r.eq = () => r; r.select = () => r; r.single = () => r; return r; };
        return () => b;
      },
    });
    return b;
  };
  const no = { data: null, error: { message: DEMO_SAVE } };
  return {
    rpc: (fn: string, a: any = {}) => answer(rpcs[fn] ? rpcs[fn](a) : refuse),
    from: table,
    auth: { getSession: () => Promise.resolve({ data: { session }, error: null }), getUser: () => Promise.resolve({ data: { user: session.user }, error: null }), onAuthStateChange: (cb: any) => { window.setTimeout(() => cb("INITIAL_SESSION", session), 0); return { data: { subscription: { unsubscribe() {} } } }; }, signOut: () => Promise.resolve({ error: null }), signInWithPassword: () => Promise.resolve(no), updateUser: () => Promise.resolve(no) },
    storage: { from: () => ({ createSignedUrl: (path: string) => Promise.resolve({ data: path.endsWith("/photo.jpg") ? { signedUrl: `/sample-${org ? "logo" : "person"}.svg?demo=1` } : path === "sample-logo" ? { signedUrl: "/sample-logo.svg?demo=1" } : null, error: null }), download: () => Promise.resolve(no), upload: () => Promise.resolve(no), remove: () => Promise.resolve(no), getPublicUrl: () => ({ data: { publicUrl: "" } }) }) },
    functions: { invoke: () => Promise.resolve({ data: refuse, error: null }) },
  } as unknown as SupabaseClient;
}
