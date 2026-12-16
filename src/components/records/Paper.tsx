"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { LogoMark } from "@/components/site/Logo";
import { pu } from "@/components/member/DocKit";

/* A document of A4 pages that fills itself. Every block (a heading, a table row, a group of photos) is measured in a
   hidden copy of the page, then packed into pages, so nothing is ever cut in two. A block can start a new page, stay
   with the next one, or bring back a table heading at the top of the next page. Sizes are in millimetres of the page
   (`pu`), so the preview on a phone and the printed page break in the same places. */

export type Block = { key: string; node: ReactNode; gap?: number; keep?: boolean; fresh?: boolean; head?: string; rule?: boolean };
const H = 297, TOP = 27, BOTTOM = 20, SIDE = 17;
export const COL = 210 - 2 * SIDE;
export const t = (mm: number): CSSProperties => ({ fontSize: pu(mm) });

type Frame = { title: string; foot: string };
function Page({ n, total, frame, children, bare }: { n: number; total: number; frame: Frame; children: ReactNode; bare?: boolean }) {
  return (
    <div className="cert-sheet relative w-full overflow-hidden bg-white text-[#000e21]" style={{ aspectRatio: "210 / 297" }}>
      {bare ? children : (
        <>
          <div className="absolute flex items-center justify-between" style={{ left: pu(SIDE), right: pu(SIDE), top: pu(10.5), paddingBottom: pu(3), borderBottom: `${pu(0.25)} solid #d5d8de`, ...t(2.75), color: "#4a515c" }}>
            <span className="flex items-center font-medium" style={{ gap: pu(2) }}><LogoMark style={{ width: pu(6.4), height: "auto", display: "block" }} />Global Robotics And Automation Society</span>
            <span>{frame.title}</span>
          </div>
          <div className="absolute" style={{ left: pu(SIDE), right: pu(SIDE), top: pu(TOP) }}>{children}</div>
          <div className="absolute flex justify-between" style={{ left: pu(SIDE), right: pu(SIDE), bottom: pu(9), ...t(2.5), color: "#5a616b" }}>
            <span>{frame.foot}</span>
            <span>Page {n} of {total}</span>
          </div>
        </>
      )}
    </div>
  );
}

export default function Paper({ blocks, heads = {}, cover, frame, name, busy, onPages }: { blocks: Block[]; heads?: Record<string, ReactNode>; cover?: ReactNode; frame: Frame; name: string; busy?: boolean; onPages?: (n: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<number[][]>([]);
  const [tick, setTick] = useState(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const again = () => setTick((x) => x + 1);
    Promise.resolve().then(() => setMounted(true));
    document.fonts?.ready.then(again).catch(() => {});
    window.addEventListener("resize", again);
    document.documentElement.classList.add("print-flow");
    return () => {
      window.removeEventListener("resize", again);
      document.documentElement.classList.remove("print-flow");
    };
  }, []);
  // The browser suggests the page title as the name of the PDF.
  useEffect(() => {
    let old = "";
    const on = () => {
      old = document.title;
      document.title = name;
    };
    const off = () => {
      if (old) document.title = old;
    };
    window.addEventListener("beforeprint", on);
    window.addEventListener("afterprint", off);
    return () => {
      window.removeEventListener("beforeprint", on);
      window.removeEventListener("afterprint", off);
    };
  }, [name]);
  useLayoutEffect(() => {
    const el = box.current, width = el?.getBoundingClientRect().width;
    if (!el || !width) return;
    const k = width / 210, cap = (H - TOP - BOTTOM) * k;
    const hs = [...el.querySelectorAll<HTMLElement>("[data-blk]")].map((x) => x.getBoundingClientRect().height);
    const hh: Record<string, number> = {};
    el.querySelectorAll<HTMLElement>("[data-head]").forEach((x) => (hh[x.dataset.head!] = x.getBoundingClientRect().height));
    const out: number[][] = [];
    let used = 0;
    blocks.forEach((b, i) => {
      const gap = (j: number) => (blocks[j].gap ?? 5) * k;
      let need = hs[i];
      for (let j = i; blocks[j]?.keep && j + 1 < blocks.length; j++) need += gap(j + 1) + hs[j + 1];
      if (!out.length || b.fresh || (used > 0 && used + gap(i) + need > cap + 0.5 && need <= cap)) {
        if (!out.length || out[out.length - 1].length) out.push([]);
        used = b.head ? (hh[b.head] ?? 0) : 0;
      } else if (used > 0 && used + gap(i) + hs[i] > cap + 0.5) {
        out.push([]);
        used = b.head ? (hh[b.head] ?? 0) : 0;
      } else used += gap(i);
      out[out.length - 1].push(i);
      used += hs[i];
    });
    setPages(out);
    onPages?.(out.length + (cover ? 1 : 0));
  }, [blocks, heads, cover, tick, onPages]);

  const total = pages.length + (cover ? 1 : 0);
  const sheets = (print: boolean) => {
    const wrap = (key: string | number, x: ReactNode) => <div key={key} className={print ? "resume-print-page" : "shadow-[var(--shadow-card)]"} style={{ containerType: "inline-size" }}>{x}</div>;
    return [
      ...(cover ? [wrap("cover", <Page n={1} total={total} frame={frame} bare>{cover}</Page>)] : []),
      ...pages.map((list, p) =>
        wrap(p, (
          <Page n={p + 1 + (cover ? 1 : 0)} total={total} frame={frame}>
            {list.map((i, j) => {
              const b = blocks[i];
              if (!b) return null;
              return (
                <Fragment key={b.key}>
                  {j === 0 && b.head && heads[b.head]}
                  {/* a rule between two entries, never at the top of a page */}
                  <div style={j === 0 ? undefined : b.rule ? { marginTop: pu((b.gap ?? 5) * 0.48), borderTop: `${pu(0.2)} solid #b7babf`, paddingTop: pu((b.gap ?? 5) * 0.5) } : { paddingTop: pu(b.gap ?? 5) }}>{b.node}</div>
                </Fragment>
              );
            })}
          </Page>
        )),
      ),
    ];
  };
  return (
    <div className="overflow-x-auto pb-2 print:hidden">
      <style>{"@media print { @page { size: A4 portrait; margin: 0; } }"}</style>
      <div className={`relative mx-auto grid w-full max-w-[860px] gap-5 transition-opacity ${busy ? "opacity-50" : ""}`}>
        <div ref={box} aria-hidden="true" className="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden" style={{ containerType: "inline-size" }}>
          <div style={{ width: pu(COL), marginLeft: pu(SIDE) }} className="text-[#000e21]">
            {Object.entries(heads).map(([k, x]) => <div key={k} data-head={k}>{x}</div>)}
            {blocks.map((b) => <div key={b.key} data-blk>{b.node}</div>)}
          </div>
        </div>
        {sheets(false)}
      </div>
      {mounted && createPortal(<div className="print-root">{sheets(true)}</div>, document.body)}
    </div>
  );
}

/* ---------- the parts documents are made of ---------- */

export const Title = ({ children, note }: { children: ReactNode; note?: ReactNode }) => (
  <div className="flex items-end justify-between" style={{ gap: pu(6), paddingBottom: pu(2.2), borderBottom: `${pu(0.5)} solid #000e21` }}>
    <h2 className="font-semibold leading-none tracking-tight" style={t(6.6)}>{children}</h2>
    {note && <span style={{ ...t(2.9), color: "#4a515c" }}>{note}</span>}
  </div>
);
export const Text = ({ children, lead }: { children: ReactNode; lead?: boolean }) => <p className="whitespace-pre-line" style={{ ...t(lead ? 4.5 : 3.55), lineHeight: lead ? 1.45 : 1.55, color: lead ? "#000e21" : "#28303d" }}>{children}</p>;

/** Figures that are zero are left out: a document never shows an empty claim. */
export function Figures({ items }: { items: [number, string][] }) {
  const list = items.filter(([n]) => n > 0);
  return (
    <dl className="grid" style={{ gridTemplateColumns: `repeat(${Math.min(4, Math.max(2, list.length))}, 1fr)`, gap: `${pu(6)} ${pu(5)}` }}>
      {list.map(([n, label]) => (
        <div key={label} style={{ borderLeft: `${pu(0.9)} solid #02ae3e`, paddingLeft: pu(3.2) }}>
          <dd className="font-semibold leading-none tracking-tight" style={t(9.5)}>{n.toLocaleString("en-IN")}</dd>
          <dt style={{ ...t(3.1), color: "#4a515c", marginTop: pu(1.8), lineHeight: 1.3 }}>{label}</dt>
        </div>
      ))}
    </dl>
  );
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  const list = items.filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== false);
  return (
    <dl className="grid" style={{ gridTemplateColumns: "1fr 1fr", columnGap: pu(8) }}>
      {list.map(([k, v]) => (
        <div key={k} className="grid" style={{ gridTemplateColumns: `${pu(27)} 1fr`, gap: pu(2.5), padding: `${pu(1.9)} 0`, borderBottom: `${pu(0.2)} solid #d5d8de`, ...t(3.35), lineHeight: 1.4 }}>
          <dt style={{ color: "#4a515c" }}>{k}</dt>
          <dd className="font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A table whose rows can run over pages. Returns blocks; `cols` are [heading, width in mm, align right]. */
export function tableBlocks(id: string, cols: [string, number, boolean?][], rows: ReactNode[][], heads: Record<string, ReactNode>): Block[] {
  const grid = cols.map(([, w]) => pu(w)).join(" ");
  heads[id] = (
    <div className="grid font-semibold" style={{ gridTemplateColumns: grid, gap: pu(2.5), ...t(2.95), color: "#4a515c", padding: `0 0 ${pu(1.8)}`, borderBottom: `${pu(0.35)} solid #000e21` }}>
      {cols.map(([h, , right]) => <span key={h} className={right ? "text-right" : ""}>{h}</span>)}
    </div>
  );
  const row = (r: ReactNode[]) => (
    <div className="grid" style={{ gridTemplateColumns: grid, gap: pu(2.5), ...t(3.2), lineHeight: 1.35, padding: `${pu(1.7)} 0`, borderBottom: `${pu(0.2)} solid #e2e4e9` }}>
      {r.map((c, i) => <span key={i} className={`min-w-0 break-words ${cols[i][2] ? "text-right tabular-nums" : ""}`}>{c}</span>)}
    </div>
  );
  return rows.map((r, i) => ({ key: `${id}-${i}`, gap: i ? 0 : 4, head: i ? id : undefined, keep: i === 0 && rows.length > 1, node: i ? row(r) : <>{heads[id]}{row(r)}</> }));
}

type Pic = { url?: string; caption?: string | null; w: number | null; h: number | null };
const Shot = ({ p, ratio, cap = true }: { p: Pic; ratio: string; cap?: boolean }) => (
  <figure className="min-w-0">
    <div className="overflow-hidden bg-[#eceef1]" style={{ aspectRatio: ratio, borderRadius: pu(1.6) }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {p.url && <img src={p.url} alt={p.caption ?? ""} className="h-full w-full object-cover" style={{ objectPosition: "50% 35%" }} />}
    </div>
    {cap && p.caption && <figcaption style={{ ...t(2.75), color: "#4a515c", marginTop: pu(1.2), lineHeight: 1.35 }}>{p.caption}</figcaption>}
  </figure>
);
const tall = (p: Pic) => !!p.w && !!p.h && p.h > p.w * 1.1;
/** Photos in rows that suit their number. One: wide. Two: side by side. Three: one large with two beside it. More: rows of two or three. */
export function photoRows(pics: Pic[]): ReactNode[] {
  const g = pu(3);
  if (!pics.length) return [];
  if (pics.length === 1) return [tall(pics[0]) ? <div key="1" style={{ width: "48%" }}><Shot p={pics[0]} ratio="4 / 5" /></div> : <Shot key="1" p={pics[0]} ratio="16 / 7.6" />];
  if (pics.length === 2) return [<div key="2" className="grid grid-cols-2" style={{ gap: g }}>{pics.map((p, i) => <Shot key={i} p={p} ratio={pics.every(tall) ? "4 / 5" : "3 / 2"} />)}</div>];
  if (pics.length === 3)
    return [
      <div key="3" className="grid" style={{ gridTemplateColumns: "2fr 1fr", gap: g }}>
        <Shot p={pics[0]} ratio="16 / 10" />
        <div className="grid content-between" style={{ gap: g }}>{pics.slice(1).map((p, i) => <Shot key={i} p={p} ratio="16 / 10" />)}</div>
      </div>,
    ];
  const per = pics.length === 4 ? 2 : 3, rows: ReactNode[] = [];
  for (let i = 0; i < pics.length; i += per) rows.push(<div key={i} className="grid" style={{ gridTemplateColumns: `repeat(${per}, 1fr)`, gap: g }}>{pics.slice(i, i + per).map((p, j) => <Shot key={j} p={p} ratio="3 / 2" />)}</div>);
  return rows;
}
