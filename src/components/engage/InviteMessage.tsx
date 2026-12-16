"use client";

import { useState, useSyncExternalStore } from "react";
import Icon from "@/components/ui/Icon";
import { INVITE_FOR, INVITE_LANG, inviteMessage, type InviteFor, type InviteLang } from "@/lib/invite";

const none = () => () => {};
/** *bold* as WhatsApp shows it. */
const Bold = ({ t }: { t: string }) => <>{t.split(/(\*[^*\n]+\*|https?:\/\/\S+)/g).map((x, i) => (x.startsWith("*") && x.endsWith("*") && x.length > 2 ? <b key={i} className="font-semibold">{x.slice(1, -1)}</b> : /^https?:/.test(x) ? <span key={i} className="break-all">{x}</span> : x))}</>;

/** The message that goes out with an invite link: for whom, in which language, and free to edit. */
export default function InviteMessage({ code, staff, young }: { code: string; staff: boolean; young?: boolean }) {
  const list = young ? INVITE_FOR.filter((x) => x.id === "school" || x.id === "student") : INVITE_FOR;
  const [who, setWho] = useState<InviteFor>(young ? "school" : "student");
  const [lang, setLang] = useState<InviteLang>("en");
  const [own, setOwn] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [copied, setCopied] = useState(false);
  const canShare = useSyncExternalStore(none, () => typeof navigator.share === "function", () => false);
  const text = own ?? inviteMessage(code, who, lang, staff);
  const pick = (f: () => void) => {
    f();
    setOwn(null);
    setEdit(false);
  };
  const chip = (on: boolean) => `min-h-10 rounded-full border-2 px-4 text-[0.95rem] font-medium transition-colors ${on ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`;
  return (
    <section className="card grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_1.05fr]">
      <div className="grid content-start gap-5">
        <div>
          <h2 className="h-card !text-xl">A message that is ready to send</h2>
          <p className="mt-1 text-ink2">Choose who it is for. The link inside opens the right page for that person, with your invite filled in.</p>
        </div>
        <fieldset className="grid gap-2">
          <legend className="mb-2 font-medium">Who are you inviting?</legend>
          <div className="flex flex-wrap gap-2">
            {list.map((x) => <button key={x.id} type="button" aria-pressed={who === x.id} className={chip(who === x.id)} onClick={() => pick(() => setWho(x.id))}>{x.label}</button>)}
          </div>
        </fieldset>
        <fieldset className="grid gap-2">
          <legend className="mb-2 font-medium">Language</legend>
          <div className="flex flex-wrap gap-2">
            {INVITE_LANG.map((x) => <button key={x.id} type="button" lang={x.id} aria-pressed={lang === x.id} className={chip(lang === x.id)} onClick={() => pick(() => setLang(x.id))}>{x.label}</button>)}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-3">
          <a className="btn btn-primary" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text)}`}>Send on WhatsApp</a>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              } catch {
                setEdit(true);
              }
            }}
          >
            {copied ? "Copied" : "Copy message"}
          </button>
          {canShare && <button type="button" className="btn btn-ghost" onClick={() => navigator.share({ text }).catch(() => {})}>Share another way</button>}
        </div>
      </div>
      <div className="grid content-start gap-3">
        <div className="rounded-[22px] bg-[#e9efe9] p-4 sm:p-5">
          {edit ? (
            <textarea aria-label="Your message" className="field min-h-[24rem] !bg-white text-[0.95rem] leading-relaxed" lang={lang} maxLength={1500} value={text} onChange={(e) => setOwn(e.target.value)} />
          ) : (
            <div className="relative rounded-2xl rounded-tr-sm bg-white p-4 shadow-[var(--shadow-card)]">
              <p lang={lang} data-invite-text className="whitespace-pre-line text-[0.95rem] leading-relaxed"><Bold t={text} /></p>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <button type="button" className="inline-flex items-center gap-1.5 font-semibold underline decoration-go decoration-2 underline-offset-4" onClick={() => setEdit(!edit)}><Icon name="build" size={16} />{edit ? "Show how it looks" : "Change the words"}</button>
          {own !== null && <button type="button" className="font-semibold underline decoration-line decoration-2 underline-offset-4" onClick={() => { setOwn(null); setEdit(false); }}>Back to the ready text</button>}
          {edit && <span className="text-ink2">Keep the link in the message. Words between *stars* appear bold.</span>}
        </div>
      </div>
    </section>
  );
}
