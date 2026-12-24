/**
 * GRAAS numbers since 24 Dec 2026: one continuous run in each of four categories, without a year.
 * The website shows only these four. Staff can still split students into college and school, organisations into
 * institutions and industries, and chapters into college and school (Admin, filters and dashboard).
 * Examples use 00000, which is never given to anyone.
 */
export const NUMBER_KINDS = [
  { code: "STU", who: "Students", note: "College and school", eg: "GRAAS-STU-00000" },
  { code: "PRO", who: "Professionals", note: "Engineers, faculty and researchers", eg: "GRAAS-PRO-00000" },
  { code: "ORG", who: "Organisations", note: "Institutions and industries", eg: "GRAAS-ORG-00000" },
  { code: "CHAP", who: "Chapters", note: "College and school", eg: "GRAAS-CHAP-0000" },
];

type PlanLike = { code?: string | null; audience?: string | null } | null | undefined;

/** Filter groups for staff lists. The first option of a group is the whole category. */
export const TYPE_GROUPS: { label: string; options: [string, string][] }[] = [
  { label: "Students", options: [["student", "All students"], ["college", "College students"], ["school", "School students"]] },
  { label: "Professionals", options: [["professional", "Professionals"]] },
  { label: "Organisations", options: [["organisation", "All organisations"], ["institution", "Institutions"], ["industry", "Industries"]] },
];

export function inType(plan: PlanLike, type: string): boolean {
  if (!type) return true;
  if (type === "school") return plan?.code === "school-student";
  if (type === "college") return plan?.audience === "student" && plan?.code !== "school-student";
  if (type === "organisation") return plan?.audience === "institution" || plan?.audience === "industry";
  return plan?.audience === type;
}

/** The category and its part, for lists and Excel files. */
export function categoryOf(plan: PlanLike): [string, string] {
  if (plan?.audience === "student") return ["Students", plan.code === "school-student" ? "School" : "College"];
  if (plan?.audience === "professional") return ["Professionals", ""];
  if (plan?.audience === "institution") return ["Organisations", "Institution"];
  if (plan?.audience === "industry") return ["Organisations", "Industry"];
  return ["", ""];
}

/** The latest number given in a category, as it is printed. */
export const numberText = (code: string, n: number) => `GRAAS-${code}-${String(n).padStart(code === "CHAP" ? 4 : 5, "0")}`;
