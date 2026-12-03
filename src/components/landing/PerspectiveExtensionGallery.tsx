"use client";

type FutureTileId =
  | "forge"
  | "ledger"
  | "vault"
  | "scholar"
  | "draft"
  | "pulse"
  | "atlas"
  | "chrono"
  | "vector";

function TbdBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-white/25 bg-[#0A0A0A]/85 px-2 py-0.5 font-mono text-[9.5px] font-medium tracking-[0.09em] text-[#F5F5F5] uppercase backdrop-blur-xs">
      TBD
    </span>
  );
}

function LiveBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#0A0A0A]/75 px-2 py-0.5 font-mono text-[9.5px] font-medium tracking-[0.06em] text-[#F5F5F5] backdrop-blur-xs">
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
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-[#0A0A0A]/95 via-[#0A0A0A]/72 to-transparent px-3 pt-7 pb-2.5 sm:px-3.5 sm:pb-3">
      <div className="min-w-0">
        <p className="truncate text-[12px] font-medium leading-tight tracking-[-0.01em] text-[#F5F5F5] sm:text-[13px]">
          {title}
        </p>
        <p className="truncate font-mono text-[9.5px] text-[#a1a1a6] sm:text-[10px]">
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
  { label: "AMB", color: "#d4d4d8", heights: [26, 34, 42, 38, 48, 44, 36, 52, 46, 40, 34, 28] },
  { label: "KYS", color: "#d4a373", heights: [40, 66, 54, 78, 86, 48, 72, 60, 84, 58, 64, 42] },
  { label: "CEL", color: "#f47266", heights: [22, 44, 64, 80, 74, 58, 46, 68, 82, 66, 44, 26] },
];

function CinemaPreviewCard() {
  return (
    <div className="relative h-[136px] w-full overflow-hidden rounded-[16px] border border-white/[0.14] bg-[#101012] shadow-[0_18px_42px_-16px_rgba(0,0,0,0.85)] sm:h-[164px] lg:h-[196px] xl:h-[220px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/cinema-preview-mountains.jpg"
        alt="Nexus Cinema timeline editor preview"
        className="h-full w-full object-cover brightness-[0.94] contrast-[1.05]"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0A]/80 via-transparent to-[#0A0A0A]/35"
        aria-hidden="true"
      />
      {/* Top Cinema HUD */}
      <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-1.5 font-mono text-[9px] text-[#F5F5F5]">
        <span className="rounded-[5px] border border-white/15 bg-[#0A0A0A]/70 px-1.5 py-0.5 tabular-nums backdrop-blur-xs">
          1080p · 30fps
        </span>
        <span className="rounded-[5px] border border-white/15 bg-[#0A0A0A]/70 px-1.5 py-0.5 backdrop-blur-xs">
          LUT · Alpine
        </span>
      </div>
      {/* Miniature multi-track timeline strip */}
      <div className="pointer-events-none absolute inset-x-3 bottom-11 flex flex-col gap-1">
        <div className="flex h-1.5 gap-1">
          <span className="w-[46%] rounded-full bg-[#F5F5F5]/75" />
          <span className="w-[34%] rounded-full bg-[#f0b54a]/80" />
        </div>
        <div className="flex h-1.5 gap-1">
          <span className="ml-[12%] w-[68%] rounded-full bg-[#9ca3af]/65" />
        </div>
      </div>
      <CardFooter title="Cinema" subtitle="Timeline Video Studio" badge="live" />
    </div>
  );
}

function OpticsPreviewCard() {
  return (
    <div className="relative h-[136px] w-full overflow-hidden rounded-[16px] border border-white/[0.14] bg-[#101012] shadow-[0_18px_42px_-16px_rgba(0,0,0,0.85)] sm:h-[164px] lg:h-[196px] xl:h-[220px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/optics-default-valley.jpg"
        alt="Nexus Optics darkroom grading preview"
        className="h-full w-full object-cover brightness-[0.95] contrast-[1.06]"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0A0A]/80 via-transparent to-[#0A0A0A]/35"
        aria-hidden="true"
      />
      {/* Top RAW telemetry + tonal histogram mini widget */}
      <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2">
        <span className="whitespace-nowrap rounded-[5px] border border-white/15 bg-[#0A0A0A]/70 px-1.5 py-0.5 font-mono text-[9px] text-[#F5F5F5] tabular-nums backdrop-blur-xs">
          RAW · +0.4 EV
        </span>
        <div className="flex h-6 w-14 items-end gap-[2px] rounded-[5px] border border-white/15 bg-[#0A0A0A]/75 px-1.5 py-1 backdrop-blur-xs">
          {[35, 62, 88, 94, 70, 56, 78, 48, 30].map((h, idx) => (
            <span
              key={idx}
              className="w-1 rounded-t-[1px] bg-[#F5F5F5]/80"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </div>
      {/* U-Point selective retouching ring */}
      <div
        className="pointer-events-none absolute top-[44%] left-[54%] flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#F5F5F5]/85 shadow-[0_0_0_4px_rgba(10,10,10,0.35)]"
        aria-hidden="true"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#f0b54a]" />
      </div>
      <CardFooter title="Optics" subtitle="Non-Destructive Darkroom" badge="live" />
    </div>
  );
}

function StudioPreviewCard() {
  return (
    <div className="relative flex h-[136px] w-full flex-col overflow-hidden rounded-[16px] border border-white/[0.14] bg-[#111114] p-3 pb-11 shadow-[0_18px_42px_-16px_rgba(0,0,0,0.85)] sm:h-[164px] sm:pb-12 lg:h-[196px] xl:h-[220px]">
      <div className="flex items-center justify-between gap-2 font-mono text-[9px] text-[#a1a1a6]">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#F5F5F5]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#ff453a]" aria-hidden="true" />
          48 kHz · Stems
        </span>
        <span className="tabular-nums text-[#F5F5F5]">00:08.4</span>
      </div>

      {/* Multi-track waveform arrange lanes + vertical red playhead contained inside */}
      <div className="relative my-auto flex flex-col gap-1.5 overflow-hidden rounded-[6px] py-0.5">
        <span
          className="pointer-events-none absolute inset-y-0 left-[58%] z-10 w-[1.5px] bg-[#ff3b30]"
          aria-hidden="true"
        />
        {STUDIO_BARS.map((lane, idx) => (
          <div
            key={lane.label}
            className={`${idx >= 2 ? "hidden sm:flex" : "flex"} h-5 items-center gap-2 rounded-[6px] border border-white/[0.08] bg-[#17171b] px-2 sm:h-6`}
          >
            <span className="w-6 shrink-0 font-mono text-[8.5px] text-[#9ca3af]">{lane.label}</span>
            <div className="flex h-3.5 flex-1 items-center gap-[2px]">
              {lane.heights.map((pct, i) => (
                <span
                  key={i}
                  className="flex-1 rounded-full"
                  style={{ height: `${pct}%`, backgroundColor: lane.color, opacity: 0.88 }}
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
    <div className="relative flex h-[136px] w-full flex-col justify-between overflow-hidden rounded-[16px] border border-white/[0.1] bg-[#121215] p-3 sm:h-[164px] lg:h-[196px] xl:h-[220px]">
      {kind === "ledger" ? (
        <div className="flex flex-1 flex-col gap-2 pt-1">
          <div className="flex items-baseline justify-between font-mono text-[10px]">
            <span className="text-[#8e8e95]">Allocation</span>
            <span className="font-medium text-[#F5F5F5] tabular-nums">$42,810</span>
          </div>
          <svg viewBox="0 0 180 62" className="h-14 w-full text-[#F5F5F5]" fill="none" aria-hidden="true">
            <path
              d="M4 50 C 28 48, 42 36, 68 38 C 94 40, 114 22, 140 18 C 156 15, 168 10, 176 8"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M4 50 C 28 48, 42 36, 68 38 C 94 40, 114 22, 140 18 C 156 15, 168 10, 176 8 L176 60 L4 60 Z"
              fill="currentColor"
              fillOpacity="0.08"
            />
          </svg>
        </div>
      ) : null}

      {kind === "scholar" ? (
        <div className="flex flex-1 flex-col gap-2 pt-1">
          <div className="flex items-center justify-between font-mono text-[9.5px] text-[#a1a1a6]">
            <span>Recall Deck</span>
            <span className="text-[#F5F5F5] tabular-nums">84%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div className="h-full w-[84%] rounded-full bg-[#F5F5F5]/80" />
          </div>
          <div className="mt-1 space-y-1.5">
            <div className="h-2 w-[82%] rounded-full bg-white/[0.16]" />
            <div className="h-2 w-[64%] rounded-full bg-white/[0.1]" />
            <div className="h-2 w-[72%] rounded-full bg-white/[0.08]" />
          </div>
        </div>
      ) : null}

      {kind === "forge" ? (
        <div className="flex flex-1 flex-col gap-1.5 pt-1 font-mono text-[9.5px]">
          <div className="flex items-center justify-between text-[#8e8e95]">
            <span>nexus-bus.ts</span>
            <span className="text-[#22c55e]">+14 −3</span>
          </div>
          <div className="rounded-[6px] border border-white/[0.06] bg-[#0A0A0A] px-2 py-1.5 text-[#a1a1a6]">
            <p className="truncate text-[#22c55e]">+ scope(&quot;optics:read&quot;)</p>
            <p className="truncate text-[#9ca3af]">&nbsp; emit(channel, payload)</p>
            <p className="truncate text-[#f0957a]">- legacySync()</p>
          </div>
        </div>
      ) : null}

      {kind === "vault" ? (
        <div className="flex flex-1 flex-col gap-2 pt-1">
          <div className="flex items-center justify-between font-mono text-[9px] text-[#8e8e95]">
            <span>AES-256-GCM</span>
            <span className="text-[#F5F5F5]">Zero-Knowledge</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className="h-7 rounded-[6px] border border-white/[0.08] bg-white/[0.04]"
              />
            ))}
          </div>
        </div>
      ) : null}

      {kind === "draft" ? (
        <div className="flex flex-1 flex-col gap-2 pt-1">
          <p className="font-literary text-[13px] text-[#F5F5F5]/85">Spatial Field Notes</p>
          <div className="space-y-1.5">
            <div className="h-1.5 w-[88%] rounded-full bg-white/[0.15]" />
            <div className="h-1.5 w-[74%] rounded-full bg-white/[0.1]" />
            <div className="h-1.5 w-[60%] rounded-full bg-white/[0.08]" />
          </div>
        </div>
      ) : null}

      {kind === "pulse" ? (
        <div className="flex flex-1 flex-col gap-2 pt-1">
          <div className="flex items-center justify-between font-mono text-[9.5px] text-[#a1a1a6]">
            <span>Recovery · HRV</span>
            <span className="text-[#F5F5F5] tabular-nums">78 ms</span>
          </div>
          <div className="flex h-12 items-end gap-1 pt-2">
            {[42, 58, 66, 52, 74, 88, 62, 79, 92, 68].map((v, idx) => (
              <span
                key={idx}
                className="flex-1 rounded-t-[2px] bg-white/[0.22]"
                style={{ height: `${v}%` }}
              />
            ))}
          </div>
        </div>
      ) : null}

      {kind === "atlas" ? (
        <div className="flex flex-1 flex-col justify-between pt-1">
          <div className="flex items-center justify-between font-mono text-[9.5px] text-[#8e8e95]">
            <span>YYZ → NRT</span>
            <span className="text-[#F5F5F5] tabular-nums">10,330 km</span>
          </div>
          <svg viewBox="0 0 180 58" className="h-12 w-full text-[#F5F5F5]" fill="none" aria-hidden="true">
            <path
              d="M16 44 Q 90 4 164 40"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray="3 3"
              strokeOpacity="0.65"
            />
            <circle cx="16" cy="44" r="3.5" fill="currentColor" />
            <circle cx="164" cy="40" r="3.5" fill="#f0b54a" />
          </svg>
        </div>
      ) : null}

      {kind === "chrono" ? (
        <div className="flex flex-1 flex-col gap-2 pt-1 font-mono text-[9.5px]">
          <div className="flex items-center justify-between text-[#8e8e95]">
            <span>Deep Block</span>
            <span className="text-[#F5F5F5] tabular-nums">45:00</span>
          </div>
          <div className="space-y-1.5">
            <div className="h-4 w-[86%] rounded-[5px] border border-white/[0.12] bg-white/[0.08]" />
            <div className="ml-4 h-4 w-[70%] rounded-[5px] border border-white/[0.08] bg-white/[0.04]" />
          </div>
        </div>
      ) : null}

      {kind === "vector" ? (
        <div className="flex flex-1 flex-col gap-1.5 pt-1">
          <div className="flex items-center justify-between font-mono text-[9.5px] text-[#8e8e95]">
            <span>Shader Graph</span>
            <span className="text-[#F5F5F5]">GLSL</span>
          </div>
          <svg viewBox="0 0 180 56" className="h-12 w-full text-[#F5F5F5]" fill="none" aria-hidden="true">
            <path d="M18 42 C 62 42, 74 14, 118 14 C 142 14, 152 28, 166 28" stroke="currentColor" strokeWidth="1.6" />
            <rect x="8" y="34" width="22" height="16" rx="4" stroke="currentColor" strokeOpacity="0.55" />
            <rect x="148" y="20" width="24" height="16" rx="4" stroke="#f0b54a" strokeOpacity="0.8" />
          </svg>
        </div>
      ) : null}

      <CardFooter title={title} subtitle={subtitle} badge="tbd" />
    </div>
  );
}

/**
 * Hero 51 receding perspective gallery wall displaying live Nexus extensions
 * (Cinema, Optics, Studio) alongside clearly marked TBD future extensions,
 * with smooth #0A0A0A edge vignettes on the lower third and right boundary.
 */
export function PerspectiveExtensionGallery() {
  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#0A0A0A] select-none"
      aria-label="Nexus extension previews gallery"
    >
      {/* 3D perspective stage angled toward the right particle canvas */}
      <div
        className="absolute inset-0 flex items-start justify-start pt-3 lg:items-center lg:pt-0"
        style={{ perspective: "1150px", perspectiveOrigin: "84% 48%" }}
      >
        <div
          className="grid w-full shrink-0 grid-cols-2 gap-3 px-4 sm:grid-cols-3 sm:gap-4 sm:px-5 lg:pr-2 lg:pl-7"
          style={{
            transform: "rotateY(18deg) rotateX(1deg) translateX(1%)",
            transformOrigin: "left center",
          }}
        >
          {/* Column 1 */}
          <div className="mt-0 flex flex-col gap-3 sm:-mt-8 sm:gap-4 lg:-mt-10">
            <div className="hidden sm:block">
              <FutureExtensionCard kind="forge" title="Forge" subtitle="Git & Local Diffs" />
            </div>
            <StudioPreviewCard />
            <FutureExtensionCard kind="ledger" title="Ledger" subtitle="Finance & Allocation" />
            <FutureExtensionCard kind="vault" title="Vault" subtitle="Encrypted Media" />
          </div>

          {/* Column 2 — Focal Hero Column */}
          <div className="mt-3 flex flex-col gap-3 sm:-mt-1 sm:gap-4 lg:-mt-2">
            <CinemaPreviewCard />
            <OpticsPreviewCard />
            <FutureExtensionCard kind="scholar" title="Scholar" subtitle="Study & Recall" />
            <FutureExtensionCard kind="draft" title="Draft" subtitle="Spatial Writing" />
          </div>

          {/* Column 3 — Receding Horizon Column */}
          <div className="hidden flex-col gap-3 sm:-mt-10 sm:flex sm:gap-4 lg:-mt-14">
            <FutureExtensionCard kind="pulse" title="Pulse" subtitle="Health Telemetry" />
            <FutureExtensionCard kind="atlas" title="Atlas" subtitle="Routes & Travel" />
            <FutureExtensionCard kind="chrono" title="Chrono" subtitle="Focus Schedule" />
            <FutureExtensionCard kind="vector" title="Vector" subtitle="Canvas & Shaders" />
          </div>
        </div>
      </div>

      {/* Right-edge #0A0A0A recession fade into the particle logo stage */}
      <div
        className="pointer-events-none absolute inset-0 hidden lg:block"
        style={{
          background:
            "linear-gradient(to right, rgba(10, 10, 10, 0) 0%, rgba(10, 10, 10, 0.06) 44%, rgba(10, 10, 10, 0.68) 74%, #0A0A0A 94%, #0A0A0A 100%)",
        }}
        aria-hidden="true"
      />

      {/* Mobile soft top seam blending into the upper particle logo */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#0A0A0A] via-[#0A0A0A]/55 to-transparent lg:hidden"
        aria-hidden="true"
      />

      {/* Lower-third #0A0A0A gradient carving clean negative space for the hero headline */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[50%] lg:h-[46%]"
        style={{
          background:
            "linear-gradient(to top, #0A0A0A 0%, #0A0A0A 28%, rgba(10, 10, 10, 0.9) 52%, rgba(10, 10, 10, 0.42) 76%, rgba(10, 10, 10, 0) 100%)",
        }}
        aria-hidden="true"
      />
    </div>
  );
}
