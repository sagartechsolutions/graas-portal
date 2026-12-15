import type { Metadata } from "next";
import { Suspense } from "react";
import SignInForm from "@/components/member/SignInForm";
import FreshOnShow from "@/components/site/FreshOnShow";
import Loader from "@/components/site/Loader";

export const metadata: Metadata = { title: "Sign in", description: "Sign in to your GRAAS member account." };

export default function Page() {
  return (
    <Suspense fallback={<Loader />}>
      <FreshOnShow>
        <SignInForm />
      </FreshOnShow>
    </Suspense>
  );
}
