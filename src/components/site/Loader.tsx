import { LogoShapes } from "./Logo";

/**
 * The GRAAS loading screen: the official logo, sharp at any size, with its bars rising one after another and the green
 * dot landing on top. A pale copy of the full logo stays behind the moving one, so the logo is clear at every moment.
 * It is plain HTML and CSS, so it shows and moves before any script has loaded on a slow phone.
 * "page" fills the screen area, "card" sits in a panel, "line" is a small one beside a word.
 */
export default function Loader({ label = "Loading", size = "page", className = "" }: { label?: string; size?: "page" | "card" | "line"; className?: string }) {
  const mark = (
    <svg viewBox="70 22 402 366" className="gl-mark" aria-hidden="true">
      <g opacity="0.16">
        <LogoShapes />
      </g>
      <circle className="gl-ring" cx="397" cy="64" r="18.5" fill="none" stroke="#02ae3e" strokeWidth="7" />
      <g className="gl-live">
        <LogoShapes />
      </g>
    </svg>
  );
  if (size === "line")
    return (
      <span role="status" className={`inline-flex items-center gap-2.5 text-ink2 ${className}`}>
        <span className="block w-7 shrink-0">{mark}</span>
        {label}
      </span>
    );
  const page = size === "page";
  return (
    <div role="status" className={`${page ? "grid min-h-[calc(100svh-4.25rem)] place-content-center px-5 py-12 lg:min-h-[72svh]" : "card grid place-content-center px-5 py-12"} justify-items-center text-center ${className}`}>
      <span className={`block ${page ? "w-[clamp(7.5rem,34vw,10.5rem)]" : "w-[clamp(5.5rem,22vw,7rem)]"}`}>{mark}</span>
      {page && (
        <span className="mt-5 grid justify-items-center leading-none" aria-hidden="true">
          <span className="text-[1.9rem] font-bold tracking-[0.04em] text-ink">GRAAS</span>
          <span className="mt-1.5 text-[0.8rem] font-medium tracking-wide text-slate7">Global Robotics And Automation Society</span>
        </span>
      )}
      <span className={`gl-track ${page ? "mt-6" : "mt-5"}`} aria-hidden="true" />
      <span className="mt-3 text-[0.95rem] text-ink2">{label}</span>
    </div>
  );
}
