import type { Metadata } from "next";
import { Suspense } from "react";
import JoinApp from "@/components/member/JoinApp";
import FreshOnShow from "@/components/site/FreshOnShow";
import { getPlans, getProfileOptions } from "@/lib/data";
import Loader from "@/components/site/Loader";

export const metadata: Metadata = { title: "Become a member", description: "Join the Global Robotics And Automation Society: choose a membership, create your account and pay online." };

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
