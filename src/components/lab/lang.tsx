"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Loader from "@/components/site/Loader";
import { LANGS, LANG_IDS, type LangId } from "@/lib/lab-lang/card";
import type { LabPack } from "@/lib/lab-lang/en";

/* The language of the Robo Lab (16 Dec 2026, Sagar: "Marathi and Hindi, and more regional languages later"). Each student's
   choice is kept on their device under their own account, so classmates on one school computer do not change it for each
   other. A language's words load only when it is chosen. */

const key = (uid: string) => `graas-lab-lang:${uid}`;
const chosen = new Map<string, LangId>(); // also when the device does not allow storage
const listeners = new Set<() => void>();
const known = (x: string | null | undefined): x is LangId => !!x && (LANG_IDS as string[]).includes(x);

function read(uid: string): LangId {
  const now = chosen.get(uid);
  if (now) return now;
  let kept: string | null = null;
  try {
    kept = localStorage.getItem(key(uid));
  } catch {
    /* no storage here */
  }
  if (known(kept)) return kept;
  // Not chosen yet: the first language of the phone that the lab speaks.
  const phone = (navigator.languages?.length ? [...navigator.languages] : [navigator.language]).map((x) => x.slice(0, 2).toLowerCase());
  return phone.find(known) ?? "en";
}

function choose(uid: string, id: LangId) {
  chosen.set(uid, id);
  try {
    localStorage.setItem(key(uid), id);
  } catch {
    /* kept for this visit only */
  }
  listeners.forEach((f) => f());
}
const listen = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
export function useLabLang(uid: string): [LangId, (id: LangId) => void] {
  return [useSyncExternalStore(listen, () => read(uid), () => "en" as LangId), (id) => choose(uid, id)];
}

/** Devanagari letters need more room above and below than Latin ones (see lab.css). */
export const langBox = (id: LangId) => ({ lang: id, className: LANGS[id].deva ? "lab-deva" : "" });

type Ctx = { t: LabPack; lang: LangId; setLang: (id: LangId) => void };
const LangContext = createContext<Ctx | null>(null);
/** The words of the lab in the student's language. */
export const useT = () => useContext(LangContext)!;

export function LangProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const [want] = useLabLang(uid);
  const [got, setGot] = useState<{ lang: LangId; t: LabPack } | null>(null);
  const [failed, setFailed] = useState(false);
  const shown = useRef<LangId | null>(null);
  useEffect(() => {
    let live = true;
    LANGS[want]
      .load()
      .then((m) => {
        if (!live) return;
        shown.current = want;
        setGot({ lang: want, t: m.default });
      })
      .catch(() => {
        if (!live) return;
        setFailed(true);
        if (shown.current) choose(uid, shown.current); // no internet: stay with the language on the screen
      });
    return () => {
      live = false;
    };
  }, [want, uid]);
  if (!got)
    return failed ? (
      <p role="alert" className="card p-6 font-medium sm:p-8" lang={want}>
        {LANGS[want].down}
      </p>
    ) : (
      <Loader size="card" label={LANGS[want].opening} />
    );
  // The language on the screen stays until the new one has arrived, so nothing jumps or goes empty in the middle of a game.
  const setLang = (id: LangId) => {
    setFailed(false);
    choose(uid, id);
  };
  return (
    <LangContext.Provider value={{ ...got, setLang }}>
      <div {...langBox(got.lang)}>
        {failed && (
          <p role="alert" className="mb-4 rounded-2xl bg-[#fff4e5] px-4 py-3 font-medium text-[#7a4300]">
            {got.t.ui.langFailed}
          </p>
        )}
        {children}
      </div>
    </LangContext.Provider>
  );
}

/** One button for each language, each written in its own script, so a child can find it without reading English. */
export function LangChips({ lang, setLang, label, className = "" }: { lang: LangId; setLang: (id: LangId) => void; label: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={`flex flex-wrap gap-1.5 ${className}`}>
      {LANG_IDS.map((id) => (
        <button key={id} type="button" lang={id} data-lang={id} aria-pressed={lang === id} onClick={() => setLang(id)} className={`min-h-11 rounded-full border-2 px-4 font-semibold leading-normal ${lang === id ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`}>
          {LANGS[id].name}
        </button>
      ))}
    </div>
  );
}

/** The same choice in one small button, for the head of a series. The list is the phone's own. */
export function LangSelect() {
  const { t, lang, setLang } = useT();
  return (
    <label className="relative inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-line bg-white px-3 text-sm font-semibold focus-within:ring-2 focus-within:ring-ink">
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
        <path d="M12 3a9 9 0 1 0 .01 0M3.5 9.5h17M3.5 14.5h17M12 3c-5 5-5 13 0 18 5-5 5-13 0-18" />
      </svg>
      <span className="hidden sm:inline">{LANGS[lang].name}</span>
      <select aria-label={t.ui.chooseLang} value={lang} onChange={(e) => setLang(e.target.value as LangId)} className="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-full opacity-0">
        {LANG_IDS.map((id) => (
          <option key={id} value={id}>
            {LANGS[id].name}
          </option>
        ))}
      </select>
    </label>
  );
}
