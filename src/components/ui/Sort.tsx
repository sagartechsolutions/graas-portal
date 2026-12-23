"use client";

import { useCallback, useMemo, useState } from "react";

/**
 * Sorting for any list (23 Dec 2026, Sagar: "add sorting option for all list sections"). One hook, a "Sort by" box for
 * every list, and clickable column titles for tables. Empty cells always go last. The choice is kept in this browser
 * tab until sign-out (signOutAndReset clears sessionStorage).
 *
 *   const s = useSort("payments", COLS, "date:desc");
 *   <SortBox s={s} />   <SortTh s={s} k="date">Date</SortTh>   s.apply(rows).map(…)
 */
export type Dir = "asc" | "desc";
type Value = string | number | null | undefined;
export type SortCol<T> = {
  key: string;
  label: string;
  get: (r: T) => Value;
  /** text (default) compares names and numbers inside them; date takes ISO text; number takes numbers. */
  type?: "text" | "date" | "number";
  /** The useful first direction on a click: names from A, dates from the newest, numbers from the highest. */
  first?: Dir;
  /** Words for the two directions in the box, when the usual ones do not fit. */
  asc?: string;
  desc?: string;
  /** Only one direction makes sense, for example "In the order of the website". */
  only?: Dir;
};

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const WORDS = { text: ["A to Z", "Z to A"], date: ["oldest first", "newest first"], number: ["low to high", "high to low"] } as const;
const firstDir = (c: SortCol<never>): Dir => c.only ?? c.first ?? (c.type === "date" || c.type === "number" ? "desc" : "asc");
const words = (c: SortCol<never>, dir: Dir) => c[dir] ?? `${c.label}, ${WORDS[c.type ?? "text"][dir === "asc" ? 0 : 1]}`;

export function sortBy<T>(rows: readonly T[], col: SortCol<T> | undefined, dir: Dir): T[] {
  if (!col) return [...rows];
  const empty = (v: Value) => v === null || v === undefined || v === "" || (typeof v === "number" && Number.isNaN(v));
  return rows
    .map((r) => {
      const v = col.get(r);
      return { r, v: typeof v === "string" ? v.trim() : v };
    })
    .sort((a, b) => {
      const x = empty(a.v), y = empty(b.v);
      if (x || y) return x && y ? 0 : x ? 1 : -1;
      const n = col.type === "number" ? Number(a.v) - Number(b.v) : col.type === "date" ? new Date(a.v as string).getTime() - new Date(b.v as string).getTime() : collator.compare(String(a.v), String(b.v));
      return dir === "asc" ? n : -n;
    })
    .map((x) => x.r);
}

export type Sorter<T> = {
  key: string;
  dir: Dir;
  cols: SortCol<T>[];
  set: (key: string, dir: Dir) => void;
  click: (key: string) => void;
  apply: (rows: readonly T[]) => T[];
};

/** `start` is "column:direction". Keep `cols` outside the component, or in a useMemo, so that long lists are not sorted again without need. */
export function useSort<T>(name: string, cols: SortCol<T>[], start: string): Sorter<T> {
  const store = `graas-sort:${name}`;
  const [now, setNow] = useState(() => {
    try {
      const kept = sessionStorage.getItem(store);
      if (kept && cols.some((c) => c.key === kept.split(":")[0])) return kept;
    } catch {}
    return start;
  });
  const [key, dir] = now.split(":") as [string, Dir];
  const set = useCallback(
    (k: string, d: Dir) => {
      setNow(`${k}:${d}`);
      try {
        sessionStorage.setItem(store, `${k}:${d}`);
      } catch {}
    },
    [store],
  );
  const apply = useCallback((rows: readonly T[]) => sortBy(rows, cols.find((c) => c.key === key), dir), [cols, key, dir]);
  const click = useCallback(
    (k: string) => {
      const c = cols.find((x) => x.key === k);
      if (!c) return;
      set(k, c.only ?? (k === key ? (dir === "asc" ? "desc" : "asc") : firstDir(c as unknown as SortCol<never>)));
    },
    [cols, key, dir, set],
  );
  return useMemo(() => ({ key, dir, cols, set, click, apply }), [key, dir, cols, set, click, apply]);
}

/** The "Sort by" box. On a phone this is easier than column titles, because a table scrolls sideways there. */
export function SortBox<T>({ s, className = "", field = "!min-h-10" }: { s: Sorter<T>; className?: string; field?: string }) {
  return (
    <label className={`grid min-w-0 gap-1 text-sm font-semibold ${className}`}>
      Sort by
      <select
        className={`field w-full max-w-72 ${field}`}
        value={`${s.key}:${s.dir}`}
        onChange={(e) => {
          const [k, d] = e.target.value.split(":") as [string, Dir];
          s.set(k, d);
        }}
      >
        {s.cols.flatMap((c0) => {
          const c = c0 as unknown as SortCol<never>, one = firstDir(c), two: Dir = one === "asc" ? "desc" : "asc";
          return (c.only ? [one] : [one, two]).map((d) => (
            <option key={`${c.key}:${d}`} value={`${c.key}:${d}`}>
              {words(c, d)}
            </option>
          ));
        })}
      </select>
    </label>
  );
}

/** A column title that sorts: click for the useful order, click again to turn it round. */
export function SortTh<T>({ s, k, children, className = "px-4 py-3" }: { s: Sorter<T>; k: string; children: React.ReactNode; className?: string }) {
  const on = s.key === k;
  return (
    <th className="p-0 font-semibold" aria-sort={on ? (s.dir === "asc" ? "ascending" : "descending") : undefined}>
      <button type="button" title={`Sort by ${String(children).toLowerCase()}`} onClick={() => s.click(k)} className={`flex w-full items-center gap-1.5 whitespace-nowrap text-left font-semibold hover:text-ink ${on ? "text-ink" : ""} ${className}`}>
        {children}
        <svg aria-hidden="true" viewBox="0 0 10 14" className="h-3.5 w-2.5 shrink-0" fill="currentColor">
          <path d="M5 0 9 5H1z" opacity={on && s.dir === "asc" ? 1 : 0.28} />
          <path d="M5 14 1 9h8z" opacity={on && s.dir === "desc" ? 1 : 0.28} />
        </svg>
      </button>
    </th>
  );
}
