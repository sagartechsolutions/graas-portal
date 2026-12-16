import Link from "next/link";
import { PostCard } from "@/components/home/PostCard";
import { getPosts } from "@/lib/data";

export default async function UpdatesPreview() {
  const posts = await getPosts(3);
  if (posts.length === 0) return null;
  const [first, ...rest] = posts;
  return (
    <section id="updates" className="section">
      <div className="shell">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="h-section">Updates from GRAAS.</h2>
          <Link href="/updates" className="link">
            All updates
          </Link>
        </div>
        <div className="mt-7 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          <PostCard post={first} lead />
          <div className="grid gap-5">
            {rest.map((p) => (
              <PostCard key={p.slug} post={p} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
