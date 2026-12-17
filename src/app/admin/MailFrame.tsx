"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useRef, useState } from "react";
import { renderEmail, type Template } from "../../../supabase/functions/_shared/messaging";

/** An email exactly as it is sent, drawn by the same code as the sender. */
export default function MailFrame({ template, vars }: { template: Template; vars: Record<string, unknown> }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [h, setH] = useState(640);
  const mail = renderEmail({ email: {}, whatsapp: {}, templates: [] } as any, template, vars);
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-white">
      <p className="border-b border-line bg-mist px-4 py-2.5 text-sm">
        <span className="text-ink2">Subject: </span>
        <strong>{mail.subject}</strong>
      </p>
      <iframe
        ref={frame}
        title="Email preview"
        sandbox="allow-same-origin"
        srcDoc={mail.html}
        className="block w-full"
        style={{ height: h }}
        onLoad={() => setH(Math.max(320, (frame.current?.contentDocument?.documentElement.scrollHeight ?? 640) + 4))}
      />
    </div>
  );
}
