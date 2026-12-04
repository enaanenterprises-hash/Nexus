"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check } from "lucide-react";
import { MultilingualWelcome } from "./MultilingualWelcome";
import { NetworkPreviewSection } from "./NetworkPreviewSection";
import { NexusParticleLogo } from "./NexusParticleLogo";
import { PerspectiveExtensionGallery } from "./PerspectiveExtensionGallery";

export function HeroStage() {
  const [heroRevealed, setHeroRevealed] = useState(false);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const heroAnchorRef = useRef<HTMLDivElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const networkStageRef = useRef<HTMLDivElement | null>(null);
  const networkWrapperRef = useRef<HTMLDivElement | null>(null);

  const handleIntroStart = useCallback(() => {
    setHeroRevealed(true);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setHeroRevealed(true), 500);
    return () => window.clearTimeout(timer);
  }, []);

  async function handleWaitlistSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;

    setStatus("loading");
    setMessage(null);

    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();

      if (res.ok && data.ok) {
        setStatus("success");
        setMessage(data.message || "You're on the waitlist! We'll reach out soon.");
        setEmail("");
      } else {
        setStatus("error");
        setMessage(data.error || "Unable to join waitlist. Please check your email.");
      }
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again in a moment.");
    }
  }

  return (
    <div ref={stageWrapperRef} className="relative w-full bg-[#0A0A0A]">
      {/* #0A0A0A Split Welcome Stage: Top Welcome + Middle Gallery/Headline Composite + Bottom Logo on Mobile; Left Gallery/Headline + Right Welcome/Logo on Desktop */}
      <section
        id="hero-top"
        data-obsidian-band="true"
        aria-label="Nexus"
        className="relative flex min-h-[100svh] w-full flex-col overflow-hidden bg-[#0A0A0A] lg:block"
      >
        {/* Top Centered Band (Mobile) / Top-Right Ambient Anchor (Desktop): Multilingual Welcome Display */}
        <div className="pointer-events-none relative z-30 flex w-full justify-center px-5 pt-6 pb-2 sm:pt-8 sm:pb-3 lg:absolute lg:top-7 lg:right-12 lg:w-auto lg:justify-end lg:p-0 xl:top-9 xl:right-14">
          <MultilingualWelcome revealed={heroRevealed} />
        </div>

        {/* Middle Composite (Mobile) / Left Column (Desktop): Perspective Gallery + Headline/Waitlist in Lower Negative Space */}
        <div className="relative w-full lg:static">
          <div className="relative h-[44svh] min-h-[312px] max-h-[400px] w-full overflow-hidden sm:h-[46svh] sm:max-h-[450px] lg:absolute lg:inset-y-0 lg:left-0 lg:h-[100svh] lg:max-h-none lg:min-h-[680px] lg:w-[64%] xl:w-[67%]">
            <PerspectiveExtensionGallery />
          </div>

          <div
            data-hero-revealed={heroRevealed ? "true" : "false"}
            className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 px-5 pb-3 sm:px-10 sm:pb-5 lg:bottom-0 lg:left-0 lg:right-auto lg:w-[64%] lg:px-12 lg:pb-12 xl:w-[67%] xl:px-14 xl:pb-14"
          >
            <h1 className="font-literary text-[clamp(1.625rem,6.5vw,2.25rem)] font-normal leading-[1.1] tracking-[-0.036em] text-[#F5F5F5] lg:text-[clamp(2.25rem,3.45vw,3.5rem)]">
              <span className="hero-line-mask">
                <span className="hero-line-inner hero-line-inner--1">
                  <span className="hero-silver-ink">Build</span>
                  <a
                    href="#workspace"
                    onClick={(e) => {
                      e.preventDefault();
                      window.dispatchEvent(new CustomEvent("nexus:trigger-network"));
                    }}
                    aria-label="Jump to interactive Nexus workspace"
                    className="gal-btn-tactile mx-[0.18em] inline-flex h-[0.9em] w-[0.9em] -translate-y-[0.06em] items-center justify-center rounded-full bg-gradient-to-br from-[#F5F5F5] via-[#d9dadf] to-[#9b9da4] align-middle text-[#0A0A0A] ring-1 ring-inset ring-[#F5F5F5]/75 shadow-[0_8px_22px_-6px_rgba(245,245,245,0.28),inset_0_1px_1px_rgba(245,245,245,0.95)] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F5F5F5]/75"
                  >
                    <ArrowRight className="gal-arrow-shift h-[0.46em] w-[0.46em]" strokeWidth={2.2} aria-hidden="true" />
                  </a>
                  <span className="hero-silver-ink">Unified</span>{" "}
                </span>
              </span>

              <span className="hero-line-mask">
                <span className="hero-line-inner hero-line-inner--2">
                  <span className="hero-platinum-ink">Workflows</span>
                </span>
              </span>
            </h1>

            {/* Full Enter-Email Waitlist Form directly below Hero Headline */}
            <div className="hero-waitlist-enter mt-3.5 w-full max-w-[420px] sm:mt-4 lg:mt-5 lg:max-w-[436px]">
              {status === "success" ? (
                <div
                  role="status"
                  className="flex min-h-[48px] items-center gap-3 rounded-full border border-emerald-400/30 bg-[#111115]/92 px-4 py-2 text-left shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85)] sm:min-h-[52px]"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#22c55e] text-[#050507]">
                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                  </span>
                  <span className="truncate text-[13.5px] font-medium text-[#4ade80] sm:text-[14px]">
                    {message}
                  </span>
                </div>
              ) : (
                <form
                  onSubmit={handleWaitlistSubmit}
                  className="flex min-h-[48px] w-full items-center gap-1.5 rounded-full border border-white/[0.16] bg-[#111115]/92 p-1.5 pl-4 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors focus-within:border-white/40 sm:min-h-[52px]"
                >
                  <label htmlFor="hero-waitlist-email" className="sr-only">
                    Email address for waitlist
                  </label>
                  <input
                    id="hero-waitlist-email"
                    type="email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={status === "loading"}
                    placeholder="Enter your email"
                    className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[#F5F5F5] outline-none placeholder:text-[#8e8e95] sm:text-[14.5px]"
                  />
                  <button
                    type="submit"
                    disabled={status === "loading"}
                    className="gal-btn-tactile group inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-[#F5F5F5] via-[#e4e5ea] to-[#c4c6cc] px-3.5 text-[13px] font-medium text-[#0A0A0A] ring-1 ring-[#0A0A0A]/15 shadow-[0_8px_22px_-6px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(245,245,245,1)] transition-all duration-200 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5F5F5]/75 disabled:opacity-60 sm:min-h-[42px] sm:px-5 sm:text-[14px]"
                  >
                    <span>{status === "loading" ? "Joining…" : "Join waitlist"}</span>
                    <ArrowRight className="gal-arrow-shift h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  </button>
                </form>
              )}

              {status === "error" && message ? (
                <p role="alert" className="mt-2 px-3 text-[12.5px] text-[#fca5a5]">
                  {message}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {/* Bottom Stage (Mobile) / Right Column (Desktop): Interactive WebGL2 Silver Particle Nexus Logo Anchor */}
        <div className="pointer-events-none relative z-10 flex flex-1 items-center justify-center px-6 pt-2 pb-10 sm:pt-3 sm:pb-12 lg:ml-auto lg:h-[100svh] lg:w-[42%] lg:flex-none lg:py-10 lg:pr-6 lg:pl-2 xl:w-[41%] xl:pr-10">
          <div
            ref={heroAnchorRef}
            aria-hidden="true"
            className="pointer-events-auto aspect-square w-[min(54vw,216px)] cursor-pointer sm:w-[min(44vw,270px)] lg:max-h-[80svh] lg:w-[min(38vw,520px)] lg:translate-y-3 xl:w-[min(37vw,540px)] xl:translate-y-4"
          />
        </div>
      </section>

      {/* Rebuilt Dark #0A0A0A Dashboard Network Preview directly beneath Hero */}
      <NetworkPreviewSection
        networkStageRef={networkStageRef}
        networkWrapperRef={networkWrapperRef}
      />

      {/* Viewport-Fixed WebGL2 Particle Stage: Spinning Logo -> Diagonal Lightfall -> Network Filaments */}
      <NexusParticleLogo
        heroAnchorRef={heroAnchorRef}
        stageWrapperRef={stageWrapperRef}
        networkStageRef={networkStageRef}
        networkWrapperRef={networkWrapperRef}
        color="#c4c6ce"
        particleCount={30000}
        particleShape="round"
        depth={0.7}
        sway={0.32}
        twinkle={0.72}
        dustSpeed={1.35}
        hoverStrength={0.68}
        onIntroStart={handleIntroStart}
      />
    </div>
  );
}
