"use client";

import { useEffect, useRef, useState } from "react";
import type { RobotCfg } from "@/lib/lab";
import Robot from "./Robot";
import { Tip, play, useTop } from "./kit";

/** Series 4. Write a program of steps to drive the robot to the flag. Maps: # wall, . floor, * star, S start, G flag. */

type Cmd = "F" | "L" | "R";
type Level = { title: string; say: string; map: string[]; dir: number; max: number; loop?: number; answer?: Cmd[] };
export const LEVELS: Level[] = [
  { title: "Straight ahead", say: "Drive to the flag. How many steps does the robot need?", map: [".....", "S...G", "....."], dir: 1, max: 6 },
  { title: "One turn", say: "The robot must turn before the wall. Turning does not move it: it only changes the way it looks.", map: ["...G", ".##.", "S..."], dir: 1, max: 8 },
  { title: "Collect the star", say: "Pick up the star on the way to the flag.", map: ["S.#.G", "#.#..", "#..*#"], dir: 1, max: 14 },
  { title: "The staircase", say: "Use a loop! Write the steps for one stair and let the robot repeat them 3 times.", map: ["###G", "##..", "#..#", "S.##"], dir: 1, max: 4, loop: 3, answer: ["F", "L", "F", "R"] },
];
const D: [number, number][] = [[-1, 0], [0, 1], [1, 0], [0, -1]];
const NAME: Record<Cmd, string> = { F: "Forward", L: "Turn left", R: "Turn right" };

function find(map: string[], ch: string): [number, number] {
  for (let r = 0; r < map.length; r++) if (map[r].includes(ch)) return [r, map[r].indexOf(ch)];
  return [0, 0];
}
const open = (map: string[], r: number, c: number) => !!map[r]?.[c] && map[r][c] !== "#";

/** The shortest program for a map: used by "Show me", so nobody stays stuck. */
export function solve(L: Level): Cmd[] {
  if (L.answer) return L.answer;
  const [sr, sc] = find(L.map, "S"), star = L.map.some((x) => x.includes("*"));
  const q: { r: number; c: number; d: number; s: boolean; p: Cmd[] }[] = [{ r: sr, c: sc, d: L.dir, s: !star, p: [] }];
  const seen = new Set<string>();
  while (q.length) {
    const x = q.shift()!;
    if (L.map[x.r][x.c] === "G" && x.s) return x.p;
    const k = `${x.r},${x.c},${x.d},${x.s}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const r = x.r + D[x.d][0], c = x.c + D[x.d][1];
    if (open(L.map, r, c)) q.push({ r, c, d: x.d, s: x.s || L.map[r][c] === "*", p: [...x.p, "F"] });
    q.push({ ...x, d: (x.d + 3) % 4, p: [...x.p, "L"] }, { ...x, d: (x.d + 1) % 4, p: [...x.p, "R"] });
  }
  return [];
}

const Arrow = ({ c }: { c: Cmd }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {c === "F" ? <path d="M12 20V5M6 11l6-6 6 6" /> : c === "L" ? <path d="M18 19v-6a4 4 0 0 0-4-4H5M9 5 5 9l4 4" /> : <path d="M6 19v-6a4 4 0 0 1 4-4h9M15 5l4 4-4 4" />}
  </svg>
);

export default function Code({ cfg, onDone }: { cfg: RobotCfg | null; onDone: () => void }) {
  const [lv, setLv] = useState(0);
  const L = LEVELS[lv];
  const [sr, sc] = find(L.map, "S");
  const [prog, setProg] = useState<Cmd[]>([]);
  const [bot, setBot] = useState({ r: sr, c: sc, deg: L.dir * 90 });
  const [star, setStar] = useState(false);
  const [at, setAt] = useState(-1);
  const [msg, setMsg] = useState<{ tone: "info" | "good" | "oops"; t: string } | null>(null);
  const [running, setRunning] = useState(false);
  const [won, setWon] = useState(false);
  const [fails, setFails] = useState(0);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const hasStar = L.map.some((x) => x.includes("*"));

  const home = () => {
    setBot({ r: sr, c: sc, deg: L.dir * 90 });
    setStar(false);
    setAt(-1);
  };
  const add = (c: Cmd) => {
    if (running || won || prog.length >= L.max) return;
    play("tap");
    if (at !== -1) home();
    setMsg(null);
    setProg([...prog, c]);
  };
  function run() {
    if (!prog.length) return setMsg({ tone: "info", t: "Your program is empty. Add some steps first." });
    home();
    setMsg(null);
    setRunning(true);
    const steps = Array.from({ length: L.loop ?? 1 }, () => prog.map((c, i) => ({ c, i }))).flat();
    let r = sr, c = sc, deg = L.dir * 90, got = !hasStar, n = 0;
    const stop = (tone: "good" | "oops", t: string, ok = false) => {
      setRunning(false);
      setMsg({ tone, t });
      if (ok) setWon(true);
      else setFails((x) => x + 1);
      play(ok ? "win" : "oops");
    };
    const tick = () => {
      if (n >= steps.length) return stop("oops", got ? "The program ended before the flag. Add more steps and run it again." : "The program ended. The star and the flag are still waiting. Add more steps.");
      const s = steps[n++];
      setAt(s.i);
      if (s.c === "F") {
        const d = ((deg / 90) % 4 + 4) % 4, nr = r + D[d][0], nc = c + D[d][1];
        if (!open(L.map, nr, nc)) return stop("oops", `Bump! Step ${s.i + 1} drives into a wall. That is a bug. Change that step and run it again.`);
        r = nr;
        c = nc;
        if (L.map[r][c] === "*") {
          got = true;
          setStar(true);
          play("good");
        }
      } else deg += s.c === "R" ? 90 : -90;
      play("step");
      setBot({ r, c, deg });
      if (L.map[r][c] === "G" && got) {
        timer.current = window.setTimeout(() => stop("good", L.loop ? `Brilliant! You wrote ${prog.length} steps and the robot did ${prog.length * L.loop}. That is the power of a loop.` : `Your program works! ${n} steps, and the robot followed every one.`, true), 380);
        return;
      }
      if (L.map[r][c] === "G" && !got) return stop("oops", "You reached the flag, but the star is still there. Collect it first.");
      timer.current = window.setTimeout(tick, 430);
    };
    timer.current = window.setTimeout(tick, 350);
  }
  function next() {
    if (lv + 1 === LEVELS.length) return onDone();
    const N = LEVELS[lv + 1], [a, b] = find(N.map, "S");
    setLv(lv + 1);
    setProg([]);
    setBot({ r: a, c: b, deg: N.dir * 90 });
    setStar(false);
    setAt(-1);
    setMsg(null);
    setWon(false);
    setFails(0);
  }
  const C = L.map[0].length, R = L.map.length;
  const top = useTop(lv);
  return (
    <div ref={top} className="grid scroll-mt-24 gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xl font-bold">{L.title}</h3>
        <p className="readout text-sm text-ink2">
          Mission {lv + 1} of {LEVELS.length}
        </p>
      </div>
      <p className="text-ink2">{L.say}</p>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="mx-auto w-full" style={{ maxWidth: `min(${C * 6.2}rem, ${Math.round((C / R) * 52)}svh)` }}>
          <div className={`relative grid overflow-hidden rounded-3xl border-4 border-ink bg-ink ${msg?.tone === "oops" ? "lab-shake" : ""}`} style={{ gridTemplateColumns: `repeat(${C},1fr)`, gap: 3 }}>
            {L.map.flatMap((row, r) =>
              [...row].map((ch, c) => (
                <span key={`${r}-${c}`} className={`relative grid aspect-square place-items-center ${ch === "#" ? "lab-wall" : (r + c) % 2 ? "bg-white" : "bg-[#f1f6f3]"}`}>
                  {ch === "G" && (
                    <svg viewBox="0 0 40 40" className="w-[64%]" aria-label="Flag">
                      <path d="M11 37V5" stroke="#000e21" strokeWidth="4" strokeLinecap="round" />
                      <path d="M12 6h20l-6 7 6 7H12Z" fill="#02ae3e" stroke="#000e21" strokeWidth="3" strokeLinejoin="round" />
                    </svg>
                  )}
                  {ch === "*" && !star && (
                    <svg viewBox="0 0 40 40" className="lab-hop w-[58%]" aria-label="Star">
                      <path d="m20 4 5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1Z" fill="#ffc53d" stroke="#000e21" strokeWidth="3" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
              )),
            )}
            <span className="absolute grid place-items-center" style={{ width: `${100 / C}%`, height: `${100 / R}%`, left: 0, top: 0, transform: `translate(${bot.c * 100}%, ${bot.r * 100}%)`, transition: "transform 360ms ease-in-out" }}>
              {/* from above: the arrow shows where it looks */}
              <span className="relative grid h-full w-full place-items-center">
                <span className="absolute inset-[3%] grid justify-items-center" style={{ transform: `rotate(${bot.deg}deg)`, transition: "transform 300ms" }} aria-hidden="true">
                  <svg viewBox="0 0 20 12" className="w-[34%]">
                    <path d="M2 11 10 2l8 9Z" fill="#ffc53d" stroke="#000e21" strokeWidth="2" strokeLinejoin="round" />
                  </svg>
                </span>
                <Robot cfg={cfg} alive={won} className="w-[60%]" />
              </span>
            </span>
          </div>
        </div>
        <div className="grid content-start gap-3">
          <div className="grid grid-cols-3 gap-2">
            {(["L", "F", "R"] as Cmd[]).map((c) => (
              <button key={c} type="button" data-cmd={c} disabled={running || won || prog.length >= L.max} onClick={() => add(c)} className="grid min-h-16 touch-manipulation justify-items-center gap-0.5 rounded-2xl border-2 border-ink bg-white py-2 text-sm font-semibold enabled:hover:bg-go-soft disabled:opacity-40">
                <Arrow c={c} />
                {NAME[c]}
              </button>
            ))}
          </div>
          <div className="rounded-2xl bg-mist p-3">
            <p className="mb-2 flex items-center justify-between text-sm font-semibold">
              <span>{L.loop ? `Repeat ${L.loop} times:` : "Your program"}</span>
              <span className="readout text-ink2">
                {prog.length}/{L.max}
              </span>
            </p>
            <ol className={`flex min-h-12 flex-wrap gap-1.5 ${L.loop ? "rounded-xl border-2 border-dashed border-[#7d57e6] p-2" : ""}`}>
              {prog.map((c, i) => (
                <li key={i}>
                  <button type="button" title="Remove this step" aria-label={`Step ${i + 1}: ${NAME[c]}. Tap to remove`} disabled={running || won} onClick={() => (play("tap"), home(), setMsg(null), setProg(prog.filter((_, k) => k !== i)))} className={`grid h-11 w-11 place-items-center rounded-xl border-2 bg-white ${at === i ? (msg?.tone === "oops" ? "border-[#e23b3b] bg-[#fff1ef]" : "border-go bg-go-soft") : "border-line"}`}>
                    <Arrow c={c} />
                  </button>
                </li>
              ))}
              {!prog.length && <li className="self-center text-sm text-ink2">Tap the arrows above to add steps.</li>}
            </ol>
            {prog.length > 0 && !won && <p className="mt-2 text-xs text-ink2">Tap a step to remove it.</p>}
          </div>
          {msg ? <Tip tone={msg.tone}>{msg.t}</Tip> : null}
          <div className="flex flex-wrap gap-2.5">
            {won ? (
              <button type="button" className="btn btn-primary" onClick={next}>
                {lv + 1 === LEVELS.length ? "Next: five quick questions" : "Next mission"}
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-primary" disabled={running} onClick={run}>
                  {running ? "Running…" : "Run"}
                </button>
                <button type="button" className="btn btn-ghost" disabled={running || !prog.length} onClick={() => (setProg([]), home(), setMsg(null))}>
                  Clear
                </button>
                {fails >= 2 && (
                  <button type="button" className="btn btn-ghost" disabled={running} onClick={() => (home(), setProg(solve(L)), setMsg({ tone: "info", t: "Here is one way to do it. Press Run and watch each step." }))}>
                    Show me
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
