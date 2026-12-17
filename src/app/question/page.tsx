import type { Metadata } from "next";
import { Suspense } from "react";
import WeekQuestion from "@/components/engage/WeekQuestion";
import Loader from "@/components/site/Loader";
import { shareCard } from "@/lib/share";

export const metadata: Metadata = {
  title: "Question of the week",
  description: "One robotics question a week from GRAAS. Choose an answer and see the reason.",
  robots: { index: false },
  openGraph: shareCard("Can you answer this one?", "One robotics question a week from GRAAS. Choose an answer and see the reason."),
};

export default function Page() {
  return (
    <Suspense fallback={<Loader />}>
      <WeekQuestion />
    </Suspense>
  );
}
