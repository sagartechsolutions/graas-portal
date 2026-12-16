"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { VH, VW, picture, pieces, spots } from "@/lib/vision-sim";
import { Hint, Now, Reading, Slider, Tasks, useHold, type BenchProps } from "./kit";

export default function VisionBench({ level, color, tasks, onDone }: BenchProps) {
  const pro = level === "professional";
  const [at, setAt] = useState(0);
  const [limit, setLimit] = useState(70);
  const [least, setLeast] = useState(0);
  const [lo, setLo] = useState(19.82);
  const [hi, setHi] = useState(20.18);
  const dust = at >= 1;
  const pic = useMemo(() => picture(level, dust), [level, dust]);
  const found = useMemo(() => spots(pic, limit, dust ? least : 0), [pic, limit, least, dust]);
  const all = useMemo(() => pieces(level), [level]);
  const inside = (s: number) => s >= lo - 1e-6 && s <= hi + 1e-6;
  const scrap = all.filter((p) => p.good && !inside(p.seen)).length, leak = all.filter((p) => !p.good && inside(p.seen)).length, most = pro ? 1 : 2;
  const ok = at < 2 ? found.list.length === 8 : at === 2 ? leak === 0 && scrap <= most : false;
  useHold(ok, at, () => {
    setAt(at + 1);
    onDone(at + 1);
  }, 1200);

  const raw = useRef<HTMLCanvasElement>(null), out = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = raw.current?.getContext("2d");
    if (!c) return;
    const im = c.createImageData(VW, VH);
    pic.forEach((v, i) => {
      im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v;
      im.data[i * 4 + 3] = 255;
    });
    c.putImageData(im, 0, 0);
  }, [pic, at]);
  useEffect(() => {
    const c = out.current?.getContext("2d");
    if (!c) return;
    const im = c.createImageData(VW, VH);
    for (let i = 0; i < pic.length; i++) {
      const on = pic[i] > limit;
      im.data[i * 4] = on ? 255 : 0;
      im.data[i * 4 + 1] = on ? 255 : 14;
      im.data[i * 4 + 2] = on ? 255 : 33;
      im.data[i * 4 + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }, [pic, limit, at]);

  const X = (mm: number) => 40 + ((mm - 19.8) / 0.4) * 640;
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_1fr]">
      <div className="grid min-w-0 content-start gap-4">
        <Now tasks={tasks} at={at} />
        {at < 2 ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <figure className="grid gap-1.5">
                <canvas ref={raw} width={VW} height={VH} className="w-full rounded-xl" role="img" aria-label="Grey picture from the camera: eight metal parts on a belt" />
                <figcaption className="text-sm text-ink2">What the camera sees</figcaption>
              </figure>
              <figure className="grid gap-1.5">
                <div className="relative overflow-hidden rounded-xl">
                  <canvas ref={out} width={VW} height={VH} className="block w-full" role="img" aria-label={`After the threshold: ${found.list.length} spots counted`} />
                  <svg viewBox={`0 0 ${VW} ${VH}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
                    {found.list.length <= 60 && found.list.map((s) => <rect key={`${s.x0}-${s.y0}-${s.n}`} x={s.x0 - 3} y={s.y0 - 3} width={s.x1 - s.x0 + 6} height={s.y1 - s.y0 + 6} rx="3" fill="none" stroke={found.list.length === 8 ? "#02ae3e" : "#ffc53d"} strokeWidth="2" />)}
                  </svg>
                </div>
                <figcaption className="text-sm text-ink2">What the program counts</figcaption>
              </figure>
            </div>
            <Slider label="Threshold" value={limit} set={setLimit} min={40} max={220} color={color} />
            <Slider label="Minimum area" value={least} set={setLeast} min={0} max={600} step={10} color={color} off={at < 1} show={at < 1 ? "from task 2" : `${least} pixels`} />
          </>
        ) : (
          <>
            <svg viewBox="0 0 720 250" className="w-full rounded-2xl bg-mist" role="img" aria-label={`Forty measured shafts. ${leak} bad parts pass, ${scrap} good parts are rejected.`}>
              <rect x={X(lo)} y="26" width={Math.max(0, X(hi) - X(lo))} height="164" fill={color} fillOpacity=".12" />
              {all.map((p, i) => {
                const x = X(Math.max(19.8, Math.min(20.2, p.seen))), y = 46 + (i % 8) * 18;
                return p.good ? <circle key={i} cx={x} cy={y} r="7" fill={inside(p.seen) ? "#02ae3e" : "#fff"} stroke="#02ae3e" strokeWidth="3" /> : <path key={i} d={`M${x - 7} ${y - 7}l14 14m0 -14l-14 14`} stroke="#b4231a" strokeWidth={inside(p.seen) ? 6 : 3.5} strokeLinecap="round" />;
              })}
              {[lo, hi].map((v, i) => <path key={i} d={`M${X(v)} 18V196`} stroke="#000e21" strokeWidth="4" strokeLinecap="round" />)}
              <path d="M40 200H680" stroke="#8e919a" strokeWidth="2" />
              {[19.8, 19.9, 20, 20.1, 20.2].map((v) => (
                <g key={v}><path d={`M${X(v)} 196v10`} stroke="#8e919a" strokeWidth="2" /><text x={X(v)} y="228" fontSize="22" textAnchor="middle" fill="#4a515c">{v.toFixed(2)}</text></g>
              ))}
            </svg>
            <p className="text-sm text-ink2">40 shafts of 20.00 mm, tolerance ±0.10 mm. A green circle is a good part, a red cross is a bad one. The camera measures each with a small scatter, so some good and bad parts read almost the same.</p>
            <Slider label="Lower limit" value={lo} set={(v) => setLo(Math.min(v, hi - 0.005))} min={19.8} max={20} step={0.005} color={color} off={at > 2} show={`${lo.toFixed(3)} mm`} />
            <Slider label="Upper limit" value={hi} set={(v) => setHi(Math.max(v, lo + 0.005))} min={20} max={20.2} step={0.005} color={color} off={at > 2} show={`${hi.toFixed(3)} mm`} />
          </>
        )}
      </div>
      <Tasks tasks={tasks} at={at}>
        {at < 2 ? (
          <div className="grid grid-cols-2 gap-2">
            <Reading label="Spots counted" value={String(found.list.length)} good={found.list.length === 8} />
            <Reading label="Parts on the belt" value="8" />
            {at === 1 && <Reading label="Small spots left out" value={String(found.small)} />}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Reading label="Bad parts that pass" value={String(leak)} good={leak === 0} />
            <Reading label={`Good parts rejected, ${most} allowed`} value={String(scrap)} good={scrap <= most} />
          </div>
        )}
        {at < 3 && <Hint>{at === 0 ? "Too many spots: raise the threshold, because the belt is counted too. Parts that break into pieces: lower it." : at === 1 ? "The eight parts are much larger than the dust. Raise the minimum area until only they are left." : "First move each limit inwards until no red cross is inside. Then move back out in the smallest steps, as far as no cross comes in."}</Hint>}
      </Tasks>
    </div>
  );
}
