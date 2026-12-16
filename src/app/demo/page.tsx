import type { Metadata } from "next";
import { Suspense } from "react";
import Loader from "@/components/site/Loader";
import { getPlans, getProfileOptions } from "@/lib/data";
import DemoApp from "./DemoApp";

export const metadata: Metadata = { title: "Staff demo", robots: { index: false, follow: false } };

export default async function Page() {
  const [plans, options] = await Promise.all([getPlans(), getProfileOptions()]);
  return (
    <Suspense fallback={<Loader />}>
      <DemoApp plans={plans} options={options} />
    </Suspense>
  );
}
