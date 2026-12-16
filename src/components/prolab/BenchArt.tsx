import type { ProPartId } from "@/lib/prolab";

/** A small still picture of each bench, drawn in its colour. */
export function BenchArt({ id, color }: { id: ProPartId; color: string }) {
  const s = { fill: "none", stroke: color, strokeWidth: 5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 200 110" className="h-24 w-full" aria-hidden="true">
      {id === "arm" && <g><path d="M20 98H180" stroke="#b7babf" strokeWidth="4" strokeLinecap="round" /><path d="M60 98L88 44" stroke="#000e21" strokeWidth="12" strokeLinecap="round" /><path d="M88 44L142 52" stroke={color} strokeWidth="10" strokeLinecap="round" /><circle cx="60" cy="98" r="8" fill="#fff" stroke="#000e21" strokeWidth="4" /><circle cx="88" cy="44" r="6" fill="#fff" stroke="#000e21" strokeWidth="4" /><rect x="150" y="46" width="15" height="15" rx="3" fill="#ffc53d" stroke="#000e21" strokeWidth="2.5" /></g>}
      {id === "control" && <g><path d="M22 14V94H184" stroke="#b7babf" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" /><path d="M26 44H184" stroke="#02ae3e" strokeWidth="2.5" strokeDasharray="7 6" /><path d="M24 92C40 90 46 18 64 22C82 26 84 58 102 52C118 46 122 42 140 44H182" {...s} /></g>}
      {id === "plc" && <g><path d="M18 14V96M182 14V96" stroke="#000e21" strokeWidth="5" strokeLinecap="round" /><path d="M18 36H56M72 36H100M116 36H142M18 36M34 36V78H56M72 78H88V36M56 24V48M72 24V48M56 66V90M72 66V90M100 24V48M116 24V48M96 50L120 22M170 36H182" {...s} /><circle cx="156" cy="36" r="14" {...s} fill="#fff" /></g>}
      {id === "vision" && <g><rect x="16" y="14" width="168" height="82" rx="10" fill="#000e21" /><g fill="#fff"><circle cx="54" cy="55" r="16" /><rect x="86" y="46" width="36" height="16" rx="3" /><rect x="140" y="40" width="24" height="30" rx="3" /></g><circle cx="54" cy="55" r="6" fill="#000e21" /><g fill="none" stroke="#02ae3e" strokeWidth="3"><rect x="33" y="34" width="42" height="42" rx="4" /><rect x="81" y="40" width="46" height="28" rx="4" /><rect x="134" y="34" width="36" height="42" rx="4" /></g></g>}
      {id === "cell" && <g><rect x="18" y="14" width="84" height="82" rx="8" fill="#fff" stroke="#000e21" strokeWidth="4" /><circle cx="70" cy="55" r="13" fill="#000e21" /><path d="M70 55L44 36" stroke="#000e21" strokeWidth="8" strokeLinecap="round" /><rect x="28" y="24" width="20" height="14" rx="3" fill={color} /><path d="M146 16V94" stroke="#02ae3e" strokeWidth="4" strokeDasharray="2 8" strokeLinecap="round" /><path d="M106 55H140" stroke="#000e21" strokeWidth="2.5" /><ellipse cx="168" cy="55" rx="8" ry="15" fill="#4a515c" /><circle cx="168" cy="55" r="7" fill="#ffc53d" stroke="#000e21" strokeWidth="2.5" /></g>}
    </svg>
  );
}
