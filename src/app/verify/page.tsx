import type { Metadata } from "next";
import { Suspense } from "react";
import VerifyApp from "@/components/member/VerifyApp";
import Loader from "@/components/site/Loader";

export const metadata: Metadata = { title: "Verify a member", description: "Check a GRAAS member number." };

export default function Page() {
  return (
    <Suspense fallback={<Loader />}>
      <VerifyApp />
    </Suspense>
  );
}
