"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";
import { SERIES, type SeriesId } from "@/lib/lab";
import { LANGS, type LangId } from "@/lib/lab-lang/card";
import { useT } from "./lang";

/* Small shared pieces of the Robo Lab: sounds, reading aloud, confetti, badges. */

/** Brings the top of a game back into view when its next part opens, so nobody is left looking at the page's foot. */
export function useTop(part: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef(part);
  useEffect(() => {
    if (last.current === part) return;
    last.current = part;
    const t = window.setTimeout(() => ref.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
    return () => window.clearTimeout(t);
  }, [part]);
  return ref;
}

/* ---------- sounds: short, quiet, made by the browser; the speaker button switches them off ---------- */
let ac: AudioContext | null = null;
const KEY = "graas-lab-sound";
export const soundOn = () => {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
};
type Tone = "tap" | "snap" | "good" | "oops" | "win" | "step";
const NOTES: Record<Tone, [number, number, number][]> = {
  tap: [[520, 0, 0.05]],
  step: [[330, 0, 0.06]],
  snap: [[420, 0, 0.05], [700, 0.05, 0.08]],
  good: [[523, 0, 0.09], [659, 0.08, 0.09], [784, 0.16, 0.14]],
  oops: [[300, 0, 0.1], [260, 0.1, 0.14]],
  win: [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.1], [1047, 0.3, 0.28]],
};
export function play(t: Tone) {
  if (typeof window === "undefined" || !soundOn()) return;
  try {
    ac ??= new AudioContext();
    if (ac.state === "suspended") void ac.resume();
    for (const [f, at, len] of NOTES[t]) {
      const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + at;
      o.type = "triangle";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.09, s + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, s + len);
      o.connect(g).connect(ac.destination);
      o.start(s);
      o.stop(s + len + 0.02);
    }
  } catch {
    /* no sound on this device: the lab works without it */
  }
}
export function SoundButton() {
  const { t } = useT();
  const [on, setOn] = useState(soundOn);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={t.ui.sound(on)}
      onClick={() => {
        try {
          localStorage.setItem(KEY, on ? "off" : "on");
        } catch {
          /* not remembered, still switched for now */
        }
        setOn(!on);
        if (!on) play("snap");
      }}
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-line bg-white px-3 text-sm font-semibold sm:px-4"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" />
        {on ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /> : <path d="m16 9.5 5 5M21 9.5l-5 5" />}
      </svg>
      <span className="hidden sm:inline">{t.ui.sound(on)}</span>
    </button>
  );
}

/** The device's own voice for a language. undefined: this device has none. */
function voiceFor(lang: LangId) {
  const all = window.speechSynthesis.getVoices().map((v) => ({ v, code: v.lang.replace("_", "-").toLowerCase() }));
  for (const want of LANGS[lang].voices) {
    const hit = all.find((x) => (want.length > 2 ? x.code === want : x.code.startsWith(want)));
    if (hit) return hit.v;
  }
}

/** Reads a text aloud with the device's own voice: for small children and anyone who finds reading hard. Without a voice
    for the language there is no button, because an English voice cannot read Marathi or Hindi. */
export function ReadAloud({ text }: { text: string }) {
  const { t, lang } = useT();
  const [can, setCan] = useState(false);
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const s = window.speechSynthesis, look = () => setCan(lang === "en" || !!voiceFor(lang));
    const now = window.setTimeout(look, 0);
    s.addEventListener?.("voiceschanged", look); // some phones name their voices a moment later
    return () => {
      window.clearTimeout(now);
      s.removeEventListener?.("voiceschanged", look);
      s.cancel();
    };
  }, [text, lang]);
  if (!can) return null;
  return (
    <button
      type="button"
      onClick={() => {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text), v = voiceFor(lang);
        if (v) u.voice = v;
        u.lang = v?.lang.replace("_", "-") ?? "en-IN";
        u.rate = 0.92;
        window.speechSynthesis.speak(u);
      }}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-mist px-3.5 text-sm font-semibold text-ink2"
    >
      <Icon name="mic" size={16} /> {t.ui.read}
    </button>
  );
}

/** Paper confetti, drawn with CSS. Positions are fixed by their number, so nothing is random while drawing. */
export function Confetti() {
  const c = ["#02ae3e", "#ffc53d", "#2b7fff", "#f2559c", "#7d57e6", "#ff8a3d"];
  return (
    <span className="lab-confetti" aria-hidden="true">
      {Array.from({ length: 34 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: c[i % c.length], animationDelay: `${(i % 9) * 70}ms`, ["--dx" as string]: `${((i * 53) % 120) - 60}px`, ["--r" as string]: `${(i * 97) % 720}deg` }} />
      ))}
    </span>
  );
}

const MARKS: Record<SeriesId, ReactNode> = {
  build: <path d="M33 62V44h34v18ZM40 44v-8h20v8M50 36v-8M29 50v8M71 50v8M42 53h.01M58 53h.01" />,
  sense: <path d="M50 66a3 3 0 1 0 .01 0M39 55a15 15 0 0 1 22 0M31 46a27 27 0 0 1 38 0M24 37a38 38 0 0 1 52 0" />,
  power: <path d="M54 24 34 54h14l-3 22 21-31H52Z" />,
  code: <path d="m38 38-14 12 14 12M62 38l14 12-14 12M55 32 45 68" />,
  arm: <path d="M28 72h26M41 72V56l17-20 13 9M41 56a3 3 0 1 0-.01 0M58 36a3 3 0 1 0-.01 0M71 45v8M66 53v7M76 53v7" />,
};
/** A series badge: full colour when earned, a quiet outline before. */
export function Badge({ id, earned, lang, size = 84, className = "" }: { id: SeriesId; earned: boolean; lang: LangId; size?: number; className?: string }) {
  const s = SERIES.find((x) => x.id === id)!;
  const edge = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2, b = ((i + 0.5) / 12) * Math.PI * 2 - Math.PI / 2;
    return `${(50 + 47 * Math.cos(a)).toFixed(1)} ${(50 + 47 * Math.sin(a)).toFixed(1)} ${(50 + 41 * Math.cos(b)).toFixed(1)} ${(50 + 41 * Math.sin(b)).toFixed(1)}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} role="img" aria-label={LANGS[lang].badgeState(LANGS[lang].badges[id], earned)}>
      <polygon points={edge} fill={earned ? s.color : "#fff"} stroke={earned ? "#000e21" : "#c9ced6"} strokeWidth="2.5" strokeLinejoin="round" strokeDasharray={earned ? undefined : "4 4"} />
      <circle cx="50" cy="50" r="33" fill="#fff" stroke={earned ? "#000e21" : "#e2e4e9"} strokeWidth="2.5" />
      <g fill="none" stroke={earned ? "#000e21" : "#b7babf"} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        {MARKS[id]}
      </g>
    </svg>
  );
}

export function Tip({ tone = "info", children }: { tone?: "info" | "good" | "oops"; children: ReactNode }) {
  const c = { info: "bg-mist text-ink2", good: "bg-go-soft text-go-deep", oops: "bg-[#fff4e5] text-[#7a4300]" }[tone];
  return (
    <p role="status" className={`rounded-2xl px-4 py-3 font-medium ${c}`}>
      {children}
    </p>
  );
}

export type GameProps = { junior: boolean; onDone: () => void };
