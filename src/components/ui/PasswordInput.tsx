"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";

/**
 * A password box with an eye button, so people can see what they are typing. It starts hidden, and hides again when
 * the form is sent, so the browser treats it as a password (offers to save it, never keeps it as ordinary typed text).
 */
export default function PasswordInput({ className = "field", wrap = "", ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { wrap?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const hide = () => setShow(false);
    form.addEventListener("submit", hide);
    return () => form.removeEventListener("submit", hide);
  }, []);
  function toggle() {
    const el = ref.current, at = el && document.activeElement === el ? el.selectionEnd : null;
    setShow((v) => !v);
    // Some browsers jump to the start of the box when it changes; put the cursor back where it was.
    if (at != null) requestAnimationFrame(() => ref.current?.setSelectionRange(at, at));
  }
  return (
    <span className={`relative block w-full ${wrap}`}>
      <input ref={ref} {...rest} type={show ? "text" : "password"} className={`${className} pw-box`} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggle}
        aria-label={show ? "Hide password" : "Show password"}
        title={show ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-ink2 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-go-deep"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="3" />
          {show && <path d="M4 20 20 4" />}
        </svg>
      </button>
    </span>
  );
}
