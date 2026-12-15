import type { Metadata } from "next";
import { Suspense } from "react";
import AccountApp from "@/components/member/AccountApp";
import { getPlans } from "@/lib/data";
import Loader from "@/components/site/Loader";

export const metadata: Metadata = { title: "My account", robots: { index: false, follow: false } };

export default async function Page() {
  const plans = await getPlans();
  return (
    <Suspense fallback={<Loader />}>
      <AccountApp plans={plans} />
    </Suspense>
  );
}
