import type { Metadata } from "next";
import { Suspense } from "react";
import JoinBand from "@/components/home/JoinBand";
import UpdatesList, { PostGrid } from "@/components/updates/UpdatesList";
import { getPosts } from "@/lib/data";

export const metadata: Metadata = { title: "Updates", description: "News, weekly updates, education, industry, events, chapters and platform updates from the Global Robotics And Automation Society." };

export default async function Page() {
  const posts = await getPosts(90);
  return (
    <>
      <section className="shell pb-12 pt-7 lg:pb-16 lg:pt-10">
        <h1 className="h-display !text-[clamp(2.4rem,1.5rem+3.6vw,4.1rem)]">Updates</h1>
        <p className="lede mt-4">News, learning, industry, events and everything new on the GRAAS platform, sorted by kind.</p>
        <div className="mt-7">
          {posts.length === 0 ? (
            <p className="card p-8 text-ink2">Nothing has been published yet. The first announcement will appear here.</p>
          ) : (
            <Suspense fallback={<PostGrid posts={posts} />}>
              <UpdatesList posts={posts} />
            </Suspense>
          )}
        </div>
      </section>
      <JoinBand />
    </>
  );
}
