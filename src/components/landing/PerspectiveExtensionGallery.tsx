"use client";

import type { ReactNode } from "react";

type FutureTileId = "forge" | "ledger" | "scholar" | "pulse" | "atlas";

function TbdBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-[#F4ECDC]/22 bg-[#1B1512]/88 px-2.5 py-0.5 font-mono text-[9.5px] font-medium tracking-[0.09em] text-[#F4ECDC] uppercase sm:text-[10px]">
      TBD
    </span>
  );
}

function LiveBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F4ECDC]/22 bg-[#1B1512]/88 px-2.5 py-0.5 font-mono text-[9.5px] font-medium tracking-[0.06em] text-[#F4ECDC] sm:text-[10px]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" aria-hidden="true" />
      <span>Live</span>
    </span>
  );
}

function CardFooter({
  title,
  subtitle,
  badge,
}: {
  title: string;
  subtitle: string;
  badge: "live" | "tbd";
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-[#1B1512]/96 via-[#1B1512]/74 to-transparent px-3.5 pt-8 pb-3 sm:px-4 sm:pt-10 sm:pb-3.5 lg:px-5 lg:pb-4">
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium leading-tight tracking-[-0.01em] text-[#F4ECDC] sm:text-[14.5px] lg:text-[15.5px]">
          {title}
        </p>
        <p className="mt-0.5 truncate font-mono text-[9.5px] text-[#BEB2A0] sm:text-[10.5px] lg:text-[11px]">
          {subtitle}
        </p>
      </div>
      {badge === "live" ? <LiveBadge /> : <TbdBadge />}
    </div>
  );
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

function CinemaPreviewCard() {
  return (
    <div className="relative aspect-[5/4] w-full overflow-hidden rounded-[16px] border border-[#F4ECDC]/[0.13] bg-[#221B17] shadow-[0_22px_48px_-18px_rgba(0,0,0,0.85)] lg:rounded-[20px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/cinema-preview-mountains.jpg"
        alt="Nexus Cinema timeline editor preview"
        className="h-full w-full object-cover brightness-[0.94] contrast-[1.05]"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B1512]/82 via-transparent to-[#1B1512]/38"
        aria-hidden="true"
      />
      {/* Top Cinema HUD */}
      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-1.5 font-mono text-[8.5px] text-[#F4ECDC] sm:inset-x-4 sm:top-3.5 sm:text-[9.5px] lg:text-[10.5px]">
        <span className="whitespace-nowrap rounded-[6px] border border-[#F4ECDC]/16 bg-[#1B1512]/85 px-2 py-0.5 tabular-nums">
          1080p · 30fps
        </span>
        <span className="whitespace-nowrap rounded-[6px] border border-[#F4ECDC]/16 bg-[#1B1512]/85 px-2 py-0.5">
          LUT · Alpine
        </span>
      </div>
      {/* Multi-track timeline strip */}
      <div className="pointer-events-none absolute inset-x-3.5 bottom-12 flex flex-col gap-1.5 sm:inset-x-4 sm:bottom-14 lg:inset-x-5 lg:bottom-16">
        <div className="flex h-2 gap-1.5 lg:h-2.5">
          <span className="w-[46%] rounded-full bg-[#F4ECDC]/80" />
          <span className="w-[34%] rounded-full bg-[#f0b54a]/85" />
        </div>
        <div className="flex h-2 gap-1.5 lg:h-2.5">
          <span className="ml-[12%] w-[68%] rounded-full bg-[#BEB2A0]/65" />
        </div>
      </div>
      <CardFooter title="Cinema" subtitle="Timeline Video Studio" badge="live" />
    </div>
  );
}

function OpticsPreviewCard() {
  return (
    <div className="relative aspect-[5/4] w-full overflow-hidden rounded-[16px] border border-[#F4ECDC]/[0.13] bg-[#221B17] shadow-[0_22px_48px_-18px_rgba(0,0,0,0.85)] lg:rounded-[20px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/optics-default-valley.jpg"
        alt="Nexus Optics darkroom grading preview"
        className="h-full w-full object-cover brightness-[0.95] contrast-[1.06]"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B1512]/82 via-transparent to-[#1B1512]/38"
        aria-hidden="true"
      />
      {/* Top RAW telemetry + tonal histogram mini widget */}
      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2 sm:inset-x-4 sm:top-3.5">
        <span className="whitespace-nowrap rounded-[6px] border border-[#F4ECDC]/16 bg-[#1B1512]/85 px-2 py-0.5 font-mono text-[8.5px] text-[#F4ECDC] tabular-nums sm:text-[9.5px] lg:text-[10.5px]">
          RAW · +0.4 EV
        </span>
        <div className="flex h-6 w-14 items-end gap-[2px] rounded-[6px] border border-[#F4ECDC]/16 bg-[#1B1512]/88 px-1.5 py-1 sm:h-7 sm:w-16 lg:h-8 lg:w-20">
          {[35, 62, 88, 94, 70, 56, 78, 48, 30].map((h, idx) => (
            <span
              key={idx}
              className="flex-1 rounded-t-[1px] bg-[#F4ECDC]/82"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </div>
      {/* U-Point selective retouching ring */}
      <div
        className="pointer-events-none absolute top-[44%] left-[52%] flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#F4ECDC]/85 shadow-[0_0_0_5px_rgba(27,21,18,0.38)] sm:h-10 sm:w-10 lg:h-11 lg:w-11"
        aria-hidden="true"
      >
        <span className="h-2 w-2 rounded-full bg-[#f0b54a]" />
      </div>
      <CardFooter title="Optics" subtitle="Non-Destructive Darkroom" badge="live" />
    </div>
  );
}

function StudioPreviewCard() {
  return (
    <div className="relative flex aspect-[5/4] w-full flex-col overflow-hidden rounded-[16px] border border-[#F4ECDC]/[0.13] bg-[#221B17] p-3.5 pb-12 shadow-[0_22px_48px_-18px_rgba(0,0,0,0.85)] sm:p-4 sm:pb-14 lg:rounded-[20px] lg:p-5 lg:pb-16">
      <div className="flex items-center justify-between gap-2 font-mono text-[9px] text-[#BEB2A0] sm:text-[10px] lg:text-[10.5px]">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#F4ECDC]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#ff453a]" aria-hidden="true" />
          48 kHz · Stems
        </span>
        <span className="tabular-nums text-[#F4ECDC]">00:08.4</span>
      </div>

      {/* Multi-track waveform arrange lanes + vertical red playhead contained strictly inside */}
      <div className="relative my-auto flex flex-col gap-1.5 overflow-hidden rounded-[8px] py-1 sm:gap-2">
        <span
          className="pointer-events-none absolute inset-y-0 left-[58%] z-10 w-[1.5px] bg-[#ff3b30]"
          aria-hidden="true"
        />
        {STUDIO_BARS.map((lane, idx) => (
          <div
            key={lane.label}
            className={`${
              idx === 3 ? "hidden sm:flex" : "flex"
            } h-6 items-center gap-2 rounded-[7px] border border-[#F4ECDC]/[0.09] bg-[#241D18] px-2.5 sm:h-7 lg:h-9`}
          >
            <span className="w-7 shrink-0 font-mono text-[8.5px] text-[#BEB2A0] sm:text-[9px] lg:text-[10px]">
              {lane.label}
            </span>
            <div className="flex h-3.5 flex-1 items-center gap-[2.5px] sm:h-4 lg:h-5">
              {lane.heights.map((pct, i) => (
                <span
                  key={i}
                  className="flex-1 rounded-full"
                  style={{ height: `${pct}%`, backgroundColor: lane.color, opacity: 0.9 }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      <CardFooter title="Studio" subtitle="Multi-Track Stems" badge="live" />
    </div>
  );
}

function FutureExtensionCard({
  kind,
  title,
  subtitle,
}: {
  kind: FutureTileId;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="relative flex aspect-[5/4] w-full flex-col justify-between overflow-hidden rounded-[16px] border border-[#F4ECDC]/[0.13] bg-[#241D18] p-3.5 pb-12 shadow-[0_22px_48px_-18px_rgba(0,0,0,0.85)] sm:p-4 sm:pb-14 lg:rounded-[20px] lg:p-5 lg:pb-16">
      {kind === "ledger" ? (
        <div className="flex flex-1 flex-col justify-between pt-0.5">
          <div className="flex items-baseline justify-between font-mono text-[10px] sm:text-[11px] lg:text-[12px]">
            <span className="text-[#968A79]">Allocation</span>
            <span className="font-medium text-[#F4ECDC] tabular-nums">$42,810</span>
          </div>
          <svg viewBox="0 0 180 86" className="my-auto h-16 w-full text-[#F4ECDC] sm:h-24 lg:h-32" fill="none" aria-hidden="true">
            <path
              d="M4 70 C 28 66, 42 48, 68 50 C 94 52, 114 28, 140 22 C 156 18, 168 12, 176 10"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M4 70 C 28 66, 42 48, 68 50 C 94 52, 114 28, 140 22 C 156 18, 168 12, 176 10 L176 82 L4 82 Z"
              fill="#f0b54a"
              fillOpacity="0.12"
            />
          </svg>
        </div>
      ) : null}

      {kind === "scholar" ? (
        <div className="flex flex-1 flex-col justify-between pt-0.5">
          <div className="flex items-center justify-between font-mono text-[10px] text-[#BEB2A0] sm:text-[11px] lg:text-[12px]">
            <span>Recall Deck</span>
            <span className="text-[#F4ECDC] tabular-nums">84%</span>
          </div>
          <div className="my-auto space-y-2.5 lg:space-y-3">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#F4ECDC]/[0.09]">
              <div className="h-full w-[84%] rounded-full bg-[#F4ECDC]/85" />
            </div>
            <div className="space-y-2 pt-1">
              <div className="h-2.5 w-[86%] rounded-full bg-[#F4ECDC]/[0.16]" />
              <div className="h-2.5 w-[66%] rounded-full bg-[#F4ECDC]/[0.11]" />
              <div className="h-2.5 w-[74%] rounded-full bg-[#F4ECDC]/[0.08]" />
              <div className="hidden h-2.5 w-[54%] rounded-full bg-[#F4ECDC]/[0.06] sm:block" />
            </div>
          </div>
        </div>
      ) : null}

      {kind === "forge" ? (
        <div className="flex flex-1 flex-col justify-between pt-0.5 font-mono text-[9.5px] sm:text-[10.5px] lg:text-[11.5px]">
          <div className="flex items-center justify-between text-[#968A79]">
            <span>nexus-bus.ts</span>
            <span className="text-[#22c55e]">+14 −3</span>
          </div>
          <div className="my-auto space-y-1 rounded-[10px] border border-[#F4ECDC]/[0.08] bg-[#1B1512] px-3 py-2 text-[#BEB2A0] sm:py-2.5 lg:py-3">
            <p className="truncate text-[#22c55e]">+ scope(&quot;optics:read&quot;)</p>
            <p className="truncate text-[#BEB2A0]">&nbsp; emit(channel, payload)</p>
            <p className="truncate text-[#f0957a]">- legacySync()</p>
            <p className="hidden truncate text-[#22c55e] sm:block">+ verifyCapability(node)</p>
            <p className="hidden truncate text-[#968A79] lg:block">&nbsp; commitRoute()</p>
          </div>
        </div>
      ) : null}

      {kind === "pulse" ? (
        <div className="flex flex-1 flex-col justify-between pt-0.5">
          <div className="flex items-center justify-between font-mono text-[10px] text-[#BEB2A0] sm:text-[11px] lg:text-[12px]">
            <span>Recovery · HRV</span>
            <span className="text-[#F4ECDC] tabular-nums">78 ms</span>
          </div>
          <div className="my-auto flex h-16 items-end gap-1.5 pt-2 sm:h-24 lg:h-32">
            {[42, 58, 66, 52, 74, 88, 62, 79, 92, 68].map((v, idx) => (
              <span
                key={idx}
                className="flex-1 rounded-t-[3px] bg-[#F4ECDC]/[0.24]"
                style={{ height: `${v}%` }}
              />
            ))}
          </div>
        </div>
      ) : null}

      {kind === "atlas" ? (
        <div className="flex flex-1 flex-col justify-between pt-0.5">
          <div className="flex items-center justify-between font-mono text-[10px] text-[#968A79] sm:text-[11px] lg:text-[12px]">
            <span>YYZ → NRT</span>
            <span className="text-[#F4ECDC] tabular-nums">10,330 km</span>
          </div>
          <svg viewBox="0 0 180 86" className="my-auto h-16 w-full text-[#F4ECDC] sm:h-24 lg:h-32" fill="none" aria-hidden="true">
            <path
              d="M16 64 Q 90 8 164 56"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeDasharray="3.5 3.5"
              strokeOpacity="0.68"
            />
            <circle cx="16" cy="64" r="4.2" fill="currentColor" />
            <circle cx="164" cy="56" r="4.2" fill="#f0b54a" />
          </svg>
        </div>
      ) : null}

      <CardFooter title={title} subtitle={subtitle} badge="tbd" />
    </div>
  );
}

const COPIES = [0, 1, 2] as const;
const CARD_SLOT_CLASS = "w-[228px] shrink-0 sm:w-[276px] lg:w-[368px] xl:w-[432px]";

type RowTileSpec =
  | { type: "cinema"; marker?: string }
  | { type: "optics"; marker?: string }
  | { type: "studio"; marker?: string }
  | { type: "future"; kind: FutureTileId; title: string; subtitle: string; marker?: string };

const ROW_CONFIGS: Record<1 | 2, readonly RowTileSpec[]> = {
  1: [
    { type: "cinema", marker: "row1-cinema" },
    { type: "studio", marker: "row1-studio" },
    { type: "future", kind: "ledger", title: "Ledger", subtitle: "Finance & Allocation", marker: "row1-ledger" },
    { type: "future", kind: "atlas", title: "Atlas", subtitle: "Routes & Travel" },
  ],
  2: [
    { type: "optics", marker: "row2-optics" },
    { type: "future", kind: "forge", title: "Forge", subtitle: "Git & Local Diffs" },
    { type: "future", kind: "scholar", title: "Scholar", subtitle: "Study & Recall" },
    { type: "future", kind: "pulse", title: "Pulse", subtitle: "Health Telemetry" },
  ],
};

function renderTile(tile: RowTileSpec): ReactNode {
  if (tile.type === "cinema") return <CinemaPreviewCard />;
  if (tile.type === "optics") return <OpticsPreviewCard />;
  if (tile.type === "studio") return <StudioPreviewCard />;
  return <FutureExtensionCard kind={tile.kind} title={tile.title} subtitle={tile.subtitle} />;
}

function renderRowSet(rowIndex: 1 | 2, copyIndex: number): ReactNode {
  return (
    <div
      key={copyIndex}
      aria-hidden={copyIndex > 0 ? true : undefined}
      className="flex shrink-0 gap-3.5 pr-3.5 sm:gap-4 sm:pr-4 lg:gap-5 lg:pr-5"
    >
      {ROW_CONFIGS[rowIndex].map((tile, idx) => (
        <div
          key={`${rowIndex}-${copyIndex}-${idx}`}
          className={CARD_SLOT_CLASS}
          data-gallery-card={copyIndex === 0 && tile.marker ? tile.marker : undefined}
        >
          {renderTile(tile)}
        </div>
      ))}
    </div>
  );
}

/**
 * Simplified 2-row receding perspective gallery wall displaying large 5:4
 * live Nexus extensions (Cinema, Studio, Optics) and clearly badged TBD future extensions.
 */
export function PerspectiveExtensionGallery() {
  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#1B1512] select-none [contain:layout_style_paint]"
      aria-label="Nexus extension previews gallery"
    >
      {/* 3D perspective stage angled toward the right particle canvas */}
      <div
        className="absolute inset-0 flex items-start justify-start"
        style={{ perspective: "1200px", perspectiveOrigin: "84% 48%" }}
      >
        <div
          className="-ml-6 flex w-full shrink-0 flex-col gap-3.5 pt-1 sm:-ml-6 sm:gap-4 sm:pt-2 lg:-ml-8 lg:gap-5 lg:pt-5 xl:pt-6"
          style={{
            transform: "rotateY(16deg) rotateX(1deg)",
            transformOrigin: "left center",
          }}
        >
          {/* Row 1 — Glides LEFT */}
          <div data-gallery-row="1" className="gallery-row-left flex w-max" style={{ animationDelay: "-16s" }}>
            {COPIES.map((copyIndex) => renderRowSet(1, copyIndex))}
          </div>

          {/* Row 2 — Glides RIGHT */}
          <div data-gallery-row="2" className="gallery-row-right flex w-max" style={{ animationDelay: "-86s" }}>
            {COPIES.map((copyIndex) => renderRowSet(2, copyIndex))}
          </div>
        </div>
      </div>

      {/* Right-edge #1B1512 recession fade pushed right so large 5:4 previews shine */}
      <div
        className="pointer-events-none absolute inset-0 hidden lg:block"
        style={{
          background:
            "linear-gradient(to right, rgba(27, 21, 18, 0) 0%, rgba(27, 21, 18, 0.04) 60%, rgba(27, 21, 18, 0.52) 80%, #1B1512 94%, #1B1512 100%)",
        }}
        aria-hidden="true"
      />

      {/* Mobile top edge feather so the gallery emerges smoothly below the top-right Welcome menu */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[#1B1512] via-[#1B1512]/45 to-transparent lg:hidden"
        aria-hidden="true"
      />

      {/* Mobile lower #1B1512 negative space carving clean room for headline + waitlist inside the gallery */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] lg:hidden"
        style={{
          background:
            "linear-gradient(to top, #1B1512 0%, #1B1512 36%, rgba(27, 21, 18, 0.92) 56%, rgba(27, 21, 18, 0.46) 78%, rgba(27, 21, 18, 0) 100%)",
        }}
        aria-hidden="true"
      />

      {/* Desktop lower #1B1512 fade carving bottom-left headline & waitlist space */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[44%] lg:block"
        style={{
          background:
            "linear-gradient(to top, #1B1512 0%, #1B1512 20%, rgba(27, 21, 18, 0.86) 48%, rgba(27, 21, 18, 0.36) 76%, rgba(27, 21, 18, 0) 100%)",
        }}
        aria-hidden="true"
      />
    </div>
  );
}
