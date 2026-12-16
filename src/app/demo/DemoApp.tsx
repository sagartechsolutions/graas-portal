"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import StudioApp from "@/app/studio/StudioApp";
import ChapterApp from "@/components/chapter/ChapterApp";
import AccountApp from "@/components/member/AccountApp";
import type { ProfileOptions } from "@/components/member/Details";
import Loader from "@/components/site/Loader";
import { realClient, setDemo } from "@/lib/browser";
import { DEMO_ROLES, demoClient, type DemoRole } from "@/lib/demo";
import type { Plan } from "@/lib/site";

/** The real screens of each login with sample data. Only for signed-in GRAAS staff. */
export default function DemoApp({ plans, options }: { plans: Plan[]; options: ProfileOptions }) {
  const params = useSearchParams(), router = useRouter();
  const role = DEMO_ROLES.find((r) => r.id === params.get("as")) ?? DEMO_ROLES[0];
  const [staff, setStaff] = useState<boolean | null>(null);
  const [ready, setReady] = useState<DemoRole | null>(null);
  useEffect(() => {
    realClient().rpc("my_role").then(({ data }) => setStaff(!!data?.staff));
  }, []);
  useEffect(() => {
    if (!staff) return;
    setDemo(demoClient(role.id, options));
    setReady(role.id);
    return () => setDemo(null);
  }, [staff, role.id, options]);
  if (staff === null) return <Loader label="Opening the demo" />;
  if (!staff)
    return (
      <section className="mx-auto max-w-xl px-5 py-20">
        <h1 className="h-section">The demo is for GRAAS staff</h1>
        <p className="lede mt-4">Sign in with a staff login to see how the portal looks for each kind of user.</p>
        <p className="mt-6"><Link href="/admin" className="btn btn-primary">Staff sign-in</Link></p>
      </section>
    );
  return (
    <>
      <div className="relative z-[60] border-b md:sticky md:top-0 border-[#f3d7a6] bg-[#fff4e5] print:hidden">
        <div className="shell flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
          <p className="text-[0.95rem] font-semibold text-[#8a4b00]">Demo with sample data. Nothing is saved.</p>
          <label className="flex w-full items-center gap-2 text-sm font-semibold sm:w-auto">
            <span className="shrink-0">See as</span>
            <select className="field !min-h-10 min-w-0 flex-1 !py-1.5 sm:w-auto" value={role.id} onChange={(e) => { setReady(null); router.replace(`/demo?as=${e.target.value}`); window.scrollTo({ top: 0 }); }}>
              {DEMO_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
          <span className="hidden text-sm text-ink2 md:inline">{role.note}</span>
          <a href="/admin?tab=demo" className="btn btn-ghost ml-auto !min-h-10 !bg-white">Back to admin</a>
        </div>
      </div>
      {ready !== role.id ? <Loader label="Opening the demo" /> : role.path === "studio" ? <StudioApp key={role.id} /> : role.path === "chapter" ? <ChapterApp key={role.id} /> : <AccountApp key={role.id} plans={plans} />}
    </>
  );
}
