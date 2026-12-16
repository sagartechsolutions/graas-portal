"use client";

import { useSearchParams } from "next/navigation";
import { PostCard } from "@/components/home/PostCard";
import Icon from "@/components/ui/Icon";
import type { Post } from "@/lib/data";
import { UPDATE_TYPES, updateType } from "@/lib/updates";

export function PostGrid({ posts }: { posts: Post[] }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {posts.map((p) => (
        <li key={p.slug}>
          <PostCard post={p} tile />
        </li>
      ))}
    </ul>
  );
}

/** Choose a kind of update. The choice is kept in the address (/updates?type=education), so it can be shared. */
export default function UpdatesList({ posts }: { posts: Post[] }) {
  const params = useSearchParams();
  const count = (slug: string) => posts.filter((p) => updateType(p.category).slug === slug).length;
  const old = [...new Set(posts.map((p) => p.category))].map(updateType).filter((t) => !UPDATE_TYPES.some((x) => x.slug === t.slug));
  const types = [...UPDATE_TYPES, ...old].filter((t) => count(t.slug) > 0);
  const on = types.find((t) => t.slug === params.get("type")) ?? null;
  const shown = on ? posts.filter((p) => updateType(p.category).slug === on.slug) : posts;
  const pick = (slug: string | null) => window.history.replaceState(null, "", slug ? `/updates?type=${slug}` : "/updates");
  const chip = (active: boolean) => `inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[0.95rem] font-semibold transition-colors ${active ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`;
  return (
    <>
      {types.length > 1 && (
        <div className="mb-7" role="group" aria-label="Kind of update">
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-2 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            <button type="button" aria-pressed={!on} onClick={() => pick(null)} className={`shrink-0 ${chip(!on)}`}>
              All <span className="readout text-sm opacity-70">{posts.length}</span>
            </button>
            {types.map((t) => (
              <button key={t.slug} type="button" aria-pressed={on?.slug === t.slug} onClick={() => pick(on?.slug === t.slug ? null : t.slug)} className={`shrink-0 ${chip(on?.slug === t.slug)}`}>
                <Icon name={t.icon} size={17} />
                {t.name} <span className="readout text-sm opacity-70">{count(t.slug)}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 min-h-6 text-ink2" aria-live="polite">{on?.about ?? "Pick a kind of update to see only those."}</p>
        </div>
      )}
      <PostGrid posts={shown} />
    </>
  );
}
