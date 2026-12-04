"use client";

import { useEffect, useState, type FormEvent, type RefObject } from "react";
import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { BranchingNetworkCanvas } from "@/components/dashboard/BranchingNetworkCanvas";
import { NexusMenuButton } from "@/components/dashboard/NexusMenuButton";
import { NetworkIcon } from "@/components/dashboard/icons";
import { TOTAL_EXTENSION_SLOTS } from "@/lib/extensions";
import {
  getNetworkBottomClearance,
  NETWORK_PREVIEW_LINKS,
  NETWORK_PREVIEW_NODES,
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

export interface NetworkPreviewSectionProps {
  networkStageRef: RefObject<HTMLDivElement | null>;
  networkWrapperRef: RefObject<HTMLDivElement | null>;
}

/**
 * Dark #11100F interactive preview of the /dashboard Network stage:
 * seamlessly catches the dissolving Hero -> Lightfall particles onto its exact
 * 50-slot golden branching canopy, Singularity Core, and conversational assistant bar.
 */
export function NetworkPreviewSection({
  networkStageRef,
  networkWrapperRef,
}: NetworkPreviewSectionProps) {
  const [stageWidth, setStageWidth] = useState(1120);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [brainState, setBrainState] = useState<"idle" | "thinking" | "responding">("idle");
  const [draft, setDraft] = useState("");
  const [conversation, setConversation] = useState<{
    prompt: string;
    response: string;
    sourceLabel: string;
  } | null>(null);
  const [transfer, setTransfer] = useState<{
    fromSocket: number;
    toSocket: number;
    label: string;
    serial: number;
  } | null>(null);

  useEffect(() => {
    const el = networkStageRef.current;
    if (!el) return;
    const update = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setStageWidth(w);
    };
    const ro = new ResizeObserver(update);
    ro.observe(el);
    const frame = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [networkStageRef]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  function triggerPrompt(item: {
    prompt: string;
    response: string;
    fromSocket: number;
    toSocket: number;
    sourceLabel: string;
  }) {
    setBrainState("thinking");
    setActiveIdx(item.fromSocket);
    setTransfer((prev) => ({
      fromSocket: item.fromSocket,
      toSocket: item.toSocket,
      label: item.sourceLabel,
      serial: (prev?.serial ?? 0) + 1,
    }));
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
      setTransfer((prev) => ({
        fromSocket: idx,
        toSocket: 0,
        label: "Branch Network",
        serial: (prev?.serial ?? 0) + 1,
      }));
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

  const energy = brainState === "thinking" ? 1.0 : brainState === "responding" ? 0.68 : 0.22;

  return (
    <section
      id="workspace"
      data-obsidian-band="true"
      aria-label="Nexus Network interactive preview"
      className="relative w-full overflow-hidden bg-[#11100F] pt-4 pb-10 sm:pt-8 sm:pb-14"
    >
      <div
        ref={networkWrapperRef}
        data-network-wrapper="true"
        className="relative mx-auto w-full max-w-[1480px]"
      >
        <div
          ref={networkStageRef}
          className="relative h-[660px] w-full overflow-hidden bg-[#11100F] sm:h-[740px] lg:h-[min(88svh,820px)] lg:min-h-[680px]"
        >
          {/* Procedural 50-slot golden branching canopy fading cleanly under incoming WebGL stardust */}
          <div
            className={`relative z-10 h-full w-full will-change-[opacity] transition-[filter] duration-500 ${
              menuOpen ? "pointer-events-none blur-[8px] brightness-[0.65]" : ""
            }`}
            style={{ opacity: "var(--network-canvas-opacity, 0)" }}
          >
            <BranchingNetworkCanvas
              theme="dark"
              backgroundColor="#11100F"
              nodes={NETWORK_PREVIEW_NODES}
              links={NETWORK_PREVIEW_LINKS}
              energy={energy}
              activeNodeIndex={activeIdx}
              transfer={transfer}
              mode="embedded"
              bottomClearance={getNetworkBottomClearance(stageWidth)}
              showcaseAll
              onSelectNode={handleNodeClick}
            />
          </div>

          {/* Subtle top & bottom #11100F feathered scrims for seamless Lightfall blend and high text contrast */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-20"
            style={{
              background:
                "linear-gradient(180deg, #11100F 0%, rgba(17, 16, 15, 0.55) 42%, rgba(17, 16, 15, 0) 100%)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background:
                "linear-gradient(0deg, rgba(17,16,15,0.96) 0%, rgba(17,16,15,0.62) 22%, rgba(17,16,15,0) 44%)",
            }}
          />

          {/* Compact right-edge active branch indicator pill */}
          <div
            className="pointer-events-none absolute top-1/2 right-4 z-30 hidden -translate-y-1/2 flex-col items-center gap-2 rounded-full border border-white/[0.1] bg-[#121216]/75 px-1.5 py-2.5 backdrop-blur-md transition-opacity duration-300 sm:right-6 sm:flex"
            style={{ opacity: "var(--network-ui-opacity, 0)" }}
            aria-hidden="true"
          >
            {[0, 1, 2, 3, 4].map((idx) => (
              <span key={idx} className="h-1.5 w-1.5 rounded-full bg-[#f0b54a]" />
            ))}
          </div>

          {/* Bottom Conversational Assistant Voice Stage */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-6 z-30 flex flex-col items-center px-5 text-center will-change-[opacity] transition-opacity duration-300 sm:bottom-8"
            style={{ opacity: "var(--network-ui-opacity, 0)" }}
          >
            <div className="pointer-events-auto flex w-full max-w-[580px] flex-col items-center gap-3">
              {!conversation ? (
                <div className="flex flex-col items-center gap-1">
                  <p className="font-editorial text-[clamp(1.75rem,2.9vw,2.45rem)] leading-[1.1] font-medium tracking-[-0.025em] text-[#EDEAE4]">
                    Hello, Elena
                  </p>
                  <p className="text-[12.5px] text-[#a1a1a6]">Hover a branch node or ask Nexus</p>
                </div>
              ) : (
                <div className="lp-stage-panel flex max-w-full flex-col items-center gap-1">
                  <p className="max-w-full truncate px-2 text-[12px] text-[#8e8e95]">
                    {conversation.sourceLabel} · {conversation.prompt}
                  </p>
                  <p className="font-literary max-w-[52ch] text-[clamp(1.08rem,1.55vw,1.3rem)] leading-[1.38] text-[#EDEAE4]">
                    {conversation.response || "Routing across linked branches…"}
                  </p>
                </div>
              )}

              <div className="inline-flex items-center gap-2 text-[11.5px] font-medium">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    brainState === "idle" ? "bg-[#EDEAE4]/75" : "animate-pulse bg-[#EDEAE4]"
                  }`}
                  aria-hidden="true"
                />
                <span className="text-[#a1a1a6]">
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
                    className="min-h-[34px] cursor-pointer rounded-full border border-white/[0.13] bg-[#121217]/80 px-3 py-1 text-[11.5px] font-medium text-[#d1d1d6] transition-colors hover:border-white/35 hover:text-[#EDEAE4]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={handleSubmit}
                className="flex h-12 w-full items-center gap-2 rounded-full border border-white/[0.14] bg-[#111116]/85 pr-1.5 pl-4 shadow-[0_14px_36px_-12px_rgba(0,0,0,0.75)] backdrop-blur-xl transition-colors focus-within:border-white/40"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Ask Nexus anything…"
                  aria-label="Try asking Nexus in the interactive preview"
                  className="min-w-0 flex-1 bg-transparent text-[14px] text-[#EDEAE4] outline-none placeholder:text-[#8e8e95]"
                />
                <button
                  type="submit"
                  aria-label="Send preview message"
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/[0.16] text-[#EDEAE4] transition-colors hover:bg-[#EDEAE4] hover:text-[#11100F]"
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
              className="node-menu-item text-[#b8b9c2] hover:text-[#EDEAE4]"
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
              className="node-menu-item text-[#b8b9c2] hover:text-[#EDEAE4]"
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
              className="node-menu-item text-[#b8b9c2] hover:text-[#EDEAE4]"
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
          className="mx-auto flex max-w-[1280px] flex-col gap-1.5 px-6 pt-3 text-[12px] text-[#8e8e95] transition-opacity duration-300 sm:flex-row sm:items-center sm:justify-between sm:px-10 lg:px-14"
          style={{ opacity: "var(--network-ui-opacity, 0)" }}
        >
          <span>Live Network Preview · Hover nodes or ask Nexus</span>
          <Link
            href="/login"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-medium text-[#d1d1d6] transition-colors hover:text-[#EDEAE4]"
          >
            <span>Open full workspace</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
