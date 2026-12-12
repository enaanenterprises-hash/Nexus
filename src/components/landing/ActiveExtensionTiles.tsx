"use client";

import { useId, type CSSProperties, type ReactNode } from "react";
import { GALLERY_NODE_META, type GalleryNodeId, type TileActivityState } from "./hero-gallery-data";

export interface ActiveTileProps {
  kind: GalleryNodeId;
  tileState: TileActivityState;
  onSelect?: () => void;
}

const STUDIO_LANES: ReadonlyArray<{ label: string; heights: readonly number[] }> = [
  { label: "VOX", heights: [32, 74, 92, 48, 84, 62, 30, 88, 96, 52, 70, 44] },
  { label: "SCR", heights: [40, 66, 54, 78, 86, 48, 72, 60, 84, 58, 64, 42] },
  { label: "AMB", heights: [24, 42, 58, 76, 68, 52, 40, 64, 74, 56, 42, 26] },
];

const OPTICS_HISTOGRAM = [28, 52, 78, 92, 74, 58, 72, 44, 24] as const;

const REVEAL_STYLE: CSSProperties = {
  clipPath: "inset(0 calc((1 - var(--work-p, 0)) * 100%) 0 0)",
};

const SCALE_X_STYLE: CSSProperties = {
  transform: "scaleX(var(--work-p, 0))",
  transformOrigin: "left center",
};

function ExtensionTileShell({
  kind,
  tileState,
  onSelect,
  children,
}: {
  kind: GalleryNodeId;
  tileState: TileActivityState;
  onSelect?: () => void;
  children: ReactNode;
}) {
  const meta = GALLERY_NODE_META[kind];
  const isActive = tileState === "active";

  const stateClass =
    tileState === "dimmed"
      ? "opacity-[0.32] sm:opacity-[0.30] brightness-[0.78] saturate-[0.75] scale-[0.99] border-[#F4ECDC]/[0.07] bg-[#08080A] shadow-[0_16px_34px_-18px_rgba(0,0,0,0.85)]"
      : tileState === "warming"
        ? "opacity-[0.66] brightness-95 scale-100 border-[#F4ECDC]/[0.15] bg-[#09090C] shadow-[0_18px_40px_-16px_rgba(0,0,0,0.88)]"
        : "opacity-100 brightness-100 scale-[1.008] border-[#F4ECDC]/[0.24] bg-[#0A0A0D] shadow-[0_22px_48px_-16px_rgba(0,0,0,0.94),inset_0_1px_0_rgba(244,236,220,0.10)]";

  return (
    <div
      data-tile-active={isActive ? "true" : "false"}
      data-tile-state={tileState}
      onClick={onSelect}
      className={`relative flex aspect-[5/4] w-full flex-col justify-between overflow-hidden rounded-[14px] border p-2.5 transition-[opacity,filter,transform,border-color,box-shadow,background-color] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] sm:p-3.5 lg:rounded-[18px] lg:p-4 ${stateClass}`}
    >
      {/* Clean single-line window header */}
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[10.5px] font-medium tracking-[-0.015em] text-[#F4ECDC] sm:text-[12px] lg:text-[13px]">
          {meta.title}
        </span>
        <span
          className={`hidden shrink-0 font-mono text-[8.5px] tabular-nums transition-colors duration-500 sm:inline lg:text-[9.5px] ${
            isActive ? "text-[#BEB2A0]" : "text-[#787066]"
          }`}
        >
          {isActive ? meta.metricActive : meta.metricIdle}
        </span>
      </div>

      {/* Main monochrome interactive work canvas driven by --work-p */}
      <div className="relative my-1 flex min-h-0 flex-1 flex-col justify-center sm:my-1.5">
        {children}
      </div>

      {/* Whisper-quiet single micro-caption on sm+ */}
      <div className="hidden items-center justify-between gap-2 sm:flex">
        <span
          className={`truncate font-mono text-[8.5px] tracking-[0.01em] transition-colors duration-500 lg:text-[9.5px] ${
            isActive ? "text-[#968A79]" : "text-[#635B52]"
          }`}
        >
          {meta.caption}
        </span>
        <span
          className={`h-1 w-1 shrink-0 rounded-full transition-colors duration-500 ${
            isActive ? "bg-[#F4ECDC]/75" : "bg-[#F4ECDC]/20"
          }`}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

function StudioTile({ kind, tileState, onSelect }: ActiveTileProps) {
  return (
    <ExtensionTileShell kind={kind} tileState={tileState} onSelect={onSelect}>
      <div className="flex flex-col gap-1 sm:gap-1.5">
        {STUDIO_LANES.map((lane) => (
          <div
            key={lane.label}
            className="flex h-3.5 items-center gap-1.5 rounded-[4px] border border-[#F4ECDC]/[0.07] bg-[#101014] px-1.5 sm:h-5 sm:gap-2 sm:px-2 lg:h-6"
          >
            <span className="w-5 shrink-0 font-mono text-[6.5px] text-[#7D756A] sm:w-6 sm:text-[8px]">
              {lane.label}
            </span>
            <div className="relative h-2 flex-1 sm:h-3">
              {/* Dim base waveform */}
              <div className="absolute inset-0 flex items-center gap-[2px] opacity-25">
                {lane.heights.map((pct, i) => (
                  <span key={i} className="flex-1 rounded-full bg-[#F4ECDC]" style={{ height: `${pct}%` }} />
                ))}
              </div>
              {/* Illuminated waveform revealed smoothly behind the traveling particle */}
              <div className="absolute inset-0 flex items-center gap-[2px]" style={REVEAL_STYLE}>
                {lane.heights.map((pct, i) => (
                  <span key={i} className="flex-1 rounded-full bg-[#F4ECDC]" style={{ height: `${pct}%` }} />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </ExtensionTileShell>
  );
}

function CinemaTile({ kind, tileState, onSelect }: ActiveTileProps) {
  const isActive = tileState === "active";
  const uid = useId().replace(/:/g, "");
  const skyId = `cinema-mono-${uid}`;

  return (
    <ExtensionTileShell kind={kind} tileState={tileState} onSelect={onSelect}>
      <div className="flex h-full flex-col justify-between gap-1.5">
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-[7px] border border-[#F4ECDC]/[0.10] bg-[#0B0C10]">
          <svg viewBox="0 0 240 96" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0D0F14" />
                <stop offset="68%" stopColor={isActive ? "#1D1B18" : "#141312"} />
                <stop offset="100%" stopColor="#08080A" />
              </linearGradient>
            </defs>
            <rect width="240" height="96" fill={`url(#${skyId})`} />
            <path
              d="M0 78 L38 46 L72 58 L112 24 L152 50 L186 30 L218 52 L240 42 L240 96 L0 96 Z"
              fill="#141419"
            />
            <path
              d="M0 78 L38 46 L72 58 L112 24 L152 50 L186 30 L218 52 L240 42"
              fill="none"
              stroke={isActive ? "rgba(244,236,220,0.42)" : "rgba(244,236,220,0.16)"}
              strokeWidth="1.1"
            />
            <path d="M0 96 L0 74 L48 64 L96 76 L144 58 L194 74 L240 62 L240 96 Z" fill="#09090C" />
          </svg>
        </div>

        {/* Monochrome V1 + progressive A1 sync track */}
        <div className="flex flex-col gap-1">
          <div className="flex h-1 items-center gap-1 sm:h-1.5">
            <span className="w-[14px] font-mono text-[6px] text-[#7D756A] sm:text-[7px]">V1</span>
            <span className="h-full w-[40%] rounded-full bg-[#F4ECDC]/55" />
            <span className="h-full w-[32%] rounded-full bg-[#BEB2A0]/35" />
          </div>
          <div className="flex h-1 items-center gap-1 sm:h-1.5">
            <span className="w-[14px] font-mono text-[6px] text-[#7D756A] sm:text-[7px]">A1</span>
            <div className="relative h-full flex-1 overflow-hidden rounded-full bg-[#F4ECDC]/[0.10]">
              <div className="h-full w-full rounded-full bg-[#F4ECDC]/85" style={SCALE_X_STYLE} />
            </div>
          </div>
        </div>
      </div>
    </ExtensionTileShell>
  );
}

function OpticsTile({ kind, tileState, onSelect }: ActiveTileProps) {
  const uid = useId().replace(/:/g, "");
  const flatSkyId = `optics-flat-${uid}`;
  const devSkyId = `optics-dev-${uid}`;

  return (
    <ExtensionTileShell kind={kind} tileState={tileState} onSelect={onSelect}>
      <div className="relative h-full w-full overflow-hidden rounded-[7px] border border-[#F4ECDC]/[0.10] bg-[#0B0C10]">
        {/* Ungraded matte RAW plate (base) */}
        <svg viewBox="0 0 240 120" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id={flatSkyId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#121317" />
              <stop offset="62%" stopColor="#191817" />
              <stop offset="100%" stopColor="#0C0C0E" />
            </linearGradient>
          </defs>
          <rect width="240" height="120" fill={`url(#${flatSkyId})`} />
          <circle cx="132" cy="60" r="20" fill="rgba(244,236,220,0.06)" />
          <path d="M0 120 L0 68 Q62 92 126 68 T240 60 L240 120 Z" fill="#16161B" />
          <path d="M0 120 L0 88 Q74 96 140 82 T240 88 L240 120 Z" fill="#101014" />
        </svg>

        {/* Developed high-contrast monochrome plate revealed by --work-p */}
        <div className="pointer-events-none absolute inset-0" style={REVEAL_STYLE}>
          <svg viewBox="0 0 240 120" preserveAspectRatio="none" className="h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id={devSkyId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#090A0D" />
                <stop offset="56%" stopColor="#262420" />
                <stop offset="100%" stopColor="#08080A" />
              </linearGradient>
            </defs>
            <rect width="240" height="120" fill={`url(#${devSkyId})`} />
            <circle cx="132" cy="60" r="24" fill="rgba(244,236,220,0.18)" />
            <path d="M0 120 L0 68 Q62 92 126 68 T240 60 L240 120 Z" fill="#121216" />
            <path
              d="M0 68 Q62 92 126 68 T240 60"
              fill="none"
              stroke="rgba(244,236,220,0.34)"
              strokeWidth="1"
            />
            <path d="M0 120 L0 88 Q74 96 140 82 T240 88 L240 120 Z" fill="#070709" />
          </svg>
        </div>

        {/* Minimal corner luminance histogram */}
        <div className="pointer-events-none absolute top-1.5 right-1.5 flex h-4 w-10 items-end gap-[2px] rounded-[4px] border border-[#F4ECDC]/12 bg-[#08080A]/85 px-1 py-0.5 sm:h-5 sm:w-12">
          {OPTICS_HISTOGRAM.map((h, i) => (
            <span key={i} className="flex-1 rounded-t-[1px] bg-[#F4ECDC]/75" style={{ height: `${h}%` }} />
          ))}
        </div>
      </div>
    </ExtensionTileShell>
  );
}

function CommandTile({ kind, tileState, onSelect }: ActiveTileProps) {
  return (
    <ExtensionTileShell kind={kind} tileState={tileState} onSelect={onSelect}>
      <div className="space-y-2 sm:space-y-2.5">
        <div className="relative flex items-center justify-between gap-1 font-mono text-[7px] sm:text-[8.5px]">
          <div className="pointer-events-none absolute inset-x-3 top-1/2 h-[1.5px] -translate-y-1/2 bg-[#F4ECDC]/12">
            <div className="h-full w-full bg-[#F4ECDC]/80" style={SCALE_X_STYLE} />
          </div>
          {["Audio", "Cut", "Publish"].map((step, i) => (
            <span
              key={step}
              className={`relative z-10 rounded-full border px-1.5 py-0.5 sm:px-2 ${
                i === 0
                  ? "border-[#F4ECDC]/35 bg-[#151519] text-[#F4ECDC]"
                  : "border-[#F4ECDC]/14 bg-[#101014] text-[#BEB2A0]"
              }`}
            >
              {step}
            </span>
          ))}
        </div>

        <div className="flex items-center justify-between rounded-[6px] border border-[#F4ECDC]/[0.08] bg-[#101014] px-2 py-1 font-mono text-[7.5px] text-[#968A79] sm:text-[8.5px]">
          <span className="truncate">14:00 · Release Review</span>
          <span className="shrink-0 text-[#BEB2A0]">Auto</span>
        </div>
      </div>
    </ExtensionTileShell>
  );
}

function ResearchTile({ kind, tileState, onSelect }: ActiveTileProps) {
  const lines = ["w-[92%]", "w-[78%]", "w-[86%]", "w-[64%]"] as const;
  return (
    <ExtensionTileShell kind={kind} tileState={tileState} onSelect={onSelect}>
      <div className="space-y-1.5 sm:space-y-2">
        {lines.map((wClass, idx) => (
          <div key={idx} className={`relative h-1.5 ${wClass} overflow-hidden rounded-full bg-[#F4ECDC]/12 sm:h-2`}>
            {idx === 1 || idx === 2 ? (
              <div className="h-full w-full rounded-full bg-[#F4ECDC]/80" style={REVEAL_STYLE} />
            ) : null}
          </div>
        ))}
        <p className="hidden pt-0.5 font-mono text-[8px] text-[#8A8073] sm:block">3 citations · verified</p>
      </div>
    </ExtensionTileShell>
  );
}

function VaultTile({ kind, tileState, onSelect }: ActiveTileProps) {
  return (
    <ExtensionTileShell kind={kind} tileState={tileState} onSelect={onSelect}>
      <div className="space-y-1 sm:space-y-1.5">
        <div className="rounded-[5px] border border-[#F4ECDC]/[0.12] bg-[#101014] px-2 py-1 font-mono text-[7.5px] sm:py-1.5 sm:text-[8.5px]">
          <div className="flex items-center justify-between gap-2 text-[#F4ECDC]">
            <span className="truncate">Alpine_Cut.mp4</span>
            <span className="shrink-0 text-[#968A79]">E2EE</span>
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#F4ECDC]/12">
            <div className="h-full w-full rounded-full bg-[#F4ECDC]/85" style={SCALE_X_STYLE} />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-[5px] border border-[#F4ECDC]/[0.07] bg-[#0D0D11] px-2 py-1 font-mono text-[7.5px] text-[#7D756A] sm:text-[8.5px]">
          <span className="truncate">Take_03.wav</span>
          <span className="shrink-0">48 kHz</span>
        </div>
      </div>
    </ExtensionTileShell>
  );
}

function LedgerTile({ kind, tileState, onSelect }: ActiveTileProps) {
  return (
    <ExtensionTileShell kind={kind} tileState={tileState} onSelect={onSelect}>
      <div className="relative flex h-full items-center">
        <svg viewBox="0 0 180 86" className="h-12 w-full sm:h-18 lg:h-20" fill="none" aria-hidden="true">
          <path
            d="M8 68 C 36 64, 52 50, 78 50 C 106 50, 124 30, 172 16"
            stroke="rgba(244,236,220,0.22)"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <svg
          viewBox="0 0 180 86"
          className="pointer-events-none absolute inset-y-0 left-0 h-12 w-full sm:h-18 lg:h-20"
          fill="none"
          style={REVEAL_STYLE}
          aria-hidden="true"
        >
          <path
            d="M8 68 C 36 64, 52 50, 78 50 C 106 50, 124 30, 172 16"
            stroke="#F4ECDC"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M8 68 C 36 64, 52 50, 78 50 C 106 50, 124 30, 172 16 L172 80 L8 80 Z"
            fill="rgba(244,236,220,0.10)"
          />
        </svg>
      </div>
    </ExtensionTileShell>
  );
}

function ForgeTile({ kind, tileState, onSelect }: ActiveTileProps) {
  return (
    <ExtensionTileShell kind={kind} tileState={tileState} onSelect={onSelect}>
      <div className="space-y-0.5 rounded-[7px] border border-[#F4ECDC]/[0.08] bg-[#060608] px-2 py-1.5 font-mono text-[7px] text-[#8F8578] sm:px-2.5 sm:py-2 sm:text-[8.5px]">
        <p className="truncate text-[#BEB2A0]">+ scope(&quot;optics:read&quot;)</p>
        <div className="relative overflow-hidden">
          <p className="truncate text-[#787066]">emit(&quot;cinema:sync&quot;, stem)</p>
          <p className="pointer-events-none absolute inset-0 truncate text-[#F4ECDC]" style={REVEAL_STYLE}>
            emit(&quot;cinema:sync&quot;, stem)
          </p>
        </div>
        <p className="truncate text-[#787066]">- legacySync()</p>
        <p className="hidden truncate text-[#BEB2A0] sm:block">+ verifyCapability(node)</p>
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
