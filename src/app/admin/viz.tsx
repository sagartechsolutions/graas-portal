"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

/*
 * Small chart kit for the admin dashboard. Plain SVG and HTML, no chart library.
 * Colours: categorical order validated for colour blindness (blue, GRAAS green, violet, yellow, pink; adjacent CVD ΔE >= 8,
 * normal-vision ΔE >= 15); the lighter three sit under 3:1 on white, so every chart that uses them prints its values or
 * names beside the marks and has a table view. Ordered stages (the journey funnel) use one blue ramp, light to dark.
 * Text never takes a series colour. Motion respects "reduce motion".
 */

export const SERIES = { blue: "#1f5fbf", green: "#02ae3e", violet: "#6a4ce2", yellow: "#f2a600", pink: "#ee7fac" };
export const CATEGORICAL = [SERIES.blue, SERIES.green, SERIES.violet, SERIES.yellow, SERIES.pink];
export const RAMP = ["#84b9f3", "#519ced", "#2370cd", "#1757ac", "#0e3d7e"];
const GRID = "#e2e4e9";
const AXIS = "#b7babf";
const INK2 = "#4a515c";

/* ---------- numbers ---------- */

export const num = (n: number) => new Intl.NumberFormat("en-IN").format(Math.round(n));
export function rupees(paise: number) {
  return "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round((paise ?? 0) / 100));
}
/** Axis-sized rupees: ₹950, ₹1.2K, ₹3.4L, ₹1.1Cr. */
export function rupeesShort(paise: number) {
  const r = (paise ?? 0) / 100;
  if (r >= 1e7) return `₹${trim(r / 1e7)}Cr`;
  if (r >= 1e5) return `₹${trim(r / 1e5)}L`;
  if (r >= 1e3) return `₹${trim(r / 1e3)}K`;
  return `₹${Math.round(r)}`;
}
const trim = (v: number) => (v >= 100 ? Math.round(v).toString() : v.toFixed(1).replace(/\.0$/, ""));
export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** Counts up to `value` once on mount and whenever it changes. */
export function CountUp({ value, format = num, ms = 900 }: { value: number; format?: (n: number) => string; ms?: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  const from = useRef(0);
  useEffect(() => {
    if (reduce) {
      from.current = value;
      return void Promise.resolve().then(() => setShown(value));
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms, reduce]);
  return <>{format(shown)}</>;
}

/** Signed change against the previous period, with an arrow so it never relies on colour. */
export function Delta({ now, before, label, goodUp = true }: { now: number; before: number | null | undefined; label: string; goodUp?: boolean }) {
  if (before === null || before === undefined) return null;
  const diff = now - before;
  if (diff === 0) return <span className="text-xs font-semibold text-ink2">Same as {label}</span>;
  const up = diff > 0;
  const good = up === goodUp;
  const share = before > 0 ? `${up ? "+" : "−"}${Math.abs(Math.round((diff / before) * 100))}%` : "new";
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${good ? "text-go-deep" : "text-[#a3261f]"}`}>
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className={up ? "" : "rotate-180"}>
        <path d="M5 1.5 9 7.5H1z" fill="currentColor" />
      </svg>
      {share} <span className="font-medium text-ink2">vs {label}</span>
    </span>
  );
}

/* ---------- sparkline ---------- */

export function Sparkline({ values, color = SERIES.blue, h = 34, label }: { values: number[]; color?: string; h?: number; label: string }) {
  const id = useId();
  const reduce = useReducedMotion();
  const w = 120;
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const x = (i: number) => (i / (values.length - 1)) * (w - 6) + 3;
  const y = (v: number) => h - 4 - ((v - min) / (max - min || 1)) * (h - 10);
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const area = `${line}L${x(values.length - 1).toFixed(1)},${h - 2}L${x(0).toFixed(1)},${h - 2}Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-9 w-full" role="img" aria-label={label}>
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.16" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
        {/* Drawn left to right by a widening clip, which stays right when the sparkline is stretched to the card. */}
        <clipPath id={`${id}c`}>
          <motion.rect x="0" y="0" height={h} initial={reduce ? false : { width: 0 }} animate={{ width: w }} transition={{ duration: 1, ease: "easeOut" }} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <path d={area} fill={`url(#${id}g)`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}

/* ---------- trend chart (columns for counts, line for a level) ---------- */

/** Clean axis: about four steps of 1, 2, 2.5 or 5 (times a power of ten); whole steps for counts. */
function axisScale(v: number, whole: boolean) {
  const raw = Math.max(v, whole ? 4 : 1) / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  let step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 && !(whole && p < 10) ? 2.5 : n <= 5 ? 5 : 10) * p;
  if (whole) step = Math.max(1, Math.ceil(step));
  const max = step * Math.max(1, Math.ceil(v / step));
  const ticks: number[] = [];
  for (let t = 0; t <= max + step / 2; t += step) ticks.push(t);
  return { max, ticks };
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export type Point = { label: string; long: string; value: number };

export function TrendChart({ data, kind = "bar", color = SERIES.blue, format = num, axisFormat, height = 240, name, whole = true }: { data: Point[]; kind?: "bar" | "line"; color?: string; format?: (n: number) => string; axisFormat?: (n: number) => string; height?: number; name: string; whole?: boolean }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const reduce = useReducedMotion();
  const left = 44;
  const right = 12;
  const top = 12;
  const bottom = 28;
  const w = Math.max(width, 280);
  const pw = w - left - right;
  const ph = height - top - bottom;
  const { max, ticks } = axisScale(Math.max(0, ...data.map((d) => d.value)), whole);
  const band = data.length ? pw / data.length : pw;
  const bw = Math.max(2, Math.min(24, band * 0.62));
  const cx = (i: number) => left + band * i + band / 2;
  const y = (v: number) => top + ph - (v / max) * ph;
  const every = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(pw / 64))));
  const af = axisFormat ?? format;
  const line = data.map((d, i) => `${i ? "L" : "M"}${cx(i).toFixed(1)},${y(d.value).toFixed(1)}`).join("");
  const area = data.length ? `${line}L${cx(data.length - 1).toFixed(1)},${top + ph}L${cx(0).toFixed(1)},${top + ph}Z` : "";
  const h = hover === null ? null : data[hover];

  function pick(clientX: number) {
    const r = box.current?.getBoundingClientRect();
    if (!r || !data.length) return;
    const i = Math.floor((clientX - r.left - left) / band);
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  }

  return (
    <div>
      <div ref={box} className="relative" style={{ height }}>
        {width > 0 && (
          <svg
            width={w}
            height={height}
            role="img"
            aria-label={`${name}, ${data.length} periods. Use the left and right arrow keys to read each value.`}
            tabIndex={0}
            className="block touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-go-deep focus-visible:ring-offset-2"
            onPointerMove={(e) => pick(e.clientX)}
            onPointerDown={(e) => pick(e.clientX)}
            onPointerLeave={() => setHover(null)}
            onBlur={() => setHover(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") setHover((v) => Math.min(data.length - 1, (v ?? -1) + 1));
              else if (e.key === "ArrowLeft") setHover((v) => Math.max(0, (v ?? data.length) - 1));
              else return;
              e.preventDefault();
            }}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={w - right} y1={y(t)} y2={y(t)} stroke={t === 0 ? AXIS : GRID} strokeWidth="1" />
                <text x={left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill={INK2} className="tabular-nums">
                  {af(t)}
                </text>
              </g>
            ))}
            {data.map((d, i) =>
              i % every === 0 || i === data.length - 1 ? (
                <text key={d.long} x={cx(i)} y={height - 8} textAnchor="middle" fontSize="11" fill={INK2}>
                  {i % every === 0 || data.length - 1 - i >= every / 2 ? d.label : ""}
                </text>
              ) : null,
            )}
            {h && <line x1={cx(hover!)} x2={cx(hover!)} y1={top} y2={top + ph} stroke={INK2} strokeOpacity="0.35" strokeWidth="1" />}
            {kind === "bar"
              ? data.map((d, i) => {
                  const bh = (d.value / max) * ph;
                  if (bh <= 0) return null;
                  const x0 = cx(i) - bw / 2;
                  const r = Math.min(4, bw / 2, bh);
                  const yt = top + ph - bh;
                  const path = `M${x0},${top + ph}V${yt + r}Q${x0},${yt} ${x0 + r},${yt}H${x0 + bw - r}Q${x0 + bw},${yt} ${x0 + bw},${yt + r}V${top + ph}Z`;
                  return (
                    <motion.path
                      key={d.long}
                      d={path}
                      fill={color}
                      opacity={hover === null || hover === i ? 1 : 0.45}
                      style={{ transformOrigin: `0px ${top + ph}px`, transformBox: "view-box" }}
                      initial={reduce ? false : { scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.55, delay: reduce ? 0 : Math.min(0.6, i * 0.012), ease: "easeOut" }}
                    />
                  );
                })
              : data.length > 0 && (
                  <>
                    <motion.path d={area} fill={color} fillOpacity="0.1" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.4 }} />
                    <motion.path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: "easeOut" }} />
                    <circle cx={cx(data.length - 1)} cy={y(data[data.length - 1].value)} r="4.5" fill={color} stroke="#fff" strokeWidth="2" />
                    {h && <circle cx={cx(hover!)} cy={y(h.value)} r="5" fill={color} stroke="#fff" strokeWidth="2" />}
                  </>
                )}
          </svg>
        )}
        {h && (
          <div
            className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 whitespace-nowrap rounded-xl border border-line bg-white px-3 py-2 text-sm shadow-[0_8px_24px_rgba(0,14,33,0.12)]"
            style={{ left: Math.min(Math.max(cx(hover!), 70), w - 70) }}
            role="status"
          >
            <span className="block text-xs text-ink2">{h.long}</span>
            <span className="flex items-center gap-2">
              <span className="inline-block h-0.5 w-3 rounded" style={{ background: color }} aria-hidden="true" />
              <b className="font-semibold">{format(h.value)}</b>
              <span className="text-ink2">{name}</span>
            </span>
          </div>
        )}
      </div>
      <div className="mt-1 flex justify-end">
        <button type="button" className="text-xs font-semibold text-ink2 underline underline-offset-4 hover:text-ink" onClick={() => setTable((t) => !t)} aria-expanded={table}>
          {table ? "Hide the table" : "Show as a table"}
        </button>
      </div>
      {table && (
        <div className="mt-2 max-h-64 overflow-auto rounded-xl border border-line">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-mist text-ink2">
              <tr>
                <th className="px-3 py-1.5 font-semibold">Period</th>
                <th className="px-3 py-1.5 text-right font-semibold">{name}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.long} className="border-t border-line">
                  <td className="px-3 py-1.5">{d.long}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{format(d.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ---------- ranked bars (clickable rows) ---------- */

export type Row = { key: string; label: string; value: number; note?: string; onPick?: () => void };

export function BarList({ rows, color = SERIES.blue, format = num, empty = "Nothing yet.", total }: { rows: Row[]; color?: string; format?: (n: number) => string; empty?: string; total?: number }) {
  const reduce = useReducedMotion();
  if (!rows.length) return <p className="py-6 text-center text-sm text-ink2">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  const sum = total ?? rows.reduce((s, r) => s + r.value, 0);
  return (
    <ul className="grid gap-1">
      {rows.map((r, i) => {
        const inner = (
          <>
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-[0.92rem] font-medium">{r.label}</span>
              <span className="shrink-0 text-sm tabular-nums">
                <b className="font-semibold">{format(r.value)}</b>
                <span className="ml-1.5 text-xs text-ink2">{r.note ?? `${pct(r.value, sum)}%`}</span>
              </span>
            </span>
            <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-mist">
              <motion.span
                className="block h-full rounded-full"
                style={{ background: color }}
                initial={reduce ? false : { width: 0 }}
                animate={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}
                transition={{ duration: 0.7, delay: reduce ? 0 : 0.05 * i, ease: "easeOut" }}
              />
            </span>
          </>
        );
        return (
          <li key={r.key}>
            {r.onPick ? (
              <button type="button" onClick={r.onPick} className="group block w-full rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-mist focus-visible:bg-mist" title={`Open the list: ${r.label}`}>
                {inner}
              </button>
            ) : (
              <div className="px-2.5 py-2">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- one whole, split into parts ---------- */

export type Part = { key: string; label: string; value: number; color: string; onPick?: () => void };

export function SegmentedBar({ parts, name }: { parts: Part[]; name: string }) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<string | null>(null);
  const total = parts.reduce((s, p) => s + p.value, 0);
  const shown = parts.filter((p) => p.value > 0);
  if (!total) return <p className="py-6 text-center text-sm text-ink2">No active members yet.</p>;
  return (
    <div>
      <div className="flex h-7 w-full gap-0.5" role="img" aria-label={`${name}: ${shown.map((p) => `${p.label} ${p.value} (${pct(p.value, total)}%)`).join(", ")}`}>
        {shown.map((p, i) => {
          const share = pct(p.value, total);
          return (
            <motion.button
              key={p.key}
              type="button"
              onClick={p.onPick}
              onPointerEnter={() => setHover(p.key)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(p.key)}
              onBlur={() => setHover(null)}
              title={`${p.label}: ${num(p.value)} (${share}%)`}
              className="relative flex h-full min-w-0 items-center overflow-hidden rounded px-2 text-left text-xs font-semibold"
              style={{ background: p.color, color: p.color === SERIES.yellow || p.color === SERIES.pink ? "#0b0b0b" : "#fff", opacity: hover && hover !== p.key ? 0.55 : 1 }}
              initial={reduce ? false : { flexGrow: 0.0001 }}
              animate={{ flexGrow: p.value }}
              transition={{ duration: 0.8, delay: reduce ? 0 : i * 0.08, ease: "easeOut" }}
            >
              {share >= 12 ? `${share}%` : ""}
            </motion.button>
          );
        })}
      </div>
      <ul className="mt-4 grid gap-0.5">
        {parts.map((p) => (
          <li key={p.key}>
            <button
              type="button"
              disabled={!p.onPick}
              onClick={p.onPick}
              onPointerEnter={() => setHover(p.key)}
              onPointerLeave={() => setHover(null)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[0.92rem] ${p.onPick ? "hover:bg-mist" : "cursor-default"} ${hover === p.key ? "bg-mist" : ""}`}
            >
              <span className="h-3 w-3 shrink-0 rounded-[3px]" style={{ background: p.color }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-medium">{p.label}</span>
              <b className="font-semibold tabular-nums">{num(p.value)}</b>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- ordered stages ---------- */

export type Step = { key: string; label: string; value: number; hint: string; onPick?: () => void };

export function Funnel({ steps }: { steps: Step[] }) {
  const reduce = useReducedMotion();
  const first = Math.max(1, steps[0]?.value ?? 1);
  return (
    <ol className="grid gap-2">
      {steps.map((s, i) => {
        const prev = i ? steps[i - 1].value : s.value;
        const inner = (
          <>
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-[0.92rem] font-medium">{s.label}</span>
              <span className="text-sm tabular-nums">
                <b className="font-semibold">{num(s.value)}</b>
                {i > 0 && <span className="ml-1.5 text-xs text-ink2">{pct(s.value, prev)}% of previous</span>}
              </span>
            </span>
            <span className="mt-1.5 block h-3 rounded-full bg-mist">
              <motion.span
                className="block h-full rounded-full"
                style={{ background: RAMP[Math.min(RAMP.length - 1, Math.round((i / Math.max(1, steps.length - 1)) * (RAMP.length - 1)))] }}
                initial={reduce ? false : { width: 0 }}
                animate={{ width: `${Math.max(1.5, (s.value / first) * 100)}%` }}
                transition={{ duration: 0.8, delay: reduce ? 0 : i * 0.09, ease: "easeOut" }}
              />
            </span>
            <span className="mt-1 block text-xs text-ink2">{s.hint}</span>
          </>
        );
        return (
          <li key={s.key}>
            {s.onPick ? (
              <button type="button" onClick={s.onPick} className="block w-full rounded-xl px-2.5 py-1.5 text-left hover:bg-mist">
                {inner}
              </button>
            ) : (
              <div className="px-2.5 py-1.5">{inner}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/* ---------- progress ring (meter) ---------- */

export function Ring({ done, total, size = 64 }: { done: number; total: number; size?: number }) {
  const reduce = useReducedMotion();
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const k = total ? done / total : 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${done} of ${total} done`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e7f6ec" strokeWidth="7" />
      <motion.circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={k === 1 ? SERIES.green : k >= 0.5 ? "#f2a600" : "#dc3c3d"}
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={c}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        initial={reduce ? false : { strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - k) }}
        transition={{ duration: 1, ease: "easeOut" }}
      />
      <text x="50%" y="50%" dy="0.35em" textAnchor="middle" fontSize="15" fontWeight="600" fill="#000e21">
        {done}/{total}
      </text>
    </svg>
  );
}
