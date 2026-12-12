"use client";

import { useId, type ReactNode } from "react";
import { GALLERY_NODE_META, type GalleryNodeId, type TileActivityState } from "./hero-gallery-data";

export interface ActiveTileProps {
  kind: GalleryNodeId;
  tileState: TileActivityState;
  handoffArtifact: string | null;
  onSelect?: () => void;
}

const STUDIO_BARS: ReadonlyArray<{
  label: string;
  color: string;
  heights: readonly number[];
}> = [
  { label: "VOX", color: "#ff453a", heights: [32, 74, 92, 48, 84, 62, 30, 88, 96, 52, 70, 44] },
  { label: "AMB", color: "#d8ccb8", heights: [26, 34, 42, 38, 48, 44, 36, 52, 46, 40, 34, 28] },
  { label: "KYS", color: "#d4a373", heights: [40, 66, 54, 78, 86, 48, 72, 60, 84, 58, 64, 42] },
  { label: "CEL", color: "#f47266", heights: [22, 44, 64, 80, 74, 58, 46, 68, 82, 66, 44, 26] },
];

const OPTICS_HISTOGRAM_IDLE = [32, 56, 78, 86, 66, 50, 68, 42, 26] as const;
const OPTICS_HISTOGRAM_LIT = [42, 68, 92, 96, 80, 66, 84, 58, 38] as const;

function StatusBadge({
  statusKind,
  tileState,
  handoffArtifact,
}: {
  statusKind: "live" | "node";
  tileState: TileActivityState;
  handoffArtifact: string | null;
}) {
  if (tileState !== "dimmed" && handoffArtifact) {
    const arrow = tileState === "sending" ? "→" : "←";
    const desktopLabel = tileState === "sending" ? `${handoffArtifact} →` : `← ${handoffArtifact}`;
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FFC100]/45 bg-[#161004]/95 px-1.5 py-0.5 font-mono text-[8px] font-medium text-[#FFE28A] sm:max-w-[132px] sm:gap-1.5 sm:px-2 sm:text-[9px]">
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FFC100] shadow-[0_0_6px_rgba(255,193,0,0.85)]"
          aria-hidden="true"
        />
        <span className="sm:hidden">{arrow}</span>
        <span className="hidden truncate sm:inline">{desktopLabel}</span>
      </span>
    );
  }

  if (statusKind === "live") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#F4ECDC]/20 bg-[#09090B]/90 px-2 py-0.5 font-mono text-[8px] font-medium tracking-[0.06em] text-[#F4ECDC] sm:gap-1.5 sm:text-[9px]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" aria-hidden="true" />
        <span>Live</span>
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-[#F4ECDC]/20 bg-[#09090B]/90 px-2 py-0.5 font-mono text-[8px] font-medium tracking-[0.08em] text-[#F4ECDC] uppercase sm:text-[9px]">
      Node
    </span>
  );
}

function CardFooter({
  title,
  subtitle,
  statusKind,
  tileState,
  handoffArtifact,
}: {
  title: string;
  subtitle: string;
  statusKind: "live" | "node";
  tileState: TileActivityState;
  handoffArtifact: string | null;
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-1.5 bg-gradient-to-t from-[#08080A]/98 via-[#08080A]/80 to-transparent px-2.5 pt-6 pb-2 sm:gap-2 sm:px-3.5 sm:pt-8 sm:pb-3 lg:px-4">
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium leading-tight tracking-[-0.01em] text-[#F4ECDC] sm:text-[13px] lg:text-[13.5px]">
          {title}
        </p>
        <p className="mt-0.5 truncate font-mono text-[8px] text-[#BEB2A0] sm:text-[9.5px] lg:text-[10px]">
          {subtitle}
        </p>
      </div>
      <StatusBadge statusKind={statusKind} tileState={tileState} handoffArtifact={handoffArtifact} />
    </div>
  );
}

function ExtensionTileShell({
  kind,
  tileState,
  handoffArtifact,
  onSelect,
  surfaceClass = "bg-[#0B0B0E]",
  children,
}: {
  kind: GalleryNodeId;
  tileState: TileActivityState;
  handoffArtifact: string | null;
  onSelect?: () => void;
  surfaceClass?: string;
  children: ReactNode;
}) {
  const meta = GALLERY_NODE_META[kind];
  const isLit = tileState === "active" || tileState === "sending";

  const stateClass =
    tileState === "dimmed"
      ? "opacity-[0.44] sm:opacity-[0.42] saturate-[0.72] brightness-[0.88] scale-[0.988] border-[#F4ECDC]/[0.10] shadow-[0_18px_38px_-18px_rgba(0,0,0,0.85)]"
      : tileState === "receiving"
        ? "opacity-[0.86] saturate-100 brightness-95 scale-100 border-[#FFC100]/48 shadow-[0_0_20px_-6px_rgba(255,193,0,0.24),0_20px_42px_-16px_rgba(0,0,0,0.9)]"
        : "opacity-100 saturate-105 brightness-105 scale-[1.012] border-[#FFC100]/75 shadow-[0_0_0_1px_rgba(255,193,0,0.24),0_0_28px_-6px_rgba(255,193,0,0.30),0_22px_46px_-14px_rgba(0,0,0,0.94)]";

  return (
    <div
      data-tile-active={isLit ? "true" : "false"}
      data-tile-state={tileState}
      onClick={onSelect}
      className={`relative flex aspect-[5/4] w-full flex-col justify-between overflow-hidden rounded-[14px] border p-2.5 pb-9 transition-[opacity,filter,transform,border-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:p-3.5 sm:pb-11 lg:rounded-[18px] lg:p-4 lg:pb-12 ${surfaceClass} ${stateClass}`}
    >
      {children}
      <CardFooter
        title={meta.title}
        subtitle={meta.subtitle}
        statusKind={meta.statusKind}
        tileState={tileState}
        handoffArtifact={handoffArtifact}
      />
    </div>
  );
}

function StudioTile({ kind, tileState, handoffArtifact, onSelect }: ActiveTileProps) {
  const isLit = tileState === "active" || tileState === "sending";
  return (
    <ExtensionTileShell kind={kind} tileState={tileState} handoffArtifact={handoffArtifact} onSelect={onSelect}>
      <div className="flex items-center justify-between gap-2 font-mono text-[8px] text-[#BEB2A0] sm:text-[9px] lg:text-[9.5px]">
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-[#F4ECDC] sm:gap-1.5">
          <span
            className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${
              isLit ? "bg-[#FFC100] shadow-[0_0_6px_rgba(255,193,0,0.9)]" : "bg-[#ff453a]"
            }`}
            aria-hidden="true"
          />
          48 kHz · Stems
        </span>
        <span className={`tabular-nums transition-colors duration-300 ${isLit ? "text-[#FFE28A]" : "text-[#F4ECDC]"}`}>
          {isLit ? "00:12.8" : "00:08.4"}
        </span>
      </div>

      <div className="relative my-auto flex flex-col gap-1 overflow-hidden rounded-[6px] py-0.5 sm:gap-1.5">
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden="true">
          <div className="tile-anim-playhead h-full w-full translate-x-[58%]">
            <span
              className={`block h-full w-[1.5px] transition-colors duration-300 ${
                isLit ? "bg-[#FFC100] shadow-[0_0_6px_rgba(255,193,0,0.85)]" : "bg-[#ff3b30]/80"
              }`}
            />
          </div>
        </div>
        {STUDIO_BARS.map((lane, idx) => (
          <div
            key={lane.label}
            className={`${
              idx === 3 ? "hidden sm:flex" : "flex"
            } h-4 items-center gap-1.5 rounded-[5px] border bg-[#131317] px-2 transition-colors duration-300 sm:h-5 lg:h-6 ${
              isLit && idx === 1 ? "border-[#FFC100]/35" : "border-[#F4ECDC]/[0.08]"
            }`}
          >
            <span className="w-5 shrink-0 font-mono text-[7px] text-[#BEB2A0] sm:w-6 sm:text-[8px] lg:text-[8.5px]">
              {lane.label}
            </span>
            <div className="flex h-2.5 flex-1 items-center gap-[2px] sm:h-3 lg:h-3.5">
              {lane.heights.map((pct, i) => (
                <span
                  key={i}
                  className="tile-anim-stem flex-1 rounded-full"
                  style={{
                    height: `${pct}%`,
                    backgroundColor: isLit && i >= 6 && i <= 9 ? "#FFC100" : lane.color,
                    opacity: 0.9,
                    animationDelay: `${((i * 75 + idx * 140) % 700)}ms`,
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </ExtensionTileShell>
  );
}

function CinemaTile({ kind, tileState, handoffArtifact, onSelect }: ActiveTileProps) {
  const isLit = tileState === "active" || tileState === "sending";
  const uid = useId().replace(/:/g, "");
  const skyId = `cinema-sky-${uid}`;
  const rimId = `cinema-rim-${uid}`;
  return (
    <ExtensionTileShell
      kind={kind}
      tileState={tileState}
      handoffArtifact={handoffArtifact}
      onSelect={onSelect}
      surfaceClass="bg-[#09090B]"
    >
      <div className="flex items-center justify-between gap-1.5 font-mono text-[7.5px] text-[#F4ECDC] sm:text-[8.5px]">
        <span className="whitespace-nowrap rounded-[5px] border border-[#F4ECDC]/14 bg-[#121216] px-1.5 py-0.5 tabular-nums">
          4K · 24fps
        </span>
        <span
          className={`whitespace-nowrap rounded-[5px] border px-1.5 py-0.5 tabular-nums transition-colors duration-300 ${
            isLit
              ? "border-[#FFC100]/40 bg-[#1B1304] text-[#FFE28A]"
              : "border-[#F4ECDC]/14 bg-[#121216] text-[#BEB2A0]"
          }`}
        >
          01:14:22
        </span>
      </div>

      {/* Zero-JPEG procedural nocturnal-alpine NLE viewport */}
      <div className="relative my-1.5 flex-1 overflow-hidden rounded-[8px] border border-[#F4ECDC]/[0.12] bg-[#0B0D12]">
        <svg
          viewBox="0 0 240 96"
          preserveAspectRatio="none"
          className={`h-full w-full transition-transform duration-700 ease-out ${
            isLit ? "scale-[1.06] translate-x-[-2%]" : "scale-100 translate-x-0"
          }`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0D1017" />
              <stop offset="68%" stopColor={isLit ? "#261B0A" : "#181410"} />
              <stop offset="100%" stopColor="#09090B" />
            </linearGradient>
            <linearGradient id={rimId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(255,193,0,0.08)" />
              <stop offset="55%" stopColor={isLit ? "rgba(255,204,64,0.65)" : "rgba(244,236,220,0.22)"} />
              <stop offset="100%" stopColor="rgba(255,193,0,0.08)" />
            </linearGradient>
          </defs>
          <rect width="240" height="96" fill={`url(#${skyId})`} />
          <path
            d="M0 78 L36 46 L68 58 L108 26 L148 52 L182 32 L216 54 L240 42 L240 96 L0 96 Z"
            fill="#141418"
          />
          <path
            d="M0 78 L36 46 L68 58 L108 26 L148 52 L182 32 L216 54 L240 42"
            fill="none"
            stroke={`url(#${rimId})`}
            strokeWidth="1.2"
          />
          <path
            d="M0 96 L0 74 L48 64 L96 76 L144 58 L194 74 L240 62 L240 96 Z"
            fill="#0A0A0D"
          />
        </svg>
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
            isLit ? "opacity-100" : "opacity-30"
          }`}
          style={{
            background: "radial-gradient(circle at 52% 45%, rgba(255, 193, 0, 0.16), transparent 64%)",
          }}
        />
      </div>

      {/* Synced V1 + A1 NLE timeline tracks */}
      <div className="relative flex flex-col gap-1 overflow-hidden rounded-[5px]">
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden="true">
          <div className="tile-anim-playhead h-full w-full translate-x-[44%]">
            <span className="block h-full w-[1.5px] bg-[#FFC100]" />
          </div>
        </div>
        <div className="flex h-1.5 items-center gap-1 lg:h-2">
          <span className="w-[14px] font-mono text-[6.5px] text-[#968A79]">V1</span>
          <span className="h-full w-[42%] rounded-full bg-[#F4ECDC]/75" />
          <span className="h-full w-[34%] rounded-full bg-[#BEB2A0]/55" />
        </div>
        <div className="flex h-1.5 items-center gap-1 lg:h-2">
          <span className="w-[14px] font-mono text-[6.5px] text-[#968A79]">A1</span>
          <span
            className={`tile-anim-dock h-full w-[66%] rounded-full transition-colors duration-300 ${
              tileState !== "dimmed" ? "bg-[#FFC100]/90" : "bg-[#f0b54a]/55"
            }`}
          />
        </div>
      </div>
    </ExtensionTileShell>
  );
}

function OpticsTile({ kind, tileState, handoffArtifact, onSelect }: ActiveTileProps) {
  const isLit = tileState === "active" || tileState === "sending";
  const uid = useId().replace(/:/g, "");
  const skyId = `optics-sky-${uid}`;
  const hist = isLit ? OPTICS_HISTOGRAM_LIT : OPTICS_HISTOGRAM_IDLE;

  return (
    <ExtensionTileShell
      kind={kind}
      tileState={tileState}
      handoffArtifact={handoffArtifact}
      onSelect={onSelect}
      surfaceClass="bg-[#09090B]"
    >
      <div className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-[8px] border border-[#F4ECDC]/[0.12] bg-[#0B0C10] p-2">
        {/* Zero-JPEG procedural dusk-valley landscape plate */}
        <svg
          viewBox="0 0 240 120"
          preserveAspectRatio="none"
          className={`pointer-events-none absolute inset-0 h-full w-full transition-all duration-500 ${
            isLit ? "brightness-110 saturate-125" : "brightness-90 saturate-75"
          }`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0E1118" />
              <stop offset="55%" stopColor={isLit ? "#2B1E08" : "#161412"} />
              <stop offset="100%" stopColor="#09090B" />
            </linearGradient>
          </defs>
          <rect width="240" height="120" fill={`url(#${skyId})`} />
          <circle
            cx="126"
            cy="64"
            r={isLit ? 28 : 20}
            fill={isLit ? "rgba(255,193,0,0.22)" : "rgba(244,236,220,0.09)"}
          />
          <path d="M0 120 L0 68 Q62 94 126 70 T240 62 L240 120 Z" fill="#131317" />
          <path d="M0 120 L0 86 Q74 96 140 80 T240 88 L240 120 Z" fill="#0A0A0C" />
        </svg>

        <div className="relative z-10 flex items-start justify-between gap-2">
          <span
            className={`whitespace-nowrap rounded-[5px] border px-1.5 py-0.5 font-mono text-[7.5px] tabular-nums transition-colors duration-300 sm:text-[8.5px] ${
              isLit
                ? "border-[#FFC100]/45 bg-[#161004]/90 text-[#FFE28A]"
                : "border-[#F4ECDC]/16 bg-[#09090B]/88 text-[#F4ECDC]"
            }`}
          >
            RAW · {isLit ? "+0.6 EV" : "+0.4 EV"}
          </span>

          <div className="flex h-5 w-11 items-end gap-[2px] rounded-[5px] border border-[#F4ECDC]/16 bg-[#09090B]/90 px-1.5 py-1 sm:h-6 sm:w-14 lg:h-7 lg:w-16">
            {hist.map((h, idx) => (
              <span
                key={idx}
                className={`flex-1 rounded-t-[1px] transition-all duration-500 ${
                  isLit && idx >= 3 && idx <= 6 ? "bg-[#FFC100]/90" : "bg-[#F4ECDC]/80"
                }`}
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
        </div>

        {/* Bottom mini tonal S-curve widget on larger breakpoints + U-Point reticle */}
        <div
          className="tile-anim-reticle pointer-events-none absolute top-[54%] left-[52%] z-10 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#F4ECDC]/85 shadow-[0_0_0_4px_rgba(9,9,11,0.45)] sm:h-8 sm:w-8 lg:h-9 lg:w-9"
          aria-hidden="true"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${
              isLit ? "bg-[#FFC100] shadow-[0_0_8px_rgba(255,193,0,0.95)]" : "bg-[#f0b54a]"
            }`}
          />
        </div>

        <svg
          viewBox="0 0 36 28"
          className="relative z-10 hidden h-6 w-8 rounded-[4px] border border-[#F4ECDC]/16 bg-[#09090B]/85 p-1 sm:block"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3 24 C 12 23, 18 7, 33 4"
            stroke={isLit ? "#FFC100" : "#F4ECDC"}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </ExtensionTileShell>
  );
}

function CommandTile({ kind, tileState, handoffArtifact, onSelect }: ActiveTileProps) {
  const isLit = tileState === "active" || tileState === "sending";
  return (
    <ExtensionTileShell kind={kind} tileState={tileState} handoffArtifact={handoffArtifact} onSelect={onSelect}>
      <div className="flex items-center justify-between font-mono text-[8px] sm:text-[9px] lg:text-[9.5px]">
        <span className="text-[#BEB2A0]">Command · 3 rules</span>
        <span className={`tabular-nums ${isLit ? "text-[#FFE28A]" : "text-[#F4ECDC]"}`}>14:00</span>
      </div>

      <div className="my-auto space-y-1.5">
        <div
          className={`flex items-center justify-between gap-2 rounded-[7px] border px-2 py-1.5 font-mono text-[7.5px] transition-colors duration-300 sm:text-[8.5px] lg:text-[9px] ${
            isLit
              ? "border-[#FFC100]/40 bg-[#1B1304]/90 text-[#F4ECDC]"
              : "border-[#F4ECDC]/[0.09] bg-[#131317] text-[#BEB2A0]"
          }`}
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${isLit ? "bg-[#FFC100]" : "bg-[#F4ECDC]/40"}`}
              aria-hidden="true"
            />
            <span className="truncate">studio → cinema.sync</span>
          </span>
          <span className={isLit ? "shrink-0 text-[#FFC100]" : "shrink-0 text-[#968A79]"}>
            {isLit ? "Routed" : "Armed"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-[7px] border border-[#F4ECDC]/[0.08] bg-[#131317] px-2 py-1.5 font-mono text-[7.5px] text-[#968A79] sm:text-[8.5px]">
          <span className="truncate">14:00 · Release Review</span>
          <span className="shrink-0 tabular-nums text-[#BEB2A0]">Calendar</span>
        </div>
      </div>
    </ExtensionTileShell>
  );
}

function ResearchTile({ kind, tileState, handoffArtifact, onSelect }: ActiveTileProps) {
  const isLit = tileState === "active" || tileState === "sending";
  return (
    <ExtensionTileShell kind={kind} tileState={tileState} handoffArtifact={handoffArtifact} onSelect={onSelect}>
      <div className="flex items-center justify-between font-mono text-[8px] text-[#BEB2A0] sm:text-[9px] lg:text-[9.5px]">
        <span>Sources · 4 refs</span>
        <span className={`tabular-nums ${isLit ? "text-[#FFE28A]" : "text-[#F4ECDC]"}`}>
          {isLit ? "Cue Ready" : "92%"}
        </span>
      </div>

      <div className="my-auto space-y-1.5">
        <div className="space-y-1.5">
          <div className="h-2 w-[88%] overflow-hidden rounded-full bg-[#F4ECDC]/[0.12]">
            <div
              className={`tile-anim-fill h-full w-full rounded-full transition-colors duration-300 ${
                isLit ? "bg-[#FFC100]/80" : "bg-[#F4ECDC]/45"
              }`}
            />
          </div>
          <div className="h-2 w-[72%] overflow-hidden rounded-full bg-[#F4ECDC]/[0.10]">
            <div
              className={`tile-anim-fill h-full w-full rounded-full transition-colors duration-300 ${
                isLit ? "bg-[#FFC100]/55" : "bg-[#F4ECDC]/28"
              }`}
            />
          </div>
          <div className="hidden h-2 w-[62%] rounded-full bg-[#F4ECDC]/[0.08] sm:block" />
        </div>
        <div className="flex items-center justify-between pt-0.5 font-mono text-[7.5px] text-[#968A79] sm:text-[8.5px]">
          <span>Cue Script · 3 citations</span>
          <span className={isLit ? "text-[#FFC100]" : "text-[#BEB2A0]"}>Pinned</span>
        </div>
      </div>
    </ExtensionTileShell>
  );
}

function VaultTile({ kind, tileState, handoffArtifact, onSelect }: ActiveTileProps) {
  const isLit = tileState === "active" || tileState === "sending";
  return (
    <ExtensionTileShell kind={kind} tileState={tileState} handoffArtifact={handoffArtifact} onSelect={onSelect}>
      <div className="flex items-center justify-between font-mono text-[8px] text-[#BEB2A0] sm:text-[9px] lg:text-[9.5px]">
        <span>Vault · E2EE</span>
        <span className={`tabular-nums ${isLit ? "text-[#FFE28A]" : "text-[#F4ECDC]"}`}>2.4 GB</span>
      </div>

      <div className="my-auto space-y-1 sm:space-y-1.5">
        <div
          className={`rounded-[6px] border px-2 py-1 font-mono text-[7.5px] transition-colors duration-300 sm:text-[8.5px] ${
            isLit
              ? "border-[#FFC100]/40 bg-[#1B1304]/90 text-[#F4ECDC]"
              : "border-[#F4ECDC]/[0.09] bg-[#131317] text-[#BEB2A0]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">Alpine_Cut.mp4</span>
            <span className={isLit ? "shrink-0 text-[#FFC100]" : "shrink-0 text-[#968A79]"}>
              {isLit ? "Sealed" : "SHA"}
            </span>
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#F4ECDC]/10">
            <div
              className={`tile-anim-fill h-full w-full rounded-full ${
                isLit ? "bg-[#FFC100]" : "bg-[#F4ECDC]/50"
              }`}
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-[6px] border border-[#F4ECDC]/[0.08] bg-[#131317] px-2 py-1 font-mono text-[7.5px] text-[#BEB2A0] sm:text-[8.5px]">
          <span className="truncate">Take_03.wav</span>
          <span className="shrink-0 tabular-nums text-[#968A79]">48 kHz</span>
        </div>

        <div className="hidden items-center justify-between rounded-[6px] border border-[#F4ECDC]/[0.08] bg-[#131317] px-2 py-1 font-mono text-[8px] text-[#968A79] sm:flex">
          <span className="truncate">Valley_24k.cube</span>
          <span className="shrink-0">LUT</span>
        </div>
      </div>
    </ExtensionTileShell>
  );
}

function LedgerTile({ kind, tileState, handoffArtifact, onSelect }: ActiveTileProps) {
  const isLit = tileState === "active" || tileState === "sending";
  return (
    <ExtensionTileShell kind={kind} tileState={tileState} handoffArtifact={handoffArtifact} onSelect={onSelect}>
      <div className="flex items-baseline justify-between font-mono text-[8px] sm:text-[9px] lg:text-[10px]">
        <span className="text-[#968A79]">Allocation</span>
        <span className={`font-medium tabular-nums ${isLit ? "text-[#FFE28A]" : "text-[#F4ECDC]"}`}>
          {isLit ? "$43,190" : "$42,810"}
        </span>
      </div>
      <svg viewBox="0 0 180 86" className="my-auto h-11 w-full sm:h-16 lg:h-20" fill="none" aria-hidden="true">
        <path
          d="M4 70 C 28 66, 42 48, 68 50 C 94 52, 114 28, 140 22 C 156 18, 168 12, 176 10"
          stroke={isLit ? "#FFC100" : "#F4ECDC"}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M4 70 C 28 66, 42 48, 68 50 C 94 52, 114 28, 140 22 C 156 18, 168 12, 176 10 L176 82 L4 82 Z"
          fill="#FFC100"
          fillOpacity={isLit ? "0.22" : "0.10"}
        />
        <circle cx="172" cy="11" r={isLit ? 4 : 2.8} fill="#FFC100" />
      </svg>
    </ExtensionTileShell>
  );
}

function ForgeTile({ kind, tileState, handoffArtifact, onSelect }: ActiveTileProps) {
  const isLit = tileState === "active" || tileState === "sending";
  return (
    <ExtensionTileShell kind={kind} tileState={tileState} handoffArtifact={handoffArtifact} onSelect={onSelect}>
      <div className="flex items-center justify-between font-mono text-[7.5px] text-[#968A79] sm:text-[8.5px] lg:text-[9.5px]">
        <span>nexus-bus.ts</span>
        <span className="tabular-nums text-[#22c55e]">{isLit ? "+18 −3" : "+14 −3"}</span>
      </div>
      <div className="my-auto space-y-0.5 rounded-[8px] border border-[#F4ECDC]/[0.08] bg-[#060608] px-2 py-1.5 font-mono text-[7.5px] text-[#BEB2A0] sm:px-2.5 sm:py-2 sm:text-[8.5px] lg:text-[9.5px]">
        <p className="truncate text-[#22c55e]">+ scope(&quot;optics:read&quot;)</p>
        <p
          className={`truncate rounded-[3px] px-1 transition-colors duration-300 ${
            isLit ? "border-l-2 border-[#FFC100] bg-[#FFC100]/12 text-[#FFE28A]" : "text-[#BEB2A0]"
          }`}
        >
          emit(&quot;cinema:sync&quot;, stem)
        </p>
        <p className="truncate text-[#f0957a]">- legacySync()</p>
        <p className="hidden truncate text-[#22c55e] sm:block">+ verifyCapability(node)</p>
      </div>
    </ExtensionTileShell>
  );
}

export function ActiveExtensionTile(props: ActiveTileProps) {
  switch (props.kind) {
    case "studio":
      return <StudioTile {...props} />;
    case "cinema":
      return <CinemaTile {...props} />;
    case "optics":
      return <OpticsTile {...props} />;
    case "command":
      return <CommandTile {...props} />;
    case "research":
      return <ResearchTile {...props} />;
    case "storage":
      return <VaultTile {...props} />;
    case "ledger":
      return <LedgerTile {...props} />;
    case "forge":
      return <ForgeTile {...props} />;
  }
}
