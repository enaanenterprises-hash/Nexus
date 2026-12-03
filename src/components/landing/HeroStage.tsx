"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { NetworkPreviewSection } from "./NetworkPreviewSection";
import { NexusParticleLogo } from "./NexusParticleLogo";
import { PerspectiveExtensionGallery } from "./PerspectiveExtensionGallery";

export function HeroStage() {
  const [heroRevealed, setHeroRevealed] = useState(false);

  const heroAnchorRef = useRef<HTMLDivElement | null>(null);
  const transitionRef = useRef<HTMLDivElement | null>(null);
  const networkStageRef = useRef<HTMLDivElement | null>(null);
  const networkWrapperRef = useRef<HTMLDivElement | null>(null);

  const handleIntroStart = useCallback(() => {
    setHeroRevealed(true);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setHeroRevealed(true), 500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <>
      {/* Permanent Top-Right Join Waitlist Action */}
      <a
        href="#waitlist"
        className="gal-btn-tactile group fixed top-4 right-4 z-50 inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-[#F5F5F5] via-[#e4e5ea] to-[#c4c6cc] px-4.5 text-[14px] font-medium text-[#0A0A0A] ring-1 ring-[#0A0A0A]/15 shadow-[0_8px_22px_-6px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(245,245,245,1)] transition-all duration-200 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5F5F5]/75 sm:top-6 sm:right-7 sm:min-h-[44px] sm:px-6 sm:text-[14.5px]"
      >
        <span>Join waitlist</span>
        <ArrowRight className="gal-arrow-shift h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
      </a>

      {/* Unified Document-Anchored Stage: Hero + Lightfall Cascade + Rebuilt Network Preview */}
      <div className="relative w-full bg-[#0A0A0A]">
        {/* #0A0A0A Split Welcome Stage: Perspective Extension Gallery + Lower-Third Headline (Left) & Particle Logo (Right) */}
        <section
          id="hero-top"
          data-obsidian-band="true"
          aria-label="Nexus"
          className="relative flex min-h-[100svh] w-full flex-col-reverse overflow-hidden bg-[#0A0A0A] lg:block"
        >
          {/* Left Column (Desktop) / Lower Section (Mobile): Receding Gallery Wall + Lower-Third Headline */}
          <div className="relative h-[440px] w-full overflow-hidden sm:h-[500px] lg:absolute lg:inset-y-0 lg:left-0 lg:h-[100svh] lg:min-h-[680px] lg:w-[64%] xl:w-[67%]">
            <PerspectiveExtensionGallery />

            <div
              data-hero-revealed={heroRevealed ? "true" : "false"}
              className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 px-6 pb-8 sm:px-10 sm:pb-10 lg:px-12 lg:pb-14 xl:px-14"
            >
              <h1 className="font-literary text-[clamp(2.2rem,8.4vw,2.9rem)] font-normal leading-[1.09] tracking-[-0.036em] text-[#F5F5F5] lg:text-[clamp(3rem,4.55vw,4.65rem)]">
                <span className="hero-line-mask">
                  <span className="hero-line-inner hero-line-inner--1">
                    <span className="hero-silver-ink">Build</span>
                    <a
                      href="#workspace"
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
            </div>
          </div>

          {/* Right Column (Desktop) / Upper Section (Mobile): Interactive WebGL2 Silver Particle Nexus Logo Anchor */}
          <div className="pointer-events-none relative z-10 flex flex-1 items-center justify-center px-6 pt-12 pb-4 lg:ml-auto lg:h-[100svh] lg:w-[42%] lg:flex-none lg:py-10 lg:pr-6 lg:pl-2 xl:w-[41%] xl:pr-10">
            <div
              ref={heroAnchorRef}
              aria-hidden="true"
              className="pointer-events-auto aspect-square w-[min(68vw,275px)] cursor-pointer sm:w-[min(56vw,340px)] lg:max-h-[82svh] lg:w-[min(39vw,540px)] lg:-translate-y-8 xl:w-[min(38vw,560px)] xl:-translate-y-10"
            />
          </div>
        </section>

        {/* ~1/3rd-screen Pure Black (#0A0A0A) 3D Shooting-Star Lightfall Transition into Network */}
        <div
          ref={transitionRef}
          id="hero-lightfall-transition"
          data-obsidian-band="true"
          aria-hidden="true"
          className="relative h-[32svh] min-h-[240px] max-h-[340px] w-full overflow-hidden bg-[#0A0A0A] select-none"
        />

        {/* Rebuilt Dark #0A0A0A Dashboard Network Preview */}
        <NetworkPreviewSection
          networkStageRef={networkStageRef}
          networkWrapperRef={networkWrapperRef}
        />

        {/* Document-Anchored WebGL2 Particle Stage: Spinning Logo -> Lightfall -> Network Filaments */}
        <NexusParticleLogo
          heroAnchorRef={heroAnchorRef}
          transitionRef={transitionRef}
          networkStageRef={networkStageRef}
          networkWrapperRef={networkWrapperRef}
          color="#c4c6ce"
          particleCount={30000}
          particleShape="round"
          depth={0.7}
          sway={0.32}
          twinkle={0.72}
          dustSpeed={1.35}
          hoverStrength={0.8}
          onIntroStart={handleIntroStart}
        />
      </div>
    </>
  );
}
