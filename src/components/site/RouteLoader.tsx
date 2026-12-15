"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Loader from "./Loader";

/**
 * When a link takes more than a moment to open (a slow phone connection), shows the animated logo over the page until
 * the new page is there. Quick page changes never show it, and it never blocks a tap.
 */
export default function RouteLoader() {
  const here = `${usePathname()}?${useSearchParams()}`;
  const [from, setFrom] = useState<string | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const clear = () => {
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const to = new URL(a.href, window.location.href);
      if (to.origin !== window.location.origin || /\.\w{2,5}$/.test(to.pathname)) return;
      if (to.pathname === window.location.pathname && to.search === window.location.search) return;
      clear();
      const at = here;
      timers.current = [window.setTimeout(() => setFrom(at), 400), window.setTimeout(() => setFrom(null), 10_000)];
    };
    const reset = () => {
      clear();
      setFrom(null);
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("pageshow", reset);
    window.addEventListener("popstate", reset);
    return () => {
      clear();
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("pageshow", reset);
      window.removeEventListener("popstate", reset);
    };
  }, [here]);

  // Only while we are still on the page the tap came from.
  if (from !== here) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[70] grid place-content-center bg-white print:hidden">
      <Loader label="Opening the page" className="!min-h-0" />
    </div>
  );
}
