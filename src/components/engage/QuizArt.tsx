"use client";

import { useMemo } from "react";
import { hasArt, quizArt, type Art } from "@/lib/quiz-art";
import { DIFFICULTY, DIFF_CLS } from "@/lib/quiz-levels";

/** The picture of a question. It is drawn from a short description, and every text in it is escaped in quiz-art.ts. */
export function QuizArt({ art, alt, solved = false, className = "" }: { art?: Art | null; alt?: string | null; solved?: boolean; className?: string }) {
  const svg = useMemo(() => (hasArt(art) ? quizArt(art, alt ?? "", solved) : ""), [art, alt, solved]);
  if (!svg) return null;
  return <div className={`quiz-art overflow-hidden rounded-2xl [&>svg]:block [&>svg]:h-auto [&>svg]:w-full ${className}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}
export function Difficulty({ d, topic }: { d?: number | null; topic?: string | null }) {
  if (!d && !topic) return null;
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      {d ? <span className={`rounded-full px-2.5 py-0.5 font-semibold ${DIFF_CLS[d]}`}>{DIFFICULTY[d]}</span> : null}
      {topic && <span className="text-ink2">{topic}</span>}
    </p>
  );
}
