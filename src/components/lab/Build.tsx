"use client";

import { useRef, useState } from "react";
import { COLORS, FIRST_ROBOT, type ColorId, type RobotCfg } from "@/lib/lab";
import Robot, { PARTS, Part, type PartId } from "./Robot";
import { Confetti, Tip, play, useTop } from "./kit";

/** Series 1. Drag (or tap) six parts onto the blueprint, then design the robot and wake it up. */

const CHOICES: { key: "base" | "arms" | "head"; title: string; items: { id: string; name: string; why: string }[] }[] = [
  {
    key: "base",
    title: "How should it move?",
    items: [
      { id: "wheels", name: "Wheels", why: "Quick and easy to steer on flat floors." },
      { id: "tracks", name: "Tracks", why: "Grip sand, mud and broken ground, like a tank." },
      { id: "legs", name: "Legs", why: "Can step over things, but balancing is hard." },
      { id: "fly", name: "Propellers", why: "It flies like a drone, but the battery drains fast." },
    ],
  },
  {
    key: "arms",
    title: "What should it hold things with?",
    items: [
      { id: "hand", name: "Hand", why: "Good for many different shapes." },
      { id: "claw", name: "Claw", why: "Strong and simple. Factories use it for boxes." },
      { id: "tool", name: "Tool", why: "A spanner for repair work." },
    ],
  },
  {
    key: "head",
    title: "What shape is its head?",
    items: [
      { id: "square", name: "Square", why: "Plenty of room for a screen and sensors." },
      { id: "round", name: "Round", why: "No sharp corners, so it is safe near people." },
      { id: "dome", name: "Dome", why: "A camera inside a dome can look all around." },
    ],
  },
];
const IDEAS = ["Bolt", "Chip", "Tara", "Robu", "Nova", "Gizmo", "Veer", "Pixel"];

export default function Build({ cfg, onDesign, onDone }: { cfg: RobotCfg | null; onDesign: (r: RobotCfg) => Promise<string | null>; onDone: () => void }) {
  const [have, setHave] = useState<Set<PartId>>(new Set());
  const [pick, setPick] = useState<PartId | null>(null);
  const [drag, setDrag] = useState<{ id: PartId; x: number; y: number } | null>(null);
  const [tip, setTip] = useState<{ tone: "info" | "good" | "oops"; t: string }>({ tone: "info", t: "Drag a part to its place on the blueprint. You can also tap a part and then tap its place." });
  const [help, setHelp] = useState<PartId | null>(null);
  const [r, setR] = useState<RobotCfg>(cfg ?? FIRST_ROBOT);
  const [stage, setStage] = useState<"build" | "design" | "awake">("build");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const start = useRef<{ id: PartId; x: number; y: number; moved: boolean } | null>(null);
  const full = have.size === PARTS.length;
  const top = useTop(stage);

  function put(id: PartId, slot: PartId | null) {
    setDrag(null);
    if (!slot) return;
    const p = PARTS.find((x) => x.id === id)!;
    if (slot === id) {
      const n = new Set(have).add(id);
      setHave(n);
      setPick(null);
      setHelp(null);
      play(n.size === PARTS.length ? "win" : "snap");
      setTip({ tone: "good", t: n.size === PARTS.length ? "All six parts are in place. Well built!" : `${p.name}: ${p.job}` });
    } else {
      play("oops");
      setHelp(id);
      setTip({ tone: "oops", t: `Not there. Look for the glowing place. ${p.name}: ${p.job.charAt(0).toLowerCase()}${p.job.slice(1)}` });
    }
  }
  const down = (id: PartId) => (e: React.PointerEvent<HTMLButtonElement>) => {
    start.current = { id, x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 7) return;
    s.moved = true;
    setDrag({ id: s.id, x: e.clientX, y: e.clientY });
  };
  const up = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (!s.moved) return; // a tap: onClick handles it
    const el = document.elementsFromPoint(e.clientX, e.clientY).map((x) => (x as HTMLElement).dataset?.slot).find(Boolean);
    put(s.id, (el as PartId | undefined) ?? null);
  };
  async function wake() {
    setBusy(true);
    const e = await onDesign(r);
    setBusy(false);
    setErr(e);
    if (e) return;
    setStage("awake");
    play("win");
  }

  if (stage === "awake")
    return (
      <div ref={top} className="relative grid scroll-mt-24 justify-items-center gap-4 text-center">
        <Confetti />
        <Robot cfg={r} alive dance className="w-[min(70vw,17rem)]" title={`${r.name || "Your robot"} is awake`} />
        <h3 className="text-2xl font-bold tracking-tight">{r.name ? `Hello, I am ${r.name}!` : "Hello! I am awake!"}</h3>
        <p className="max-w-md text-ink2">You built this robot. It stays on your page and helps you in the next series. You can change it at any time.</p>
        <button type="button" className="btn btn-primary" onClick={onDone}>
          Next: five quick questions
        </button>
      </div>
    );

  if (stage === "design")
    return (
      <div ref={top} className="grid scroll-mt-24 gap-6 lg:grid-cols-[20rem_1fr] lg:items-start">
        <div className="grid justify-items-center rounded-3xl bg-mist p-4 lg:sticky lg:top-24">
          <Robot cfg={r} alive className="w-[min(46vw,15rem)]" />
          <p className="min-h-7 text-lg font-bold">{r.name}</p>
        </div>
        <div className="grid gap-5">
          {CHOICES.map((c) => (
            <fieldset key={c.key}>
              <legend className="mb-2 font-semibold">{c.title}</legend>
              <div className="flex flex-wrap gap-2">
                {c.items.map((x) => (
                  <button key={x.id} type="button" aria-pressed={r[c.key] === x.id} onClick={() => (play("snap"), setR({ ...r, [c.key]: x.id }))} className={`min-h-11 rounded-full border-2 px-4 font-semibold ${r[c.key] === x.id ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`}>
                    {x.name}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[0.95rem] text-ink2">{c.items.find((x) => x.id === r[c.key])?.why}</p>
            </fieldset>
          ))}
          <fieldset>
            <legend className="mb-2 font-semibold">Colour</legend>
            <div className="flex flex-wrap gap-2.5">
              {(Object.keys(COLORS) as ColorId[]).map((k) => (
                <button key={k} type="button" aria-label={COLORS[k].name} aria-pressed={r.color === k} onClick={() => (play("tap"), setR({ ...r, color: k }))} className={`h-11 w-11 rounded-full border-4 ${r.color === k ? "border-ink" : "border-white ring-1 ring-line"}`} style={{ background: COLORS[k].main }} />
              ))}
            </div>
          </fieldset>
          <div className="grid gap-2">
            <label htmlFor="robot-name" className="font-semibold">
              Give it a name
            </label>
            <input id="robot-name" className="field max-w-xs" value={r.name} maxLength={16} placeholder="For example Bolt" autoComplete="off" onChange={(e) => setR({ ...r, name: e.target.value.replace(/[<>&"'`/\\{}]/g, "") })} />
            <div className="flex flex-wrap gap-1.5">
              {IDEAS.map((x) => (
                <button key={x} type="button" className="min-h-9 rounded-full bg-mist px-3 text-sm font-semibold text-ink2 hover:text-ink" onClick={() => setR({ ...r, name: x })}>
                  {x}
                </button>
              ))}
            </div>
            <p className="text-sm text-ink2">Name the robot, not yourself: you may show its picture to friends.</p>
          </div>
          {err && <Tip tone="oops">{err}</Tip>}
          <button type="button" className="btn btn-primary justify-self-start" disabled={busy} onClick={wake}>
            {busy ? "Waking up…" : "Wake it up"}
          </button>
        </div>
      </div>
    );

  return (
    <div ref={top} className="grid scroll-mt-24 gap-4">
      <Tip tone={tip.tone}>{tip.t}</Tip>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_18rem] lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="lab-blueprint grid place-items-center rounded-3xl p-3 sm:p-5">
          <div className="relative w-[min(64vw,40svh,21rem)]">
            <Robot cfg={r} have={have} open className="w-full" />
            {PARTS.filter((p) => !have.has(p.id)).flatMap((p) => p.slots.map((b, n) => ({ p, b, n }))).map(({ p, b, n }) => {
              const [x, y, w, h] = b;
              return (
                <button
                  key={`${p.id}${n}`}
                  type="button"
                  data-slot={p.id}
                  aria-label={pick ? "Put the part here" : "Empty place"}
                  onClick={() => pick && put(pick, p.id)}
                  className={`lab-slot ${help === p.id ? "lab-slot-help" : pick || drag ? "lab-slot-on" : ""}`}
                  style={{ left: `${(x / 240) * 100}%`, top: `${(y / 270) * 100}%`, width: `${(w / 240) * 100}%`, height: `${(h / 270) * 100}%` }}
                />
              );
            })}
          </div>
        </div>
        <div>
          <p className="mb-2 font-semibold">{full ? "Your toolbox is empty" : `Toolbox: ${PARTS.length - have.size} ${PARTS.length - have.size === 1 ? "part" : "parts"} left`}</p>
          <div className="grid grid-cols-3 gap-2.5 md:grid-cols-2">
            {(["head", "battery", "base", "antenna", "brain", "arms"] as PartId[])
              .filter((id) => !have.has(id))
              .map((id) => {
                const p = PARTS.find((x) => x.id === id)!;
                return (
                  <button
                    key={id}
                    type="button"
                    data-part={id}
                    aria-pressed={pick === id}
                    onPointerDown={down(id)}
                    onPointerMove={move}
                    onPointerUp={up}
                    onPointerCancel={() => ((start.current = null), setDrag(null))}
                    onClick={() => {
                      if (drag) return;
                      play("tap");
                      setPick(pick === id ? null : id);
                      setTip({ tone: "info", t: `${p.name}. ${p.job} Where does it go?` });
                    }}
                    className={`grid touch-none select-none content-between justify-items-center gap-1 rounded-2xl border-2 bg-white p-2 text-center ${pick === id ? "border-ink ring-2 ring-sun" : "border-line"} ${drag?.id === id ? "opacity-30" : ""}`}
                  >
                    <Part id={id} style={{ width: "100%", height: "3.6rem" }} />
                    <span className="text-[0.82rem] font-semibold leading-tight">{p.name}</span>
                  </button>
                );
              })}
          </div>
          {full && (
            <button type="button" className="btn btn-primary mt-2" onClick={() => setStage("design")}>
              Now design your robot
            </button>
          )}
        </div>
      </div>
      {drag && (
        <span className="pointer-events-none fixed z-[80] block w-28 -translate-x-1/2 -translate-y-1/2 drop-shadow-xl" style={{ left: drag.x, top: drag.y }}>
          <Part id={drag.id} cfg={r} style={{ width: "100%", height: "auto" }} />
        </span>
      )}
    </div>
  );
}
