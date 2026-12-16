import type { CSSProperties, ReactNode } from "react";
import "@/app/lab.css";
import { COLORS, FIRST_ROBOT, type RobotCfg } from "@/lib/lab";

/* The student's own robot, drawn in parts (viewBox 0 0 240 270) so it can be put together, changed and brought to life. */

const INK = "#000e21";
const SUN = "#ffc53d";
const GO = "#02ae3e";
const S = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

export type PartId = "antenna" | "head" | "brain" | "battery" | "arms" | "base";
export const PARTS: { id: PartId; name: string; job: string; box: [number, number, number, number]; slots: [number, number, number, number][] }[] = [
  { id: "battery", name: "Battery", job: "Gives power to every part.", box: [84, 180, 72, 28], slots: [[82, 180, 76, 27]] },
  { id: "brain", name: "Controller", job: "The brain. It runs the program.", box: [84, 144, 72, 34], slots: [[82, 144, 76, 32]] },
  { id: "head", name: "Sensors", job: "Eyes and ears. They notice things.", box: [48, 40, 144, 88], slots: [[52, 42, 136, 84]] },
  { id: "arms", name: "Arms and grippers", job: "Hold, lift and carry.", box: [12, 100, 216, 112], slots: [[14, 140, 50, 70], [177, 132, 50, 46]] },
  { id: "base", name: "Motors and wheels", job: "Make the robot move.", box: [58, 208, 124, 54], slots: [[60, 212, 120, 48]] },
  { id: "antenna", name: "Antenna", job: "Talks to other devices without wires.", box: [100, 2, 40, 48], slots: [[98, 4, 44, 38]] },
];

function Head({ c, kind }: { c: { main: string; soft: string }; kind: RobotCfg["head"] }) {
  const shell = kind === "round" ? <circle cx="120" cy="84" r="44" fill="#fff" {...S} /> : kind === "dome" ? <path d="M64 124V96a56 52 0 0 1 112 0v28Z" fill="#fff" {...S} /> : <rect x="66" y="44" width="108" height="80" rx="24" fill="#fff" {...S} />;
  const ear = kind === "round" ? 62 : 54;
  return (
    <g>
      <rect x={ear} y="70" width="14" height="30" rx="6" fill={c.main} {...S} />
      <rect x={240 - ear - 14} y="70" width="14" height="30" rx="6" fill={c.main} {...S} />
      {shell}
      <rect x="82" y="62" width="76" height="46" rx="16" fill={c.soft} stroke={INK} strokeWidth="3" />
      <g className="lab-eyes">
        <circle cx="103" cy="81" r="8" fill={INK} />
        <circle cx="137" cy="81" r="8" fill={INK} />
        <circle cx="105.6" cy="78.4" r="2.7" fill="#fff" />
        <circle cx="139.6" cy="78.4" r="2.7" fill="#fff" />
      </g>
      <path d="M108 96c7 6 17 6 24 0" fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
    </g>
  );
}
const Antenna = ({ c }: { c: { main: string } }) => (
  <g>
    <path d="M120 44V24" {...S} fill="none" />
    <circle className="lab-blink" cx="120" cy="15" r="9" fill={c.main} {...S} />
  </g>
);
const Brain = () => (
  <g>
    <rect x="86" y="148" width="68" height="25" rx="5" fill="#0c6b35" stroke={INK} strokeWidth="3" />
    <rect x="109" y="153" width="22" height="15" rx="2" fill={INK} />
    <path d="M94 154h9M94 160h9M94 166h9M137 154h9M137 160h9M137 166h9" stroke="#ffe08a" strokeWidth="2.4" strokeLinecap="round" />
  </g>
);
const Battery = () => (
  <g>
    <rect x="90" y="184" width="56" height="20" rx="4" fill={SUN} stroke={INK} strokeWidth="3" />
    <rect x="146" y="189" width="6" height="10" rx="2" fill={INK} />
    <path d="M98 194h8M102 190v8M130 194h8" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
  </g>
);
function Arms({ c, kind, wave }: { c: { main: string }; kind: RobotCfg["arms"]; wave?: boolean }) {
  const end = (
    <g>
      {kind === "claw" && <path d="M-11 -13a15 15 0 1 0 22 0" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />}
      {kind === "hand" && (
        <>
          <circle r="12" fill={c.main} {...S} />
          <path d="M-8 -11v-8M0 -13v-9M8 -11v-8" stroke={INK} strokeWidth="5.5" strokeLinecap="round" />
        </>
      )}
      {kind === "tool" && (
        <>
          <rect x="-5" y="-10" width="10" height="16" rx="3" fill="#dfe3e8" {...S} strokeWidth={3} />
          <path d="M-12 -12a12 12 0 0 1 8 -12v9h8v-9a12 12 0 0 1 8 12l-8 8h-8Z" fill={c.main} {...S} strokeWidth={3} />
        </>
      )}
    </g>
  );
  const limb = (d: string) => (
    <>
      <path d={d} fill="none" stroke={INK} strokeWidth="15" strokeLinecap="round" />
      <path d={d} fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
    </>
  );
  return (
    <g>
      <g>
        {limb("M66 158c-18 4-28 16-28 36")}
        <g transform="translate(38 200) rotate(180)">{end}</g>
      </g>
      <g className={wave ? "lab-wave" : undefined}>
        {limb("M174 158c18-4 30-18 33-38")}
        <g transform="translate(208 112)">{end}</g>
      </g>
    </g>
  );
}
function Base({ c, kind }: { c: { main: string }; kind: RobotCfg["base"] }) {
  if (kind === "tracks")
    return (
      <g>
        <path d="M84 212h72l6 10H78Z" fill="#dfe3e8" {...S} />
        <rect x="62" y="221" width="116" height="36" rx="18" fill="#fff" {...S} strokeWidth={5} />
        <rect x="68" y="227" width="104" height="24" rx="12" fill="none" stroke={INK} strokeWidth="3" strokeDasharray="7 5" className="lab-track" />
        {[84, 108, 132, 156].map((x) => (
          <circle key={x} cx={x} cy="239" r="6" fill={c.main} stroke={INK} strokeWidth="3" />
        ))}
      </g>
    );
  if (kind === "legs")
    return (
      <g>
        {[92, 148].map((x) => (
          <g key={x}>
            <path d={`M${x} 212v34`} stroke={INK} strokeWidth="17" strokeLinecap="round" />
            <path d={`M${x} 214v30`} stroke="#fff" strokeWidth="9" strokeLinecap="round" />
            <circle cx={x} cy="230" r="6" fill={c.main} stroke={INK} strokeWidth="3" />
            <path d={`M${x - 18} 260v-5a12 12 0 0 1 12-11h14a14 12 0 0 1 14 11v5Z`} fill={c.main} {...S} />
          </g>
        ))}
      </g>
    );
  if (kind === "fly")
    return (
      <g>
        <path d="M84 212h72l22 12H62Z" fill="#dfe3e8" {...S} />
        {[72, 168].map((x) => (
          <g key={x}>
            <path d={`M${x} 224v12`} {...S} />
            <ellipse className="lab-prop" cx={x} cy="240" rx="30" ry="6" fill={c.main} stroke={INK} strokeWidth="3" />
          </g>
        ))}
        <path d="M60 256h24M156 256h24" stroke="#b7babf" strokeWidth="4" strokeLinecap="round" />
      </g>
    );
  return (
    <g>
      <path d="M82 212h76l10 18H72Z" fill="#dfe3e8" {...S} />
      {[90, 150].map((x) => (
        <g key={x} className="lab-wheel">
          <circle cx={x} cy="238" r="20" fill="#fff" {...S} strokeWidth={6} />
          <path d={`M${x} 224v28M${x - 14} 238h28`} stroke={INK} strokeWidth="3" />
          <circle cx={x} cy="238" r="6" fill={c.main} stroke={INK} strokeWidth="3" />
        </g>
      ))}
    </g>
  );
}

/** One part alone, for the tray of the assembly game. */
export function Part({ id, cfg = FIRST_ROBOT, style }: { id: PartId; cfg?: RobotCfg; style?: CSSProperties }) {
  const b = PARTS.find((p) => p.id === id)!.box;
  return (
    <svg viewBox={b.join(" ")} style={style} aria-hidden="true" className="pointer-events-none">
      <PartShape id={id} cfg={cfg} />
    </svg>
  );
}
function PartShape({ id, cfg, wave }: { id: PartId; cfg: RobotCfg; wave?: boolean }) {
  const c = COLORS[cfg.color] ?? COLORS.green;
  if (id === "antenna") return <Antenna c={c} />;
  if (id === "head") return <Head c={c} kind={cfg.head} />;
  if (id === "brain") return <Brain />;
  if (id === "battery") return <Battery />;
  if (id === "arms") return <Arms c={c} kind={cfg.arms} wave={wave} />;
  return <Base c={c} kind={cfg.base} />;
}

/**
 * The whole robot. `have` shows only some parts over a blueprint (assembly); `open` shows the battery and controller
 * inside the body; `alive` lets it blink, bob and wave.
 */
export default function Robot({ cfg, have, open = false, alive = false, dance = false, className = "", style, children, title }: { cfg?: RobotCfg | null; have?: Set<PartId>; open?: boolean; alive?: boolean; dance?: boolean; className?: string; style?: CSSProperties; children?: ReactNode; title?: string }) {
  const r = cfg ?? FIRST_ROBOT;
  const c = COLORS[r.color] ?? COLORS.green;
  const on = (id: PartId) => !have || have.has(id);
  return (
    <svg viewBox="0 0 240 270" className={`lab-robot ${alive ? "lab-alive" : ""} ${dance ? "lab-dance" : ""} ${r.base === "fly" ? "lab-fly" : ""} ${className}`} style={style} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <g className="lab-body">
        {on("arms") && <PartShape id="arms" cfg={r} wave={alive} />}
        {on("antenna") && <PartShape id="antenna" cfg={r} />}
        <rect x="106" y="122" width="28" height="16" fill="#dfe3e8" {...S} />
        {on("head") && <PartShape id="head" cfg={r} />}
        {on("base") && <PartShape id="base" cfg={r} />}
        <rect x="66" y="136" width="108" height="78" rx="20" fill={open ? "#f5f6f8" : "#fff"} {...S} />
        {open ? (
          <>
            {on("brain") && <PartShape id="brain" cfg={r} />}
            {on("battery") && <PartShape id="battery" cfg={r} />}
          </>
        ) : (
          <>
            <rect x="84" y="152" width="50" height="34" rx="9" fill={c.soft} stroke={INK} strokeWidth="3" />
            <path d="M92 175l9-11 9 7 14-13" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="151" cy="159" r="5.5" fill={SUN} stroke={INK} strokeWidth="2.6" />
            <circle className="lab-blink" cx="151" cy="176" r="5.5" fill={GO} stroke={INK} strokeWidth="2.6" />
            <path d="M86 199h66" stroke={c.main} strokeWidth="5" strokeLinecap="round" />
          </>
        )}
        {children}
      </g>
    </svg>
  );
}
