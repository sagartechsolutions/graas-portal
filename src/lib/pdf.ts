/*
 * A4 PDF made on the member's own device (19 Dec 2026, Sagar: on phones "print / save as PDF" gave Letter size in
 * portrait; certificates must be A4 landscape and the pledge A4 portrait by default).
 *
 * Phones ignore the page size a web page asks for: the phone's print window chooses the paper (often Letter, portrait).
 * So the document is drawn here instead: a copy of the print area is laid out off screen exactly as it prints
 * (`.pdf-host` rules in globals.css), turned into a picture at about 290 dpi and placed on an A4 page of the right way
 * round. Nothing leaves the device.
 */
import { toCanvas } from "html-to-image";

const MM = 72 / 25.4; // PDF points per millimetre
const PX = 25.4 / 96; // millimetres per CSS pixel
const SCALE = 3; // picture pixels per CSS pixel: about 290 dpi on paper

export type Paper = { w: number; h: number; full: boolean; name: string };

/** What the print area is, so it goes on the right sheet. */
export function paperOf(area: Element): Paper {
  const c = area.classList;
  if (c.contains("print-cert")) return { w: 297, h: 210, full: true, name: "A4 landscape" };
  if (c.contains("print-cert-p") || c.contains("print-letter")) return { w: 210, h: 297, full: true, name: "A4 portrait" };
  return { w: 210, h: 297, full: false, name: "A4 portrait" }; // ID card at bank-card size, receipts
}

/** Only the fonts a certificate uses, latin letters only: a phone should not download every alphabet for one file. */
let fontCss: Promise<string> | null = null;
function fonts(): Promise<string> {
  fontCss ??= (async () => {
    const wanted = /IBM Plex (Sans Variable|Serif|Mono)/;
    const rules: { css: string; base: string }[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let list: CSSRuleList;
      try {
        list = sheet.cssRules;
      } catch {
        continue; // a sheet from another site cannot be read
      }
      for (const r of Array.from(list)) {
        if (!(r instanceof CSSFontFaceRule)) continue;
        const family = r.style.getPropertyValue("font-family");
        const range = r.style.getPropertyValue("unicode-range");
        if (!wanted.test(family)) continue;
        if (range && !covers(range, 0x41) && !covers(range, 0x101)) continue; // latin and latin-extended only
        rules.push({ css: r.cssText, base: sheet.href ?? location.href });
      }
    }
    const done = await Promise.all(
      rules.map(async ({ css, base }) => {
        const m = css.match(/url\(["']?([^"')]+)["']?\)/);
        if (!m) return "";
        try {
          const res = await fetch(new URL(m[1], base).href);
          if (!res.ok) return "";
          const data = await blobToDataUrl(await res.blob());
          return css.replace(m[0], `url("${data}")`);
        } catch {
          return "";
        }
      }),
    );
    return done.filter(Boolean).join("\n");
  })();
  return fontCss;
}

/** Whether a unicode-range ("U+0-FF, U+131, U+4??") includes a letter. Browsers write it in different ways. */
function covers(range: string, cp: number) {
  return range.split(",").some((part) => {
    const m = part.trim().match(/^U\+([0-9a-f?]+)(?:-([0-9a-f]+))?$/i);
    if (!m) return false;
    const lo = parseInt(m[1].replace(/\?/g, "0"), 16);
    const hi = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replace(/\?/g, "f"), 16);
    return cp >= lo && cp <= hi;
  });
}

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => bad(r.error);
    r.readAsDataURL(b);
  });
}

async function settle(root: HTMLElement) {
  await document.fonts?.ready;
  await Promise.all(
    Array.from(root.querySelectorAll("img")).map((img) =>
      img.complete && img.naturalWidth ? img.decode?.().catch(() => {}) : new Promise<void>((ok) => {
        img.addEventListener("load", () => ok(), { once: true });
        img.addEventListener("error", () => ok(), { once: true });
        setTimeout(ok, 8000);
      }),
    ),
  );
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
}

/** Draws the print area as it prints and returns an A4 PDF file. */
export async function makePdf(area: HTMLElement, title: string): Promise<{ blob: Blob; paper: Paper }> {
  const paper = paperOf(area);
  const host = document.createElement("div");
  host.className = "pdf-host";
  host.setAttribute("aria-hidden", "true");
  host.style.width = paper.full ? `${paper.w}mm` : "186mm";
  const copy = area.cloneNode(true) as HTMLElement;
  host.appendChild(copy);
  document.body.appendChild(host);
  try {
    await settle(host);
    // A full sheet is drawn from the sheet itself, so the picture is exactly the paper.
    const node = (paper.full ? (copy.querySelector(".cert-sheet") ?? copy.querySelector("article")) : null) as HTMLElement | null;
    const target = node ?? copy;
    const fontEmbedCSS = await fonts();
    const opts = { pixelRatio: SCALE, backgroundColor: "#ffffff", fontEmbedCSS, includeQueryParams: true, cacheBust: false };
    // Safari sometimes leaves pictures out of the first drawing; the second one has them.
    if (/Apple/.test(navigator.vendor)) await toCanvas(target, opts).catch(() => null);
    const canvas = await toCanvas(target, opts);
    const jpeg = await new Promise<Blob>((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error("no picture"))), "image/jpeg", 0.92));
    const bytes = new Uint8Array(await jpeg.arrayBuffer());
    // Where the picture goes on the sheet, in millimetres.
    let w = paper.w, h = paper.h, x = 0, y = 0;
    if (!paper.full) {
      const box = target.getBoundingClientRect();
      w = box.width * PX;
      h = box.height * PX;
      const k = Math.min(1, 186 / w, 273 / h); // never larger than true size, never off the sheet
      w *= k;
      h *= k;
      x = 12;
      y = 12;
    }
    return { blob: pdfWithPicture(bytes, canvas.width, canvas.height, paper, { x, y, w, h }, title), paper };
  } finally {
    host.remove();
  }
}

/** A one-page PDF holding one JPEG picture. Small enough to write by hand, so no PDF library is needed. */
function pdfWithPicture(jpeg: Uint8Array, pw: number, ph: number, paper: Paper, at: { x: number; y: number; w: number; h: number }, title: string): Blob {
  const W = +(paper.w * MM).toFixed(2), H = +(paper.h * MM).toFixed(2);
  const iw = +(at.w * MM).toFixed(2), ih = +(at.h * MM).toFixed(2);
  const ix = +(at.x * MM).toFixed(2), iy = +(H - (at.y + at.h) * MM).toFixed(2);
  const draw = `q ${iw} 0 0 ${ih} ${ix} ${iy} cm /Im0 Do Q`;
  const text = (s: string) => `(${s.replace(/[^\x20-\x7e]/g, "").replace(/([()\\])/g, "\\$1")})`;
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const add = (p: string | Uint8Array) => {
    const b = typeof p === "string" ? enc.encode(p) : p;
    parts.push(b);
    size += b.length;
  };
  const obj = (n: number, body: string) => {
    offsets[n] = size;
    add(`${n} 0 obj\n${body}\nendobj\n`);
  };
  add("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`);
  obj(4, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  offsets[5] = size;
  add(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pw} /Height ${ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  add(jpeg);
  add("\nendstream\nendobj\n");
  obj(6, `<< /Title ${text(title)} /Producer (GRAAS, graas.org.in) /Creator (GRAAS portal) >>`);
  const xref = size;
  add(`xref\n0 7\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  add(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

/** A file name a phone and a computer both accept. */
export function fileName(s: string) {
  const clean = s.replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 90);
  return `${clean || "GRAAS document"}.pdf`;
}
