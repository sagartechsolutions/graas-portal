import Link from "next/link";
import Icon from "@/components/ui/Icon";
import Photo from "@/components/ui/Photo";
import Reveal from "@/components/ui/Reveal";
import { SectionHead } from "@/components/sections/Blocks";
import { getRewardRules } from "@/lib/data";
import { LEVELS } from "@/lib/levels";
import { BenchArt } from "@/components/prolab/BenchArt";
import { PRO_PARTS } from "@/lib/prolab";
import { SKILL_PARTS } from "@/lib/skills";

const RULES: [string, string][] = [["invite_active", "A person you invited becomes a paid member"], ["invite_free", "A person you invited becomes a free member"], ["invite_chapter", "A chapter you invited is approved"], ["invite_expert", "An expert you invited is approved"], ["skill", "You complete the Skill Series or the Robo Lab"], ["quiz_merit", "You earn a Certificate of Merit"], ["quiz", "You take a quiz"]];
const USES: [string, string][] = [["sparkle", "Merchandise and gifts"], ["mic", "Passes to paid sessions"], ["trophy", "A physical trophy"], ["certificate", "Special certificates"]];

export function SkillArt() {
  return (
    <div aria-hidden="true" className="grid-faint flex h-full items-center justify-center gap-2 p-5 sm:gap-3">
      {SKILL_PARTS.map((p, i) => (
        <span key={p.id} className={`grid aspect-square w-[15%] max-w-16 place-items-center rounded-2xl border-2 ${i < 3 ? "border-go bg-go-soft text-go-deep" : "border-line bg-white text-slate3"}`} style={{ transform: `translateY(${[10, -4, -12, -4, 10][i]}px)` }}>
          <Icon name={p.icon} size={26} />
        </span>
      ))}
    </div>
  );
}
export function LabArt() {
  return (
    <div aria-hidden="true" className="grid-faint grid h-full grid-cols-3 content-center gap-2.5 p-5">
      {PRO_PARTS.map((p) => (
        <span key={p.id} className="rounded-2xl border border-line bg-white px-2 py-1.5 [&_svg]:h-16 sm:[&_svg]:h-[4.5rem]"><BenchArt id={p.id} color={p.color} /></span>
      ))}
      <span className="grid place-items-center rounded-2xl border-2 border-go bg-go-soft text-go-deep"><Icon name="certificate" size={34} /></span>
    </div>
  );
}
export function QuizArt() {
  return (
    <div aria-hidden="true" className="flex h-full items-center justify-center p-5">
      <div className="w-full max-w-[19rem] rounded-2xl border border-line bg-white p-4 shadow-[var(--shadow-card)]">
        <p className="flex items-center justify-between text-sm font-semibold"><span>What does a PLC do first?</span><span className="readout rounded-full bg-mist px-2 py-0.5 text-xs">4:32</span></p>
        <div className="mt-3 grid gap-2 text-sm">
          {["Writes the outputs", "Reads the inputs", "Restarts"].map((t, i) => (
            <span key={t} className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${i === 1 ? "border-go bg-go-soft font-semibold text-go-deep" : "border-line text-ink2"}`}>
              <span className={`grid h-5 w-5 place-items-center rounded-full ${i === 1 ? "bg-go text-ink" : "border border-line"}`}>{i === 1 && <Icon name="check" size={13} strokeWidth={3} />}</span>
              {t}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
export function AwardArt() {
  return (
    <div aria-hidden="true" className="flex h-full items-center justify-center p-5">
      <div className="relative w-full max-w-[17rem] rounded-xl border border-line bg-white px-5 pb-5 pt-9 text-center shadow-[var(--shadow-card)]">
        <span className="absolute -top-6 left-1/2 grid h-14 w-14 -translate-x-1/2 place-items-center rounded-full bg-ink text-white"><Icon name="trophy" size={28} /></span>
        <p className="text-sm text-ink2">GRAAS award</p>
        <p className="text-lg font-semibold tracking-tight">Star of the Month</p>
        <span className="mx-auto mt-3 block h-1.5 w-32 rounded-full bg-line" />
        <span className="mx-auto mt-2 block h-1.5 w-20 rounded-full bg-line" />
      </div>
    </div>
  );
}

/** What there is to do, win and earn during a membership. Points come from the rules GRAAS sets in the admin. */
export default async function Engage() {
  const rules = await getRewardRules();
  const pts = RULES.filter(([k]) => (rules.points[k] ?? 0) > 0);
  const tiles = [
    { title: "GRAAS Robo Lab", who: "School students", text: "Build and name a robot, then play five series: parts, sensors, power, coding and the robot arm. In English, Marathi or Hindi, with badges and a certificate.", art: <Photo src="/photos/up-robo-lab" alt="" sizes="(min-width: 1024px) 560px, 100vw" className="h-full w-full" />, span: "lg:col-span-6" },
    { title: "GRAAS Robo Lab, engineering level", who: "College students and professionals", text: "Five working benches: move a robot arm, tune a motor, build PLC logic, teach a camera to sort, plan a robot cell. The tasks and questions fit your level. All five earn a certificate.", art: <LabArt />, span: "lg:col-span-6" },
    { title: "GRAAS Skill Series", who: "College students", text: "Five short parts on robots, sensing, PLC, drives and software. Read the notes, answer six questions, earn a badge. All five earn a certificate.", art: <SkillArt />, span: "lg:col-span-4" },
    { title: "GRAAS quizzes", who: "Every member", text: "GRAAS announces quizzes through the year. Take them online, in your own time. Everyone who takes part gets a certificate, and high scores earn a Certificate of Merit.", art: <QuizArt />, span: "lg:col-span-4" },
    { title: "GRAAS awards", who: "Every member and chapter", text: "Star of the Month, Ambassador, Best Chapter and more. Each award comes with a certificate that anyone can check by its number or QR code.", art: <AwardArt />, span: "lg:col-span-4" },
  ];
  return (
    <section id="engagement" className="section scroll-mt-20">
      <div className="shell">
        <SectionHead kicker="Engagement" title="Play, take a quiz, win an award, bring a friend." intro="These open in your account as soon as your membership is active. Every certificate can be checked on the Verify page." />
        <ul className="mt-8 grid gap-5 lg:grid-cols-12">
          {tiles.map((t, i) => (
            <li key={t.title} className={t.span}>
              <Reveal delay={(i % 2) * 0.08} className="h-full">
                <div className="card flex h-full flex-col overflow-hidden">
                  <div className="h-56 overflow-hidden bg-mist sm:h-60">{t.art}</div>
                  <div className="p-6">
                    <p className="text-sm font-semibold text-go-deep">{t.who}</p>
                    <h3 className="h-card mt-1">{t.title}</h3>
                    <p className="mt-2 text-ink2">{t.text}</p>
                  </div>
                </div>
              </Reveal>
            </li>
          ))}
        </ul>
        <Reveal className="mt-5">
          <div className="grid gap-8 overflow-hidden rounded-[28px] bg-ink p-6 text-white sm:p-9 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
            <div>
              <p className="text-sm font-semibold text-[#5fe08a]">Invite and earn</p>
              <h3 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Bring a friend to GRAAS. Get points when they join.</h3>
              <p className="mt-4 text-white/80">Every account has its own invite link and code. Share it, see who accepted and who is active, and use your points in the GRAAS rewards list.</p>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {USES.map(([icon, t]) => (
                  <li key={t} className="flex items-center gap-3 rounded-2xl bg-white/[0.08] px-4 py-3 font-medium"><Icon name={icon} size={22} className="shrink-0 text-[#5fe08a]" />{t}</li>
                ))}
              </ul>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/account?tab=invite" className="btn btn-light">Get my invite link</Link>
              </div>
            </div>
            <div className="grid content-start gap-5">
              {rules.enabled && pts.length > 0 && (
                <dl className="divide-y divide-white/15 rounded-2xl border border-white/15">
                  {pts.map(([k, t]) => (
                    <div key={k} className="flex items-center justify-between gap-4 px-5 py-3">
                      <dt className="text-white/85">{t}</dt>
                      <dd className="readout text-xl font-medium">+{rules.points[k]}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <div>
                <p className="text-sm text-white/70">Levels, by people who became active through you</p>
                <ol className="mt-3 flex items-end gap-2">
                  {LEVELS.map(({ at, name }, i) => (
                    <li key={name} className="flex-1">
                      <span className="flex flex-col justify-end rounded-t-xl bg-white/[0.12] p-2.5 sm:p-3" style={{ height: 58 + i * 18 }}><b className="readout text-xl font-medium">{at}</b></span>
                      <span className="mt-1.5 block text-xs font-medium sm:text-sm">{name}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
          <p className="mt-3 text-sm text-ink2">Points have no cash value. Rewards are shown in the account as GRAAS opens them, and some have limited stock.</p>
        </Reveal>
      </div>
    </section>
  );
}
