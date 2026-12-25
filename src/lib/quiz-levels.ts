/** The five levels and four difficulties of the GRAAS question bank (25 Dec 2026). */
export type Level = { id: string; name: string; short: string; audience: string; classes?: [number, number]; minutes: number };
export const QUIZ_LEVELS: Level[] = [
  { id: "class-1-4", name: "School, Class 1 to 4", short: "Class 1 to 4", audience: "school", classes: [1, 4], minutes: 30 },
  { id: "class-5-8", name: "School, Class 5 to 8", short: "Class 5 to 8", audience: "school", classes: [5, 8], minutes: 30 },
  { id: "class-9-12", name: "School, Class 9 to 12", short: "Class 9 to 12", audience: "school", classes: [9, 12], minutes: 40 },
  { id: "college", name: "College students", short: "College", audience: "college", minutes: 45 },
  { id: "professional", name: "Professionals", short: "Professional", audience: "professional", minutes: 45 },
];
export const DIFFICULTY = ["", "Basic", "Moderate", "Hard", "Extremely hard"];
export const DIFF_CLS = ["", "bg-go-soft text-go-deep", "bg-[#e3edff] text-[#1a4a9c]", "bg-[#fff1dd] text-[#8a4b00]", "bg-[#fde7e4] text-[#8f1a11]"];
export const levelName = (id?: string | null) => QUIZ_LEVELS.find((l) => l.id === id)?.name ?? "";

export type BankQ = { code: string; level: string; difficulty: number; topic: string; question: string; options: string[]; answer: number; hint: string | null; reason: string | null; art: any; art_solved: any; alt: string | null; set_no: number | null; set_pos: number | null; active: boolean; used: number; edited_at: string | null }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** How many of each difficulty: the same rule as private.quiz_draw in the database. 25 gives 8, 7, 7 and 3. */
export function shares(counts: number[], ask: number): number[] {
  const total = counts.reduce((a, b) => a + b, 0), n = Math.min(ask, total);
  if (!total) return counts.map(() => 0);
  const base = counts.map((c) => Math.floor((n * c) / total)), left = n - base.reduce((a, b) => a + b, 0);
  const order = counts.map((c, i) => ({ i, rest: (n * c) / total - base[i] })).sort((a, b) => b.rest - a.rest || Number(b.i === 3) - Number(a.i === 3) || a.i - b.i);
  order.slice(0, left).forEach((x) => base[x.i]++);
  return base;
}
const shuffle = <T,>(x: T[]) => { const a = [...x]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** A fresh mix: the right share of each difficulty, topics spread, questions not used in a published quiz first, easier ones earlier. */
export function drawMix(all: BankQ[], ask: number): BankQ[] {
  const on = all.filter((q) => q.active), by = [1, 2, 3, 4].map((d) => on.filter((q) => q.difficulty === d)), k = shares(by.map((x) => x.length), ask), had: Record<string, number> = {}, out: BankQ[] = [];
  by.forEach((list, d) => {
    let rest = shuffle(list).sort((a, b) => Number(a.used > 0) - Number(b.used > 0));
    for (let n = 0; n < k[d]; n++) {
      const fresh = rest.some((q) => !q.used), pool = fresh ? rest.filter((q) => !q.used) : rest, least = Math.min(...pool.map((q) => had[q.topic] ?? 0)), q = pool.find((x) => (had[x.topic] ?? 0) === least)!;
      had[q.topic] = least + 1;
      out.push(q);
      rest = rest.filter((x) => x !== q);
    }
  });
  const key = new Map(out.map((q) => [q, [0, 0.36, 0.55, 0.78][q.difficulty - 1] + Math.random() * [0.62, 0.5, 0.42, 0.22][q.difficulty - 1]]));
  return out.sort((a, b) => key.get(a)! - key.get(b)!);
}
/** A ready set in its order. A question that staff switched off is replaced by another one of the same difficulty. */
export function readySet(all: BankQ[], n: number): BankQ[] {
  const set = all.filter((q) => q.set_no === n).sort((a, b) => (a.set_pos ?? 0) - (b.set_pos ?? 0)), taken = new Set(set.map((q) => q.code));
  return set.map((q) => {
    if (q.active) return q;
    const spare = all.filter((x) => x.active && !taken.has(x.code) && x.difficulty === q.difficulty), pick = spare.find((x) => x.topic === q.topic) ?? spare[0];
    if (pick) taken.add(pick.code);
    return pick;
  }).filter((q): q is BankQ => !!q);
}
