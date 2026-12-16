import type { Metadata } from "next";
import { Suspense } from "react";
import ApplyApp from "@/components/chapter/ApplyApp";
import FreshOnShow from "@/components/site/FreshOnShow";
import { getChapterSettings } from "@/lib/data";
import { shareCard } from "@/lib/share";
import Loader from "@/components/site/Loader";

export const metadata: Metadata = { title: "Start a chapter", description: "Create a GRAAS chapter coordinator account for your college branch or your school.", openGraph: shareCard("Start a GRAAS chapter in your college or school", "Member IDs, Robo Lab, quizzes and certificates for your students, and an online console for the coordinator.") };

export default async function Page() {
  const s = await getChapterSettings();
  return (
    <Suspense fallback={<Loader />}>
      <FreshOnShow>
        <ApplyApp freeSeats={s.free_seats} minMembers={s.min_members} open={s.open} />
      </FreshOnShow>
    </Suspense>
  );
}
