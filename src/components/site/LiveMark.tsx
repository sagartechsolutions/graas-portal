import { MARK_BARS, MARK_BASE, MARK_DOT } from "./Logo";

const BOX = "70 22 402 366";

/**
 * The official logo, moving. Each bar and the dot is its own layer, so the phone's graphics chip moves them and they
 * stay smooth while the page is still starting up. "wave" repeats (loading); "rise" plays once (opening screen).
 */
export default function LiveMark({ motion = "wave", className = "" }: { motion?: "wave" | "rise"; className?: string }) {
  return (
    <span className={`lm lm-${motion} ${className}`} aria-hidden="true">
      {MARK_BARS.map((b) => (
        <svg key={b.d} viewBox={BOX} className="lm-bar">
          <path {...b} />
        </svg>
      ))}
      <svg viewBox={BOX} className="lm-ring">
        <circle cx={MARK_DOT.cx} cy={MARK_DOT.cy} r={MARK_DOT.r} fill="none" stroke={MARK_DOT.fill} strokeWidth="7" />
      </svg>
      <svg viewBox={BOX} className="lm-dot">
        <circle {...MARK_DOT} />
      </svg>
      <svg viewBox={BOX} className="lm-base">
        <rect {...MARK_BASE} />
      </svg>
    </span>
  );
}
