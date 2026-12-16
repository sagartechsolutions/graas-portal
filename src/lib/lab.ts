/* The GRAAS Robo Lab for school students (16 Dec 2026): the five series and the student's record. All words are in
   src/lib/lab-lang, one file per language (see card.ts there for how to add one). Two levels: "junior" for Class 1 to 5
   and "senior" for Class 6 to 12. */
import type { LabPack } from "./lab-lang/en";

export type SeriesId = "build" | "sense" | "power" | "code" | "arm";
/** A question, its answers (the right one is always the first; the screen mixes the order) and the reason. */
export type Q = [q: string, a: string[], why: string];
export type RobotCfg = { head: "square" | "round" | "dome"; base: "wheels" | "tracks" | "legs" | "fly"; arms: "claw" | "hand" | "tool"; color: ColorId; name: string };
export type ColorId = "green" | "blue" | "orange" | "pink" | "purple" | "yellow";
export type Lab = { robot: RobotCfg | null; days: number; streak: number; today_done: boolean; certificate_no: string | null; completed_at: string | null; series: Partial<Record<SeriesId, { first_right: number; asked: number; plays: number; completed_at: string }>> };

export const COLORS: Record<ColorId, { main: string; soft: string }> = {
  green: { main: "#02ae3e", soft: "#dcf5e4" },
  blue: { main: "#2b7fff", soft: "#dfeaff" },
  orange: { main: "#ff8a3d", soft: "#ffe9d9" },
  pink: { main: "#f2559c", soft: "#ffe1ee" },
  purple: { main: "#7d57e6", soft: "#e9e2ff" },
  yellow: { main: "#f4b41a", soft: "#fff2cf" },
};
export const FIRST_ROBOT: RobotCfg = { head: "square", base: "wheels", arms: "hand", color: "green", name: "" };

export const isJunior = (studyYear?: string | null) => {
  const n = Number(String(studyYear ?? "").replace(/\D/g, ""));
  return n >= 1 && n <= 5;
};
export const doneCount = (lab?: Lab | null) => Object.keys(lab?.series ?? {}).length;

export const SERIES: { id: SeriesId; n: number; color: string }[] = [
  { id: "build", n: 1, color: "#02ae3e" },
  { id: "sense", n: 2, color: "#2b7fff" },
  { id: "power", n: 3, color: "#f4b41a" },
  { id: "code", n: 4, color: "#7d57e6" },
  { id: "arm", n: 5, color: "#ff8a3d" },
];

/** The same question for the whole day, a different one tomorrow. Every language asks the same one. */
export function questionOfDay(t: LabPack, today: string, junior: boolean): { q: Q; fact: string } {
  const all = SERIES.flatMap((s) => (junior ? t.series[s.id].junior : t.series[s.id].senior));
  const day = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
  return { q: all[(day * 7) % all.length], fact: t.facts[day % t.facts.length] };
}

export function mix<T>(list: T[]): T[] {
  const x = [...list];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}
