"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type RefObject } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUp } from "lucide-react";
import type { BranchNetworkLayout } from "@/components/dashboard/network-topology";
import { NexusMenuButton } from "@/components/dashboard/NexusMenuButton";
import { NetworkIcon } from "@/components/dashboard/icons";
import { PREVIEW_NODES, computePreviewLayout, previewLinkedNames } from "./particles/preview-network";

const noopSubscribe = () => () => {};
const formatToday = () =>
  new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(new Date());

type Prompt = { id: string; label: string; prompt: string; response: string; from: number; to: number };

const PROMPTS: Prompt[] = [
  {
    id: "route",
    label: "Route a Studio take",
    prompt: "Route my latest Studio take into Cinema",
    response: "Sent “Dolomites score, take 3” from Studio to the Cinema timeline with its markers lined up.",
    from: 0,
    to: 1,
  },
  {
    id: "brief",
    label: "Brief my morning",
    prompt: "Brief my morning",
    response: "Two sources you saved in Research mention today’s shoot. They’re pinned next to the 14:00 Studio session.",
    from: 2,
    to: 0,
  },
  {
    id: "grade",
    label: "Match a photo grade",
    prompt: "Match my photos to the reference in Research",
    response: "Optics applied the look from your saved reference to 12 photos. The originals are untouched.",
    from: 2,
    to: 3,
  },
];

const MENU_ITEMS = [
  { slot: 0, name: "Studio", monogram: "St" },
  { slot: 1, name: "Cinema", monogram: "Cn" },
  { slot: 2, name: "Research", monogram: "Rs" },
  { slot: 3, name: "Optics", monogram: "Op" },
];

export interface NetworkPreviewHandle {
  onLayout: (layout: BranchNetworkLayout) => void;
  onActiveNode: (slot: number | null) => void;
  onPulse: (from: number, to: number) => void;
}

export function NetworkPreview({
  stageRef,
  uiRef,
  handle,
  interactive,
  showOrb,
}: {
  stageRef: RefObject<HTMLDivElement | null>;
  uiRef: RefObject<HTMLDivElement | null>;
  handle: NetworkPreviewHandle;
  interactive: boolean;
  /** Mount the menu orb once the hero is left, so its WebGL context is not live on the hero. */
  showOrb: boolean;
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [state, setState] = useState<"idle" | "thinking" | "done">("idle");
  const [conversation, setConversation] = useState<{ prompt: string; response: string } | null>(null);
  const [draft, setDraft] = useState("");
  const today = useSyncExternalStore(noopSubscribe, formatToday, () => "");
  const timers = useRef<number[]>([]);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [stageRef]);

  useEffect(() => {
    const list = timers.current;
    return () => list.forEach((id) => window.clearTimeout(id));
  }, []);

  const layout = useMemo(() => (size ? computePreviewLayout(size.w, size.h) : null), [size]);
  useEffect(() => {
    if (layout) handle.onLayout(layout);
  }, [layout, handle]);
  useEffect(() => handle.onActiveNode(hover), [hover, handle]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  function run(p: Pick<Prompt, "prompt" | "response" | "from" | "to">) {
    timers.current.forEach((id) => window.clearTimeout(id));
    setState("thinking");
    setConversation({ prompt: p.prompt, response: "" });
    handle.onPulse(p.from, p.to);
    timers.current = [
      window.setTimeout(() => {
        setConversation({ prompt: p.prompt, response: p.response });
        setState("done");
      }, 700),
    ];
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    run({
      prompt: text,
      response: "In your workspace, Nexus would route this across the extensions it needs. This preview runs on sample data.",
      from: 0,
      to: 2,
    });
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!layout || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let best = -1;
    let bestD = 18;
    for (const n of layout.nodes) {
      const d = Math.hypot(n.pos.x - x, n.pos.y - y);
      if (d < bestD) {
        bestD = d;
        best = n.index;
      }
    }
    setHover(best >= 0 ? best : null);
  };

  const hoverNode = hover !== null && layout ? layout.nodes[hover] : null;
  const hoverMeta = hover !== null ? PREVIEW_NODES.find((n) => n.slot === hover) : undefined;
  const linked = hover !== null ? previewLinkedNames(hover) : [];

  return (
    <section id="workspace" aria-labelledby="dash-title" className="ls-dash">
      <div ref={stageRef} className="ls-dash-stage" onPointerMove={onPointerMove} onPointerLeave={() => setHover(null)}>
        <div ref={uiRef} className="ls-dash-ui" data-interactive={interactive ? "true" : undefined}>
          <div
            onClick={() => setMenuOpen(false)}
            className={`dash-menu-backdrop ${menuOpen ? "dash-menu-backdrop--open" : ""}`}
            aria-hidden="true"
          />

          <div className="ls-dash-bar">
            <div className="ls-dash-bar-left">
              <div className="ls-orb-slot">
                {showOrb ? (
                  <NexusMenuButton
                    open={menuOpen}
                    controlsId="preview-network-menu"
                    onClick={() => setMenuOpen((o) => !o)}
                    paused={!interactive}
                    particleCount={6000}
                  />
                ) : null}
              </div>
              <h2 id="dash-title" className="ls-dash-label">
                Network <span className="ls-meta">sample data</span>
              </h2>
            </div>
            <Link href="/signup" className="ls-link">
              Open dashboard
              <ArrowRight aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
            </Link>
          </div>

          <nav
            id="preview-network-menu"
            aria-label="Preview extensions"
            aria-hidden={!menuOpen ? true : undefined}
            className={`node-menu node-menu--floating ${menuOpen ? "node-menu--open" : "node-menu--collapsed"}`}
          >
            <button
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => setMenuOpen(false)}
              aria-current="page"
              className="node-menu-item node-menu-item--on text-[#ffd479]"
            >
              <span className="node-menu-icon">
                <NetworkIcon />
              </span>
              <span className="node-menu-label">Network</span>
            </button>
            {MENU_ITEMS.map((item) => (
              <button
                key={item.slot}
                type="button"
                tabIndex={menuOpen ? 0 : -1}
                onClick={() => {
                  setMenuOpen(false);
                  const prompt = PROMPTS.find((q) => q.from === item.slot || q.to === item.slot);
                  if (prompt) run(prompt);
                  else setHover(item.slot);
                }}
                className="node-menu-item text-[#b8b9c2] hover:text-[#EDEAE4]"
              >
                <span className="node-menu-icon">
                  <span className="text-[11px] font-semibold">{item.monogram}</span>
                </span>
                <span className="node-menu-label">{item.name}</span>
              </button>
            ))}
          </nav>

          {layout
            ? PREVIEW_NODES.map((n) => {
                const node = layout.nodes[n.slot];
                if (!node) return null;
                return (
                  <button
                    key={n.slot}
                    type="button"
                    className="ls-hotspot"
                    style={{ left: node.pos.x, top: node.pos.y }}
                    aria-label={`${n.name}, ${n.status}`}
                    onFocus={() => setHover(n.slot)}
                    onBlur={() => setHover(null)}
                    onClick={() => {
                      const p = PROMPTS.find((q) => q.from === n.slot || q.to === n.slot);
                      if (p) run(p);
                    }}
                  />
                );
              })
            : null}

          {hoverNode ? (
            <div
              className="ls-tooltip"
              role="status"
              style={{ left: hoverNode.pos.x, top: hoverNode.pos.y }}
              data-flip={size && hoverNode.pos.x > size.w * 0.7 ? "true" : undefined}
            >
              <span className="ls-tooltip-name">{hoverMeta ? hoverMeta.name : "Open slot"}</span>
              <span className="ls-meta">
                {hoverMeta
                  ? linked.length
                    ? `linked to ${linked.join(", ")}`
                    : hoverMeta.status
                  : "room for an extension"}
              </span>
            </div>
          ) : null}

          <div className="ls-dash-column">
            {conversation ? (
              <div className="ls-dash-answer" aria-live="polite">
                <p className="ls-dash-prompt">{conversation.prompt}</p>
                <p className="ls-dash-response">{conversation.response || "Routing across linked extensions"}</p>
              </div>
            ) : (
              <div className="ls-dash-intro">
                <p className="ls-dash-title">{today || "\u00a0"}</p>
                <p className="ls-dash-status">
                  4 extensions live · 2 planned · 3 links<span className="ls-sample-note"> · sample data</span>
                </p>
              </div>
            )}
            <p className="ls-dash-state">
              <span className="ls-dot" data-live={state === "thinking" ? "true" : undefined} aria-hidden="true" />
              {state === "thinking" ? "Thinking" : "Ready"}
            </p>
            <form onSubmit={submit} className="ls-form ls-form--ask">
              <label htmlFor="dash-ask" className="sr-only">
                Ask Nexus
              </label>
              <input
                id="dash-ask"
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Ask Nexus"
                autoComplete="off"
              />
              <button type="submit" className="ls-btn ls-btn--icon" aria-label="Send">
                <ArrowUp aria-hidden="true" />
              </button>
            </form>
            <div className="ls-chips">
              {PROMPTS.map((p) => (
                <button key={p.id} type="button" className="ls-chip" onClick={() => run(p)}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
