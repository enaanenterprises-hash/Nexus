"use client";

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { NexusMenuButton } from "@/components/dashboard/NexusMenuButton";
import { NetworkIcon } from "@/components/dashboard/icons";
import { computeBranchNetworkLayout } from "@/components/dashboard/network-topology";
import { TOTAL_EXTENSION_SLOTS } from "@/lib/extensions";
import {
  getNetworkBottomClearance,
  NETWORK_PREVIEW_LINKS,
  NETWORK_PREVIEW_NODES,
  type NetworkParticleInteraction,
} from "./nexus-particle-network";

type PreviewPrompt = {
  id: string;
  label: string;
  prompt: string;
  response: string;
  fromSocket: number;
  toSocket: number;
  sourceLabel: string;
};

const NETWORK_PROMPTS: PreviewPrompt[] = [
  {
    id: "brief",
    label: "Brief my morning",
    prompt: "Brief my morning and check open reviews",
    response:
      "You have Q4 Architecture Review from Elena Vance, a 14:00 Deep Work block, and PR #48 merged cleanly. Focus Guard is linked across your context branch.",
    fromSocket: 2,
    toSocket: 3,
    sourceLabel: "Daily Brief ↔ Focus Guard",
  },
  {
    id: "studio",
    label: "Route Studio take",
    prompt: "Route my latest Studio take into Cinema",
    response:
      "Routed “Dolomites Score — Take 3” directly over the studio.recording branch bridge into Cinema timeline audio with markers aligned.",
    fromSocket: 0,
    toSocket: 1,
    sourceLabel: "Studio ↔ Cinema",
  },
  {
    id: "focus",
    label: "Start deep work",
    prompt: "Start a 25-minute deep work session",
    response:
      "Focus Guard engaged quiet mode across connected branches, silenced non-urgent inbox signals, and synced status with Daily Brief.",
    fromSocket: 3,
    toSocket: 2,
    sourceLabel: "Focus Guard ↔ Daily Brief",
  },
];

const FEATURED_HUB_INDICES = [0, 1, 2, 3] as const;

export interface NetworkPreviewSectionProps {
  networkStageRef: RefObject<HTMLDivElement | null>;
  networkWrapperRef: RefObject<HTMLElement | null>;
  networkInteractRef: RefObject<NetworkParticleInteraction>;
  networkOrbRef?: RefObject<HTMLButtonElement | null>;
}

/**
 * Pure-particle #1B1512 coffee interactive preview of the /dashboard Network stage:
 * the unified WebGL2 particles from the Hero logo and falling snow form the entire
 * 50-slot branching canopy, Singularity Core, and live bridges, paired with a
 * transparent pointer/keyboard hit overlay and the conversational assistant bar.
 */
export function NetworkPreviewSection({
  networkStageRef,
  networkWrapperRef,
  networkInteractRef,
  networkOrbRef,
}: NetworkPreviewSectionProps) {
  const [stageSize, setStageSize] = useState({ width: 1120, height: 740 });
  const [menuOpen, setMenuOpen] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [pulseState, setPulseState] = useState({ serial: 0, fromIdx: -1, toIdx: -1 });
  const [brainState, setBrainState] = useState<"idle" | "thinking" | "responding">("idle");
  const [draft, setDraft] = useState("");
  const [conversation, setConversation] = useState<{
    prompt: string;
    response: string;
    sourceLabel: string;
  } | null>(null);

  useEffect(() => {
    const el = networkStageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize((prev) =>
          Math.abs(prev.width - rect.width) < 1 && Math.abs(prev.height - rect.height) < 1
            ? prev
            : { width: rect.width, height: rect.height },
        );
      }
    };
    const ro = new ResizeObserver(update);
    ro.observe(el);
    const frame = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [networkStageRef]);

  const layout = useMemo(
    () =>
      computeBranchNetworkLayout(
        stageSize.width,
        stageSize.height,
        TOTAL_EXTENSION_SLOTS,
        NETWORK_PREVIEW_LINKS,
        {
          mode: "embedded",
          bottomClearance: getNetworkBottomClearance(stageSize.width),
        },
      ),
    [stageSize.width, stageSize.height],
  );

  const energy = brainState === "thinking" ? 1.0 : brainState === "responding" ? 0.68 : 0.22;

  useEffect(() => {
    const ref = networkInteractRef.current;
    ref.hoveredNodeIdx = hoveredIdx ?? -1;
    ref.activeNodeIdx = activeIdx ?? -1;
    ref.energy = energy;
    ref.pulseSerial = pulseState.serial;
    ref.pulseFromIdx = pulseState.fromIdx;
    ref.pulseToIdx = pulseState.toIdx;
  }, [hoveredIdx, activeIdx, energy, pulseState, networkInteractRef]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  function fireParticlePulse(fromIdx: number, toIdx: number) {
    setPulseState((prev) => ({
      serial: prev.serial + 1,
      fromIdx,
      toIdx,
    }));
  }

  function triggerPrompt(item: {
    prompt: string;
    response: string;
    fromSocket: number;
    toSocket: number;
    sourceLabel: string;
  }) {
    setBrainState("thinking");
    setActiveIdx(item.fromSocket);
    fireParticlePulse(item.fromSocket, item.toSocket);
    setConversation({ prompt: item.prompt, response: "", sourceLabel: item.sourceLabel });

    window.setTimeout(() => {
      setBrainState("responding");
      setConversation({
        prompt: item.prompt,
        response: item.response,
        sourceLabel: item.sourceLabel,
      });
      setActiveIdx(item.toSocket >= 0 ? item.toSocket : item.fromSocket);
    }, 460);

    window.setTimeout(() => {
      setBrainState("idle");
    }, 1850);
  }

  function handleNodeClick(idx: number) {
    if (idx === 0) {
      triggerPrompt(NETWORK_PROMPTS[1]!);
    } else if (idx === 1) {
      triggerPrompt({
        prompt: "Inspect Cinema ↔ Studio bridge",
        response:
          "Cinema reads live stems, beat markers, and smart-cuts directly from Studio over the scoped studio.recording branch bridge.",
        fromSocket: 1,
        toSocket: 0,
        sourceLabel: "Cinema ↔ Studio",
      });
    } else if (idx === 2) {
      triggerPrompt(NETWORK_PROMPTS[0]!);
    } else if (idx === 3) {
      triggerPrompt(NETWORK_PROMPTS[2]!);
    } else {
      setActiveIdx(idx);
      fireParticlePulse(idx, 0);
      setConversation({
        prompt: "Inspect branch node",
        response: `Up to ${TOTAL_EXTENSION_SLOTS} modular extensions connect across linked branches without cluttering the canopy—hover any dot to trace its links.`,
        sourceLabel: "Branch Topology",
      });
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    triggerPrompt({
      prompt: text,
      response:
        "Connected your request across Studio, Cinema, and Daily Brief over capability-scoped branches. Context clears cleanly when you leave.",
      fromSocket: 0,
      toSocket: 1,
      sourceLabel: "Nexus Core",
    });
  }

  function findNearestNode(clientX: number, clientY: number, maxRadius: number): number | null {
    const el = networkStageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let bestIdx: number | null = null;
    let bestDist = maxRadius;
    for (const node of layout.nodes) {
      const d = Math.hypot(x - node.pos.x, y - node.pos.y);
      if (d <= bestDist) {
        bestDist = d;
        bestIdx = node.index;
      }
    }
    return bestIdx;
  }

  function handleOverlayPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (menuOpen) return;
    const nearest = findNearestNode(e.clientX, e.clientY, 26);
    if (nearest !== hoveredIdx) {
      setHoveredIdx(nearest);
      networkInteractRef.current.hoveredNodeIdx = nearest ?? -1;
    }
  }

  function handleOverlayPointerLeave() {
    if (hoveredIdx !== null) {
      setHoveredIdx(null);
      networkInteractRef.current.hoveredNodeIdx = -1;
    }
  }

  function handleOverlayClick(e: ReactPointerEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>) {
    if (menuOpen) return;
    const nearest = findNearestNode(e.clientX, e.clientY, 28);
    if (nearest !== null) {
      handleNodeClick(nearest);
    }
  }

  const hoveredNodeLayout = hoveredIdx !== null ? layout.nodes[hoveredIdx] : null;
  const hoveredNodeMeta = hoveredIdx !== null ? NETWORK_PREVIEW_NODES[hoveredIdx] : null;

  return (
    <section
      id="workspace"
      data-obsidian-band="true"
      aria-label="Nexus Network interactive preview"
      className="relative w-full overflow-hidden bg-[#1B1512] pt-4 pb-10 sm:pt-8 sm:pb-14"
    >
      <div
        ref={(el) => {
          networkWrapperRef.current = el;
        }}
        data-network-wrapper="true"
        className="relative mx-auto w-full max-w-[1480px]"
      >
        <div
          ref={networkStageRef}
          className="relative h-[660px] w-full overflow-hidden bg-[#1B1512] sm:h-[740px] lg:h-[min(88svh,820px)] lg:min-h-[680px]"
        >
          {/* Subtle top & bottom #1B1512 feathered scrims ensuring luminous particle contrast and crisp readability */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-20"
            style={{
              background:
                "linear-gradient(180deg, #1B1512 0%, rgba(27, 21, 18, 0.55) 42%, rgba(27, 21, 18, 0) 100%)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[22]"
            style={{
              background:
                "radial-gradient(64% 40% at 50% 92%, rgba(27, 21, 18, 0.94) 0%, rgba(27, 21, 18, 0.64) 55%, rgba(27, 21, 18, 0) 100%)",
            }}
          />

          {/* Transparent Interactive Node Hit Overlay driving the unified WebGL2 particle canopy */}
          <div
            onPointerMove={handleOverlayPointerMove}
            onPointerLeave={handleOverlayPointerLeave}
            onClick={handleOverlayClick}
            data-network-hit-layer="true"
            className={`absolute inset-0 z-[25] will-change-[opacity] transition-opacity duration-300 ${
              hoveredIdx !== null ? "cursor-pointer" : ""
            } ${menuOpen ? "pointer-events-none" : ""}`}
            style={{ opacity: "var(--network-ui-opacity, 0)" }}
          >
            {/* Keyboard-accessible focus buttons anchored cleanly to the 4 featured branch hubs */}
            {FEATURED_HUB_INDICES.map((idx) => {
              const node = layout.nodes[idx];
              const meta = NETWORK_PREVIEW_NODES[idx];
              if (!node || !meta) return null;
              const isSelected = activeIdx === idx;
              return (
                <button
                  key={meta.slotId}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNodeClick(idx);
                  }}
                  onFocus={() => setHoveredIdx(idx)}
                  onBlur={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
                  aria-label={`${meta.name} — ${meta.tierLabel}`}
                  style={{
                    left: `${node.pos.x}px`,
                    top: `${node.pos.y}px`,
                  }}
                  className={`absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f0b54a] ${
                    isSelected ? "ring-1 ring-[#f0b54a]/55" : ""
                  }`}
                />
              );
            })}

            {/* Delicate coffee hover tooltip anchored cleanly above hovered node */}
            {hoveredNodeLayout && hoveredNodeMeta ? (
              <div
                aria-hidden="true"
                style={{
                  left: `${Math.min(Math.max(hoveredNodeLayout.pos.x, 84), Math.max(84, stageSize.width - 84))}px`,
                  top: `${Math.max(24, hoveredNodeLayout.pos.y - 18)}px`,
                }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-full border border-[#F4ECDC]/[0.18] bg-[#241C18]/92 px-3 py-1 whitespace-nowrap shadow-[0_12px_28px_-10px_rgba(0,0,0,0.8)] backdrop-blur-md"
              >
                <span className="text-[11.5px] font-medium text-[#F4ECDC]">{hoveredNodeMeta.name}</span>
                <span className="ml-1.5 text-[10.5px] text-[#BEB2A0]">{hoveredNodeMeta.tierLabel}</span>
              </div>
            ) : null}
          </div>

          {/* Compact right-edge active branch indicator pill */}
          <div
            className="pointer-events-none absolute top-1/2 right-4 z-30 hidden -translate-y-1/2 flex-col items-center gap-2 rounded-full border border-[#F4ECDC]/[0.12] bg-[#241C18]/80 px-1.5 py-2.5 backdrop-blur-md transition-opacity duration-300 sm:right-6 sm:flex"
            style={{ opacity: "var(--network-ui-opacity, 0)" }}
            aria-hidden="true"
          >
            {[0, 1, 2, 3, 4].map((idx) => (
              <span key={idx} className="h-1.5 w-1.5 rounded-full bg-[#f0b54a]" />
            ))}
          </div>

          {/* Bottom Conversational Assistant Voice Stage */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex flex-col items-center px-5 text-center will-change-[opacity] transition-opacity duration-300 sm:bottom-6"
            style={{ opacity: "var(--network-ui-opacity, 0)" }}
          >
            <div className="pointer-events-auto flex w-full max-w-[580px] flex-col items-center gap-3">
              {!conversation ? (
                <div className="flex flex-col items-center gap-1">
                  <p className="font-editorial text-[clamp(1.75rem,2.9vw,2.45rem)] leading-[1.1] font-medium tracking-[-0.025em] text-[#F4ECDC]">
                    Hello, Elena
                  </p>
                  <p className="text-[12.5px] text-[#BEB2A0]">Hover a particle node or ask Nexus</p>
                </div>
              ) : (
                <div className="lp-stage-panel flex max-w-full flex-col items-center gap-1">
                  <p className="max-w-full truncate px-2 text-[12px] text-[#968A79]">
                    {conversation.sourceLabel} · {conversation.prompt}
                  </p>
                  <p className="font-literary max-w-[52ch] text-[clamp(1.08rem,1.55vw,1.3rem)] leading-[1.38] text-[#F4ECDC]">
                    {conversation.response || "Routing across linked branches…"}
                  </p>
                </div>
              )}

              <div className="inline-flex items-center gap-2 text-[11.5px] font-medium">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    brainState === "idle" ? "bg-[#F4ECDC]/75" : "animate-pulse bg-[#f0b54a]"
                  }`}
                  aria-hidden="true"
                />
                <span className="text-[#BEB2A0]">
                  Nexus ·{" "}
                  {brainState === "thinking"
                    ? "Thinking"
                    : brainState === "responding"
                      ? "Responding"
                      : "Ready"}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {NETWORK_PROMPTS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => triggerPrompt(item)}
                    className="min-h-[34px] cursor-pointer rounded-full border border-[#F4ECDC]/[0.14] bg-[#241C18]/86 px-3 py-1 text-[11.5px] font-medium text-[#DCD0BD] transition-colors hover:border-[#F4ECDC]/35 hover:text-[#F4ECDC]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={handleSubmit}
                className="flex h-12 w-full items-center gap-2 rounded-full border border-[#F4ECDC]/[0.16] bg-[#241C18]/88 pr-1.5 pl-4 shadow-[0_14px_36px_-12px_rgba(0,0,0,0.75)] backdrop-blur-xl transition-colors focus-within:border-[#F4ECDC]/40"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Ask Nexus anything…"
                  aria-label="Try asking Nexus in the interactive preview"
                  className="min-w-0 flex-1 bg-transparent text-[14px] text-[#F4ECDC] outline-none placeholder:text-[#968A79]"
                />
                <button
                  type="submit"
                  aria-label="Send preview message"
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F4ECDC]/[0.16] text-[#F4ECDC] transition-colors hover:bg-[#F4ECDC] hover:text-[#1B1512]"
                >
                  <ArrowUp className="size-4" strokeWidth={1.85} aria-hidden="true" />
                </button>
              </form>
            </div>
          </div>

          {/* Interactive orb menu matching live /dashboard */}
          <div
            onClick={() => setMenuOpen(false)}
            className={`dash-menu-backdrop ${menuOpen ? "dash-menu-backdrop--open" : ""}`}
            aria-hidden="true"
          />

          <div
            className="pointer-events-none absolute inset-x-0 top-2 z-[46] flex h-16 items-center transition-opacity duration-300"
            style={{ opacity: "var(--network-ui-opacity, 0)" }}
          >
            <div className="pointer-events-auto ml-[14px] inline-flex w-[74px] shrink-0 justify-center sm:ml-6">
              <NexusMenuButton
                open={menuOpen}
                controlsId="preview-network-menu"
                buttonRef={networkOrbRef}
                onClick={() => setMenuOpen((prev) => !prev)}
              />
            </div>
          </div>

          <nav
            id="preview-network-menu"
            aria-label="Preview branch actions"
            aria-hidden={!menuOpen ? true : undefined}
            className={`node-menu node-menu--floating ${
              menuOpen ? "node-menu--open" : "node-menu--collapsed"
            }`}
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

            <button
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => {
                setMenuOpen(false);
                triggerPrompt(NETWORK_PROMPTS[1]!);
              }}
              className="node-menu-item text-[#BEB2A0] hover:text-[#F4ECDC]"
            >
              <span className="node-menu-icon">
                <span className="text-[11px] font-semibold">St</span>
              </span>
              <span className="node-menu-label">Studio</span>
            </button>

            <button
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => {
                setMenuOpen(false);
                triggerPrompt({
                  prompt: "Inspect Cinema ↔ Studio bridge",
                  response:
                    "Cinema reads live stems, beat markers, and smart-cuts directly from Studio over the scoped studio.recording branch bridge.",
                  fromSocket: 1,
                  toSocket: 0,
                  sourceLabel: "Cinema ↔ Studio",
                });
              }}
              className="node-menu-item text-[#BEB2A0] hover:text-[#F4ECDC]"
            >
              <span className="node-menu-icon">
                <span className="text-[11px] font-semibold">Cn</span>
              </span>
              <span className="node-menu-label">Cinema</span>
            </button>

            <button
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => {
                setMenuOpen(false);
                triggerPrompt(NETWORK_PROMPTS[0]!);
              }}
              className="node-menu-item text-[#BEB2A0] hover:text-[#F4ECDC]"
            >
              <span className="node-menu-icon">
                <span className="text-[11px] font-semibold">DB</span>
              </span>
              <span className="node-menu-label">Brief</span>
            </button>
          </nav>
        </div>

        {/* Quiet stage caption bar beneath the canvas */}
        <div
          className="mx-auto flex max-w-[1280px] flex-col gap-1.5 px-6 pt-3 text-[12px] text-[#968A79] transition-opacity duration-300 sm:flex-row sm:items-center sm:justify-between sm:px-10 lg:px-14"
          style={{ opacity: "var(--network-ui-opacity, 0)" }}
        >
          <span>Live Particle Network Preview · Hover nodes or ask Nexus</span>
          <Link
            href="/login"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-medium text-[#DCD0BD] transition-colors hover:text-[#F4ECDC]"
          >
            <span>Open full workspace</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
