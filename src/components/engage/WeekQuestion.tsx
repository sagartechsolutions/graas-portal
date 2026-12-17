"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Loader from "@/components/site/Loader";
import Icon from "@/components/ui/Icon";
import { realClient } from "@/lib/browser";

type Q = { ok: boolean; id: number; school: boolean; question: string; options: string[]; pick?: number; right?: boolean; answer?: number; reason?: string; error?: string };

/** The question of the week. An answer tapped in the weekly email opens here with the result; anyone can play, and share it. */
export default function WeekQuestion() {
  const params = useSearchParams();
  const n = Number(params.get("n")) || null;
  const [pick, setPick] = useState<number | null>(Number(params.get("a")) || null);
  const [q, setQ] = useState<Q | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let live = true;
    realClient()
      .auth.getSession()
      .then(({ data }) => live && setSignedIn(!!data.session));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    let live = true;
    realClient()
      .rpc("week_question", { p_id: n, p_pick: pick })
      .then(({ data, error }) => live && setQ(error || !data ? ({ ok: false, error: "The question could not be loaded. Please try again in a minute." } as Q) : (data as Q)));
    return () => {
      live = false;
    };
  }, [n, pick]);

  if (!q) return <Loader />;
  const done = q.ok && q.answer !== undefined;
  const lab = q.school ? { href: "/account?tab=lab", label: "Play in the Robo Lab" } : { href: "/account?tab=prolab", label: "Try it in the Robo Lab" };
  const share = q.ok ? `https://wa.me/?text=${encodeURIComponent(`Can you answer this? ${q.question}\nhttps://graas.org.in/question?n=${q.id}`)}` : "";
  return (
    <section className="bg-mist">
      <div className="mx-auto w-full max-w-2xl px-5 py-10 sm:py-14">
        <p className="font-semibold text-go-deep">Question of the week</p>
        {!q.ok ? (
          <p className="mt-3 text-ink2">{q.error}</p>
        ) : (
          <>
            <h1 className="mt-2 text-[clamp(1.5rem,1.2rem+1.4vw,2.1rem)] font-semibold leading-tight tracking-tight">{q.question}</h1>
            <ul className="mt-6 grid gap-2.5">
              {q.options.map((o, i) => {
                const isRight = done && q.answer === i + 1;
                const isWrong = done && q.pick === i + 1 && !q.right;
                return (
                  <li key={o}>
                    <button
                      type="button"
                      disabled={done}
                      onClick={() => setPick(i + 1)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border-2 bg-white px-5 py-3.5 text-left font-semibold transition-colors ${isRight ? "border-go bg-go-soft" : isWrong ? "border-[#c2261a] bg-[#fff1ef]" : done ? "border-line text-ink2" : "border-line hover:border-ink"}`}
                    >
                      {o}
                      {isRight && (
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-go text-white">
                          <Icon name="check" size={16} strokeWidth={2.8} />
                        </span>
                      )}
                      {isWrong && <span className="shrink-0 text-sm text-[#8f1a11]">Your answer</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            {done && (
              <div className="card mt-6 grid gap-5 p-6 sm:p-8" role="status">
                <div>
                  <h2 className="h-card">{q.right ? "Right." : "Not this time."}</h2>
                  <p className="mt-2 text-lg">{q.reason}</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link href={signedIn ? lab.href : `/signin?next=${encodeURIComponent(lab.href)}`} className="btn btn-primary">
                    {lab.label}
                  </Link>
                  <a href={share} target="_blank" rel="noreferrer" className="btn btn-ghost">
                    Ask a friend on WhatsApp
                  </a>
                </div>
                {!signedIn && (
                  <p className="border-t border-line pt-4 text-ink2">
                    Not a GRAAS member yet?{" "}
                    <Link href="/membership" className="link">
                      See what members get
                    </Link>
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
