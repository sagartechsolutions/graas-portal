import type { Metadata } from "next";
import { Suspense } from "react";
import JoinApp from "@/components/member/JoinApp";
import FreshOnShow from "@/components/site/FreshOnShow";
import { getPlans, getProfileOptions } from "@/lib/data";
import { shareCard } from "@/lib/share";
import Loader from "@/components/site/Loader";

export const metadata: Metadata = { title: "Become a member", description: "Join the Global Robotics And Automation Society: choose a membership, create your account and pay online.", openGraph: shareCard("You are invited to GRAAS", "Member ID, certificates, Robo Lab, quizzes, internships and projects in robotics and automation. Open your account online.") };

export default async function Page() {
  const [plans, options] = await Promise.all([getPlans(), getProfileOptions()]);
  return (
    <Suspense fallback={<Loader />}>
      <FreshOnShow>
        <JoinApp plans={plans} options={options} />
      </FreshOnShow>
    </Suspense>
  );
}
