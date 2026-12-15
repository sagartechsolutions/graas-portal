import type { Metadata } from "next";
import { Suspense } from "react";
import ChapterApp from "@/components/chapter/ChapterApp";
import Loader from "@/components/site/Loader";

export const metadata: Metadata = { title: "Chapter console", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense fallback={<Loader />}>
      <ChapterApp />
    </Suspense>
  );
}
