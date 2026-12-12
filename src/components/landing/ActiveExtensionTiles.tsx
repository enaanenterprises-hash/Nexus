"use client";

import { useId, type CSSProperties, type ReactNode } from "react";
import { Check } from "lucide-react";
import { GALLERY_NODE_META, type GalleryNodeId, type WorkStage } from "./hero-gallery-data";

export interface ActiveTileProps {
  kind: GalleryNodeId;
  workStage: WorkStage;
  onSelect?: () => void;
}

const STUDIO_LANES: ReadonlyArray<{ label: string; heights: readonly number[] }> = [
  { label: "VOX", heights: [32, 74, 92, 48, 84, 62, 30, 88, 96, 52, 70, 44] },
  { label: "SCR", heights: [40, 66, 54, 78, 86, 48, 72, 60, 84, 58, 64, 42] },
  { label: "AMB", heights: [24, 42, 58, 76, 68, 52, 40, 64, 74, 56, 42, 26] },
];

const REVEAL_STYLE: CSSProperties = {
  clipPath: "inset(0 calc((1 - var(--work-p, 0)) * 100%) 0 0)",
};

const SCALE_X_STYLE: CSSProperties = {
  transform: "scaleX(var(--work-p, 0))",
  transformOrigin: "left center",
};

const PLAYHEAD_STYLE: CSSProperties = {
  left: "calc(var(--work-p, 0) * 100%)",
};

function ExtensionTileShell({
  kind,
  workStage,
  onSelect,
  children,
}: {
  kind: GalleryNodeId;
  workStage: WorkStage;
  onSelect?: () => void;
  children: ReactNode;
}) {
  const meta = GALLERY_NODE_META[kind];
  const isActive = workStage > 0;

  const statusText =
    workStage === 0
      ? meta.idleMetric
      : workStage === 1
        ? `← ${meta.incomingArtifact}`
        : workStage === 2
          ? meta.workingStatus
          : `${meta.outgoingArtifact} →`;

  const stateClass = isActive
    ? "opacity-100 brightness-100 scale-[1.006] border-[#F4ECDC]/[0.26] bg-[#0A0A0D] shadow-[0_22px_48px_-16px_rgba(0,0,0,0.94),inset_0_1px_0_rgba(244,236,220,0.12)]"
    : "opacity-[0.28] sm:opacity-[0.26] brightness-[0.76] saturate-[0.72] scale-[0.99] border-[#F4ECDC]/[0.07] bg-[#08080A] shadow-[0_14px_30px_-18px_rgba(0,0,0,0.85)]";

  return (
    <div
      data-tile-active={isActive ? "true" : "false"}
      data-tile-stage={workStage}
      onClick={onSelect}
      className={`relative flex aspect-[5/4] w-full flex-col justify-between overflow-hidden rounded-[14px] border p-2.5 transition-[opacity,filter,transform,border-color,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:p-3.5 lg:rounded-[18px] lg:p-4 ${stateClass}`}
    >
      {/* Clean single-line window header */}
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[10.5px] font-medium tracking-[-0.015em] text-[#F4ECDC] sm:text-[12px] lg:text-[13px]">
          {meta.title}
        </span>
        <span
          className={`hidden max-w-[140px] shrink-0 truncate font-mono text-[8.5px] tabular-nums transition-colors duration-200 sm:inline lg:text-[9.5px] ${
            isActive ? "text-[#EFE6D4]" : "text-[#787066]"
          }`}
        >
          {statusText}
        </span>
      </div>

      {/* Interactive domain operation workspace */}
      <div className="relative mt-1.5 flex min-h-0 flex-1 flex-col justify-between gap-1.5 sm:mt-2">
        {children}
      </div>
    </div>
  );
}

function StudioTile({ kind, workStage, onSelect }: ActiveTileProps) {
  const armed = workStage >= 1;
  const packaged = workStage === 3;

  return (
    <ExtensionTileShell kind={kind} workStage={workStage} onSelect={onSelect}>
      <div className="relative my-auto flex flex-col gap-1 sm:gap-1.5">
        {workStage === 2 ? (
          <div className="pointer-events-none absolute inset-y-0 right-1.5 left-7 z-10 sm:right-2 sm:left-9" aria-hidden="true">
            <span
              className="absolute inset-y-0 w-[1.5px] -translate-x-1/2 bg-[#F4ECDC] shadow-[0_0_8px_rgba(244,236,220,0.65)]"
              style={PLAYHEAD_STYLE}
            />
          </div>
        ) : null}

        {STUDIO_LANES.map((lane, idx) => (
          <div
            key={lane.label}
            className={`flex h-3.5 items-center gap-1.5 rounded-[4px] border bg-[#101014] px-1.5 transition-colors duration-200 sm:h-5 sm:gap-2 sm:px-2 lg:h-6 ${
              armed && idx < 2 ? "border-[#F4ECDC]/[0.16]" : "border-[#F4ECDC]/[0.07]"
            }`}
          >
            <span className="w-5 shrink-0 font-mono text-[6.5px] text-[#847C70] sm:w-6 sm:text-[8px]">
              {lane.label}
            </span>
            <div className="relative h-2 flex-1 sm:h-3">
              <div className="absolute inset-0 flex items-center gap-[2px] opacity-25">
                {lane.heights.map((pct, i) => (
                  <span key={i} className="flex-1 rounded-full bg-[#F4ECDC]" style={{ height: `${pct}%` }} />
                ))}
              </div>
              <div className="absolute inset-0 flex items-center gap-[2px]" style={REVEAL_STYLE}>
                {lane.heights.map((pct, i) => (
                  <span key={i} className="flex-1 rounded-full bg-[#F4ECDC]" style={{ height: `${pct}%` }} />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="hidden items-center justify-between gap-2 font-mono text-[8.5px] sm:flex">
        <span
          className={`truncate rounded-full border px-2 py-0.5 transition-all duration-200 ${
            packaged
              ? "border-[#F4ECDC]/35 bg-[#F4ECDC]/12 text-[#F4ECDC]"
              : armed
                ? "border-[#F4ECDC]/15 bg-[#121216] text-[#BEB2A0]"
                : "border-transparent text-[#6E665C]"
          }`}
        >
          {packaged ? "Take_03_Master.wav · 48kHz" : armed ? "Cue_Sheet_05 · Armed" : "Idle · 3 tracks"}
        </span>
      </div>
    </ExtensionTileShell>
  );
}

function CinemaTile({ kind, workStage, onSelect }: ActiveTileProps) {
  const uid = useId().replace(/:/g, "");
  const skyId = `cinema-mono-${uid}`;
  const isActive = workStage > 0;
  const packaged = workStage === 3;

  // Switch mountain camera composition cleanly across stages 1 -> 2 -> 3
  const ridgeTransform =
    workStage <= 1
      ? "scale(1) translate(0, 0)"
      : workStage === 2
        ? "scale(1.16) translate(-16, -6)"
        : "scale(1.24) translate(-28, -9)";

  return (
    <ExtensionTileShell kind={kind} workStage={workStage} onSelect={onSelect}>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-[7px] border border-[#F4ECDC]/[0.11] bg-[#0B0C10]">
        <svg viewBox="0 0 240 96" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0C0E14" />
              <stop offset="68%" stopColor={isActive ? "#1E1C19" : "#141312"} />
              <stop offset="100%" stopColor="#08080A" />
            </linearGradient>
          </defs>
          <rect width="240" height="96" fill={`url(#${skyId})`} />
          <g style={{ transform: ridgeTransform, transformOrigin: "center", transition: "transform 480ms cubic-bezier(0.22,1,0.36,1)" }}>
            <path
              d="M0 78 L38 46 L72 58 L112 24 L152 50 L186 30 L218 52 L240 42 L240 96 L0 96 Z"
              fill="#141419"
            />
            <path
              d="M0 78 L38 46 L72 58 L112 24 L152 50 L186 30 L218 52 L240 42"
              fill="none"
              stroke={isActive ? "rgba(244,236,220,0.46)" : "rgba(244,236,220,0.16)"}
              strokeWidth="1.15"
            />
            <path d="M0 96 L0 74 L48 64 L96 76 L144 58 L194 74 L240 62 L240 96 Z" fill="#09090C" />
          </g>
        </svg>
        <div className="pointer-events-none absolute right-1.5 bottom-1 font-mono text-[7px] text-[#BEB2A0] sm:text-[8px]">
          {workStage <= 1 ? "Wide Ridge" : workStage === 2 ? "Peak Cut" : "Frame_0412.raw"}
        </div>
      </div>

      {/* Synced V1 + A1 NLE timeline tracks */}
      <div className="flex flex-col gap-1">
        <div className="flex h-1.5 items-center gap-1">
          <span className="w-[14px] font-mono text-[6px] text-[#7D756A] sm:text-[7px]">V1</span>
          <div className="relative flex h-full flex-1 gap-1 overflow-hidden">
            <div className="flex h-full w-full gap-1 opacity-25">
              <span className="h-full w-[34%] rounded-full bg-[#F4ECDC]" />
              <span className="h-full w-[30%] rounded-full bg-[#F4ECDC]" />
              <span className="h-full w-[28%] rounded-full bg-[#F4ECDC]" />
            </div>
            <div className="pointer-events-none absolute inset-0 flex gap-1" style={REVEAL_STYLE}>
              <span className="h-full w-[34%] rounded-full bg-[#F4ECDC]" />
              <span className="h-full w-[30%] rounded-full bg-[#F4ECDC]" />
              <span className="h-full w-[28%] rounded-full bg-[#F4ECDC]" />
            </div>
          </div>
        </div>
        <div className="flex h-1.5 items-center gap-1">
          <span className="w-[14px] font-mono text-[6px] text-[#7D756A] sm:text-[7px]">A1</span>
          <div className="relative h-full flex-1 overflow-hidden rounded-full bg-[#F4ECDC]/[0.10]">
            <div
              className={`h-full w-full rounded-full transition-opacity duration-200 ${
                packaged ? "bg-[#F4ECDC]" : isActive ? "bg-[#F4ECDC]/80" : "bg-[#F4ECDC]/30"
              }`}
              style={isActive ? { transform: workStage === 1 ? "scaleX(0.45)" : "scaleX(1)", transformOrigin: "left", transition: "transform 280ms ease-out" } : undefined}
            />
          </div>
        </div>
      </div>
    </ExtensionTileShell>
  );
}

function OpticsTile({ kind, workStage, onSelect }: ActiveTileProps) {
  const uid = useId().replace(/:/g, "");
  const flatSkyId = `optics-flat-${uid}`;
  const devSkyId = `optics-dev-${uid}`;
  const graded = workStage >= 2;

  return (
    <ExtensionTileShell kind={kind} workStage={workStage} onSelect={onSelect}>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-[7px] border border-[#F4ECDC]/[0.11] bg-[#0B0C10]">
        {/* Ungraded matte RAW plate */}
        <svg viewBox="0 0 240 120" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id={flatSkyId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#121317" />
              <stop offset="62%" stopColor="#1A1918" />
              <stop offset="100%" stopColor="#0C0C0E" />
            </linearGradient>
          </defs>
          <rect width="240" height="120" fill={`url(#${flatSkyId})`} />
          <path d="M0 120 L0 68 Q62 92 126 68 T240 60 L240 120 Z" fill="#17171C" />
          <path d="M0 120 L0 88 Q74 96 140 82 T240 88 L240 120 Z" fill="#101014" />
        </svg>

        {/* Developed contrast plate swept left-to-right via --work-p */}
        <div className="pointer-events-none absolute inset-0" style={REVEAL_STYLE}>
          <svg viewBox="0 0 240 120" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id={devSkyId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#090A0D" />
                <stop offset="56%" stopColor="#312D27" />
                <stop offset="100%" stopColor="#070709" />
              </linearGradient>
            </defs>
            <rect width="240" height="120" fill={`url(#${devSkyId})`} />
            <circle cx="132" cy="56" r="24" fill="rgba(244,236,220,0.24)" />
            <path d="M0 120 L0 68 Q62 92 126 68 T240 60 L240 120 Z" fill="#131318" />
            <path d="M0 68 Q62 92 126 68 T240 60" fill="none" stroke="rgba(244,236,220,0.48)" strokeWidth="1.1" />
            <path d="M0 120 L0 88 Q74 96 140 82 T240 88 L240 120 Z" fill="#060608" />
          </svg>
        </div>

        {/* Mini tonal S-curve transforming from linear to curved when grading */}
        <svg
          viewBox="0 0 36 28"
          className="pointer-events-none absolute right-1.5 bottom-1.5 h-5 w-7 rounded-[4px] border border-[#F4ECDC]/16 bg-[#08080A]/85 p-1 sm:h-6 sm:w-8"
          fill="none"
          aria-hidden="true"
        >
          <path
            d={graded ? "M3 24 C 12 23, 18 7, 33 4" : "M3 24 L 33 4"}
            stroke="#F4ECDC"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Live darkroom Exp & Tone sliders moving into calibrated position */}
      <div className="grid grid-cols-2 gap-2 font-mono text-[6.5px] text-[#8A8276] sm:text-[8px]">
        <div className="flex items-center gap-1.5">
          <span>Exp</span>
          <div className="relative h-1 flex-1 rounded-full bg-[#F4ECDC]/15">
            <span
              className="absolute top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-[#F4ECDC] transition-all duration-500 ease-out"
              style={{ left: graded ? "68%" : "22%" }}
            />
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span>Tone</span>
          <div className="relative h-1 flex-1 rounded-full bg-[#F4ECDC]/15">
            <span
              className="absolute top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-[#F4ECDC] transition-all duration-500 ease-out"
              style={{ left: graded ? "76%" : "28%" }}
            />
          </div>
        </div>
      </div>
    </ExtensionTileShell>
  );
}

function VaultTile({ kind, workStage, onSelect }: ActiveTileProps) {
  const sealed = workStage === 3;
  const rows = [
    { name: "Alpine_Cut_04.mp4", meta: sealed ? "412 MB" : "Queue" },
    { name: "Alpine_Grade.cube", meta: sealed ? "Verified" : "Queue" },
  ] as const;

  return (
    <ExtensionTileShell kind={kind} workStage={workStage} onSelect={onSelect}>
      <div className="my-auto space-y-1.5">
        {rows.map((row) => (
          <div
            key={row.name}
            className="flex items-center justify-between gap-1.5 rounded-[5px] border border-[#F4ECDC]/[0.10] bg-[#101014] px-2 py-1 font-mono text-[7px] sm:py-1.5 sm:text-[8.5px]"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={`flex h-3 w-3 shrink-0 items-center justify-center rounded-full border transition-colors duration-200 ${
                  sealed
                    ? "border-[#F4ECDC] bg-[#F4ECDC] text-[#0A0A0D]"
                    : "border-[#F4ECDC]/35 bg-transparent text-transparent"
                }`}
              >
                <Check className="h-2 w-2" strokeWidth={3} aria-hidden="true" />
              </span>
              <span className="truncate text-[#F4ECDC]">{row.name}</span>
            </div>
            <span className="hidden shrink-0 text-[#968A79] sm:inline">{row.meta}</span>
          </div>
        ))}
      </div>

      {/* E2EE sealing bar driven by --work-p */}
      <div className="space-y-1">
        <div className="h-1 w-full overflow-hidden rounded-full bg-[#F4ECDC]/12">
          <div className="h-full w-full rounded-full bg-[#F4ECDC]/90" style={SCALE_X_STYLE} />
        </div>
        <div className="hidden justify-between font-mono text-[7.5px] text-[#8A8276] sm:flex">
          <span>E2EE Archive</span>
          <span className="text-[#BEB2A0]">{sealed ? "Sealed · Ready" : workStage === 2 ? "Encrypting" : "Queued"}</span>
        </div>
      </div>
    </ExtensionTileShell>
  );
}

function CommandTile({ kind, workStage, onSelect }: ActiveTileProps) {
  const actions = [
    { label: "Drive /Releases", minStage: 1 },
    { label: "Email → Elena", minStage: 2 },
    { label: "Invoice · $180", minStage: 3 },
  ] as const;

  return (
    <ExtensionTileShell kind={kind} workStage={workStage} onSelect={onSelect}>
      <div className="my-auto space-y-1 sm:space-y-1.5">
        {actions.map((act) => {
          const done = workStage >= act.minStage;
          return (
            <div
              key={act.label}
              className={`flex items-center justify-between gap-1.5 rounded-[5px] border px-2 py-0.5 font-mono text-[7px] transition-all duration-200 sm:py-1 sm:text-[8.5px] ${
                done
                  ? "border-[#F4ECDC]/[0.20] bg-[#141418] text-[#F4ECDC]"
                  : "border-[#F4ECDC]/[0.07] bg-[#0D0D11] text-[#7D756A]"
              }`}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={`flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-full border transition-colors duration-200 sm:h-3 sm:w-3 ${
                    done ? "border-[#F4ECDC] bg-[#F4ECDC] text-[#0A0A0D]" : "border-[#F4ECDC]/30"
                  }`}
                >
                  {done ? <Check className="h-2 w-2" strokeWidth={3} aria-hidden="true" /> : null}
                </span>
                <span className="truncate">{act.label}</span>
              </div>
              <span className="hidden shrink-0 text-[7.5px] text-[#968A79] sm:inline">
                {done ? "Done" : "Wait"}
              </span>
            </div>
          );
        })}
      </div>
    </ExtensionTileShell>
  );
}

function LedgerTile({ kind, workStage, onSelect }: ActiveTileProps) {
  const posted = workStage >= 2;
  const visibleEntry = workStage >= 1;

  return (
    <ExtensionTileShell kind={kind} workStage={workStage} onSelect={onSelect}>
      <div className="flex items-baseline justify-between font-mono text-[8px] sm:text-[9.5px]">
        <span className="text-[#8A8276]">Net</span>
        <span className="font-medium tabular-nums text-[#F4ECDC]">{posted ? "$4,020" : "$4,200"}</span>
      </div>

      <div className="relative my-auto min-h-0 flex-1">
        <svg viewBox="0 0 180 68" className="h-full w-full" fill="none" aria-hidden="true">
          <path
            d="M8 52 C 40 48, 66 36, 98 34 C 128 32, 150 22, 172 16"
            stroke="rgba(244,236,220,0.22)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <g style={REVEAL_STYLE}>
            <path
              d="M8 52 C 40 48, 66 36, 98 34 C 128 32, 150 22, 172 16"
              stroke="#F4ECDC"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
        </svg>
      </div>

      <div
        className={`flex items-center justify-between rounded-[5px] border px-2 py-0.5 font-mono text-[7px] transition-all duration-200 sm:text-[8px] ${
          visibleEntry
            ? "border-[#F4ECDC]/[0.18] bg-[#121216] text-[#F4ECDC] opacity-100"
            : "border-transparent text-[#6E665C] opacity-60"
        }`}
      >
        <span className="truncate">Render &amp; Mix</span>
        <span className="shrink-0 tabular-nums">-$180</span>
      </div>
    </ExtensionTileShell>
  );
}

function ResearchTile({ kind, workStage, onSelect }: ActiveTileProps) {
  const packaged = workStage === 3;
  const bars = ["w-[92%]", "w-[78%]", "w-[86%]", "w-[68%]"] as const;

  return (
    <ExtensionTileShell kind={kind} workStage={workStage} onSelect={onSelect}>
      <div className="my-auto space-y-1.5 sm:space-y-2">
        {bars.map((wClass, idx) => (
          <div key={idx} className={`relative h-1.5 ${wClass} overflow-hidden rounded-full bg-[#F4ECDC]/12 sm:h-2`}>
            {idx === 1 || idx === 2 ? (
              <div className="h-full w-full rounded-full bg-[#F4ECDC]/85" style={REVEAL_STYLE} />
            ) : null}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between font-mono text-[7px] sm:text-[8.5px]">
        <span className={`truncate ${workStage >= 2 ? "text-[#F4ECDC]" : "text-[#787066]"}`}>
          {packaged ? "Ep05_Brief.md" : "Dolomites · 06:14 light"}
        </span>
      </div>
    </ExtensionTileShell>
  );
}

function ScriptTile({ kind, workStage, onSelect }: ActiveTileProps) {
  const beats = [
    { tc: "00:00", cue: "Open ridge", minStage: 1 },
    { tc: "00:04", cue: "VOX intro", minStage: 2 },
    { tc: "00:08", cue: "Score drop", minStage: 3 },
  ] as const;

  return (
    <ExtensionTileShell kind={kind} workStage={workStage} onSelect={onSelect}>
      <div className="my-auto space-y-1 sm:space-y-1.5">
        {beats.map((b) => {
          const lit = workStage >= b.minStage;
          return (
            <div
              key={b.tc}
              className={`flex items-center justify-between gap-2 rounded-[5px] border px-2 py-0.5 font-mono text-[7px] transition-all duration-200 sm:py-1 sm:text-[8.5px] ${
                lit
                  ? "border-[#F4ECDC]/[0.20] bg-[#141418] text-[#F4ECDC]"
                  : "border-[#F4ECDC]/[0.07] bg-[#0D0D11] text-[#7D756A]"
              }`}
            >
              <span className="tabular-nums">{b.tc}</span>
              <span className="truncate">{b.cue}</span>
            </div>
          );
        })}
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
    case "vault":
      return <VaultTile {...props} />;
    case "command":
      return <CommandTile {...props} />;
    case "ledger":
      return <LedgerTile {...props} />;
    case "research":
      return <ResearchTile {...props} />;
    case "script":
      return <ScriptTile {...props} />;
  }
}
