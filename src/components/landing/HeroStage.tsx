"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import GlassSurface from "./GlassSurface";
import { NexusParticleLogo } from "./NexusParticleLogo";

const NAV_LINKS = [
  { id: "workspace", href: "#workspace", label: "Workspace" },
  { id: "integrations", href: "#integrations", label: "Integrations" },
  { id: "workflows", href: "#workflows", label: "Workflows" },
  { id: "security", href: "#security", label: "Security" },
] as const;

const CREST_COUNT = 3;

export function HeroStage() {
  const [activeNavId, setActiveNavId] = useState<string | null>(null);
  const [leadCrestIndex, setLeadCrestIndex] = useState(0);
  const [privacyActive, setPrivacyActive] = useState(false);
  const [overLight, setOverLight] = useState(false);
  const [heroRevealed, setHeroRevealed] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);
  const heroAnchorRef = useRef<HTMLDivElement | null>(null);
  const navSlotRef = useRef<HTMLSpanElement | null>(null);

  const handleIntroStart = useCallback(() => {
    setHeroRevealed(true);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setHeroRevealed(true), 500);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const ids = NAV_LINKS.map((l) => l.id);
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const visibleMap = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleMap.set(entry.target.id, entry.intersectionRatio);
          } else {
            visibleMap.delete(entry.target.id);
          }
        }
        let bestId: string | null = null;
        let bestRatio = 0;
        for (const [id, ratio] of visibleMap) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = id;
          }
        }
        setActiveNavId(bestId);
      },
      { threshold: [0.15, 0.35, 0.6], rootMargin: "-15% 0px -35% 0px" },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const updateContrast = () => {
      const probeY = (headerRef.current?.getBoundingClientRect().bottom ?? 62) + 2;
      let overDarkBand = false;
      const bands = document.querySelectorAll<HTMLElement>('[data-obsidian-band="true"]');
      for (const band of bands) {
        const r = band.getBoundingClientRect();
        if (r.top <= probeY && r.bottom >= probeY) {
          overDarkBand = true;
          break;
        }
      }
      if (!overDarkBand) {
        const transitionEl = document.getElementById("lightfall-transition");
        if (transitionEl) {
          const r = transitionEl.getBoundingClientRect();
          if (r.top + r.height * 0.38 <= probeY && r.bottom >= probeY) {
            overDarkBand = true;
          }
        }
      }
      const nextOverLight = !overDarkBand;
      setOverLight((prev) => (prev === nextOverLight ? prev : nextOverLight));
    };

    updateContrast();
    window.addEventListener("scroll", updateContrast, { passive: true });
    window.addEventListener("resize", updateContrast, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateContrast);
      window.removeEventListener("resize", updateContrast);
    };
  }, []);

  return (
    <>
      {/* Fixed Compact Refractive Liquid Glass Menu Bar (<GlassSurface />) */}
      <header ref={headerRef} className="fixed inset-x-0 top-3 z-40 px-4 sm:top-4 sm:px-6">
        <GlassSurface
          width="100%"
          height={46}
          borderRadius={23}
          borderWidth={0.3}
          brightness={54}
          opacity={0.82}
          blur={6}
          displace={2.2}
          distortionScale={-215}
          redOffset={0}
          greenOffset={14}
          blueOffset={28}
          xChannel="R"
          yChannel="G"
          backgroundOpacity={overLight ? 0.8 : 0.14}
          saturation={1.45}
          className={`landing-glass-nav landing-glass-nav--dark landing-glass-nav--obsidian ${
            overLight ? "landing-glass-nav--over-light" : ""
          } mx-auto max-w-[1080px]`}
        >
          <div className="flex h-full w-full items-center justify-between gap-3 pr-1.5 pl-4 sm:pr-1.5 sm:pl-5">
            <Link
              href="/"
              aria-label="NEXUS home"
              className="relative inline-flex h-full items-center rounded-full pr-[28px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/75"
            >
              <span
                ref={navSlotRef}
                className="pointer-events-none absolute top-1/2 left-0 h-[21px] w-[21px] -translate-y-1/2"
                aria-hidden="true"
              />
              <span
                className="landing-glass-text--dark font-literary inline-block text-[15.5px] font-medium tracking-[0.09em] text-[#f5f5f7] will-change-transform"
                style={{ transform: "translate3d(calc(var(--nav-logo-progress, 0) * 28px), 0, 0)" }}
              >
                NEXUS
              </span>
            </Link>

            <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
              {NAV_LINKS.map((item) => {
                const isActive = activeNavId === item.id;
                return (
                  <a
                    key={item.href}
                    href={item.href}
                    data-active={isActive ? "true" : "false"}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 ${
                      isActive
                        ? "landing-glass-text--dark bg-white/[0.14] text-[#ffffff] ring-1 ring-inset ring-white/[0.2]"
                        : "landing-glass-text--dark text-white/[0.86] hover:bg-white/[0.09] hover:text-white"
                    }`}
                  >
                    {isActive ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                    ) : null}
                    <span>{item.label}</span>
                  </a>
                );
              })}
            </nav>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <Link
                href="/signup"
                className="landing-glass-text--dark hidden h-8 items-center justify-center rounded-full px-3 text-[14px] font-medium text-white/[0.88] transition-all duration-200 hover:bg-white/[0.1] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 sm:inline-flex"
              >
                Sign in
              </Link>
              <a
                href="#waitlist"
                className="gal-btn-tactile group inline-flex h-[34px] items-center justify-center gap-1.5 rounded-full bg-[#f5f5f7] px-3.5 text-[13.5px] font-medium text-[#09090b] shadow-[0_6px_18px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,1)] transition-all duration-200 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 sm:px-4"
              >
                <span>Join waitlist</span>
                <ArrowRight className="gal-arrow-shift h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </a>
            </div>
          </div>
        </GlassSurface>
      </header>

      {/* Pure Black Split Welcome Stage: Synchronized Line-by-Line Editorial Headline + Right Particle Logo */}
      <section
        id="hero-top"
        data-obsidian-band="true"
        aria-label="Nexus"
        className="relative flex min-h-[100svh] w-full items-center overflow-hidden bg-[#000000]"
      >
        <div className="mx-auto grid w-full max-w-[1360px] grid-cols-1 items-center gap-6 px-6 pt-24 pb-10 sm:px-10 sm:pt-24 sm:pb-12 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-8 lg:px-14 lg:pt-16 lg:pb-10">
          {/* Left Column: Line-by-line Animated Gambetta Headline + Golden-Orange Medallions */}
          <div className="relative z-20 flex flex-col items-start text-left">
            <h1
              data-hero-revealed={heroRevealed ? "true" : "false"}
              className="font-literary max-w-[650px] text-[clamp(2.2rem,4.5vw,4.35rem)] font-normal leading-[1.1] tracking-[-0.036em] text-[#f5f5f7]"
            >
              <span className="hero-line-mask">
                <span className="hero-line-inner hero-line-inner--1">
                  <span>Build</span>
                  <a
                    href="#workspace"
                    aria-label="Jump to interactive Nexus workspace"
                    className="gal-btn-tactile mx-[0.18em] inline-flex h-[0.9em] w-[0.9em] -translate-y-[0.06em] items-center justify-center rounded-full bg-gradient-to-br from-[#f6c453] via-[#ea9426] to-[#d96d14] align-middle text-[#0b0907] shadow-[0_6px_18px_-6px_rgba(234,148,38,0.45),inset_0_1px_0_rgba(255,244,214,0.55)] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f0b54a]"
                  >
                    <ArrowRight className="gal-arrow-shift h-[0.46em] w-[0.46em]" strokeWidth={2.2} aria-hidden="true" />
                  </a>
                  <span>Unified</span>{" "}
                </span>
              </span>

              <span className="hero-line-mask">
                <span className="hero-line-inner hero-line-inner--2">
                  <span>Workflows</span>
                  <button
                    type="button"
                    onClick={() => setLeadCrestIndex((i) => (i + 1) % CREST_COUNT)}
                    aria-label="Cycle Nexus workspace emblems"
                    className="group ml-[0.26em] mr-[0.18em] inline-flex -translate-y-[0.06em] cursor-pointer items-center rounded-full align-middle focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f0b54a]"
                  >
                    {/* Seal 1: Command Grid */}
                    <span
                      className={`relative flex h-[0.94em] w-[0.94em] items-center justify-center rounded-full border-[2px] border-[#000000] bg-[#1c150c] text-[#f5be4f] shadow-[0_4px_12px_-4px_rgba(0,0,0,0.75)] ring-1 ring-inset ring-[#f0b54a]/45 transition-transform duration-200 ease-out group-hover:-translate-x-1 ${
                        leadCrestIndex === 0 ? "z-30 scale-105" : "z-10"
                      }`}
                    >
                      <svg viewBox="0 0 24 24" className="h-[0.46em] w-[0.46em]" fill="none" aria-hidden="true">
                        <rect x="3.5" y="4.5" width="7" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
                        <rect x="13.5" y="4.5" width="7" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
                        <rect x="3.5" y="13.5" width="17" height="6" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
                      </svg>
                    </span>

                    {/* Seal 2: Recording Studio Waveform */}
                    <span
                      className={`relative -ml-[0.26em] flex h-[0.94em] w-[0.94em] items-center justify-center rounded-full border-[2px] border-[#000000] bg-gradient-to-b from-[#d66d18] to-[#a64809] text-[#fff8eb] shadow-[0_4px_14px_-4px_rgba(214,109,24,0.5)] transition-transform duration-200 ease-out group-hover:scale-105 ${
                        leadCrestIndex === 1 ? "z-30 scale-105" : "z-20"
                      }`}
                    >
                      <svg viewBox="0 0 24 24" className="h-[0.48em] w-[0.48em]" fill="none" aria-hidden="true">
                        <path
                          d="M4 12v0M7.5 8.5v7M11 5.5v13M14.5 8v8M18 10v4M21 12v0"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>

                    {/* Seal 3: Research Reader Compass */}
                    <span
                      className={`relative -ml-[0.26em] flex h-[0.94em] w-[0.94em] items-center justify-center rounded-full border-[2px] border-[#000000] bg-gradient-to-br from-[#ffe2a8] to-[#f2b84b] text-[#1c1206] shadow-[0_4px_12px_-4px_rgba(242,184,75,0.35)] ring-1 ring-inset ring-[#fff4d6]/55 transition-transform duration-200 ease-out group-hover:translate-x-1 ${
                        leadCrestIndex === 2 ? "z-30 scale-105" : "z-10"
                      }`}
                    >
                      <svg viewBox="0 0 24 24" className="h-[0.48em] w-[0.48em]" fill="none" aria-hidden="true">
                        <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="1.75" />
                        <path d="m14.8 9.2-1.5 4.1-4.1 1.5 1.5-4.1 4.1-1.5Z" fill="currentColor" />
                      </svg>
                    </span>
                  </button>
                  {" "}
                </span>
              </span>

              <span className="hero-line-mask">
                <span className="hero-line-inner hero-line-inner--3">
                  <span>with</span>
                  <a
                    href="#security"
                    data-active={privacyActive ? "true" : "false"}
                    onMouseEnter={() => setPrivacyActive(true)}
                    onMouseLeave={() => setPrivacyActive(false)}
                    onFocus={() => setPrivacyActive(true)}
                    onBlur={() => setPrivacyActive(false)}
                    aria-label="Inspect Nexus privacy guarantees"
                    className="gal-fingerprint-trigger mx-[0.18em] inline-flex h-[0.94em] w-[0.94em] -translate-y-[0.06em] cursor-pointer items-center justify-center rounded-full bg-[#1d140a] align-middle text-[#f2a83b] ring-1 ring-inset ring-[#f0a83a]/40 transition-transform duration-200 hover:scale-105 hover:ring-[#f5be4f]/70 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f0b54a]"
                  >
                    <svg viewBox="0 0 32 32" className="gal-fingerprint h-[0.66em] w-[0.66em]" fill="none" aria-hidden="true">
                      <path
                        d="M16 6.5c-4.95 0-9 4.05-9 9 0 2.55.55 4.85 1.45 6.8"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M16 6.5c4.95 0 9 4.05 9 9 0 2.2-.4 4.2-1.15 5.95"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M16 9.8c-3.15 0-5.7 2.55-5.7 5.7 0 3.05.9 5.9 2.45 8.2"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M16 9.8c3.15 0 5.7 2.55 5.7 5.7 0 2.65-.65 5.15-1.85 7.35"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M16 13.1c-1.35 0-2.4 1.05-2.4 2.4 0 3.1.95 6.1 2.75 8.6"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M18.4 15.5c0 2.4-.55 4.85-1.55 7.05"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M16 15.5c0 2.1.45 4.25 1.35 6.15"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </a>
                  <span className="whitespace-nowrap">Nexus Atelier</span>
                </span>
              </span>
            </h1>
          </div>

          {/* Right Column: Interactive WebGL2 Silver Particle Nexus Logo Anchor */}
          <div className="relative z-10 flex items-center justify-center lg:justify-end">
            <div
              ref={heroAnchorRef}
              aria-hidden="true"
              className="aspect-square max-h-[76svh] w-[min(86vw,340px)] cursor-pointer sm:w-[min(68vw,460px)] lg:w-[min(44vw,600px)] xl:w-[min(45vw,650px)]"
            />
          </div>
        </div>
      </section>

      {/* Fixed WebGL2 Particle Stage: morphs smoothly from hero right column into the top-left navbar slot on scroll */}
      <NexusParticleLogo
        heroAnchorRef={heroAnchorRef}
        navSlotRef={navSlotRef}
        headerRef={headerRef}
        color="#c4c6ce"
        particleCount={28000}
        particleShape="round"
        depth={0.7}
        sway={0.32}
        twinkle={0.72}
        dustSpeed={1.35}
        hoverStrength={0.8}
        onIntroStart={handleIntroStart}
      />
    </>
  );
}
