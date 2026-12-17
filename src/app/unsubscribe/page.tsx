import type { Metadata } from "next";
import { Suspense } from "react";
import StopNews from "@/components/member/StopNews";
import Loader from "@/components/site/Loader";

export const metadata: Metadata = { title: "Email settings", description: "Stop or start the weekly email, news and reminders from GRAAS.", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense fallback={<Loader />}>
      <StopNews />
    </Suspense>
  );
}
