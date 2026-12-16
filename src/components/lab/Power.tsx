"use client";

import { useMemo, useState } from "react";
import type { RobotCfg } from "@/lib/lab";
import Robot from "./Robot";
import { Tip, play, useTop } from "./kit";

/**
 * Series 3. Wires on tiles: tap a tile to turn it. The battery is on the left (+ above, - below), the motor on the
 * right. Solved when + reaches the motor and the motor's other end comes back to -. Each tile is written as the two
 * sides it joins in the solution, for example "EW" or "SW"; "" is an empty tile.
 */
type Side = "N" | "E" | "S" | "W";
const LEVELS: { title: string; say: string; rows: string[][] }[] = [
  { title: "Straight home", say: "Turn the wires so that electricity can go to the motor and come back.", rows: [["EW", "EW", "EW"], ["EW", "EW", "EW"]] },
  { title: "Round the corner", say: "Now there are corner wires. Follow the path with your finger first.", rows: [["EW", "SW", "ES", "EW"], ["", "NE", "NW", ""], ["EW", "EW", "EW", "EW"]] },
  { title: "The long way", say: "A bigger board. Start at the plus sign and go step by step.", rows: [["SW", "", "ES", "EW"], ["NE", "EW", "NW", ""], ["", "ES", "SW", ""], ["ES", "NW", "NE", "SW"], ["NW", "", "", "NE"]] },
];
const ORDER: Side[] = ["N", "E", "S", "W"];
const turn = (s: string, n: number) => [...s].map((c) => ORDER[(ORDER.indexOf(c as Side) + n) % 4]).join("");
const OPP: Record<Side, Side> = { N: "S", S: "N", E: "W", W: "E" };
const STEP: Record<Side, [number, number]> = { N: [-1, 0], S: [1, 0], E: [0, 1], W: [0, -1] };

/** Follows the wire from an entry point; returns the tiles passed and where it leaves the board. */
function flow(now: string[][], r: number, c: number, from: Side) {
  const seen: string[] = [];
  let side: Side = from;
  for (let n = 0; n < 60; n++) {
    const t = now[r]?.[c];
    if (!t || !t.includes(side)) return { seen, out: null };
    seen.push(`${r}-${c}`);
    const exit = [...t].find((x) => x !== side) as Side;
    const [dr, dc] = STEP[exit];
    if (r + dr < 0 || r + dr >= now.length || c + dc < 0 || c + dc >= now[0].length) return { seen, out: `${r}${exit}` };
    r += dr;
    c += dc;
    side = OPP[exit];
  }
  return { seen, out: null };
}

export default function Power({ cfg, onDone }: { cfg: RobotCfg | null; onDone: () => void }) {
  const [lv, setLv] = useState(0);
  const L = LEVELS[lv];
  // A fixed muddle for each level: every tile starts turned, and the two kinds of wire look the same every time.
  const mess = (rows: string[][]) => rows.map((r, i) => r.map((t, k) => (t ? (t === "EW" || t === "NS" ? ((i + k) % 3 === 2 ? 2 : 1) : 1 + ((i * 2 + k) % 3)) : 0)));
  const [rot, setRot] = useState(() => mess(LEVELS[0].rows));
  const [on, setOn] = useState(false);
  const [taps, setTaps] = useState(0);
  const R = L.rows.length, C = L.rows[0].length;
  const now = useMemo(() => L.rows.map((r, i) => r.map((t, k) => (t ? turn(t, rot[i][k]) : ""))), [L, rot]);
  const a = flow(now, 0, 0, "W");
  const toMotor = a.out === `0E` && a.seen.at(-1) === `0-${C - 1}`;
  const b = flow(now, R - 1, C - 1, "E");
  const back = b.out === `${R - 1}W` && b.seen.at(-1) === `${R - 1}-0`;
  const closed = toMotor && back;
  const lit = new Set([...a.seen, ...(toMotor ? b.seen : [])]);

  function tap(i: number, k: number) {
    if (!L.rows[i][k] || on) return;
    play("tap");
    setTaps(taps + 1);
    setRot(rot.map((r, x) => r.map((v, y) => (x === i && y === k ? v + 1 : v))));
  }
  /** Puts one wrong tile right, so nobody gets stuck. */
  function hint() {
    for (let i = 0; i < R; i++)
      for (let k = 0; k < C; k++) {
        const want = [...L.rows[i][k]].sort().join(""), is = [...now[i][k]].sort().join("");
        if (want !== is) {
          let n = 1;
          while ([...turn(now[i][k], n)].sort().join("") !== want) n++;
          play("snap");
          setRot(rot.map((r, x) => r.map((v, y) => (x === i && y === k ? v + n : v))));
          return;
        }
      }
  }
  const next = () => {
    if (lv + 1 === LEVELS.length) return onDone();
    setLv(lv + 1);
    setRot(mess(LEVELS[lv + 1].rows));
    setOn(false);
    setTaps(0);
  };

  const top = useTop(lv);
  return (
    <div ref={top} className="grid scroll-mt-24 gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xl font-bold">{L.title}</h3>
        <p className="readout text-sm text-ink2">
          Circuit {lv + 1} of {LEVELS.length}
        </p>
      </div>
      <p className="text-ink2">{L.say} Tap a tile to turn it.</p>
      <div className="lab-blueprint grid place-items-center overflow-hidden rounded-3xl p-3 sm:p-6">
        <div className="grid w-full items-stretch gap-1 sm:gap-2" style={{ maxWidth: `min(${R > 3 ? 34 : 42}rem, ${R > 3 ? 72 : 110}svh)`, gridTemplateColumns: "minmax(2.2rem,0.16fr) 1fr minmax(3rem,0.24fr)" }}>
          {/* battery */}
          <div className="relative rounded-xl border-[3px] border-ink bg-sun">
            <span className="absolute inset-x-0 top-[8%] text-center text-2xl font-bold leading-none">+</span>
            <span className="absolute inset-x-0 bottom-[8%] text-center text-2xl font-bold leading-none">−</span>
            <span className={`absolute inset-0 place-items-center text-[0.7rem] font-bold [writing-mode:vertical-rl] ${R > 2 ? "grid" : "hidden sm:grid"}`}>Battery</span>
          </div>
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${C},minmax(0,1fr))` }}>
            {L.rows.map((r, i) =>
              r.map((t, k) =>
                t ? (
                  <button key={`${lv}-${i}-${k}`} type="button" data-tile={`${i}-${k}`} aria-label={`Wire, row ${i + 1}, column ${k + 1}${lit.has(`${i}-${k}`) ? ", has power" : ""}`} onClick={() => tap(i, k)} className={`aspect-square touch-manipulation rounded-xl border-2 bg-white ${lit.has(`${i}-${k}`) ? "border-go" : "border-line"}`}>
                    <svg viewBox="0 0 60 60" className="block h-full w-full" style={{ transform: `rotate(${rot[i][k] * 90}deg)`, transition: "transform 180ms ease-out" }} aria-hidden="true">
                      {(["#000e21", lit.has(`${i}-${k}`) ? "#02ae3e" : "#b7babf"] as const).map((c, n) => (
                        <path key={n} d={wire(t)} fill="none" stroke={c} strokeWidth={n ? 8 : 14} strokeLinecap="butt" className={n && on ? "lab-flow" : ""} />
                      ))}
                    </svg>
                  </button>
                ) : (
                  <span key={`${lv}-${i}-${k}`} className="aspect-square rounded-xl border-2 border-dashed border-line/70" />
                ),
              ),
            )}
          </div>
          {/* the motor with a fan */}
          <div className={`relative grid place-items-center rounded-xl border-[3px] border-ink ${on ? "bg-go-soft" : "bg-white"}`}>
            <svg viewBox="0 0 80 80" className={`w-[86%] ${on ? "lab-spin" : ""}`} aria-hidden="true">
              {[0, 120, 240].map((d) => (
                <path key={d} transform={`rotate(${d} 40 40)`} d="M40 40C30 22 34 8 46 6c12 2 8 22-6 34Z" fill={on ? "#02ae3e" : "#dfe3e8"} stroke="#000e21" strokeWidth="3.5" strokeLinejoin="round" />
              ))}
              <circle cx="40" cy="40" r="7" fill="#fff" stroke="#000e21" strokeWidth="4" />
            </svg>
            <span className="absolute bottom-1 text-[0.7rem] font-bold">Motor</span>
          </div>
        </div>
      </div>
      {on ? (
        <div className="flex items-center gap-4">
          <Robot cfg={cfg} alive dance className="w-20 shrink-0" />
          <Tip tone="good">The motor is running! The path goes from plus, through the motor, and back to minus. That is a closed circuit.</Tip>
        </div>
      ) : closed ? (
        <Tip tone="good">The loop is complete. Now close the switch!</Tip>
      ) : toMotor ? (
        <Tip>Electricity has reached the motor. Now build the way back to the minus end.</Tip>
      ) : (
        <Tip>Green wires have power. {taps > 14 ? "Stuck? The help button puts one wire right." : "Start next to the plus sign."}</Tip>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {!on && (
          <button type="button" className={`btn ${closed ? "btn-primary lab-pulse" : "btn-ghost"}`} disabled={!closed} onClick={() => (setOn(true), play("win"))}>
            Switch on
          </button>
        )}
        {!closed && (
          <button type="button" className="btn btn-ghost" onClick={hint}>
            Help me with one wire
          </button>
        )}
        {on && (
          <button type="button" className="btn btn-primary" onClick={next}>
            {lv + 1 === LEVELS.length ? "Next: five quick questions" : "Next circuit"}
          </button>
        )}
      </div>
    </div>
  );
}
const END: Record<string, string> = { N: "30 0", E: "60 30", S: "30 60", W: "0 30" };
/** A straight wire or a rounded corner between two sides of a 60 x 60 tile. */
const wire = (t: string) => (t === "EW" || t === "NS" ? `M${END[t[0]]}L${END[t[1]]}` : `M${END[t[0]]}Q30 30 ${END[t[1]]}`);
