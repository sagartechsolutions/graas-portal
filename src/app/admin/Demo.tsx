"use client";

import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { DEMO_ROLES } from "@/lib/demo";

const ICON: Record<string, string> = { student: "learn", unpaid: "lock", school: "school", professional: "mic", institution: "college", industry: "factory", expert: "star", applicant: "clock", coordinator: "people", teacher: "people" };
/** Opens the real screens of each login with sample people. */
export function Demo() {
  return (
    <div className="grid gap-5">
      <p className="max-w-3xl text-ink2">See exactly what each kind of user sees, before you explain it to someone. These are the real screens with sample people. Nothing is saved, no email goes out, and no member, chapter or receipt number is used.</p>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {DEMO_ROLES.map((r) => (
          <li key={r.id}>
            <Link href={`/demo?as=${r.id}`} prefetch={false} className="plate flex h-full items-center gap-4 p-5 transition-colors hover:border-ink">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-mist"><Icon name={ICON[r.id]} size={24} /></span>
              <span><b className="block font-semibold">{r.label}</b><span className="text-sm text-ink2">{r.note}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
