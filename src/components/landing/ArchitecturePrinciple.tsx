"use client";

import { useState } from "react";
import { ArchitectureFieldCanvas } from "./OpticalCanvases";

const COMMAND_HORIZON_NODES = [
  { label: "Calendar", xFrac: 0.16 },
  { label: "Mail", xFrac: 0.33 },
  { label: "Code", xFrac: 0.5 },
  { label: "Music", xFrac: 0.67 },
  { label: "Rules", xFrac: 0.84 },
] as const;

const NODE_HORIZON_PORTALS = [
  { monogram: "St", label: "Studio", xFrac: 0.15 },
  { monogram: "Re", label: "Research", xFrac: 0.38 },
  { monogram: "Sd", label: "Study", xFrac: 0.62 },
  { monogram: "Lg", label: "Ledger", xFrac: 0.85 },
] as const;

export function ArchitecturePrinciple() {
  const [aiEnabled, setAiEnabled] = useState(true);

  return (
    <section
      id="architecture"
      className="scroll-mt-24 border-b border-[#F4ECDC]/[0.08] bg-[#130E0C] px-6 py-24 sm:px-10 lg:px-14 lg:py-32"
      aria-label="Deterministic architecture principle"
    >
      <div className="mx-auto max-w-[1280px]">
        {/* Centered Monumental Header + Segmented Mode Switch */}
        <div className="mx-auto max-w-[700px] text-center">
          <h2 className="font-editorial text-[clamp(2.4rem,4.8vw,4.15rem)] font-medium leading-[1.04] tracking-[-0.036em] text-[#F4ECDC] [text-wrap:balance]">
            Intelligence optional. Foundation unbreakable.
          </h2>
          <p className="font-literary mt-4 text-[17.5px] leading-[1.6] text-[#BEB2A0]">
            Pause Network AI—Command and every Node never flinch.
          </p>

          <div
            role="group"
            aria-label="Architecture mode"
            className="mt-7 inline-flex max-w-full items-center rounded-full border border-[#F4ECDC]/[0.12] bg-[#201814] p-1"
          >
            <button
              type="button"
              aria-pressed={aiEnabled}
              onClick={() => setAiEnabled(true)}
              className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[12.5px] font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4ECDC]/75 sm:gap-2 sm:px-5 sm:text-[13.5px] ${
                aiEnabled ? "bg-[#F4ECDC] text-[#130E0C]" : "text-[#BEB2A0] hover:text-[#F4ECDC]"
              }`}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#f0b54a]" aria-hidden="true" />
              Network AI · On
            </button>
            <button
              type="button"
              aria-pressed={!aiEnabled}
              onClick={() => setAiEnabled(false)}
              className={`inline-flex min-h-[40px] cursor-pointer items-center whitespace-nowrap rounded-full px-3.5 text-[12.5px] font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4ECDC]/75 sm:px-5 sm:text-[13.5px] ${
                !aiEnabled ? "bg-[#F4ECDC] text-[#130E0C]" : "text-[#BEB2A0] hover:text-[#F4ECDC]"
              }`}
            >
              Core Only · Zero AI
            </button>
          </div>
        </div>

        {/* Monumental Full-Bleed 3-Horizon Cutaway Theater */}
        <div className="relative mx-auto mt-10 h-[460px] max-w-[1200px] overflow-hidden rounded-[24px] border border-[#F4ECDC]/[0.11] bg-[#130E0C] sm:h-[520px]">
          <div className="pointer-events-none absolute inset-0">
            <ArchitectureFieldCanvas aiEnabled={aiEnabled} />
          </div>

          {/* ─── Upper Horizon Labels: Network (24k Gold ONLY) ─── */}
          <div className="pointer-events-none absolute inset-x-0 top-[6%] flex items-center justify-between gap-4 px-5 sm:px-8">
            <div className="flex items-center gap-2.5">
              <span
                className={`text-[14px] font-medium transition-colors duration-300 sm:text-[15px] ${
                  aiEnabled ? "text-[#F4ECDC]" : "text-[#968A79]"
                }`}
              >
                Network
              </span>
              <span className="text-[12px] text-[#968A79]">Optional AI</span>
            </div>

            {aiEnabled ? (
              <span className="inline-flex items-center gap-2 text-[11.5px] font-medium text-[#ffd99a] sm:text-[12.5px]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#f0b54a]" aria-hidden="true" />
                Active on demand
              </span>
            ) : (
              <span className="font-mono text-[11.5px] font-medium text-[#968A79] tabular-nums sm:text-[12.5px]">
                Paused · $0 AI cost
              </span>
            )}
          </div>

          {/* ─── Middle Horizon Labels: Command (Always Champagne-Off-White) ─── */}
          <div className="pointer-events-none absolute inset-x-0 top-[41%] flex items-center justify-between gap-4 px-5 sm:px-8">
            <span className="text-[14px] font-medium text-[#F4ECDC] sm:text-[15px]">Command</span>
            <span className="inline-flex items-center gap-2 font-mono text-[11.5px] font-medium text-[#DCD0BD] tabular-nums sm:text-[12.5px]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" aria-hidden="true" />
              Always running · $0
            </span>
          </div>

          <div
            className="pointer-events-none absolute inset-x-0 top-[60%]"
            aria-hidden="true"
          >
            {COMMAND_HORIZON_NODES.map((item) => (
              <span
                key={item.label}
                style={{ left: `${item.xFrac * 100}%` }}
                className="absolute -translate-x-1/2 rounded-full border border-[#F4ECDC]/[0.13] bg-[#201814]/90 px-2 py-0.5 text-[10.5px] font-medium text-[#DCD0BD] backdrop-blur-sm sm:px-3 sm:py-1 sm:text-[12px]"
              >
                {item.label}
              </span>
            ))}
          </div>

          {/* ─── Lower Horizon Labels: Nodes (Always Champagne-Off-White) ─── */}
          <div className="pointer-events-none absolute inset-x-0 top-[71%] flex items-center justify-between gap-4 px-5 sm:px-8">
            <div className="flex items-center gap-2.5">
              <span className="text-[14px] font-medium text-[#F4ECDC] sm:text-[15px]">Nodes</span>
              <span className="font-mono text-[11px] text-[#968A79]">nexusBus</span>
            </div>
            <span className="inline-flex items-center gap-2 text-[11.5px] font-medium text-[#DCD0BD] tabular-nums sm:text-[12.5px]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" aria-hidden="true" />
              Always running · $0
            </span>
          </div>

          <div
            className="pointer-events-none absolute inset-x-0 top-[89%]"
            aria-hidden="true"
          >
            {NODE_HORIZON_PORTALS.map((portal) => (
              <span
                key={portal.label}
                style={{ left: `${portal.xFrac * 100}%` }}
                className="absolute inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#F4ECDC]/[0.15] bg-[#201814]/90 px-2 py-0.5 text-[10.5px] font-medium text-[#F4ECDC] backdrop-blur-sm sm:px-3 sm:py-1 sm:text-[12px]"
              >
                <span className="hidden font-mono text-[10px] text-[#BEB2A0] sm:inline">
                  {portal.monogram}
                </span>
                <span>{portal.label}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
