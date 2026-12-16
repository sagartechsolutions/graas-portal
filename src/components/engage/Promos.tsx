"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import Icon from "@/components/ui/Icon";
import { browserClient } from "@/lib/browser";
import type { Skill } from "@/lib/skills";
import { proDone, type ProLab } from "@/lib/prolab";
import { skillDone } from "./SkillSeries";
import { when } from "./Quizzes";

/** What a member can do next: an open quiz, the skill series, and inviting others. Sits above their home page. */
export default function Promos({ go, skill, pro, school }: { go: (t: string) => void; skill?: Skill | null; pro?: ProLab | null; school?: boolean }) {
  const [quiz, setQuiz] = useState<any>(null);
  useEffect(() => {
    let live = true;
    browserClient().rpc("my_quizzes").then(({ data }) => {
      if (live && data?.ok) setQuiz(data.quizzes.find((q: any) => (q.state === "open" && q.mine.length === 0) || q.state === "upcoming") ?? null);
    });
    return () => {
      live = false;
    };
  }, []);
  const n = skillDone(skill), b = proDone(pro);
  const cards = [
    quiz && { id: "quizzes", icon: "star", title: quiz.state === "open" ? `Quiz open: ${quiz.title}` : `Quiz coming up: ${quiz.title}`, text: quiz.state === "open" ? `${quiz.questions} questions${quiz.minutes ? `, ${quiz.minutes} minutes` : ""}. ${quiz.certificate ? "Certificate for taking part." : ""}` : `Opens ${when(quiz.opens_at)}, India time.`, act: quiz.state === "open" ? "Take the quiz" : "See details" },
    pro && b < 5 && { id: "prolab", icon: "robot", title: b === 0 ? "New: GRAAS Robo Lab" : `Robo Lab: ${b} of 5 benches done`, text: "Move a robot arm, tune a motor, write PLC logic. Five working benches and a certificate.", act: b === 0 ? "Open the lab" : "Continue" },
    skill && n < 5 && { id: "skills", icon: "learn", title: n === 0 ? "GRAAS Skill Series" : `Skill Series: ${n} of 5 done`, text: "Five short parts on robotics and automation, with badges and a certificate.", act: n === 0 ? "Start" : "Continue" },
    { id: "invite", icon: "people", title: school ? "Tell your friends" : "Invite and earn points", text: school ? "Share your link. Points can be used for rewards." : "Bring classmates and colleagues to GRAAS. Use your points for rewards.", act: "Get my link" },
  ].filter(Boolean) as { id: string; icon: string; title: string; text: string; act: string }[];
  return (
    <ul className="mb-5 flex flex-wrap gap-3 print:hidden">
      {cards.map((c) => (
        <li key={c.id} className="min-w-[min(100%,17rem)] flex-1">
          <button type="button" onClick={() => go(c.id)} className="card card-lift flex h-full w-full items-start gap-3 p-4 text-left">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-go-soft text-go-deep"><Icon name={c.icon} size={20} /></span>
            <span><b className="block font-semibold leading-snug">{c.title}</b><span className="block text-sm text-ink2">{c.text}</span><span className="mt-1.5 block text-sm font-semibold underline decoration-go decoration-2 underline-offset-4">{c.act}</span></span>
          </button>
        </li>
      ))}
    </ul>
  );
}
