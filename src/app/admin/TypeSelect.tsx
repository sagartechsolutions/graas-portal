"use client";

import { TYPE_GROUPS, inType } from "@/lib/numbers";
import { lbl } from "./shared";

/** Type filter for staff lists: the whole category, or one part of it, each with its count. */
export function TypeSelect({ value, onChange, plans }: { value: string; onChange: (v: string) => void; plans: ({ code?: string | null; audience?: string | null } | null | undefined)[] }) {
  return (
    <label className={lbl}>
      Type
      <select className="field !min-h-10" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All types</option>
        {TYPE_GROUPS.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map(([k, l]) => (
              <option key={k} value={k}>
                {l} ({plans.filter((p) => inType(p, k)).length})
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
