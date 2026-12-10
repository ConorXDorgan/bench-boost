"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Spinner from "@/components/Spinner";

export const OPEN_FEEDBACK_EVENT = "bench:feedback";

const MAX_NOTE = 5000;
const OVERLAY_IDS = ["fb-root", "fb-dlg", "fb-toast"];
const BLOCKED_EVENTS = [
  "pointerdown",
  "mousedown",
  "pointerup",
  "mouseup",
  "dblclick",
  "contextmenu",
  "dragstart",
  "auxclick",
] as const;

type Mode = "off" | "choose" | "pick" | "note";

interface Target {
  selector: string;
  tag: string;
  text: string;
  label: string;
  rect: { x: number; y: number; w: number; h: number };
}

interface Shot {
  pending: boolean;
  url: string | null;
  error: string | null;
}

/* ---------------- DOM helpers ---------------- */

function insideOverlay(node: EventTarget | null) {
  return node instanceof Node && OVERLAY_IDS.some((id) => document.getElementById(id)?.contains(node));
}

/** An icon's path is too small to mean anything: use what the icon sits in. */
function pickTarget(el: Element): Element {
  if (el instanceof SVGElement) el = (el.closest("svg") ?? el).parentElement ?? el;
  return el === document.documentElement ? document.body : el;
}

/**
 * A selector the agent can grep for. Tailwind utility classes change too often to be useful,
 * so only the app's own `acn-*` classes are kept; text and label give a second way in.
 */
function cssPath(el: Element): string {
  const parts: string[] = [];
  for (let n: Element | null = el; n && n !== document.body && parts.length < 7; n = n.parentElement) {
    if (n.id) {
      parts.unshift("#" + CSS.escape(n.id));
      break;
    }
    let sel = n.tagName.toLowerCase();
    const cls = [...n.classList].filter((c) => c.startsWith("acn-")).slice(0, 2);
    if (cls.length) sel += "." + cls.map((c) => CSS.escape(c)).join(".");
    const parent: Element | null = n.parentElement;
    const same = parent ? [...parent.children].filter((c) => c.tagName === n!.tagName) : [];
    if (same.length > 1) sel += `:nth-of-type(${same.indexOf(n) + 1})`;
    parts.unshift(sel);
  }
  return parts.join(" > ") || el.tagName.toLowerCase();
}

function describe(el: Element): Target {
  const b = el.getBoundingClientRect();
  const text = el instanceof HTMLElement ? el.innerText || (el as HTMLInputElement).value || "" : el.textContent || "";
  return {
    selector: cssPath(el),
    tag: el.tagName.toLowerCase(),
    text: text.replace(/\s+/g, " ").trim().slice(0, 300),
    label: (el.getAttribute("aria-label") || el.getAttribute("title") || "").slice(0, 200),
    rect: { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height },
  };
}

function captureContext() {
  const dialog = document.querySelector("dialog[open]");
  return {
    view: location.pathname,
    bu: new URLSearchParams(location.search).get("bu") ?? "",
    resource: dialog?.querySelector("#resource-detail-heading")?.textContent?.trim() ?? "",
    url: location.pathname + location.search + location.hash,
    user_agent: navigator.userAgent,
    viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
  };
}

let h2cPromise: Promise<typeof import("html2canvas-pro").default> | null = null;
function loadH2C() {
  h2cPromise ??= import("html2canvas-pro").then(
    (m) => m.default,
    (err) => {
      h2cPromise = null;
      throw err;
    },
  );
  return h2cPromise;
}

async function takeShot(els: Element[]): Promise<string> {
  const h2c = await loadH2C();
  const doc = document.documentElement;
  const sx = scrollX;
  const sy = scrollY;
  const rects = els.map((el) => {
    const b = el.getBoundingClientRect();
    return { x: b.left + sx, y: b.top + sy, w: b.width, h: b.height };
  });
  let r = { x: sx, y: sy, w: innerWidth, h: innerHeight };
  if (rects.length) {
    const pad = 32;
    const x1 = Math.max(0, Math.min(...rects.map((q) => q.x)) - pad);
    const y1 = Math.max(0, Math.min(...rects.map((q) => q.y)) - pad);
    const x2 = Math.min(doc.scrollWidth, Math.max(...rects.map((q) => q.x + q.w)) + pad);
    const y2 = Math.min(doc.scrollHeight, Math.max(...rects.map((q) => q.y + q.h)) + pad);
    r = { x: x1, y: y1, w: Math.max(48, x2 - x1), h: Math.min(2400, Math.max(48, y2 - y1)) };
  }
  const scale = Math.min(devicePixelRatio || 1, 1.5);
  const bg = getComputedStyle(document.body).backgroundColor;
  const canvas = await h2c(document.body, {
    x: r.x,
    y: r.y,
    width: r.w,
    height: r.h,
    scale,
    logging: false,
    backgroundColor: bg && bg !== "rgba(0, 0, 0, 0)" ? bg : "#ffffff",
    ignoreElements: (el) => OVERLAY_IDS.includes(el.id),
    // The clone restarts CSS enter animations (route fade-in), which would capture them at opacity 0.
    onclone: (doc) => {
      const style = doc.createElement("style");
      style.textContent = "*,*::before,*::after{animation:none!important;transition:none!important}";
      doc.head.appendChild(style);
    },
  });
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.strokeStyle = "#ff5c8a";
  ctx.lineWidth = 3 * scale;
  for (const q of rects) {
    ctx.strokeRect((q.x - r.x - 3) * scale, (q.y - r.y - 3) * scale, (q.w + 6) * scale, (q.h + 6) * scale);
  }
  let out = canvas;
  if (canvas.width > 2000) {
    out = document.createElement("canvas");
    out.width = 2000;
    out.height = Math.round((canvas.height * 2000) / canvas.width);
    out.getContext("2d")!.drawImage(canvas, 0, 0, out.width, out.height);
  }
  for (const q of [0.85, 0.7, 0.5]) {
    const url = out.toDataURL("image/jpeg", q);
    if (url.length < 2.6e6) return url;
  }
  throw new Error("the screenshot was too big");
}

/* ---------------- component ---------------- */

export default function FeedbackCapture() {
  const [mode, setMode] = useState<Mode>("off");
  const [container, setContainer] = useState<Element | null>(null);
  const [boxes, setBoxes] = useState<DOMRect[]>([]);
  const [hover, setHover] = useState<DOMRect | null>(null);
  const [scope, setScope] = useState<"page" | "elements">("page");
  const [targets, setTargets] = useState<Target[]>([]);
  const [context, setContext] = useState<ReturnType<typeof captureContext> | null>(null);
  const [shot, setShot] = useState<Shot>({ pending: false, url: null, error: null });
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const modeRef = useRef<Mode>("off");
  const selected = useRef<Element[]>([]);
  const shooting = useRef<Promise<string | null> | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const submitRef = useRef<() => void>(() => {});

  const go = useCallback((next: Mode) => {
    modeRef.current = next;
    setMode(next);
    document.body.classList.toggle("fb-picking", next === "pick");
  }, []);

  const redraw = useCallback(() => {
    setBoxes(selected.current.map((el) => el.getBoundingClientRect()));
  }, []);

  const open = useCallback(() => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    selected.current = [];
    setBoxes([]);
    setHover(null);
    setNote("");
    setSaveError(null);
    setContainer(document.querySelector("dialog[open]") ?? document.body);
    go("choose");
  }, [go]);

  const close = useCallback(() => {
    selected.current = [];
    setBoxes([]);
    setHover(null);
    go("off");
    returnFocus.current?.focus();
  }, [go]);

  const toggle = useCallback(
    (el: Element) => {
      const sel = selected.current;
      const i = sel.indexOf(el);
      if (i >= 0) sel.splice(i, 1);
      else {
        selected.current = sel.filter((x) => !el.contains(x) && !x.contains(el));
        selected.current.push(el);
      }
      redraw();
    },
    [redraw],
  );

  const wider = () => {
    const last = selected.current.at(-1);
    const up = last?.parentElement;
    if (!up || up === document.body || up === document.documentElement) return;
    selected.current.pop();
    toggle(up);
  };

  const toNote = (els: Element[]) => {
    setScope(els.length ? "elements" : "page");
    setTargets(els.map(describe));
    setContext(captureContext());
    setShot({ pending: true, url: null, error: null });
    shooting.current = takeShot(els).then(
      (url) => {
        setShot({ pending: false, url, error: null });
        return url;
      },
      (err) => {
        setShot({ pending: false, url: null, error: err instanceof Error ? err.message : "failed" });
        return null;
      },
    );
    setHover(null);
    go("note");
  };

  async function save(e?: FormEvent) {
    e?.preventDefault();
    if (saving || !note.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      const screenshot = (await shooting.current) ?? null;
      const res = await fetch("/api/backlog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note, scope, targets, context, screenshot }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't save the feedback.");
      close();
      setToast(`Saved to the backlog as ${data.item.id}.`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Couldn't save the feedback.");
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    submitRef.current = () => void save();
  });

  useEffect(() => {
    if (mode === "note") noteRef.current?.focus();
  }, [mode]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onOpen = () => (modeRef.current === "off" ? open() : undefined);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12" && e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        if (modeRef.current === "off") open();
        else close();
        return;
      }
      if (modeRef.current === "off") return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
        return;
      }
      if (modeRef.current === "note" && e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        submitRef.current();
        return;
      }
      if (!insideOverlay(e.target)) e.stopPropagation();
    };

    const block = (e: Event) => {
      if (modeRef.current === "pick" && !insideOverlay(e.target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const onClick = (e: MouseEvent) => {
      if (modeRef.current !== "pick" || insideOverlay(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.target instanceof Element) toggle(pickTarget(e.target));
    };

    const onMove = (e: PointerEvent) => {
      if (modeRef.current !== "pick" || e.pointerType === "touch") return;
      setHover(
        e.target instanceof Element && !insideOverlay(e.target)
          ? pickTarget(e.target).getBoundingClientRect()
          : null,
      );
    };

    const onScroll = () => {
      if (modeRef.current === "pick") redraw();
    };

    document.addEventListener("keydown", onKey, true);
    for (const t of BLOCKED_EVENTS) document.addEventListener(t, block, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    window.addEventListener(OPEN_FEEDBACK_EVENT, onOpen);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      for (const t of BLOCKED_EVENTS) document.removeEventListener(t, block, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener(OPEN_FEEDBACK_EVENT, onOpen);
      document.body.classList.remove("fb-picking");
    };
  }, [open, close, toggle, redraw]);

  const count = boxes.length;
  const btn =
    "inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40";

  const layer =
    mode === "off" ? null : (
      <div id="fb-root">
        {mode === "pick" && hover && (
          <div
            className="pointer-events-none fixed z-[85] rounded-md border-2 border-dashed border-sky-500 bg-sky-400/10"
            style={{ left: hover.left - 2, top: hover.top - 2, width: hover.width + 4, height: hover.height + 4 }}
          />
        )}
        {mode === "pick" &&
          boxes.map((b, i) => (
            <div
              key={i}
              className="pointer-events-none fixed z-[85] rounded-md border-[3px] border-[#ff5c8a] bg-[#ff5c8a]/10"
              style={{ left: b.left - 3, top: b.top - 3, width: b.width + 6, height: b.height + 6 }}
            />
          ))}

        {(mode === "choose" || mode === "pick") && (
          <div
            role="toolbar"
            aria-label="Feedback"
            className="fb-bar fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-[90] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-xl bg-[color:var(--acn-ink)] p-1.5 text-white shadow-[0_16px_48px_-8px_rgba(0,0,0,0.5)] ring-1 ring-white/10"
          >
            <span className="inline-flex items-center gap-1.5 pl-2 pr-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">
              <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--acn-purple)]" aria-hidden="true" />
              Feedback
            </span>
            {mode === "choose" ? (
              <>
                <button type="button" className={`${btn} bg-[color:var(--acn-purple)] hover:bg-[color:var(--acn-purple-700)]`} onClick={() => toNote([])}>
                  Whole page
                </button>
                <button type="button" className={`${btn} bg-white/10 hover:bg-white/20`} onClick={() => go("pick")}>
                  Pick elements
                </button>
              </>
            ) : (
              <>
                <span aria-live="polite" className="px-1.5 text-xs text-white/80">
                  {count === 0
                    ? "Click the parts you mean. Click again to unselect."
                    : `${count} part${count === 1 ? "" : "s"} selected. Pick more, or press Next.`}
                </span>
                <button type="button" className={`${btn} bg-white/10 hover:bg-white/20`} onClick={wider} disabled={count === 0}>
                  Wider
                </button>
                <button
                  type="button"
                  className={`${btn} bg-[color:var(--acn-purple)] hover:bg-[color:var(--acn-purple-700)]`}
                  onClick={() => toNote([...selected.current])}
                  disabled={count === 0}
                >
                  Next
                </button>
              </>
            )}
            <button type="button" className={`${btn} text-white/70 hover:text-white`} onClick={close}>
              Cancel
            </button>
          </div>
        )}

        {mode === "note" && (
          <div
            id="fb-dlg"
            className="fixed inset-0 z-[95] flex items-end justify-center overflow-y-auto bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          >
            <form
              onSubmit={save}
              role="dialog"
              aria-modal="true"
              aria-labelledby="fb-title"
              className="w-full rounded-t-2xl bg-white p-5 text-[color:var(--acn-ink)] shadow-[var(--acn-shadow-lg)] sm:w-[min(560px,100%)] sm:rounded-2xl sm:p-6"
            >
              <h2 id="fb-title" className="text-lg font-semibold tracking-tight">
                Add to the backlog
              </h2>
              <div className="mt-4 flex min-h-24 items-center justify-center overflow-hidden rounded-xl border border-[color:var(--acn-line)] bg-[color:var(--acn-bg-2)]">
                {shot.pending ? (
                  <span className="inline-flex items-center gap-2 text-xs text-[color:var(--acn-muted)]">
                    <Spinner label="Taking a screenshot" />
                    Taking a screenshot
                  </span>
                ) : shot.url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a data URL preview
                  <img src={shot.url} alt="Screenshot preview" className="max-h-64 w-full object-contain" />
                ) : (
                  <span className="px-3 text-xs text-[color:var(--acn-danger-ink)]">
                    The screenshot failed ({shot.error}). The note will be saved without one.
                  </span>
                )}
              </div>
              <p className="mt-2 truncate font-mono text-[11px] text-[color:var(--acn-muted)]">
                {scope === "page"
                  ? `Whole page · ${[context?.view, context?.bu, context?.resource].filter(Boolean).join(" · ")}`
                  : targets.map((t) => t.selector).join(", ")}
              </p>
              <label htmlFor="fb-note" className="acn-label mt-4">
                What should change?
              </label>
              <textarea
                id="fb-note"
                ref={noteRef}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={MAX_NOTE}
                rows={4}
                className="acn-input resize-y"
              />
              {saveError && (
                <p role="alert" className="mt-2 text-xs text-[color:var(--acn-danger-ink)]">
                  {saveError}
                </p>
              )}
              <div className="mt-5 flex items-center justify-between gap-3">
                <span className="hidden text-xs text-[color:var(--acn-faint)] sm:inline"><kbd className="acn-kbd">Ctrl+Enter</kbd> to save</span>
                <div className="ml-auto flex gap-2">
                  <button
                    type="button"
                    onClick={close}
                    className="acn-btn acn-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !note.trim()}
                    className="acn-btn acn-btn-primary"
                  >
                    {saving && <Spinner label="Saving" />}
                    {saving ? "Saving…" : "Save to backlog"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    );

  return (
    <>
      {layer && container && createPortal(layer, container)}
      {toast && (
        <div
          id="fb-toast"
          role="status"
          className="fixed bottom-4 right-4 z-[96] flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl bg-[color:var(--acn-ink)] px-4 py-3 text-sm text-white shadow-[0_16px_48px_-8px_rgba(0,0,0,0.5)]"
        >
          {toast}
          <Link href="/admin#backlog" className="font-semibold text-[color:var(--acn-purple-100)] hover:underline">
            View
          </Link>
        </div>
      )}
    </>
  );
}
